const crypto = require('crypto');
const env = require('../config/env');
const { query, queryOne, withTransaction, newId } = require('../db/database');

const ORDER_CODE_PREFIX = 'AIQUIZ';
const ORDER_EXPIRE_MINUTES = 20;

const MAX_FREE_TRIALS = 3;
const IMAGE_BASE_PAGES_INCLUDED = 5;
const IMAGE_BASE_PRICE_VND = 5000;
const IMAGE_EXTRA_PAGE_PRICE_VND = 1000;
const IMAGE_MAX_PAGES = 100;
const SECONDARY_REROLL_PRICE_VND = 1000;
const HIGHSCHOOL_REROLL_PRICE_VND = 1000;
const PRIMARY_VIET_SECTION_REROLL_PRICE_VND = 2500;
const PRIMARY_VIET_ALL_REROLL_PRICE_VND = 5000;
const PRIMARY_MATH_FREE_REROLLS_PER_EXAM = 3;
const PRIMARY_MATH_REROLL_PRICE_VND = 500;

/**
 * Chạy transaction PostgreSQL nguyên tử (BEGIN ... COMMIT / ROLLBACK) chống Race Condition tuyệt đối
 */
async function runAtomic(fn) {
  return withTransaction(fn);
}

/**
 * Tính phí xử lý ảnh (Số hóa đề thi từ ảnh / OCR tài liệu ảnh -> Markdown):
 * - 1–5 trang đầu: 5.000đ (miễn phí nếu còn lượt trong 3 lượt dùng thử đầu tiên của tài khoản)
 * - Từ trang thứ 6 trở đi (tối đa 100 trang): 5.000đ + (số trang - 5) × 1.000đ
 */
function calculateImagePagesCost(pageCount, { useFreeTrial = false } = {}) {
  const n = Math.max(1, Math.min(IMAGE_MAX_PAGES, Math.floor(Number(pageCount) || 1)));
  if (n <= IMAGE_BASE_PAGES_INCLUDED) {
    return useFreeTrial ? 0 : IMAGE_BASE_PRICE_VND;
  }
  return IMAGE_BASE_PRICE_VND + (n - IMAGE_BASE_PAGES_INCLUDED) * IMAGE_EXTRA_PAGE_PRICE_VND;
}

function calculateExamPackCost(examCount, { useFreeTrial = false } = {}) {
  const n = Math.max(1, Math.min(10, Number(examCount) || 1));
  if (n <= 1 && useFreeTrial) return 0;
  return Math.min(env.MAX_PACK_PRICE_VND, n * env.PRICE_PER_EXAM_VND);
}

async function getUserFreeTrialInfo(userId) {
  const row = await queryOne('SELECT free_trials_used FROM users WHERE id = $1', [userId]);
  const used = Math.max(0, Number(row?.free_trials_used) || 0);
  const remaining = Math.max(0, MAX_FREE_TRIALS - used);
  return { used, limit: MAX_FREE_TRIALS, remaining };
}

/**
 * Tiêu thụ 1 lượt dùng thử miễn phí nguyên tử bằng khóa dòng FOR UPDATE (chống race condition)
 */
