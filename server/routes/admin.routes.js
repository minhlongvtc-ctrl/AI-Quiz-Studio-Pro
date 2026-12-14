const express = require('express');
const env = require('../config/env');
const { db } = require('../db/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const billing = require('../services/billingService');
const tokenTelemetry = require('../services/tokenTelemetryService');

const router = express.Router();

// Toàn bộ route Admin bắt buộc đăng nhập + có role = 'admin'
router.use(requireAuth, requireAdmin);

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
}

/**
 * GET /api/admin/overview — Dashboard KPI dòng tiền & cảnh báo tra soát
 */
router.get('/overview', (req, res) => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const startOf7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const revToday =
    db
      .prepare("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup' AND created_at >= ?")
      .get(startOfDay)?.s || 0;
  const rev7d =
    db
      .prepare("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup' AND created_at >= ?")
      .get(startOf7d)?.s || 0;
  const revMonth =
    db
      .prepare("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup' AND created_at >= ?")
      .get(startOfMonth)?.s || 0;
  const revTotal =
    db
      .prepare("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup'")
      .get()?.s || 0;

  const totalSpent =
    db
      .prepare("SELECT COALESCE(SUM(ABS(amount_vnd)), 0) AS s FROM wallet_ledger WHERE type = 'exam_charge'")
      .get()?.s || 0;
  const totalRefunded =
    db
      .prepare("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'ai_refund'")
      .get()?.s || 0;
  const totalWalletLiability =
    db.prepare('SELECT COALESCE(SUM(wallet_balance), 0) AS s FROM users').get()?.s || 0;

  const totalUsers = db.prepare('SELECT COUNT(*) AS c FROM users').get()?.c || 0;
  const lockedUsers = db.prepare('SELECT COUNT(*) AS c FROM users WHERE is_locked = 1').get()?.c || 0;
  const pendingOrders = db.prepare("SELECT COUNT(*) AS c FROM payment_orders WHERE status = 'pending'").get()?.c || 0;
  const underpaidOrders = db.prepare("SELECT COUNT(*) AS c FROM payment_orders WHERE status = 'underpaid'").get()?.c || 0;
  const unmatchedCount = db.prepare("SELECT COUNT(*) AS c FROM unmatched_webhooks WHERE status = 'unassigned'").get()?.c || 0;
  const totalPrimarySets = db.prepare('SELECT COUNT(*) AS c FROM primary_exam_sets').get()?.c || 0;
  const totalSecondarySets = db.prepare('SELECT COUNT(*) AS c FROM secondary_exam_sets').get()?.c || 0;
  const totalHighSchoolSets = db.prepare('SELECT COUNT(*) AS c FROM highschool_exam_sets').get()?.c || 0;
  const totalQuizSets = db.prepare('SELECT COUNT(*) AS c FROM quiz_sets').get()?.c || 0;
  const tokenKpi = tokenTelemetry.getOverviewTokenKpis();

  return res.json({
    ok: true,
    isDev: env.NODE_ENV !== 'production',
    kpi: {
      revToday,
      rev7d,
      revMonth,
      revTotal,
      totalSpent,
      totalRefunded,
      totalWalletLiability,
      totalUsers,
      lockedUsers,
      pendingOrders,
      underpaidOrders,
      unmatchedCount,
      totalPrimarySets,
      totalSecondarySets,
      totalHighSchoolSets,
      totalQuizSets,
      ...tokenKpi
    }
  });
});

/**
 * GET /api/admin/users — Danh sách toàn bộ người dùng + số dư ví & thống kê
 */
