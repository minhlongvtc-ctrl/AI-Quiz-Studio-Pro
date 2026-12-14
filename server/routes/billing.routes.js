const express = require('express');
const env = require('../config/env');
const { db } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const billing = require('../services/billingService');

const router = express.Router();

/**
 * GET /api/billing/me — Số dư ví, bảng giá & lịch sử giao dịch gần đây của người dùng
 */
router.get('/me', requireAuth, (req, res) => {
  const walletBalance = billing.getUserWalletBalance(req.user.id);
  const freeTrials = billing.getUserFreeTrialInfo(req.user.id);
  const recentLedger = db
    .prepare(
      `SELECT id, order_id, type, amount_vnd, balance_before, balance_after, reference_type, reference_id, note, created_at
       FROM wallet_ledger
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(req.user.id);

  const recentOrders = db
    .prepare(
      `SELECT * FROM payment_orders
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 15`
    )
    .all(req.user.id)
    .map(billing.formatOrderRow);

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
});

/**
 * POST /api/billing/orders — Tạo đơn thanh toán VietQR động (5.000đ -> 5.000.000đ)
 */
router.post('/orders', requireAuth, (req, res) => {
  try {
    const amountVnd = Number(req.body?.amountVnd) || 0;
    const purpose = String(req.body?.purpose || 'topup').trim();
    const metadata = req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {};
    const order = billing.createPaymentOrder(req.user.id, { amountVnd, purpose, metadata });
    return res.status(201).json({
      ok: true,
      order,
      walletBalance: billing.getUserWalletBalance(req.user.id)
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Không thể tạo đơn thanh toán.' });
  }
});

/**
 * GET /api/billing/orders/:id — Kiểm tra trạng thái đơn QR (frontend polling mỗi 3s)
 */
router.get('/orders/:id', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT * FROM payment_orders WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Không tìm thấy đơn thanh toán.' });

  if (row.status === 'pending' && row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("UPDATE payment_orders SET status = 'expired', updated_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      row.id
    );
    row.status = 'expired';
  }

  return res.json({
    ok: true,
    order: billing.formatOrderRow(row),
    walletBalance: billing.getUserWalletBalance(req.user.id)
  });
});

/**
 * POST /api/billing/sepay-webhook — Nhận biến động số dư tự động từ SePay
 * Xác thực bằng Header: Authorization: Apikey <SEPAY_WEBHOOK_SECRET>
 */
router.post('/sepay-webhook', (req, res) => {
  try {
    if (!billing.verifySepayWebhookAuth(req)) {
      return res.status(401).json({ success: false, error: 'Unauthorized SePay webhook signature.' });
    }
    const result = billing.processSepayWebhook(req.body || {});
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error('SePay webhook error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Webhook processing failed' });
  }
});

module.exports = router;