async function consumeFreeTrialAtomic(userId) {
  return runAtomic(async (tx) => {
    const row = await tx.queryOne('SELECT free_trials_used FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const used = Math.max(0, Number(row?.free_trials_used) || 0);
    if (used >= MAX_FREE_TRIALS) {
      return { consumed: false, used, limit: MAX_FREE_TRIALS, remaining: 0 };
    }
    const nextUsed = used + 1;
    await tx.query('UPDATE users SET free_trials_used = $1 WHERE id = $2', [nextUsed, userId]);
    return {
      consumed: true,
      used: nextUsed,
      limit: MAX_FREE_TRIALS,
      remaining: Math.max(0, MAX_FREE_TRIALS - nextUsed)
    };
  });
}

async function restoreFreeTrialAtomic(userId) {
  return runAtomic(async (tx) => {
    const row = await tx.queryOne('SELECT free_trials_used FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const used = Math.max(0, Number(row?.free_trials_used) || 0);
    const nextUsed = Math.max(0, used - 1);
    await tx.query('UPDATE users SET free_trials_used = $1 WHERE id = $2', [nextUsed, userId]);
    return {
      used: nextUsed,
      limit: MAX_FREE_TRIALS,
      remaining: Math.max(0, MAX_FREE_TRIALS - nextUsed)
    };
  });
}

function calculatePrimaryRerollCost({ subject, scope = 'reading', mathRerollsUsed = 0 } = {}) {
  if (subject === 'math') {
    const used = Math.max(0, Number(mathRerollsUsed) || 0);
    return used < PRIMARY_MATH_FREE_REROLLS_PER_EXAM ? 0 : PRIMARY_MATH_REROLL_PRICE_VND;
  }
  return scope === 'all' ? PRIMARY_VIET_ALL_REROLL_PRICE_VND : PRIMARY_VIET_SECTION_REROLL_PRICE_VND;
}

function calculateSecondaryRerollCost() {
  return SECONDARY_REROLL_PRICE_VND;
}

function calculateHighSchoolRerollCost() {
  return HIGHSCHOOL_REROLL_PRICE_VND;
}

function calculateExportVariantsCost(variantCount) {
  const n = Math.max(1, Number(variantCount) || 1);
  if (n <= 2) return 0;
  const tiers = Math.ceil(n / 5);
  return Math.min(30000, Math.max(env.PRICE_PER_EXAM_VND, tiers * env.PRICE_PER_EXAM_VND));
}

function buildVietQrUrl({ amount, orderCode }) {
  const bankId = encodeURIComponent(env.VIETQR_BANK_ID || 'MB');
  const accNo = encodeURIComponent(env.VIETQR_ACCOUNT_NO || '0000000000');
  const accName = encodeURIComponent(env.VIETQR_ACCOUNT_NAME || 'AI QUIZ STUDIO');
  const safeAmount = Math.max(1000, Math.round(Number(amount) || 0));
  const addInfo = encodeURIComponent(orderCode);
  return `https://img.vietqr.io/image/${bankId}-${accNo}-compact2.png?amount=${safeAmount}&addInfo=${addInfo}&accountName=${accName}`;
}

function generateOrderCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${ORDER_CODE_PREFIX}${suffix}`;
}

function extractOrderCodeFromContent(text) {
  const clean = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = clean.match(/AIQUIZ[A-Z0-9]{6}/);
  return m ? m[0] : null;
}

async function getUserWalletBalance(userId) {
  const row = await queryOne('SELECT wallet_balance FROM users WHERE id = $1', [userId]);
  return row ? Number(row.wallet_balance) || 0 : 0;
}

/**
 * Tạo đơn thanh toán VietQR mới (5.000đ -> 5.000.000đ)
 */
async function createPaymentOrder(userId, { amountVnd, purpose = 'topup', metadata = {} }) {
  const amount = Math.round(Number(amountVnd) || 0);
  if (amount < 5000 || amount > 5000000) {
    const err = new Error('Số tiền nạp/thanh toán phải từ 5.000đ đến 5.000.000đ.');
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + ORDER_EXPIRE_MINUTES * 60 * 1000).toISOString();
  const id = newId('ord');
  let orderCode = generateOrderCode();
  for (let i = 0; i < 5; i += 1) {
    const exists = await queryOne('SELECT id FROM payment_orders WHERE order_code = $1', [orderCode]);
    if (!exists) break;
    orderCode = generateOrderCode();
  }

  await query(
    `INSERT INTO payment_orders (
      id, order_code, user_id, purpose, expected_amount, received_amount,
      status, metadata_json, expires_at, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, 0, 'pending', $6, $7, $8, $9)`,
    [
      id,
      orderCode,
      userId,
      String(purpose || 'topup'),
      amount,
      JSON.stringify(metadata || {}),
      expiresAt,
      now.toISOString(),
      now.toISOString()
    ]
  );

  const row = await queryOne('SELECT * FROM payment_orders WHERE id = $1', [id]);
  return formatOrderRow(row);
}

function formatOrderRow(row) {
  if (!row) return null;
  let metadata = {};
  try {
    metadata = JSON.parse(row.metadata_json || '{}');
  } catch {
    metadata = {};
  }
  return {
    id: row.id,
    orderCode: row.order_code,
    userId: row.user_id,
    purpose: row.purpose,
    expectedAmount: Number(row.expected_amount) || 0,
    receivedAmount: Number(row.received_amount) || 0,
    status: row.status,
    sepayTxId: row.sepay_tx_id || '',
    transferContent: row.transfer_content || '',
    metadata,
    qrUrl: buildVietQrUrl({ amount: row.expected_amount, orderCode: row.order_code }),
    bankInfo: {
      bankId: env.VIETQR_BANK_ID,
      accountNo: env.VIETQR_ACCOUNT_NO,
      accountName: env.VIETQR_ACCOUNT_NAME
    },
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/**
 * Ghi 1 bút toán vào Sổ cái bất biến và cập nhật users.wallet_balance trong cùng Transaction (khóa dòng FOR UPDATE)
 */
async function applyWalletMutationInTx(
  tx,
  {
    userId,
    orderId = null,
    type,
    deltaVnd,
    referenceType = '',
    referenceId = '',
    note = '',
    actorId = 'system',
    allowNegative = false
  }
) {
  const user = await tx.queryOne('SELECT id, wallet_balance FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!user) {
    const err = new Error('Không tìm thấy tài khoản người dùng.');
    err.statusCode = 404;
    throw err;
  }

  const before = Number(user.wallet_balance) || 0;
  const delta = Math.round(Number(deltaVnd) || 0);
  const after = before + delta;

  if (!allowNegative && after < 0) {
    const err = new Error('Số dư ví không đủ để thực hiện giao dịch này.');
    err.statusCode = 402;
    err.code = 'INSUFFICIENT_BALANCE';
    err.requiredAmount = Math.abs(delta);
    err.currentBalance = before;
    err.shortfall = Math.abs(delta) - before;
    throw err;
  }

  await tx.query('UPDATE users SET wallet_balance = $1 WHERE id = $2', [after, userId]);

  const ledgerId = newId('led');
  const now = new Date().toISOString();
  await tx.query(
    `INSERT INTO wallet_ledger (
      id, user_id, order_id, type, amount_vnd, balance_before, balance_after,
      reference_type, reference_id, note, actor_id, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      ledgerId,
      userId,
      orderId,
      type,
      delta,
      before,
      after,
      referenceType,
      referenceId,
      note,
      actorId,
      now
    ]
  );

  return { ledgerId, balanceBefore: before, balanceAfter: after, amountVnd: delta };
}