router.get('/users', (req, res) => {
  const q = String(req.query?.q || '').trim().toLowerCase();
  const limit = Math.min(200, Math.max(10, Number(req.query?.limit) || 100));

  let rows;
  const userSelectSql = `SELECT u.id, u.email, u.full_name, u.role, u.wallet_balance, u.is_locked, u.created_at,
          (SELECT COALESCE(SUM(amount_vnd), 0) FROM wallet_ledger l WHERE l.user_id = u.id AND l.type = 'sepay_topup') AS total_topup,
          (SELECT COALESCE(SUM(ABS(amount_vnd)), 0) FROM wallet_ledger l WHERE l.user_id = u.id AND l.type = 'exam_charge') AS total_spent,
          (SELECT COUNT(*) FROM primary_exam_sets p WHERE p.user_id = u.id) AS primary_count,
          (SELECT COUNT(*) FROM secondary_exam_sets sc WHERE sc.user_id = u.id) AS secondary_count,
          (SELECT COUNT(*) FROM highschool_exam_sets hs WHERE hs.user_id = u.id) AS highschool_count,
          (SELECT COUNT(*) FROM quiz_sets qz WHERE qz.user_id = u.id) AS quiz_count,
          (SELECT COALESCE(SUM(total_tokens), 0) FROM ai_token_usage t WHERE t.user_id = u.id) AS total_tokens,
          (SELECT COUNT(*) FROM ai_token_usage t WHERE t.user_id = u.id) AS ai_calls_count,
          (SELECT MAX(created_at) FROM ai_token_usage t WHERE t.user_id = u.id) AS last_ai_at
         FROM users u`;
  if (q) {
    const like = `%${q}%`;
    rows = db
      .prepare(
        `${userSelectSql}
         WHERE lower(u.email) LIKE ? OR lower(u.full_name) LIKE ? OR lower(u.id) LIKE ?
         ORDER BY u.created_at DESC
         LIMIT ?`
      )
      .all(like, like, like, limit);
  } else {
    rows = db
      .prepare(
        `${userSelectSql}
         ORDER BY u.created_at DESC
         LIMIT ?`
      )
      .all(limit);
  }

  return res.json({
    ok: true,
    users: rows.map((r) => ({
      id: r.id,
      email: r.email,
      fullName: r.full_name,
      role: r.role || 'user',
      walletBalance: Number(r.wallet_balance) || 0,
      isLocked: Boolean(r.is_locked),
      totalTopup: Number(r.total_topup) || 0,
      totalSpent: Number(r.total_spent) || 0,
      primaryCount: Number(r.primary_count) || 0,
      secondaryCount: Number(r.secondary_count) || 0,
      highschoolCount: Number(r.highschool_count) || 0,
      quizCount: Number(r.quiz_count) || 0,
      totalTokens: Number(r.total_tokens) || 0,
      aiCallsCount: Number(r.ai_calls_count) || 0,
      lastAiAt: r.last_ai_at || null,
      createdAt: r.created_at
    }))
  });
});

/**
 * GET /api/admin/users/:id — Chi tiết 1 người dùng (User Drawer: lịch sử ví + đơn hàng)
 */
router.get('/users/:id', (req, res) => {
  const u = db
    .prepare('SELECT id, email, full_name, role, wallet_balance, is_locked, created_at FROM users WHERE id = ?')
    .get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

  const ledger = db
    .prepare(
      `SELECT * FROM wallet_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 60`
    )
    .all(u.id);
  const orders = db
    .prepare(
      `SELECT * FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`
    )
    .all(u.id)
    .map(billing.formatOrderRow);

  return res.json({
    ok: true,
    user: {
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      role: u.role || 'user',
      walletBalance: Number(u.wallet_balance) || 0,
      isLocked: Boolean(u.is_locked),
      createdAt: u.created_at
    },
    ledger,
    orders
  });
});

/**
 * POST /api/admin/users/:id/adjust-wallet — Cộng / Trừ ví thủ công (bắt buộc nhập lý do)
 */
