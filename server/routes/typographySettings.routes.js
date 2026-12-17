const express = require('express');

const SETTING_KEY = 'global_typography';
const sseClients = new Set();

const DEFAULT_TYPOGRAPHY = {
  version: 1,
  activePreset: 'ibm_primary',
  bodyFont: 'ibm-plex-sans',
  headingFont: 'ibm-plex-sans',
  baseFontSize: 14.5,
  headingWeight: 600,
  useTabularNums: true
};

const VALID_FONTS = ['ibm-plex-sans', 'be-vietnam-pro', 'system-ui'];
const VALID_PRESETS = ['ibm_primary', 'be_vietnam_primary', 'hybrid_editorial', 'hybrid_tech', 'custom'];
const VALID_WEIGHTS = [500, 600, 700];

function sanitizeTypography(input, prevVersion = 1) {
  const baseSize = Number(input?.baseFontSize);
  const weight = Number(input?.headingWeight);

  return {
    version: Math.max(1, Number(prevVersion) || 1) + 1,
    activePreset: VALID_PRESETS.includes(input?.activePreset) ? input.activePreset : 'ibm_primary',
    bodyFont: VALID_FONTS.includes(input?.bodyFont) ? input.bodyFont : 'ibm-plex-sans',
    headingFont: VALID_FONTS.includes(input?.headingFont) ? input.headingFont : 'ibm-plex-sans',
    baseFontSize: Number.isFinite(baseSize)
      ? Math.min(16, Math.max(13.5, Math.round(baseSize * 2) / 2))
      : 14.5,
    headingWeight: VALID_WEIGHTS.includes(weight) ? weight : 600,
    useTabularNums: input?.useTabularNums !== false
  };
}

function broadcastTypography(config) {
  const payload = `event: typography_updated\ndata: ${JSON.stringify(config)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function createTypographySettingsRouter(db, requireAdmin) {
  const router = express.Router();

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_ui_settings (
      setting_key TEXT PRIMARY KEY,
      value_json  TEXT NOT NULL,
      version     INTEGER NOT NULL DEFAULT 1,
      updated_by  TEXT DEFAULT 'admin',
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const existingSeed = db
    .prepare('SELECT setting_key FROM app_ui_settings WHERE setting_key = ?')
    .get(SETTING_KEY);
  if (!existingSeed) {
    db.prepare(
      `INSERT INTO app_ui_settings (setting_key, value_json, version, updated_by, updated_at)
       VALUES (?, ?, ?, 'system', datetime('now'))`
    ).run(SETTING_KEY, JSON.stringify(DEFAULT_TYPOGRAPHY), DEFAULT_TYPOGRAPHY.version);
  }

  function readConfig() {
    const row = db
      .prepare('SELECT value_json, version FROM app_ui_settings WHERE setting_key = ?')
      .get(SETTING_KEY);
    if (!row) return { ...DEFAULT_TYPOGRAPHY };
    try {
      const parsed = JSON.parse(row.value_json);
      return {
        ...DEFAULT_TYPOGRAPHY,
        ...parsed,
        version: Number(row.version) || Number(parsed.version) || 1
      };
    } catch {
      return { ...DEFAULT_TYPOGRAPHY };
    }
  }

  function writeConfig(config, updatedBy = 'admin') {
    db.prepare(`
      INSERT INTO app_ui_settings (setting_key, value_json, version, updated_by, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(setting_key) DO UPDATE SET
        value_json = excluded.value_json,
        version = excluded.version,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')
    `).run(SETTING_KEY, JSON.stringify(config), config.version, updatedBy);
  }

  // 1. Public GET current typography
  router.get('/settings/typography', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(readConfig());
    } catch (err) {
      console.error('[GET /settings/typography]', err);
      res.json({ ...DEFAULT_TYPOGRAPHY });
    }
  });

  // 2. Public SSE stream for instant frontend updates (< 100ms)
  router.get('/settings/typography/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    try {
      const current = readConfig();
      res.write(`event: typography_updated\ndata: ${JSON.stringify(current)}\n\n`);
    } catch {
      res.write(`event: typography_updated\ndata: ${JSON.stringify(DEFAULT_TYPOGRAPHY)}\n\n`);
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

  // 3. Admin PUT update typography
  router.put('/admin/settings/typography', requireAdmin, (req, res) => {
    try {
      const current = readConfig();
      const nextConfig = sanitizeTypography(req.body, current.version);
      const actor = req.user?.email || req.user?.fullName || 'admin';
      writeConfig(nextConfig, actor);
      broadcastTypography(nextConfig);
      return res.json({ ok: true, config: nextConfig });
    } catch (err) {
      console.error('[PUT /admin/settings/typography]', err);
      return res.status(500).json({ ok: false, error: 'Không thể lưu cấu hình font chữ.' });
    }
  });

  // 4. Admin POST reset to default (IBM Plex Sans primary)
  router.post('/admin/settings/typography/reset', requireAdmin, (req, res) => {
    try {
      const current = readConfig();
      const resetConfig = sanitizeTypography(DEFAULT_TYPOGRAPHY, current.version);
      const actor = req.user?.email || req.user?.fullName || 'admin';
      writeConfig(resetConfig, actor);
      broadcastTypography(resetConfig);
      return res.json({ ok: true, config: resetConfig });
    } catch (err) {
      console.error('[POST /admin/settings/typography/reset]', err);
      return res.status(500).json({ ok: false, error: 'Không thể khôi phục font mặc định.' });
    }
  });

  return router;
}

createTypographySettingsRouter.DEFAULT_TYPOGRAPHY = DEFAULT_TYPOGRAPHY;
createTypographySettingsRouter.sanitizeTypography = sanitizeTypography;
createTypographySettingsRouter.broadcastTypography = broadcastTypography;
createTypographySettingsRouter.sseClients = sseClients;

module.exports = createTypographySettingsRouter;