async function chargeWalletAtomic(
  userId,
  amountVnd,
  { referenceType = 'primary_exam', referenceId = '', note = '' } = {}
) {
  const cost = Math.round(Number(amountVnd) || 0);
  if (cost <= 0) return { charged: 0, balanceAfter: await getUserWalletBalance(userId) };
  return runAtomic((tx) =>
    applyWalletMutationInTx(tx, {
      userId,
      type: 'exam_charge',
      deltaVnd: -cost,
      referenceType,
      referenceId,
      note: note || `Khấu trừ phí tạo bộ đề (${cost.toLocaleString('vi-VN')}đ)`,
      actorId: userId,
      allowNegative: false
    })
  );
}

async function refundWalletAtomic(
  userId,
  amountVnd,
  { referenceType = 'primary_exam', referenceId = '', note = '' } = {}
) {
  const refund = Math.round(Number(amountVnd) || 0);
  if (refund <= 0) return { refunded: 0, balanceAfter: await getUserWalletBalance(userId) };
  return runAtomic((tx) =>
    applyWalletMutationInTx(tx, {
      userId,
      type: 'ai_refund',
      deltaVnd: refund,
      referenceType,
      referenceId,
      note: note || `Hoàn tiền tự động do sự cố AI (${refund.toLocaleString('vi-VN')}đ)`,
      actorId: 'system',
      allowNegative: true
    })
  );
}

function verifySepayWebhookAuth(req) {
  const secret = String(env.SEPAY_WEBHOOK_SECRET || '').trim();
  if (!secret) return false;
  const authHeader = String(req.get('authorization') || '').trim();
  let token = '';
  if (/^apikey\s+/i.test(authHeader)) {
    token = authHeader.replace(/^apikey\s+/i, '').trim();
  } else if (/^bearer\s+/i.test(authHeader)) {
    token = authHeader.replace(/^bearer\s+/i, '').trim();
  } else if (req.get('x-sepay-apikey')) {
    token = String(req.get('x-sepay-apikey')).trim();
  }
  if (!token || token.length !== secret.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(secret));
}

/**
 * Xử lý Webhook SePay (Idempotent 100%, hỗ trợ đủ tiền / thiếu tiền / thừa tiền / lạc mã)
 */
