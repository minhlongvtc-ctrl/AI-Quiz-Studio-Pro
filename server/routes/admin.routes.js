const express = require('express');
const env = require('../config/env');
const { queryOne, queryAll } = require('../db/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const billing = require('../services/billingService');
const tokenTelemetry = require('../services/tokenTelemetryService');
const { sanitizeCsvCell } = require('../services/popupSanitizer');

const router = express.Router();

// Toàn bộ route Admin bắt buộc đăng nhập + có role = 'admin'
router.use(requireAuth, requireAdmin);

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
}

/**
 * GET /api/admin/overview — Dashboard KPI dòng tiền & cảnh báo tra soát
 */
router.get('/overview', async (req, res) => {
  try {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const startOf7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const [
      rRevToday,
      rRev7d,
      rRevMonth,
      rRevTotal,
      rTotalSpent,
      rTotalRefunded,
      rTotalWalletLiability,
      rTotalUsers,
      rLockedUsers,
      rPendingOrders,
      rUnderpaidOrders,
      rUnmatchedCount,
      rTotalPrimarySets,
      rTotalSecondarySets,
      rTotalHighSchoolSets,
      rTotalQuizSets,
      tokenKpi
    ] = await Promise.all([
      queryOne("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup' AND created_at >= $1", [startOfDay]),
      queryOne("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup' AND created_at >= $1", [startOf7d]),
      queryOne("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup' AND created_at >= $1", [startOfMonth]),
      queryOne("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'sepay_topup'"),
      queryOne("SELECT COALESCE(SUM(ABS(amount_vnd)), 0) AS s FROM wallet_ledger WHERE type = 'exam_charge'"),
      queryOne("SELECT COALESCE(SUM(amount_vnd), 0) AS s FROM wallet_ledger WHERE type = 'ai_refund'"),
      queryOne('SELECT COALESCE(SUM(wallet_balance), 0) AS s FROM users'),
      queryOne('SELECT COUNT(*) AS c FROM users'),
      queryOne('SELECT COUNT(*) AS c FROM users WHERE is_locked = 1'),
      queryOne("SELECT COUNT(*) AS c FROM payment_orders WHERE status = 'pending'"),
      queryOne("SELECT COUNT(*) AS c FROM payment_orders WHERE status = 'underpaid'"),
      queryOne("SELECT COUNT(*) AS c FROM unmatched_webhooks WHERE status = 'unassigned'"),
      queryOne('SELECT COUNT(*) AS c FROM primary_exam_sets'),
      queryOne('SELECT COUNT(*) AS c FROM secondary_exam_sets'),
      queryOne('SELECT COUNT(*) AS c FROM highschool_exam_sets'),
      queryOne('SELECT COUNT(*) AS c FROM quiz_sets'),
      tokenTelemetry.getOverviewTokenKpis()
    ]);

    return res.json({
      ok: true,
      isDev: env.NODE_ENV !== 'production',
      kpi: {
        revToday: Number(rRevToday?.s) || 0,
        rev7d: Number(rRev7d?.s) || 0,
        revMonth: Number(rRevMonth?.s) || 0,
        revTotal: Number(rRevTotal?.s) || 0,
        totalSpent: Number(rTotalSpent?.s) || 0,
        totalRefunded: Number(rTotalRefunded?.s) || 0,
        totalWalletLiability: Number(rTotalWalletLiability?.s) || 0,
        totalUsers: Number(rTotalUsers?.c) || 0,
        lockedUsers: Number(rLockedUsers?.c) || 0,
        pendingOrders: Number(rPendingOrders?.c) || 0,
        underpaidOrders: Number(rUnderpaidOrders?.c) || 0,
        unmatchedCount: Number(rUnmatchedCount?.c) || 0,
        totalPrimarySets: Number(rTotalPrimarySets?.c) || 0,
        totalSecondarySets: Number(rTotalSecondarySets?.c) || 0,
        totalHighSchoolSets: Number(rTotalHighSchoolSets?.c) || 0,
        totalQuizSets: Number(rTotalQuizSets?.c) || 0,
        ...tokenKpi
      }
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Không thể tải dữ liệu tổng quan quản trị.' });
  }
});

/**
 * GET /api/admin/users — Danh sách toàn bộ người dùng + số dư ví & thống kê
 */
router.get('/users', async (req, res) => {
  try {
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
      rows = await queryAll(
        `${userSelectSql}
         WHERE LOWER(u.email) LIKE $1 OR LOWER(u.full_name) LIKE $2 OR LOWER(u.id) LIKE $3
         ORDER BY u.created_at DESC
         LIMIT $4`,
        [like, like, like, limit]
      );
    } else {
      rows = await queryAll(
        `${userSelectSql}
         ORDER BY u.created_at DESC
         LIMIT $1`,
        [limit]
      );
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
  } catch (err) {
    console.error('Admin users error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách người dùng.' });
  }
});

/**
 * GET /api/admin/users/:id — Chi tiết 1 người dùng (User Drawer: lịch sử ví + đơn hàng)
 */
router.get('/users/:id', async (req, res) => {
  try {
    const u = await queryOne(
      'SELECT id, email, full_name, role, wallet_balance, is_locked, created_at FROM users WHERE id = $1',
      [req.params.id]
    );
    if (!u) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

    const [ledger, rawOrders] = await Promise.all([
      queryAll('SELECT * FROM wallet_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 60', [u.id]),
      queryAll('SELECT * FROM payment_orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30', [u.id])
    ]);
    const orders = rawOrders.map(billing.formatOrderRow);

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
  } catch (err) {
    console.error('Admin user detail error:', err);
    return res.status(500).json({ error: 'Không thể tải chi tiết người dùng.' });
  }
});

/**
 * POST /api/admin/users/:id/adjust-wallet — Cộng / Trừ ví thủ công (bắt buộc nhập lý do)
 */
router.post('/users/:id/adjust-wallet', async (req, res) => {
  try {
    const result = await billing.adminAdjustWallet({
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
router.post('/users/:id/lock', async (req, res) => {
  try {
    const result = await billing.adminToggleUserLock({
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
router.get('/orders', async (req, res) => {
  try {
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
      params.push(status);
      sql += ` AND o.status = $${params.length}`;
    }
    if (q) {
      const like = `%${q}%`;
      params.push(like);
      const p1 = params.length;
      params.push(like);
      const p2 = params.length;
      params.push(like);
      const p3 = params.length;
      sql += ` AND (LOWER(o.order_code) LIKE $${p1} OR LOWER(u.email) LIKE $${p2} OR LOWER(COALESCE(o.sepay_tx_id, '')) LIKE $${p3})`;
    }
    sql += ' ORDER BY o.created_at DESC LIMIT 120';

    const rows = await queryAll(sql, params);
    return res.json({
      ok: true,
      orders: rows.map((r) => ({
        ...billing.formatOrderRow(r),
        userEmail: r.user_email || '',
        userName: r.user_name || '',
        rawWebhookJson: r.raw_webhook_json || ''
      }))
    });
  } catch (err) {
    console.error('Admin orders error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách đơn thanh toán.' });
  }
});

/**
 * POST /api/admin/orders/:id/approve — Duyệt tay đơn pending / underpaid
 */
router.post('/orders/:id/approve', async (req, res) => {
  try {
    const result = await billing.adminApproveOrder({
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
router.get('/unmatched', async (req, res) => {
  try {
    const rows = await queryAll(
      `SELECT m.*, u.email AS assigned_email, u.full_name AS assigned_name
       FROM unmatched_webhooks m
       LEFT JOIN users u ON u.id = m.assigned_user_id
       ORDER BY CASE WHEN m.status = 'unassigned' THEN 0 ELSE 1 END, m.created_at DESC
       LIMIT 100`
    );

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
  } catch (err) {
    console.error('Admin unmatched error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách giao dịch lạc mã.' });
  }
});

/**
 * POST /api/admin/unmatched/:id/assign — Gán giao dịch lạc mã cho đúng user & cộng ví 1 chạm
 */
router.post('/unmatched/:id/assign', async (req, res) => {
  try {
    const userId = String(req.body?.userId || '').trim();
    if (!userId) return res.status(400).json({ error: 'Vui lòng chọn tài khoản người dùng cần gán.' });
    const result = await billing.adminAssignUnmatched({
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
router.get('/ledger', async (req, res) => {
  try {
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
      params.push(type);
      sql += ` AND l.type = $${params.length}`;
    }
    if (q) {
      const like = `%${q}%`;
      params.push(like);
      const p1 = params.length;
      params.push(like);
      const p2 = params.length;
      params.push(like);
      const p3 = params.length;
      sql += ` AND (LOWER(COALESCE(u.email, '')) LIKE $${p1} OR LOWER(COALESCE(l.note, '')) LIKE $${p2} OR LOWER(COALESCE(l.reference_id, '')) LIKE $${p3})`;
    }
    sql += ' ORDER BY l.created_at DESC LIMIT 300';

    const rows = await queryAll(sql, params);

    if (req.query?.format === 'csv') {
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
            .map(sanitizeCsvCell)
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
  } catch (err) {
    console.error('Admin ledger error:', err);
    return res.status(500).json({ error: 'Không thể tải sổ cái giao dịch.' });
  }
});

/**
 * GET /api/admin/audit-logs — Nhật ký kiểm toán mọi thao tác Admin
 */
router.get('/audit-logs', async (req, res) => {
  try {
    const rows = await queryAll(
      `SELECT a.*, u.email AS admin_email, u.full_name AS admin_name
       FROM admin_audit_logs a
       LEFT JOIN users u ON u.id = a.admin_id
       ORDER BY a.created_at DESC
       LIMIT 100`
    );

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
  } catch (err) {
    console.error('Admin audit logs error:', err);
    return res.status(500).json({ error: 'Không thể tải nhật ký kiểm toán.' });
  }
});

/**
 * POST /api/admin/dev-simulate-sepay — Giả lập Webhook SePay ở môi trường Dev để test đủ 4 kịch bản
 */
router.post('/dev-simulate-sepay', async (req, res) => {
  if (env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Chế độ giả lập chỉ hoạt động ở môi trường phát triển.' });
  }
  try {
    const amount = Math.round(Number(req.body?.amount) || 20000);
    const content = String(req.body?.content || 'CHUYEN KHOAN KHONG CO MA DON').trim();
    const result = await billing.processSepayWebhook({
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
router.get('/token-analytics', async (req, res) => {
  try {
    const granularity = String(req.query?.granularity || 'day').trim().toLowerCase();
    const costMode = String(req.query?.costMode || 'projected').trim().toLowerCase();
    const agent = String(req.query?.agent || '').trim();
    const model = String(req.query?.model || '').trim();
    const analytics = await tokenTelemetry.getTokenAnalytics({ granularity, costMode, agent, model });
    return res.json({ ok: true, ...analytics });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể tải thống kê AI Token.' });
  }
});

/**
 * GET /api/admin/token-analytics/export.csv — Xuất báo cáo CSV lịch sử sử dụng AI Token
 */
router.get('/token-analytics/export.csv', async (req, res) => {
  try {
    const granularity = String(req.query?.granularity || 'day').trim().toLowerCase();
    const agent = String(req.query?.agent || '').trim();
    const model = String(req.query?.model || '').trim();
    const userId = String(req.query?.userId || '').trim();
    const csv = await tokenTelemetry.exportTokenUsageCsv({ granularity, agent, model, userId });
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
router.get('/users/:id/token-history', async (req, res) => {
  try {
    const u = await queryOne('SELECT id, email, full_name FROM users WHERE id = $1', [req.params.id]);
    if (!u) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
    const page = Number(req.query?.page) || 1;
    const limit = Number(req.query?.limit) || 30;
    const agent = String(req.query?.agent || '').trim();
    const data = await tokenTelemetry.getUserTokenHistory(u.id, { page, limit, agent });
    return res.json({ ok: true, user: { id: u.id, email: u.email, fullName: u.full_name }, ...data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể tải lịch sử token người dùng.' });
  }
});

/**
 * GET /api/admin/token-pricing — Lấy bảng đơn giá Model AI & tỷ giá USD/VNĐ
 */
router.get('/token-pricing', async (req, res) => {
  try {
    const [exchangeRateVnd, models] = await Promise.all([
      tokenTelemetry.getExchangeRateVnd(),
      tokenTelemetry.getAllPricing()
    ]);
    return res.json({
      ok: true,
      exchangeRateVnd,
      models
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể tải bảng giá Model.' });
  }
});

/**
 * PUT /api/admin/token-pricing — Cập nhật đơn giá Model AI hoặc tỷ giá USD/VNĐ (ghi audit log)
 */
router.put('/token-pricing', async (req, res) => {
  try {
    const { exchangeRateVnd, model } = req.body || {};
    const [beforePricing, beforeRate] = await Promise.all([
      tokenTelemetry.getAllPricing(),
      tokenTelemetry.getExchangeRateVnd()
    ]);

    let nextRate = beforeRate;
    let nextPricing = beforePricing;

    if (exchangeRateVnd !== undefined && exchangeRateVnd !== null) {
      nextRate = await tokenTelemetry.updateExchangeRateVnd(exchangeRateVnd);
    }
    if (model && model.modelKey) {
      nextPricing = await tokenTelemetry.upsertModelPricing(model);
    }

    await billing.recordAdminAudit({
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

/**
 * GET /api/admin/webhook-logs — Nhật ký mọi request gọi vào /api/billing/sepay-webhook (200/401/500)
 */
router.get('/webhook-logs', async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query?.limit) || 80));
    const rows = await queryAll(
      `SELECT id, http_status, auth_ok, auth_scheme, matched, outcome, error_message,
              sepay_tx_id, order_code, amount_vnd, gateway, account_number, transfer_content,
              ip_address, created_at
       FROM sepay_webhook_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit]
    );
    return res.json({
      ok: true,
      logs: rows.map((r) => ({
        id: r.id,
        httpStatus: Number(r.http_status) || 200,
        authOk: Boolean(r.auth_ok),
        authScheme: r.auth_scheme || '',
        matched: Boolean(r.matched),
        outcome: r.outcome || '',
        errorMessage: r.error_message || '',
        sepayTxId: r.sepay_tx_id || '',
        orderCode: r.order_code || '',
        amountVnd: Number(r.amount_vnd) || 0,
        gateway: r.gateway || '',
        accountNumber: r.account_number || '',
        transferContent: r.transfer_content || '',
        ipAddress: r.ip_address || '',
        createdAt: r.created_at
      }))
    });
  } catch (err) {
    console.error('Admin webhook-logs error:', err);
    return res.status(500).json({ error: 'Không thể tải nhật ký Webhook SePay.' });
  }
});

/**
 * GET /api/admin/wallet-holds — Danh sách lệnh tạm giữ, chốt & hoàn tự động (phân tách free_trial vs wallet)
 */
router.get('/wallet-holds', async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query?.limit) || 100));
    const rows = await queryAll(
      `SELECT h.*, u.email AS user_email, u.full_name AS user_name
       FROM wallet_holds h
       LEFT JOIN users u ON u.id = h.user_id
       ORDER BY h.created_at DESC
       LIMIT $1`,
      [limit]
    );
    return res.json({
      ok: true,
      holds: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userEmail: r.user_email || '',
        userName: r.user_name || '',
        holdKind: r.hold_kind,
        heldAmountVnd: Number(r.held_amount_vnd) || 0,
        settledAmountVnd: Number(r.settled_amount_vnd) || 0,
        refundedAmountVnd: Number(r.refunded_amount_vnd) || 0,
        status: r.status,
        referenceType: r.reference_type || '',
        referenceId: r.reference_id || '',
        note: r.note || '',
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        resolvedAt: r.resolved_at || null
      }))
    });
  } catch (err) {
    console.error('Admin wallet-holds error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách lệnh tạm giữ & hoàn tự động.' });
  }
});

/**
 * POST /api/admin/wallet-holds/recover — Quét ngay các lệnh tạm giữ quá hạn và tự động hoàn tiền/lượt
 */
router.post('/wallet-holds/recover', async (req, res) => {
  try {
    const recovered = await billing.recoverExpiredWalletHolds();
    return res.json({ ok: true, ...recovered });
  } catch (err) {
    console.error('Admin recover wallet-holds error:', err);
    return res.status(500).json({ error: 'Không thể quét hoàn các lệnh tạm giữ.' });
  }
});

module.exports = router;
