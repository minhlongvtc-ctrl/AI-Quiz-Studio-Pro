const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');
const { getClientIp } = require('../services/adminSecurity');
const eventService = require('../services/eventService');

const router = express.Router();

const publicEventsLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  key: (req) => `pub_events:${getClientIp(req)}`
});

const popupConfigSchema = z
  .object({
    badgeText: z.string().max(80).optional(),
    headline: z.string().max(180).optional(),
    description: z.string().max(360).optional(),
    ctaLabel: z.string().max(60).optional(),
    ctaColor: z.string().max(20).optional(),
    trustItems: z.array(z.string().max(60)).max(4).optional(),
    illustrationPreset: z.enum(['wallet_gift_3d', 'exam_studio_pack', 'live_qr_trophy']).optional(),
    imageUrl: z.string().max(500).optional()
  })
  .optional();

const nullableIsoDatetime = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) {
      throw new Error('INVALID_DATE');
    }
    return d.toISOString();
  });

const upsertEventSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, 'Slug phải có ít nhất 3 ký tự.')
    .max(100)
    .regex(/^[a-zA-Z0-9-]+$/, 'Slug chỉ gồm chữ không dấu, số và dấu gạch ngang.'),
  name: z.string().trim().min(3, 'Tên sự kiện phải có ít nhất 3 ký tự.').max(160),
  description: z.string().trim().max(500).optional().default(''),
  isEnabled: z.boolean().optional().default(false),
  scheduleMode: z.enum(['manual', 'scheduled']).optional().default('manual'),
  startAt: z.string().trim().nullable().optional(),
  endAt: z.string().trim().nullable().optional(),
  priority: z.coerce.number().int().min(-100).max(1000).optional().default(10),
  rewardVnd: z.coerce
    .number()
    .int()
    .min(0, 'Số tiền thưởng không hợp lệ.')
    .max(10_000_000, 'Số tiền thưởng mỗi tài khoản tối đa 10.000.000đ.'),
  ledgerNote: z
    .string()
    .trim()
    .min(2, 'Nội dung ghi sổ ví không được để trống.')
    .max(180)
    .optional()
    .default('Tặng chương trình testing app'),
  maxClaims: z
    .union([z.coerce.number().int().min(1).max(1_000_000), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === null || v === undefined ? null : Number(v))),
  maxClaimsPerIp: z.coerce.number().int().min(1).max(100).optional().default(3),
  applyToDirectSignup: z.boolean().optional().default(true),
  showFrequency: z
    .enum(['once_per_session', 'once_per_day', 'until_registered'])
    .optional()
    .default('once_per_day'),
  popupMode: z.enum(['template', 'custom_code']).optional().default('template'),
  popupConfig: popupConfigSchema,
  customHtml: z.string().max(60000).optional().default(''),
  customCss: z.string().max(40000).optional().default('')
});

const toggleEventSchema = z.object({
  isEnabled: z.boolean().optional()
});

function parseScheduleBounds(data) {
  let startAt = null;
  let endAt = null;
  try {
    startAt = nullableIsoDatetime.parse(data.startAt);
    endAt = nullableIsoDatetime.parse(data.endAt);
  } catch {
    const err = new Error('Thời gian bắt đầu hoặc kết thúc không đúng định dạng.');
    err.statusCode = 400;
    throw err;
  }
  if (startAt && endAt && new Date(endAt).getTime() <= new Date(startAt).getTime()) {
    const err = new Error('Thời gian kết thúc sự kiện phải sau thời gian bắt đầu.');
    err.statusCode = 400;
    throw err;
  }
  return { startAt, endAt };
}

// ==================== PUBLIC ENDPOINTS ====================

/**
 * GET /api/events/active — Trả về sự kiện đang hoạt động có priority cao nhất
 */
router.get('/events/active', publicEventsLimiter, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const activeEvent = await eventService.getActivePublicEvent();
    return res.json({
      ok: true,
      requireEmailVerification: Boolean(env.REQUIRE_EMAIL_VERIFICATION),
      activeEvent,
      // Giữ tương thích trực tiếp cho cả các component đọc data.event
      event: activeEvent
    });
  } catch (err) {
    console.error('[GET /api/events/active]', err?.message || err);
    return res.json({
      ok: true,
      requireEmailVerification: Boolean(env.REQUIRE_EMAIL_VERIFICATION),
      activeEvent: null,
      event: null
    });
  }
});

/**
 * GET /api/events/active/stream — Kênh SSE đẩy sự kiện events_updated tức thì khi Admin bật/tắt/sửa
 * hoặc khi sự kiện scheduled chạm mốc start_at / end_at.
 */