async function processSepayWebhook(payload) {
  const transferType = String(payload?.transferType || 'in').toLowerCase();
  if (transferType !== 'in') {
    return { ignored: true, reason: 'not_incoming_transfer' };
  }

  const amount = Math.round(Number(payload?.transferAmount || payload?.amount || 0));
  if (amount <= 0) {
    return { ignored: true, reason: 'invalid_amount' };
  }

  const txId = String(
    payload?.id || payload?.referenceCode || `sepay_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  );
  const content = String(payload?.content || payload?.description || '').trim();
  const gateway = String(payload?.gateway || '').trim();
  const accountNumber = String(payload?.accountNumber || '').trim();
  const now = new Date().toISOString();

  return runAtomic(async (tx) => {
    const dupOrder = await tx.queryOne('SELECT id, status FROM payment_orders WHERE sepay_tx_id = $1', [txId]);
    if (dupOrder) {
      return { duplicate: true, matched: true, orderId: dupOrder.id, status: dupOrder.status };
    }
    const dupUnmatched = await tx.queryOne('SELECT id FROM unmatched_webhooks WHERE sepay_tx_id = $1', [txId]);
    if (dupUnmatched) {
      return { duplicate: true, matched: false, unmatchedId: dupUnmatched.id };
    }

    const orderCode = extractOrderCodeFromContent(content);
    const order = orderCode
      ? await tx.queryOne('SELECT * FROM payment_orders WHERE order_code = $1 FOR UPDATE', [orderCode])
      : null;

    if (!order) {
      const uId = newId('unm');
      await tx.query(
        `INSERT INTO unmatched_webhooks (
          id, sepay_tx_id, gateway, account_number, amount_vnd,
          transfer_content, status, raw_payload_json, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'unassigned', $7, $8)`,
        [uId, txId, gateway, accountNumber, amount, content, JSON.stringify(payload || {}), now]
      );

      return { matched: false, unmatchedId: uId, amount, content };
    }

    const newReceived = (Number(order.received_amount) || 0) + amount;
    const expected = Number(order.expected_amount) || 0;
    let nextStatus = 'paid';
    if (newReceived < expected) nextStatus = 'underpaid';
    else if (newReceived > expected) nextStatus = 'overpaid';

    await tx.query(
      `UPDATE payment_orders
       SET received_amount = $1, status = $2, sepay_tx_id = $3, transfer_content = $4,
           raw_webhook_json = $5, paid_at = $6, updated_at = $7
       WHERE id = $8`,
      [
        newReceived,
        nextStatus,
        txId,
        content,
        JSON.stringify(payload || {}),
        now,
        now,
        order.id
      ]
    );

    const statusDesc =
      nextStatus === 'underpaid'
        ? `Nạp ví SePay (chuyển thiếu so với đơn ${order.order_code}: nhận ${amount.toLocaleString('vi-VN')}đ / ${expected.toLocaleString('vi-VN')}đ)`
        : nextStatus === 'overpaid'
          ? `Nạp ví SePay (chuyển thừa đơn ${order.order_code}: cộng đủ ${amount.toLocaleString('vi-VN')}đ vào ví)`
          : `Nạp ví tự động qua SePay (Đơn ${order.order_code})`;

    const mutation = await applyWalletMutationInTx(tx, {
      userId: order.user_id,
      orderId: order.id,
      type: 'sepay_topup',
      deltaVnd: amount,
      referenceType: 'payment_order',
      referenceId: order.id,
      note: statusDesc,
      actorId: 'sepay_webhook',
      allowNegative: true
    });

    return {
      matched: true,
      orderId: order.id,
      orderCode: order.order_code,
      status: nextStatus,
      amountReceived: amount,
      balanceAfter: mutation.balanceAfter
    };
  });
}

async function logAdminAuditInTx(
  tx,
  { adminId, action, targetType, targetId, reason, beforeObj, afterObj, ipAddress = '' }
) {
  await tx.query(
    `INSERT INTO admin_audit_logs (
      id, admin_id, action, target_type, target_id, reason, before_json, after_json, ip_address, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      newId('aud'),
      adminId,
      action,
      targetType || '',
      targetId || '',
      String(reason || '').trim(),
      JSON.stringify(beforeObj || {}),
      JSON.stringify(afterObj || {}),
      ipAddress,
      new Date().toISOString()
    ]
  );
}

