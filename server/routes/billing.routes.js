const express = require('express');
const env = require('../config/env');
const { query, queryOne, queryAll } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const billing = require('../services/billingService');

const router = express.Router();

/**
 * GET /api/billing/me — Số dư ví, bảng giá & lịch sử giao dịch gần đây của người dùng
 */
router.get('/me', requireAuth, async (req, res) => {
  try {
    const [walletBalance, freeTrials, recentLedger, rawOrders] = await Promise.all([
      billing.getUserWalletBalance(req.user.id),
      billing.getUserFreeTrialInfo(req.user.id),
      queryAll(
        `SELECT id, order_id, type, amount_vnd, balance_before, balance_after, reference_type, reference_id, note, created_at
         FROM wallet_ledger
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 30`,
        [req.user.id]
      ),
      queryAll(
        `SELECT * FROM payment_orders
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 15`,
        [req.user.id]
      )
    ]);

    const recentOrders = rawOrders.map(billing.formatOrderRow);

    return res.json({
      ok: true,
      walletBalance,
      freeTrials,
      pricing: {
        freeExamCount: 1,
        freeTrialsLimit: billing.MAX_FREE_TRIALS,
        pricePerExamVnd: env.PRICE_PER_EXAM_VND,
        maxPackPriceVnd: env.MAX_PACK_PRICE_VND,
        secondaryRerollVnd: billing.SECONDARY_REROLL_PRICE_VND,
        primaryVietSectionRerollVnd: billing.PRIMARY_VIET_SECTION_REROLL_PRICE_VND,
        primaryVietAllRerollVnd: billing.PRIMARY_VIET_ALL_REROLL_PRICE_VND,
        primaryMathFreeRerollsPerExam: billing.PRIMARY_MATH_FREE_REROLLS_PER_EXAM,
        primaryMathRerollVnd: billing.PRIMARY_MATH_REROLL_PRICE_VND
      },
      recentLedger,
      recentOrders
    });
  } catch (err) {
    console.error('Billing /me error:', err);
    return res.status(500).json({ error: 'Không thể tải thông tin ví.' });
  }
});

/**
 * POST /api/billing/orders — Tạo đơn thanh toán VietQR động (5.000đ -> 5.000.000đ)
 */
router.post('/orders', requireAuth, async (req, res) => {
  try {
    const amountVnd = Number(req.body?.amountVnd) || 0;
    const purpose = String(req.body?.purpose || 'topup').trim();
    const metadata = req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {};
    const order = await billing.createPaymentOrder(req.user.id, { amountVnd, purpose, metadata });
    const walletBalance = await billing.getUserWalletBalance(req.user.id);
    return res.status(201).json({
      ok: true,
      order,
      walletBalance
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Không thể tạo đơn thanh toán.' });
  }
});

/**
 * GET /api/billing/orders/:id — Kiểm tra trạng thái đơn QR (frontend polling mỗi 3s)
 */
router.get('/orders/:id', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM payment_orders WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn thanh toán.' });

    if (row.status === 'pending' && row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
      await query(
        "UPDATE payment_orders SET status = 'expired', updated_at = $1 WHERE id = $2",
        [new Date().toISOString(), row.id]
      );
      row.status = 'expired';
    }

    const walletBalance = await billing.getUserWalletBalance(req.user.id);
    return res.json({
      ok: true,
      order: billing.formatOrderRow(row),
      walletBalance
    });
  } catch (err) {
    console.error('Billing order status error:', err);
    return res.status(500).json({ error: 'Không thể kiểm tra trạng thái đơn thanh toán.' });
  }
});

/**
 * POST /api/billing/sepay-webhook — Nhận biến động số dư tự động từ SePay
 * Ghi nhật ký đầy đủ mọi request (200/401/500) vào sepay_webhook_logs để Admin chẩn đoán tức thì
 */
router.post('/sepay-webhook', async (req, res) => {
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const ipAddress = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
  const txId = String(payload?.id || payload?.referenceCode || '').trim();
  const transferContent = String(payload?.content || payload?.description || '').trim();
  const parsedCode =
    billing.extractOrderCodeFromContent(payload?.code) ||
    billing.extractOrderCodeFromContent(transferContent) ||
    '';
  const amountVnd = Math.round(Number(payload?.transferAmount || payload?.amount || 0));
  const gateway = String(payload?.gateway || '').trim();
  const accountNumber = String(payload?.accountNumber || '').trim();

  try {
    const auth = billing.verifySepayWebhookAuthDetailed(req);
    if (!auth.ok) {
      await billing.recordSepayWebhookLog({
        httpStatus: 401,
        authOk: false,
        authScheme: auth.scheme,
        matched: false,
        outcome: 'auth_failed',
        errorMessage: auth.reason,
        sepayTxId: txId,
        orderCode: parsedCode,
        amountVnd,
        gateway,
        accountNumber,
        transferContent,
        rawPayload: payload,
        ipAddress
      });
      return res.status(401).json({ success: false, error: 'Unauthorized SePay webhook signature.' });
    }

    const result = await billing.processSepayWebhook(payload);
    const outcome = result.ignored
      ? `ignored:${result.reason || 'unknown'}`
      : result.duplicate
        ? result.alreadySettled
          ? 'duplicate_already_settled'
          : 'duplicate'
        : result.matched
          ? `credited:${result.status || 'paid'}`
          : 'unmatched';

    await billing.recordSepayWebhookLog({
      httpStatus: 200,
      authOk: true,
      authScheme: auth.scheme,
      matched: Boolean(result.matched),
      outcome,
      errorMessage: '',
      sepayTxId: result.txId || txId,
      orderCode: result.orderCode || parsedCode,
      amountVnd,
      gateway,
      accountNumber,
      transferContent,
      rawPayload: payload,
      ipAddress
    });

    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error('SePay webhook error:', err);
    await billing.recordSepayWebhookLog({
      httpStatus: 500,
      authOk: true,
      authScheme: 'verified',
      matched: false,
      outcome: 'server_error',
      errorMessage: err?.message || 'Webhook processing failed',
      sepayTxId: txId,
      orderCode: parsedCode,
      amountVnd,
      gateway,
      accountNumber,
      transferContent,
      rawPayload: payload,
      ipAddress
    });
    return res.status(500).json({ success: false, error: err.message || 'Webhook processing failed' });
  }
});

module.exports = router;