router.post('/users/:id/adjust-wallet', (req, res) => {
  try {
    const result = billing.adminAdjustWallet({
      adminId: req.user.id,
      userId: req.params.id,
      deltaVnd: Number(req.body?.deltaVnd),
      reason: req.body?.reason,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

/**
 * POST /api/admin/users/:id/lock — Khóa / Mở khóa tài khoản
 */
router.post('/users/:id/lock', (req, res) => {
  try {
    const result = billing.adminToggleUserLock({
      adminId: req.user.id,
      userId: req.params.id,
      isLocked: Boolean(req.body?.isLocked),
      reason: req.body?.reason,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

/**
 * GET /api/admin/orders — Quản lý đơn thanh toán SePay
 */
router.get('/orders', (req, res) => {
  const status = String(req.query?.status || '').trim();
  const q = String(req.query?.q || '').trim().toLowerCase();

  let sql = `
    SELECT o.*, u.email AS user_email, u.full_name AS user_name
    FROM payment_orders o
    LEFT JOIN users u ON u.id = o.user_id
    WHERE 1=1
  `;
  const params = [];
  if (status && status !== 'all') {
    sql += ' AND o.status = ?';
    params.push(status);
  }
  if (q) {
    const like = `%${q}%`;
    sql += ' AND (lower(o.order_code) LIKE ? OR lower(u.email) LIKE ? OR lower(o.sepay_tx_id) LIKE ?)';
    params.push(like, like, like);
  }
  sql += ' ORDER BY o.created_at DESC LIMIT 120';

  const rows = db.prepare(sql).all(...params);
  return res.json({
    ok: true,
    orders: rows.map((r) => ({
      ...billing.formatOrderRow(r),
      userEmail: r.user_email || '',
      userName: r.user_name || '',
      rawWebhookJson: r.raw_webhook_json || ''
    }))
  });
});

/**
 * POST /api/admin/orders/:id/approve — Duyệt tay đơn pending / underpaid
 */
router.post('/orders/:id/approve', (req, res) => {
  try {
    const result = billing.adminApproveOrder({
      adminId: req.user.id,
      orderId: req.params.id,
      amountVnd: req.body?.amountVnd,
      reason: req.body?.reason,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

/**
 * GET /api/admin/unmatched — Danh sách giao dịch chuyển khoản sai / thiếu mã đơn (lạc mã)
 */
router.get('/unmatched', (req, res) => {
  const rows = db
    .prepare(
      `SELECT m.*, u.email AS assigned_email, u.full_name AS assigned_name
       FROM unmatched_webhooks m
       LEFT JOIN users u ON u.id = m.assigned_user_id
       ORDER BY CASE WHEN m.status = 'unassigned' THEN 0 ELSE 1 END, m.created_at DESC
       LIMIT 100`
    )
    .all();

  return res.json({
    ok: true,
    unmatched: rows.map((r) => ({
      id: r.id,
      sepayTxId: r.sepay_tx_id,
      gateway: r.gateway,
      accountNumber: r.account_number,
      amountVnd: Number(r.amount_vnd) || 0,
      transferContent: r.transfer_content,
      status: r.status,
      assignedUserId: r.assigned_user_id,
      assignedEmail: r.assigned_email || '',
      assignedName: r.assigned_name || '',
      resolvedNote: r.resolved_note || '',
      createdAt: r.created_at,
      resolvedAt: r.resolved_at
    }))
  });
});

/**
 * POST /api/admin/unmatched/:id/assign — Gán giao dịch lạc mã cho đúng user & cộng ví 1 chạm
 */
router.post('/unmatched/:id/assign', (req, res) => {
  try {
    const userId = String(req.body?.userId || '').trim();
    if (!userId) return res.status(400).json({ error: 'Vui lòng chọn tài khoản người dùng cần gán.' });
    const result = billing.adminAssignUnmatched({
      adminId: req.user.id,
      unmatchedId: req.params.id,
      userId,
      reason: req.body?.reason,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

/**
 * GET /api/admin/ledger — Sổ cái dòng tiền toàn hệ thống (hỗ trợ ?format=csv xuất kế toán)
 */
router.get('/ledger', (req, res) => {
  const type = String(req.query?.type || '').trim();
  const q = String(req.query?.q || '').trim().toLowerCase();

  let sql = `
    SELECT l.*, u.email AS user_email, u.full_name AS user_name
    FROM wallet_ledger l
    LEFT JOIN users u ON u.id = l.user_id
    WHERE 1=1
  `;
  const params = [];
  if (type && type !== 'all') {
    sql += ' AND l.type = ?';
    params.push(type);
  }
  if (q) {
    const like = `%${q}%`;
    sql += ' AND (lower(u.email) LIKE ? OR lower(l.note) LIKE ? OR lower(l.reference_id) LIKE ?)';
    params.push(like, like, like);
  }
  sql += ' ORDER BY l.created_at DESC LIMIT 300';

  const rows = db.prepare(sql).all(...params);

  if (req.query?.format === 'csv') {
    const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Thoi_Gian', 'Email', 'Ho_Ten', 'Loai_GD', 'So_Tien_VND', 'So_Du_Truoc', 'So_Du_Sau', 'Dien_Giai'];
    const lines = [
      '\uFEFF' + header.join(','),
      ...rows.map((r) =>
        [
          r.created_at,
          r.user_email,
          r.user_name,
          r.type,
          r.amount_vnd,
          r.balance_before,
          r.balance_after,
          r.note
        ]
          .map(escCsv)
          .join(',')
      )
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="So_Cai_Giao_Dich_AIQuiz.csv"');
    return res.send(lines.join('\n'));
  }

  return res.json({
    ok: true,
    ledger: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userEmail: r.user_email || '',
      userName: r.user_name || '',
      orderId: r.order_id,
      type: r.type,
      amountVnd: Number(r.amount_vnd) || 0,
      balanceBefore: Number(r.balance_before) || 0,
      balanceAfter: Number(r.balance_after) || 0,
      referenceType: r.reference_type,
      referenceId: r.reference_id,
      note: r.note,
      actorId: r.actor_id,
      createdAt: r.created_at
    }))
  });
});

/**
 * GET /api/admin/audit-logs — Nhật ký kiểm toán mọi thao tác Admin
 */
router.get('/audit-logs', (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, u.email AS admin_email, u.full_name AS admin_name
       FROM admin_audit_logs a
       LEFT JOIN users u ON u.id = a.admin_id
       ORDER BY a.created_at DESC
       LIMIT 100`
    )
    .all();

  return res.json({
    ok: true,
    logs: rows.map((r) => ({
      id: r.id,
      adminId: r.admin_id,
      adminEmail: r.admin_email || '',
      adminName: r.admin_name || '',
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      reason: r.reason,
      beforeJson: r.before_json,
      afterJson: r.after_json,
      ipAddress: r.ip_address,
      createdAt: r.created_at
    }))
  });
});

/**
 * POST /api/admin/dev-simulate-sepay — Giả lập Webhook SePay ở môi trường Dev để test đủ 4 kịch bản
 */
router.post('/dev-simulate-sepay', (req, res) => {
  if (env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Chế độ giả lập chỉ hoạt động ở môi trường phát triển.' });
  }
  try {
    const amount = Math.round(Number(req.body?.amount) || 20000);
    const content = String(req.body?.content || 'CHUYEN KHOAN KHONG CO MA DON').trim();
    const result = billing.processSepayWebhook({
      id: `sim_${Date.now()}`,
      gateway: 'MBBank (Sim)',
      accountNumber: env.VIETQR_ACCOUNT_NO,
      transferType: 'in',
      transferAmount: amount,
      content
    });
    return res.json({ ok: true, result });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/admin/token-analytics — Thống kê AI Token & Chi phí theo giờ/ngày/tuần/tháng/năm
 */
router.get('/token-analytics', (req, res) => {
  try {
    const granularity = String(req.query?.granularity || 'day').trim().toLowerCase();
    const costMode = String(req.query?.costMode || 'projected').trim().toLowerCase();
    const agent = String(req.query?.agent || '').trim();
    const model = String(req.query?.model || '').trim();
    const analytics = tokenTelemetry.getTokenAnalytics({ granularity, costMode, agent, model });
    return res.json({ ok: true, ...analytics });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể tải thống kê AI Token.' });
  }
});

/**
 * GET /api/admin/token-analytics/export.csv — Xuất báo cáo CSV lịch sử sử dụng AI Token
 */
router.get('/token-analytics/export.csv', (req, res) => {
  try {
    const granularity = String(req.query?.granularity || 'day').trim().toLowerCase();
    const agent = String(req.query?.agent || '').trim();
    const model = String(req.query?.model || '').trim();
    const userId = String(req.query?.userId || '').trim();
    const csv = tokenTelemetry.exportTokenUsageCsv({ granularity, agent, model, userId });
    const filename = `ai-token-usage-${granularity}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể xuất file CSV.' });
  }
});

/**
 * GET /api/admin/users/:id/token-history — Chi tiết tổng token & lịch sử gọi AI của 1 user
 */
router.get('/users/:id/token-history', (req, res) => {
  try {
    const u = db.prepare('SELECT id, email, full_name FROM users WHERE id = ?').get(req.params.id);
    if (!u) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
    const page = Number(req.query?.page) || 1;
    const limit = Number(req.query?.limit) || 30;
    const agent = String(req.query?.agent || '').trim();
    const data = tokenTelemetry.getUserTokenHistory(u.id, { page, limit, agent });
    return res.json({ ok: true, user: { id: u.id, email: u.email, fullName: u.full_name }, ...data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể tải lịch sử token người dùng.' });
  }
});

/**
 * GET /api/admin/token-pricing — Lấy bảng đơn giá Model AI & tỷ giá USD/VNĐ
 */
router.get('/token-pricing', (req, res) => {
  try {
    return res.json({
      ok: true,
      exchangeRateVnd: tokenTelemetry.getExchangeRateVnd(),
      models: tokenTelemetry.getAllPricing()
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể tải bảng giá Model.' });
  }
});

/**
 * PUT /api/admin/token-pricing — Cập nhật đơn giá Model AI hoặc tỷ giá USD/VNĐ (ghi audit log)
 */
router.put('/token-pricing', (req, res) => {
  try {
    const { exchangeRateVnd, model } = req.body || {};
    const beforePricing = tokenTelemetry.getAllPricing();
    const beforeRate = tokenTelemetry.getExchangeRateVnd();

    let nextRate = beforeRate;
    let nextPricing = beforePricing;

    if (exchangeRateVnd !== undefined && exchangeRateVnd !== null) {
      nextRate = tokenTelemetry.updateExchangeRateVnd(exchangeRateVnd);
    }
    if (model && model.modelKey) {
      nextPricing = tokenTelemetry.upsertModelPricing(model);
    }

    billing.recordAdminAudit({
      adminId: req.user.id,
      action: 'update_ai_token_pricing',
      targetType: 'ai_model_pricing',
      targetId: model?.modelKey || 'exchange_rate',
      reason: model?.modelKey
        ? `Cập nhật đơn giá model ${model.modelKey} (${model.isFreeTier ? 'Miễn phí' : 'Trả phí'})`
        : `Cập nhật tỷ giá USD/VNĐ: ${nextRate}`,
      before: { exchangeRateVnd: beforeRate, model: beforePricing.find((p) => p.modelKey === model?.modelKey) || null },
      after: { exchangeRateVnd: nextRate, model: model || null },
      ipAddress: getClientIp(req)
    });

    return res.json({
      ok: true,
      exchangeRateVnd: nextRate,
      models: nextPricing
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Không thể cập nhật bảng giá Model.' });
  }
});

module.exports = router;
