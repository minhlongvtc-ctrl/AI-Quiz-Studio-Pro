const crypto = require('crypto');
const env = require('../config/env');
const { db, newId } = require('../db/database');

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
 * Chạy transaction SQLite nguyên tử (BEGIN IMMEDIATE) chống Race Condition tuyệt đối
 */
function runAtomic(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

/**
 * Tính phí tạo bộ đề:
 * - Gói 1 đề: miễn phí trong 3 lượt dùng thử đầu tiên của tài khoản (free_trials_used < 3);
 *   hết 3 lượt dùng thử: 5.000đ / đề.
 * - Từ 2 đến 10 đề: 5.000đ / đề, tối đa 50.000đ cho trọn gói 10 đề.
 */
/**
 * Tính phí xử lý ảnh (Số hóa đề thi từ ảnh / OCR tài liệu ảnh -> Markdown):
 * - 1–5 trang đầu: 5.000đ (miễn phí nếu còn lượt trong 3 lượt dùng thử đầu tiên của tài khoản)
 * - Từ trang thứ 6 trở đi (tối đa 100 trang): 5.000đ + (số trang - 5) × 1.000đ (tối đa 100.000đ cho 100 trang)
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

function getUserFreeTrialInfo(userId) {
  const row = db.prepare('SELECT free_trials_used FROM users WHERE id = ?').get(userId);
  const used = Math.max(0, Number(row?.free_trials_used) || 0);
  const remaining = Math.max(0, MAX_FREE_TRIALS - used);
  return { used, limit: MAX_FREE_TRIALS, remaining };
}

/**
 * Tiêu thụ 1 lượt dùng thử miễn phí một cách nguyên tử (chống race condition khi bấm song song)
 */
function consumeFreeTrialAtomic(userId) {
  return runAtomic(() => {
    const row = db.prepare('SELECT free_trials_used FROM users WHERE id = ?').get(userId);
    const used = Math.max(0, Number(row?.free_trials_used) || 0);
    if (used >= MAX_FREE_TRIALS) {
      return { consumed: false, used, limit: MAX_FREE_TRIALS, remaining: 0 };
    }
    const nextUsed = used + 1;
    db.prepare('UPDATE users SET free_trials_used = ? WHERE id = ?').run(nextUsed, userId);
    return { consumed: true, used: nextUsed, limit: MAX_FREE_TRIALS, remaining: Math.max(0, MAX_FREE_TRIALS - nextUsed) };
  });
}

function restoreFreeTrialAtomic(userId) {
  return runAtomic(() => {
    const row = db.prepare('SELECT free_trials_used FROM users WHERE id = ?').get(userId);
    const used = Math.max(0, Number(row?.free_trials_used) || 0);
    const nextUsed = Math.max(0, used - 1);
    db.prepare('UPDATE users SET free_trials_used = ? WHERE id = ?').run(nextUsed, userId);
    return { used: nextUsed, limit: MAX_FREE_TRIALS, remaining: Math.max(0, MAX_FREE_TRIALS - nextUsed) };
  });
}

/**
 * Tính phí Đổi câu / AI viết lại (chống lạm dụng):
 * - THCS: 1.000đ / câu (trừ ngay từ lượt đầu)
 * - Tiểu học Tiếng Việt: 2.500đ / phần (reading | writing), 5.000đ nếu đổi cả đề (all)
 * - Tiểu học Toán (0 token): miễn phí 3 lượt đầu / đề, từ lượt thứ 4 trở đi 500đ / lượt
 */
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

/**
 * Tính phí xuất / xáo nhiều mã đề (Export / Shuffle ZIP):
 * - Miễn phí tối đa 2 mã đề
 * - Từ 3 đến 30 mã đề: 5.000đ / nhóm 5 mã đề (tối đa 30.000đ cho 30 mã đề)
 */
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

function getUserWalletBalance(userId) {
  const row = db.prepare('SELECT wallet_balance FROM users WHERE id = ?').get(userId);
  return row ? Number(row.wallet_balance) || 0 : 0;
}

/**
 * Tạo đơn thanh toán VietQR mới (5.000đ -> 500.000đ)
 */
function createPaymentOrder(userId, { amountVnd, purpose = 'topup', metadata = {} }) {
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
    const exists = db.prepare('SELECT id FROM payment_orders WHERE order_code = ?').get(orderCode);
    if (!exists) break;
    orderCode = generateOrderCode();
  }

  db.prepare(
    `INSERT INTO payment_orders (
      id, order_code, user_id, purpose, expected_amount, received_amount,
      status, metadata_json, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 'pending', ?, ?, ?, ?)`
  ).run(
    id,
    orderCode,
    userId,
    String(purpose || 'topup'),
    amount,
    JSON.stringify(metadata || {}),
    expiresAt,
    now.toISOString(),
    now.toISOString()
  );

  const row = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(id);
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
 * Ghi 1 bút toán vào Sổ cái bất biến và cập nhật users.wallet_balance trong cùng Transaction
 */
function applyWalletMutationInTx({
  userId,
  orderId = null,
  type,
  deltaVnd,
  referenceType = '',
  referenceId = '',
  note = '',
  actorId = 'system',
  allowNegative = false
}) {
  const user = db.prepare('SELECT id, wallet_balance FROM users WHERE id = ?').get(userId);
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

  db.prepare('UPDATE users SET wallet_balance = ? WHERE id = ?').run(after, userId);

  const ledgerId = newId('led');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO wallet_ledger (
      id, user_id, order_id, type, amount_vnd, balance_before, balance_after,
      reference_type, reference_id, note, actor_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
  );

  return { ledgerId, balanceBefore: before, balanceAfter: after, amountVnd: delta };
}

function chargeWalletAtomic(userId, amountVnd, { referenceType = 'primary_exam', referenceId = '', note = '' } = {}) {
  const cost = Math.round(Number(amountVnd) || 0);
  if (cost <= 0) return { charged: 0, balanceAfter: getUserWalletBalance(userId) };
  return runAtomic(() =>
    applyWalletMutationInTx({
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

function refundWalletAtomic(userId, amountVnd, { referenceType = 'primary_exam', referenceId = '', note = '' } = {}) {
  const refund = Math.round(Number(amountVnd) || 0);
  if (refund <= 0) return { refunded: 0, balanceAfter: getUserWalletBalance(userId) };
  return runAtomic(() =>
    applyWalletMutationInTx({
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
  // SePay chuẩn gửi: "Authorization: Apikey <API_KEY>" (hỗ trợ cả Bearer phòng trường hợp custom proxy)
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
function processSepayWebhook(payload) {
  const transferType = String(payload?.transferType || 'in').toLowerCase();
  if (transferType !== 'in') {
    return { ignored: true, reason: 'not_incoming_transfer' };
  }

  const amount = Math.round(Number(payload?.transferAmount || payload?.amount || 0));
  if (amount <= 0) {
    return { ignored: true, reason: 'invalid_amount' };
  }

  const txId = String(payload?.id || payload?.referenceCode || `sepay_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
  const content = String(payload?.content || payload?.description || '').trim();
  const gateway = String(payload?.gateway || '').trim();
  const accountNumber = String(payload?.accountNumber || '').trim();
  const now = new Date().toISOString();

  return runAtomic(() => {
    // 1. Chống trùng lặp Webhook (Idempotency)
    const dupOrder = db.prepare('SELECT id, status FROM payment_orders WHERE sepay_tx_id = ?').get(txId);
    if (dupOrder) {
      return { duplicate: true, matched: true, orderId: dupOrder.id, status: dupOrder.status };
    }
    const dupUnmatched = db.prepare('SELECT id FROM unmatched_webhooks WHERE sepay_tx_id = ?').get(txId);
    if (dupUnmatched) {
      return { duplicate: true, matched: false, unmatchedId: dupUnmatched.id };
    }

    // 2. Tìm mã đơn hàng AIQUIZxxxxxx trong nội dung chuyển khoản
    const orderCode = extractOrderCodeFromContent(content);
    const order = orderCode
      ? db.prepare('SELECT * FROM payment_orders WHERE order_code = ?').get(orderCode)
      : null;

    if (!order) {
      // Lạc mã / khách quên ghi mã đơn -> lưu vào unmatched_webhooks để Admin gán 1 chạm!
      const uId = newId('unm');
      db.prepare(
        `INSERT INTO unmatched_webhooks (
          id, sepay_tx_id, gateway, account_number, amount_vnd,
          transfer_content, status, raw_payload_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'unassigned', ?, ?)`
      ).run(uId, txId, gateway, accountNumber, amount, content, JSON.stringify(payload || {}), now);

      return { matched: false, unmatchedId: uId, amount, content };
    }

    // 3. Khớp đơn hàng -> Cộng ĐÚNG số tiền thực nhận vào Ví (không bao giờ làm mất tiền khách)
    const newReceived = (Number(order.received_amount) || 0) + amount;
    const expected = Number(order.expected_amount) || 0;
    let nextStatus = 'paid';
    if (newReceived < expected) nextStatus = 'underpaid';
    else if (newReceived > expected) nextStatus = 'overpaid';

    db.prepare(
      `UPDATE payment_orders
       SET received_amount = ?, status = ?, sepay_tx_id = ?, transfer_content = ?,
           raw_webhook_json = ?, paid_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      newReceived,
      nextStatus,
      txId,
      content,
      JSON.stringify(payload || {}),
      now,
      now,
      order.id
    );

    const statusDesc =
      nextStatus === 'underpaid'
        ? `Nạp ví SePay (chuyển thiếu so với đơn ${order.order_code}: nhận ${amount.toLocaleString('vi-VN')}đ / ${expected.toLocaleString('vi-VN')}đ)`
        : nextStatus === 'overpaid'
          ? `Nạp ví SePay (chuyển thừa đơn ${order.order_code}: cộng đủ ${amount.toLocaleString('vi-VN')}đ vào ví)`
          : `Nạp ví tự động qua SePay (Đơn ${order.order_code})`;

    const mutation = applyWalletMutationInTx({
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

function logAdminAuditInTx({ adminId, action, targetType, targetId, reason, beforeObj, afterObj, ipAddress = '' }) {
  db.prepare(
    `INSERT INTO admin_audit_logs (
      id, admin_id, action, target_type, target_id, reason, before_json, after_json, ip_address, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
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
  );
}

/**
 * Admin: Cộng / Trừ ví thủ công (bắt buộc có lý do, ghi sổ cái + audit log)
 */
function adminAdjustWallet({ adminId, userId, deltaVnd, reason, ipAddress = '' }) {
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

  return runAtomic(() => {
    const type = delta > 0 ? 'admin_credit' : 'admin_debit';
    const mutation = applyWalletMutationInTx({
      userId,
      type,
      deltaVnd: delta,
      referenceType: 'admin_adjustment',
      referenceId: adminId,
      note: `Admin điều chỉnh: ${cleanReason}`,
      actorId: adminId,
      allowNegative: false
    });

    logAdminAuditInTx({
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
function adminApproveOrder({ adminId, orderId, amountVnd, reason, ipAddress = '' }) {
  const cleanReason = String(reason || '').trim() || 'Admin duyệt tay đối soát ngân hàng';
  return runAtomic(() => {
    const order = db.prepare('SELECT * FROM payment_orders WHERE id = ?').get(orderId);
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

    const creditAmount = Math.round(Number(amountVnd) || (Number(order.expected_amount) - Number(order.received_amount)));
    if (creditAmount <= 0) {
      const err = new Error('Số tiền cộng bù phải lớn hơn 0.');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    const newReceived = (Number(order.received_amount) || 0) + creditAmount;
    db.prepare(
      `UPDATE payment_orders
       SET received_amount = ?, status = 'manual_approved', paid_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(newReceived, now, now, order.id);

    const mutation = applyWalletMutationInTx({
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

    logAdminAuditInTx({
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
function adminAssignUnmatched({ adminId, unmatchedId, userId, reason, ipAddress = '' }) {
  const cleanReason = String(reason || '').trim() || 'Đối soát giao dịch chuyển khoản sai/thiếu nội dung';
  return runAtomic(() => {
    const row = db.prepare('SELECT * FROM unmatched_webhooks WHERE id = ?').get(unmatchedId);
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

    const mutation = applyWalletMutationInTx({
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
    db.prepare(
      `UPDATE unmatched_webhooks
       SET status = 'resolved', assigned_user_id = ?, resolved_by = ?, resolved_note = ?, resolved_at = ?
       WHERE id = ?`
    ).run(userId, adminId, cleanReason, now, row.id);

    logAdminAuditInTx({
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

function adminToggleUserLock({ adminId, userId, isLocked, reason, ipAddress = '' }) {
  if (adminId === userId) {
    const err = new Error('Không thể tự khóa tài khoản Admin đang đăng nhập.');
    err.statusCode = 400;
    throw err;
  }
  const cleanReason = String(reason || '').trim() || (isLocked ? 'Khóa tài khoản vi phạm' : 'Mở khóa tài khoản');
  return runAtomic(() => {
    const user = db.prepare('SELECT id, email, is_locked FROM users WHERE id = ?').get(userId);
    if (!user) {
      const err = new Error('Không tìm thấy người dùng.');
      err.statusCode = 404;
      throw err;
    }
    const nextVal = isLocked ? 1 : 0;
    db.prepare('UPDATE users SET is_locked = ? WHERE id = ?').run(nextVal, userId);

    logAdminAuditInTx({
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
  adminAdjustWallet,
  adminApproveOrder,
  adminAssignUnmatched,
  adminToggleUserLock
};