async function recordAdminAudit({
  adminId,
  action,
  targetType = '',
  targetId = '',
  reason = '',
  before = {},
  after = {},
  ipAddress = ''
}) {
  await query(
    `INSERT INTO admin_audit_logs (
      id, admin_id, action, target_type, target_id, reason, before_json, after_json, ip_address, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      newId('aud'),
      adminId,
      action,
      targetType || '',
      String(targetId || ''),
      String(reason || '').trim(),
      JSON.stringify(before || {}),
      JSON.stringify(after || {}),
      String(ipAddress || ''),
      new Date().toISOString()
    ]
  );
}

/**
 * Admin: Cộng / Trừ ví thủ công (bắt buộc có lý do, ghi sổ cái + audit log)
 */
async function adminAdjustWallet({ adminId, userId, deltaVnd, reason, ipAddress = '' }) {
  const delta = Math.round(Number(deltaVnd) || 0);
  if (!delta) {
    const err = new Error('Số tiền điều chỉnh phải khác 0.');
    err.statusCode = 400;
    throw err;
  }
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 3) {
    const err = new Error('Bắt buộc nhập lý do điều chỉnh số dư (tối thiểu 3 ký tự).');
    err.statusCode = 400;
    throw err;
  }

  return runAtomic(async (tx) => {
    const type = delta > 0 ? 'admin_credit' : 'admin_debit';
    const mutation = await applyWalletMutationInTx(tx, {
      userId,
      type,
      deltaVnd: delta,
      referenceType: 'admin_adjustment',
      referenceId: adminId,
      note: `Admin điều chỉnh: ${cleanReason}`,
      actorId: adminId,
      allowNegative: false
    });

    await logAdminAuditInTx(tx, {
      adminId,
      action: 'adjust_wallet',
      targetType: 'user',
      targetId: userId,
      reason: cleanReason,
      beforeObj: { walletBalance: mutation.balanceBefore },
      afterObj: { walletBalance: mutation.balanceAfter, delta },
      ipAddress
    });

    return mutation;
  });
}

/**
 * Admin: Duyệt tay 1 đơn pending/underpaid khi ngân hàng lỗi webhook
 */
async function adminApproveOrder({ adminId, orderId, amountVnd, reason, ipAddress = '' }) {
  const cleanReason = String(reason || '').trim() || 'Admin duyệt tay đối soát ngân hàng';
  return runAtomic(async (tx) => {
    const order = await tx.queryOne('SELECT * FROM payment_orders WHERE id = $1 FOR UPDATE', [orderId]);
    if (!order) {
      const err = new Error('Không tìm thấy đơn thanh toán.');
      err.statusCode = 404;
      throw err;
    }
    if (order.status === 'paid' || order.status === 'manual_approved') {
      const err = new Error('Đơn hàng này đã được duyệt trước đó.');
      err.statusCode = 400;
      throw err;
    }

    const creditAmount = Math.round(
      Number(amountVnd) || Number(order.expected_amount) - Number(order.received_amount)
    );
    if (creditAmount <= 0) {
      const err = new Error('Số tiền cộng bù phải lớn hơn 0.');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const newReceived = (Number(order.received_amount) || 0) + creditAmount;
    await tx.query(
      `UPDATE payment_orders
       SET received_amount = $1, status = 'manual_approved', paid_at = $2, updated_at = $3
       WHERE id = $4`,
      [newReceived, now, now, order.id]
    );

    const mutation = await applyWalletMutationInTx(tx, {
      userId: order.user_id,
      orderId: order.id,
      type: 'admin_credit',
      deltaVnd: creditAmount,
      referenceType: 'payment_order',
      referenceId: order.id,
      note: `Admin duyệt đơn ${order.order_code}: ${cleanReason}`,
      actorId: adminId,
      allowNegative: true
    });

    await logAdminAuditInTx(tx, {
      adminId,
      action: 'approve_order',
      targetType: 'payment_order',
      targetId: order.id,
      reason: cleanReason,
      beforeObj: { status: order.status, receivedAmount: order.received_amount },
      afterObj: { status: 'manual_approved', receivedAmount: newReceived, balanceAfter: mutation.balanceAfter },
      ipAddress
    });

    return { orderId: order.id, creditAmount, balanceAfter: mutation.balanceAfter };
  });
}

/**
 * Admin: Gán giao dịch "lạc mã" (unmatched_webhooks) cho đúng người dùng & cộng ví 1 chạm
 */
async function adminAssignUnmatched({ adminId, unmatchedId, userId, reason, ipAddress = '' }) {
  const cleanReason = String(reason || '').trim() || 'Đối soát giao dịch chuyển khoản sai/thiếu nội dung';
  return runAtomic(async (tx) => {
    const row = await tx.queryOne('SELECT * FROM unmatched_webhooks WHERE id = $1 FOR UPDATE', [unmatchedId]);
    if (!row) {
      const err = new Error('Không tìm thấy giao dịch lạc mã.');
      err.statusCode = 404;
      throw err;
    }
    if (row.status !== 'unassigned') {
      const err = new Error('Giao dịch này đã được xử lý trước đó.');
      err.statusCode = 400;
      throw err;
    }

    const mutation = await applyWalletMutationInTx(tx, {
      userId,
      type: 'sepay_topup',
      deltaVnd: Number(row.amount_vnd),
      referenceType: 'unmatched_webhook',
      referenceId: row.id,
      note: `Cộng ví từ giao dịch lạc mã (${row.sepay_tx_id}): ${cleanReason}`,
      actorId: adminId,
      allowNegative: true
    });

    const now = new Date().toISOString();
    await tx.query(
      `UPDATE unmatched_webhooks
       SET status = 'resolved', assigned_user_id = $1, resolved_by = $2, resolved_note = $3, resolved_at = $4
       WHERE id = $5`,
      [userId, adminId, cleanReason, now, row.id]
    );

    await logAdminAuditInTx(tx, {
      adminId,
      action: 'assign_unmatched',
      targetType: 'unmatched_webhook',
      targetId: row.id,
      reason: cleanReason,
      beforeObj: { status: 'unassigned', amountVnd: row.amount_vnd },
      afterObj: { status: 'resolved', assignedUserId: userId, balanceAfter: mutation.balanceAfter },
      ipAddress
    });

    return { unmatchedId: row.id, userId, amountVnd: row.amount_vnd, balanceAfter: mutation.balanceAfter };
  });
}

async function adminToggleUserLock({ adminId, userId, isLocked, reason, ipAddress = '' }) {
  if (adminId === userId) {
    const err = new Error('Không thể tự khóa tài khoản Admin đang đăng nhập.');
    err.statusCode = 400;
    throw err;
  }
  const cleanReason = String(reason || '').trim() || (isLocked ? 'Khóa tài khoản vi phạm' : 'Mở khóa tài khoản');
  return runAtomic(async (tx) => {
    const user = await tx.queryOne('SELECT id, email, is_locked FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (!user) {
      const err = new Error('Không tìm thấy người dùng.');
      err.statusCode = 404;
      throw err;
    }
    const nextVal = isLocked ? 1 : 0;
    await tx.query('UPDATE users SET is_locked = $1 WHERE id = $2', [nextVal, userId]);

    await logAdminAuditInTx(tx, {
      adminId,
      action: 'toggle_lock',
      targetType: 'user',
      targetId: userId,
      reason: cleanReason,
      beforeObj: { isLocked: Boolean(user.is_locked) },
      afterObj: { isLocked: Boolean(nextVal) },
      ipAddress
    });

    return { userId, isLocked: Boolean(nextVal) };
  });
}

module.exports = {
  runAtomic,
  MAX_FREE_TRIALS,
  IMAGE_BASE_PAGES_INCLUDED,
  IMAGE_BASE_PRICE_VND,
  IMAGE_EXTRA_PAGE_PRICE_VND,
  IMAGE_MAX_PAGES,
  SECONDARY_REROLL_PRICE_VND,
  HIGHSCHOOL_REROLL_PRICE_VND,
  PRIMARY_VIET_SECTION_REROLL_PRICE_VND,
  PRIMARY_VIET_ALL_REROLL_PRICE_VND,
  PRIMARY_MATH_FREE_REROLLS_PER_EXAM,
  PRIMARY_MATH_REROLL_PRICE_VND,
  calculateImagePagesCost,
  calculateExamPackCost,
  getUserFreeTrialInfo,
  consumeFreeTrialAtomic,
  restoreFreeTrialAtomic,
  calculatePrimaryRerollCost,
  calculateSecondaryRerollCost,
  calculateHighSchoolRerollCost,
  calculateExportVariantsCost,
  buildVietQrUrl,
  extractOrderCodeFromContent,
  getUserWalletBalance,
  createPaymentOrder,
  formatOrderRow,
  chargeWalletAtomic,
  refundWalletAtomic,
  verifySepayWebhookAuth,
  processSepayWebhook,
  recordAdminAudit,
  adminAdjustWallet,
  adminApproveOrder,
  adminAssignUnmatched,
  adminToggleUserLock
};