router.get('/events/active/stream', async (req, res) => {
  const clientIp = getClientIp(req);
  const sseEntry = eventService.registerSseClient(res, clientIp);
  if (!sseEntry) {
    return res
      .status(429)
      .json({ error: 'Quá nhiều kết nối trực tuyến từ cùng một địa chỉ IP.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const activeEvent = await eventService.getActivePublicEvent();
    res.write(
      `event: events_updated\ndata: ${JSON.stringify({
        ok: true,
        activeEvent,
        requireEmailVerification: Boolean(env.REQUIRE_EMAIL_VERIFICATION)
      })}\n\n`
    );
  } catch {
    res.write(
      `event: events_updated\ndata: ${JSON.stringify({
        ok: true,
        activeEvent: null,
        requireEmailVerification: Boolean(env.REQUIRE_EMAIL_VERIFICATION)
      })}\n\n`
    );
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      eventService.unregisterSseClient(sseEntry);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    eventService.unregisterSseClient(sseEntry);
  });
});

// ==================== ADMIN ENDPOINTS (requireAuth + requireAdmin 2FA) ====================

/**
 * GET /api/admin/events — Liệt kê toàn bộ sự kiện kèm thống kê
 */
router.get('/admin/events', requireAuth, requireAdmin, async (req, res) => {
  try {
    const events = await eventService.listAdminEvents();
    return res.json({ ok: true, events });
  } catch (err) {
    console.error('[GET /api/admin/events]', err?.message || err);
    return res.status(500).json({ error: 'Không thể tải danh sách sự kiện.' });
  }
});

/**
 * POST /api/admin/events — Tạo sự kiện mới (validate Zod, khử độc HTML/CSS, ghi audit log, phát SSE)
 */
router.post('/admin/events', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = upsertEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Thông số sự kiện không hợp lệ.' });
    }

    const { startAt, endAt } = parseScheduleBounds(parsed.data);
    const created = await eventService.createAdminEvent({
      payload: { ...parsed.data, startAt, endAt },
      adminUser: req.user,
      ipAddress: getClientIp(req)
    });

    return res.status(201).json({ ok: true, event: created });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[POST /api/admin/events]', err?.message || err);
    return res.status(500).json({ error: 'Không thể tạo sự kiện mới.' });
  }
});

/**
 * PUT /api/admin/events/:id — Cập nhật sự kiện, tăng version, ghi audit log, phát SSE
 */
router.put('/admin/events/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = upsertEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Thông số sự kiện không hợp lệ.' });
    }

    const { startAt, endAt } = parseScheduleBounds(parsed.data);
    const updated = await eventService.updateAdminEvent({
      eventId: String(req.params.id),
      payload: { ...parsed.data, startAt, endAt },
      adminUser: req.user,
      ipAddress: getClientIp(req)
    });

    return res.json({ ok: true, event: updated });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[PUT /api/admin/events/:id]', err?.message || err);
    return res.status(500).json({ error: 'Không thể cập nhật sự kiện.' });
  }
});

/**
 * PATCH /api/admin/events/:id/toggle — Bật/tắt nhanh sự kiện, ghi audit log, phát SSE
 */
router.patch('/admin/events/:id/toggle', requireAuth, requireAdmin, async (req, res) => {
  try {
    const parsed = toggleEventSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Dữ liệu bật/tắt không hợp lệ.' });
    }

    const updated = await eventService.toggleAdminEvent({
      eventId: String(req.params.id),
      isEnabled: parsed.data.isEnabled,
      adminUser: req.user,
      ipAddress: getClientIp(req)
    });

    return res.json({ ok: true, event: updated });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[PATCH /api/admin/events/:id/toggle]', err?.message || err);
    return res.status(500).json({ error: 'Không thể thay đổi trạng thái sự kiện.' });
  }
});

/**
 * DELETE /api/admin/events/:id — Xóa sự kiện (tự động chuyển sang tắt/lưu trữ nếu đã có dữ liệu nhận thưởng)
 */
router.delete('/admin/events/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const outcome = await eventService.deleteOrArchiveAdminEvent({
      eventId: String(req.params.id),
      adminUser: req.user,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...outcome });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[DELETE /api/admin/events/:id]', err?.message || err);
    return res.status(500).json({ error: 'Không thể xóa sự kiện.' });
  }
});

/**
 * GET /api/admin/events/:id/claims — Danh sách chi tiết người dùng nhận thưởng + xuất ?format=csv an toàn
 */
router.get('/admin/events/:id/claims', requireAuth, requireAdmin, async (req, res) => {
  try {
    const status = String(req.query?.status || 'all').trim();
    const q = String(req.query?.q || '').trim();
    const forCsv = String(req.query?.format || '').toLowerCase() === 'csv';

    if (forCsv) {
      const { event, csv } = await eventService.listEventClaims(String(req.params.id), {
        status,
        q,
        forCsv: true
      });
      const safeSlug = String(event.slug || 'event').replace(/[^a-z0-9-_]/gi, '_');
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Doi_Soat_Su_Kien_${safeSlug}_${dateStr}.csv"`
      );
      return res.send(csv);
    }

    const result = await eventService.listEventClaims(String(req.params.id), {
      status,
      q,
      page: Number(req.query?.page) || 1,
      limit: Number(req.query?.limit) || 50,
      forCsv: false
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[GET /api/admin/events/:id/claims]', err?.message || err);
    return res.status(500).json({ error: 'Không thể tải danh sách nhận thưởng sự kiện.' });
  }
});

module.exports = router;
