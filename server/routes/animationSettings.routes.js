const express = require('express');
const defaultDb = require('../db/database');

const SETTING_KEY = 'global_animation';
const sseClients = new Set();

const DEFAULT_CONFIG = {
  version: 1,
  enabled: true,
  engine: 'webgl',
  size: 'md',
  speed: 1.0,
  surface: 'light',
  shimmer: false,
  colorMode: 'preset', // 'preset' | 'custom'
  theme: 'cobalt',     // 'cobalt' | 'indigo' | 'emerald' | 'amber'
  customColors: {
    deep: '#06298f',
    mid: '#0f66eb',
    bright: '#38bdf8',
    highlight: '#f2fbff'
  },
  overrideAllTexts: false,
  defaultText: 'Applying changes...',
  contextLabels: {
    default: 'Đang xử lý yêu cầu...',
    save_changes: 'Applying changes...',
    exam_matrix: 'Đang tạo ma trận đề thi...',
    exam_generate: 'Đang biên soạn câu hỏi AI...',
    math_format: 'Đang chuẩn hóa công thức toán...',
    docx_export: 'Đang xuất file Word (.docx)...',
    qr_arena_sync: 'Đang đồng bộ phòng thi Live QR...'
  }
};

function isHexColor(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

function sanitizeConfig(input, prevVersion = 1) {
  const validEngines = ['webgl', 'css'];
  const validSizes = ['sm', 'md', 'lg'];
  const validSurfaces = ['light', 'dark'];
  const validThemes = ['cobalt', 'indigo', 'emerald', 'amber'];
  const validColorModes = ['preset', 'custom'];

  const custom = input?.customColors || {};
  const contextLabels = { ...DEFAULT_CONFIG.contextLabels };
  if (input?.contextLabels && typeof input.contextLabels === 'object') {
    for (const [k, v] of Object.entries(input.contextLabels)) {
      if (typeof v === 'string' && v.trim().length > 0 && v.length <= 120) {
        contextLabels[k] = v.trim();
      }
    }
  }

  return {
    version: Math.max(1, Number(prevVersion) || 1) + 1,
    enabled: input?.enabled !== false,
    engine: validEngines.includes(input?.engine) ? input.engine : 'webgl',
    size: validSizes.includes(input?.size) ? input.size : 'md',
    speed: Math.round(Math.min(2.2, Math.max(0.4, Number(input?.speed) || 1.0)) * 100) / 100,
    surface: validSurfaces.includes(input?.surface) ? input.surface : 'light',
    shimmer: Boolean(input?.shimmer),
    colorMode: validColorModes.includes(input?.colorMode) ? input.colorMode : 'preset',
    theme: validThemes.includes(input?.theme) ? input.theme : 'cobalt',
    customColors: {
      deep: isHexColor(custom.deep) ? custom.deep : DEFAULT_CONFIG.customColors.deep,
      mid: isHexColor(custom.mid) ? custom.mid : DEFAULT_CONFIG.customColors.mid,
      bright: isHexColor(custom.bright) ? custom.bright : DEFAULT_CONFIG.customColors.bright,
      highlight: isHexColor(custom.highlight) ? custom.highlight : DEFAULT_CONFIG.customColors.highlight
    },
    overrideAllTexts: Boolean(input?.overrideAllTexts),
    defaultText:
      typeof input?.defaultText === 'string' && input.defaultText.trim()
        ? input.defaultText.trim().slice(0, 80)
        : DEFAULT_CONFIG.defaultText,
    contextLabels
  };
}

function broadcastConfig(config) {
  const payload = `event: animation_updated\ndata: ${JSON.stringify(config)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function createAnimationSettingsRouter(dbApi, requireAdmin) {
  const router = express.Router();
  const dbRef = dbApi && typeof dbApi.query === 'function' ? dbApi : defaultDb;
  const runQuery = dbRef.query.bind(dbRef);
  const runQueryOne =
    typeof dbRef.queryOne === 'function'
      ? dbRef.queryOne.bind(dbRef)
      : async (sql, params) => {
          const r = await runQuery(sql, params);
          return r.rows[0] || null;
        };

  async function ensureSeed() {
    await runQuery(
      `INSERT INTO app_ui_settings (setting_key, value_json, version, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, 'system', NOW())
       ON CONFLICT (setting_key) DO NOTHING`,
      [SETTING_KEY, JSON.stringify(DEFAULT_CONFIG), DEFAULT_CONFIG.version]
    );
  }

  async function readConfig() {
    const row = await runQueryOne(
      'SELECT value_json, version FROM app_ui_settings WHERE setting_key = $1',
      [SETTING_KEY]
    );
    if (!row) {
      await ensureSeed().catch(() => {});
      return {
        ...DEFAULT_CONFIG,
        customColors: { ...DEFAULT_CONFIG.customColors },
        contextLabels: { ...DEFAULT_CONFIG.contextLabels }
      };
    }
    try {
      const parsed = typeof row.value_json === 'string' ? JSON.parse(row.value_json) : row.value_json || {};
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        customColors: { ...DEFAULT_CONFIG.customColors, ...(parsed.customColors || {}) },
        contextLabels: { ...DEFAULT_CONFIG.contextLabels, ...(parsed.contextLabels || {}) },
        version: Number(row.version) || Number(parsed.version) || 1
      };
    } catch {
      return {
        ...DEFAULT_CONFIG,
        customColors: { ...DEFAULT_CONFIG.customColors },
        contextLabels: { ...DEFAULT_CONFIG.contextLabels }
      };
    }
  }

  async function writeConfig(config, updatedBy = 'admin') {
    await runQuery(
      `INSERT INTO app_ui_settings (setting_key, value_json, version, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (setting_key) DO UPDATE SET
         value_json = EXCLUDED.value_json,
         version = EXCLUDED.version,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [SETTING_KEY, JSON.stringify(config), config.version, updatedBy]
    );
  }

  // 1. Public GET current config
  router.get('/settings/animation', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const config = await readConfig();
      return res.json(config);
    } catch (err) {
      console.error('[GET /settings/animation]', err);
      return res.json({
        ...DEFAULT_CONFIG,
        customColors: { ...DEFAULT_CONFIG.customColors },
        contextLabels: { ...DEFAULT_CONFIG.contextLabels }
      });
    }
  });

  // 2. Public SSE stream for instant frontend updates (< 100ms)
  router.get('/settings/animation/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    try {
      const current = await readConfig();
      res.write(`event: animation_updated\ndata: ${JSON.stringify(current)}\n\n`);
    } catch {
      res.write(`event: animation_updated\ndata: ${JSON.stringify(DEFAULT_CONFIG)}\n\n`);
    }

    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);
    if (typeof heartbeat.unref === 'function') {
      heartbeat.unref();
    }

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // 3. Admin PUT update config (instant SSE broadcast)
  router.put('/admin/settings/animation', requireAdmin, async (req, res) => {
    try {
      const current = await readConfig();
      const nextConfig = sanitizeConfig(req.body, current.version);
      const actor = req.user?.email || req.user?.fullName || 'admin';
      await writeConfig(nextConfig, actor);
      broadcastConfig(nextConfig);
      return res.json({ ok: true, config: nextConfig });
    } catch (err) {
      console.error('Update animation settings error:', err);
      return res.status(500).json({ error: 'Không thể lưu cấu hình hiệu ứng.' });
    }
  });

  // 4. Admin POST reset to default (Cobalt Blue - Applying changes...)
  router.post('/admin/settings/animation/reset', requireAdmin, async (req, res) => {
    try {
      const current = await readConfig();
      const resetConfig = {
        ...DEFAULT_CONFIG,
        customColors: { ...DEFAULT_CONFIG.customColors },
        contextLabels: { ...DEFAULT_CONFIG.contextLabels },
        version: Math.max(1, Number(current.version) || 1) + 1
      };
      const actor = req.user?.email || req.user?.fullName || 'admin';
      await writeConfig(resetConfig, actor);
      broadcastConfig(resetConfig);
      return res.json({ ok: true, config: resetConfig });
    } catch (err) {
      console.error('Reset animation settings error:', err);
      return res.status(500).json({ error: 'Không thể khôi phục cấu hình hiệu ứng mặc định.' });
    }
  });

  return router;
}

createAnimationSettingsRouter.DEFAULT_CONFIG = DEFAULT_CONFIG;
createAnimationSettingsRouter.sanitizeConfig = sanitizeConfig;
createAnimationSettingsRouter.broadcastConfig = broadcastConfig;
createAnimationSettingsRouter.sseClients = sseClients;

module.exports = createAnimationSettingsRouter;
