# Đặc tả kỹ thuật tích hợp Liquid Orb Animation & Quản trị hiệu ứng toàn App (AI Quiz Studio Pro)

Tài liệu này dành cho **Antigravity** để triển khai thay thế toàn bộ hiệu ứng loading/AI-processing hiện tại trong **AI Quiz Studio Pro** (`dat-secc-quiz-server` — Node.js + Express + SQLite + React/Vite + Tailwind CSS) bằng hiệu ứng **GPU WebGL 3D Liquid Orb (`AiStatusPill`)**, đồng thời bổ sung **trang quản trị cấu hình hiệu ứng toàn hệ thống** có hiệu lực **ngay lập tức** trên frontend mà không cần tải lại trang (F5).

---

## 1. Mục tiêu & Nguyên tắc kỹ thuật bắt buộc

1. **Chạy xuyên suốt, tuyệt đối không giật lag (Zero-Lag Guarantee)**:
   - Quả cầu lỏng 3D chạy 100% trên **GPU** bằng **WebGL Fragment Shader** (`3D Simplex Noise` + `Domain Warping` + `Fresnel Rim Lighting`), tải CPU main-thread xấp xỉ `0%`.
   - Giới hạn `deltaTime <= 50ms` trong vòng lặp `requestAnimationFrame` để chuyển tab hoặc máy bận không làm nhảy hình hay khựng animation.
   - **Không re-mount WebGL Context** khi `text`, `theme`, `customColors`, `speed`, hoặc `dark` thay đổi: toàn bộ tham số động phải đọc qua `useRef` trong vòng lặp render để chuyển màu và đổi chữ mượt mà theo thời gian thực.
   - Có **Pure CSS GPU Fallback** (`transform: translate3d(...)`, `will-change: transform`) tự động kích hoạt nếu trình duyệt tắt WebGL hoặc quản trị viên chọn chế độ siêu nhẹ.
2. **Thay thế đồng bộ toàn App & Loại bỏ nhãn thương hiệu AI cũ**:
   - Thay thế toàn bộ spinner/loading overlay/SVG cũ trong các phân hệ (Primary Exam Studio, THCS, THPT, Live QR Arena, xuất Word/PDF) bằng component dùng chung `<AiStatusPill />`.
   - Không hiển thị chữ `"Gemini"` ở bất kỳ trạng thái loading nào.
3. **Quản trị tập trung & Đồng bộ tức thì (Real-Time Sync < 100ms)**:
   - Quản trị viên chỉnh sửa **màu sắc** (preset hoặc mã màu Hex tùy chỉnh), **chữ hiển thị** (mặc định và theo từng ngữ cảnh/tác vụ), **tốc độ**, **kích thước**, **giao diện sáng/tối**, **hiệu ứng shimmer** trên trang Quản trị.
   - Ngay khi bấm **Lưu & Áp dụng**, toàn bộ tab/người dùng đang mở frontend nhận cấu hình mới tức thì qua **SSE (`Server-Sent Events`) + `BroadcastChannel` + `localStorage` cache**.

---

## 2. Kiến trúc tổng thể & Schema dữ liệu

### 2.1. Cấu trúc JSON cấu hình (`animation_config`)

```json
{
  "version": 1,
  "enabled": true,
  "engine": "webgl",
  "size": "md",
  "speed": 1.0,
  "surface": "light",
  "shimmer": false,
  "colorMode": "preset",
  "theme": "cobalt",
  "customColors": {
    "deep": "#06298f",
    "mid": "#0f66eb",
    "bright": "#38bdf8",
    "highlight": "#f2fbff"
  },
  "overrideAllTexts": false,
  "defaultText": "Applying changes...",
  "contextLabels": {
    "default": "Đang xử lý yêu cầu...",
    "save_changes": "Applying changes...",
    "exam_matrix": "Đang tạo ma trận đề thi...",
    "exam_generate": "Đang biên soạn câu hỏi AI...",
    "math_format": "Đang chuẩn hóa công thức toán...",
    "docx_export": "Đang xuất file Word (.docx)...",
    "qr_arena_sync": "Đang đồng bộ phòng thi Live QR..."
  }
}
```

### 2.2. Bảng SQLite (`app_ui_settings`)

Tạo migration trong SQLite khởi tạo server (nếu chưa tồn tại):

```sql
CREATE TABLE IF NOT EXISTS app_ui_settings (
  setting_key TEXT PRIMARY KEY,
  value_json  TEXT NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  updated_by  TEXT DEFAULT 'admin',
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Seed dòng mặc định với `setting_key = 'global_animation'` khi bảng trống.

---

## 3. Hợp đồng API Backend (Express + SQLite + SSE)

Tạo file `server/routes/animationSettings.routes.js` và mount vào `server/index.js` tại `/api/settings/animation` và `/api/admin/settings/animation`.

| Method | Endpoint | Phân quyền | Chức năng |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/settings/animation` | Public | Trả về cấu hình hiệu ứng hiện hành + `version` (có header `Cache-Control: no-store`). |
| `GET` | `/api/settings/animation/stream` | Public | Kênh **SSE (`text/event-stream`)** đẩy sự kiện `animation_updated` ngay khi Admin lưu thay đổi; heartbeat ping mỗi 25 giây. |
| `PUT` | `/api/admin/settings/animation` | Admin Auth | Validate payload, lưu vào SQLite (`version = version + 1`), trả về config mới và **broadcast SSE** tới toàn bộ client đang kết nối. |
| `POST` | `/api/admin/settings/animation/reset` | Admin Auth | Khôi phục cấu hình mặc định giống bản gốc Cobalt Blue (`Applying changes...`) và broadcast SSE. |

### 3.1. Code mẫu Backend (`server/routes/animationSettings.routes.js`)

```javascript
const express = require('express');
const router = express.Router();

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
      if (typeof v === 'string' && v.trim().length > 0 && v.length <= 80) {
        contextLabels[k] = v.trim();
      }
    }
  }

  return {
    version: prevVersion + 1,
    enabled: input?.enabled !== false,
    engine: validEngines.includes(input?.engine) ? input.engine : 'webgl',
    size: validSizes.includes(input?.size) ? input.size : 'md',
    speed: Math.min(2.2, Math.max(0.4, Number(input?.speed) || 1.0)),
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

module.exports = function createAnimationSettingsRouter(db, requireAdmin) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_ui_settings (
      setting_key TEXT PRIMARY KEY,
      value_json  TEXT NOT NULL,
      version     INTEGER NOT NULL DEFAULT 1,
      updated_by  TEXT DEFAULT 'admin',
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  function readConfig() {
    const row = db
      .prepare('SELECT value_json, version FROM app_ui_settings WHERE setting_key = ?')
      .get(SETTING_KEY);
    if (!row) return { ...DEFAULT_CONFIG };
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(row.value_json), version: row.version };
    } catch {
      return { ...DEFAULT_CONFIG };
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

  // 1. Public GET current config
  router.get('/settings/animation', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(readConfig());
  });

  // 2. Public SSE stream for instant frontend updates
  router.get('/settings/animation/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const current = readConfig();
    res.write(`event: animation_updated\ndata: ${JSON.stringify(current)}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // 3. Admin PUT update config (instant broadcast)
  router.put('/admin/settings/animation', requireAdmin, (req, res) => {
    const current = readConfig();
    const nextConfig = sanitizeConfig(req.body, current.version);
    writeConfig(nextConfig, req.user?.username || 'admin');
    broadcastConfig(nextConfig);
    res.json({ ok: true, config: nextConfig });
  });

  // 4. Admin POST reset to default
  router.post('/admin/settings/animation/reset', requireAdmin, (req, res) => {
    const current = readConfig();
    const resetConfig = { ...DEFAULT_CONFIG, version: current.version + 1 };
    writeConfig(resetConfig, req.user?.username || 'admin');
    broadcastConfig(resetConfig);
    res.json({ ok: true, config: resetConfig });
  });

  return router;
};
```

---

## 4. Kiến trúc Frontend (React + Vite)

### 4.1. Global Context đồng bộ tức thì (`src/context/AnimationConfigContext.jsx`)

Bọc toàn bộ `<App />` trong `<AnimationConfigProvider>` tại `src/main.jsx` (hoặc `src/App.jsx`).

- **Khởi tạo tức thì**: Đọc cache từ `localStorage.getItem('ai_quiz_anim_cfg')` để hiển thị ngay màu/chữ gần nhất không bị nhấp nháy.
- **Lắng nghe SSE**: Kết nối `new EventSource('/api/settings/animation/stream')`, tự động cập nhật state khi nhận `animation_updated`.
- **Đồng bộ đa tab cùng trình duyệt**: Dùng `BroadcastChannel('ai_quiz_animation_config')` để khi Admin bấm lưu ở tab Quản trị, các tab khác đang mở cùng trình duyệt cập nhật trong `< 5ms`.

```jsx
// src/context/AnimationConfigContext.jsx
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

const STORAGE_KEY = 'ai_quiz_anim_cfg';
const CHANNEL_NAME = 'ai_quiz_animation_config';

export const DEFAULT_ANIMATION_CONFIG = {
  version: 1,
  enabled: true,
  engine: 'webgl',
  size: 'md',
  speed: 1.0,
  surface: 'light',
  shimmer: false,
  colorMode: 'preset',
  theme: 'cobalt',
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

const AnimationConfigContext = createContext({
  config: DEFAULT_ANIMATION_CONFIG,
  applyLocalConfig: () => {},
  resolveLabel: () => 'Applying changes...'
});

function loadCached() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_ANIMATION_CONFIG, ...JSON.parse(raw) } : DEFAULT_ANIMATION_CONFIG;
  } catch {
    return DEFAULT_ANIMATION_CONFIG;
  }
}

export function AnimationConfigProvider({ children }) {
  const [config, setConfig] = useState(loadCached);

  const commitConfig = useCallback((nextCfg, broadcast = false) => {
    setConfig((prev) => {
      if (nextCfg.version && prev.version && nextCfg.version < prev.version) return prev;
      const merged = { ...DEFAULT_ANIMATION_CONFIG, ...nextCfg };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      if (broadcast && typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.postMessage(merged);
        ch.close();
      }
      return merged;
    });
  }, []);

  useEffect(() => {
    let active = true;
    // Fetch initial authoritative config
    fetch('/api/settings/animation', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) commitConfig(data, false);
      })
      .catch(() => {});

    // Real-time SSE listener
    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/settings/animation/stream');
      es.addEventListener('animation_updated', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (active) commitConfig(data, false);
        } catch {}
      });
    }

    // Same-browser tab sync
    let ch = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (ev) => {
        if (active && ev.data) commitConfig(ev.data, false);
      };
    }

    return () => {
      active = false;
      es?.close();
      ch?.close();
    };
  }, [commitConfig]);

  const resolveLabel = useCallback(
    (contextKey, explicitText) => {
      if (config.overrideAllTexts) return config.defaultText;
      if (contextKey && config.contextLabels?.[contextKey]) {
        return config.contextLabels[contextKey];
      }
      if (explicitText) return explicitText;
      return config.defaultText || config.contextLabels?.default || 'Applying changes...';
    },
    [config]
  );

  return (
    <AnimationConfigContext.Provider
      value={{
        config,
        applyLocalConfig: (cfg) => commitConfig(cfg, true),
        resolveLabel
      }}
    >
      {children}
    </AnimationConfigContext.Provider>
  );
}

export function useAnimationConfig() {
  return useContext(AnimationConfigContext);
}
```

### 4.2. Component cốt lõi `AiStatusPill.jsx` (Hỗ trợ Live Uniform Update + Custom Hex + CSS Fallback)

Tạo `src/components/AiStatusPill.jsx`. Điểm quan trọng nhất để **không bao giờ giật lag khi Admin đổi màu/tốc độ trực tiếp**:
- Lưu `paletteRef` và `speedRef` bằng `useRef`.
- `useEffect` khởi tạo WebGL **chỉ phụ thuộc vào `[orbSize, useWebGL]`**, tuyệt đối **không** đưa `theme`, `customColors`, `speed`, `text` vào dependency array của WebGL setup!
- Hỗ trợ nhận prop `overrideConfig` (dùng riêng cho khung **Live Preview** trên trang Quản trị trước khi bấm Lưu).

```jsx
// src/components/AiStatusPill.jsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAnimationConfig } from '../context/AnimationConfigContext';

const PRESET_PALETTES = {
  cobalt: {
    c0: [0.025, 0.16, 0.56],
    c1: [0.06, 0.40, 0.92],
    c2: [0.22, 0.74, 1.00],
    c3: [0.95, 0.99, 1.00],
    rim: [0.44, 0.82, 1.00],
    bleed: 'rgba(59, 130, 246, 0.25)',
    shadow: 'rgba(29, 111, 242, 0.36)',
    css0: '#051d52',
    css1: '#0a3a9c',
    css2: '#2563eb'
  },
  indigo: {
    c0: [0.14, 0.08, 0.48],
    c1: [0.36, 0.24, 0.92],
    c2: [0.64, 0.48, 1.00],
    c3: [0.97, 0.95, 1.00],
    rim: [0.76, 0.66, 1.00],
    bleed: 'rgba(124, 58, 237, 0.24)',
    shadow: 'rgba(109, 40, 217, 0.36)',
    css0: '#241063',
    css1: '#4c1d95',
    css2: '#7c3aed'
  },
  emerald: {
    c0: [0.02, 0.24, 0.26],
    c1: [0.04, 0.56, 0.52],
    c2: [0.18, 0.85, 0.72],
    c3: [0.94, 1.00, 0.98],
    rim: [0.42, 0.95, 0.84],
    bleed: 'rgba(16, 185, 129, 0.24)',
    shadow: 'rgba(5, 150, 105, 0.35)',
    css0: '#042f2e',
    css1: '#0f766e',
    css2: '#10b981'
  },
  amber: {
    c0: [0.42, 0.14, 0.02],
    c1: [0.88, 0.40, 0.04],
    c2: [1.00, 0.72, 0.18],
    c3: [1.00, 0.98, 0.90],
    rim: [1.00, 0.84, 0.44],
    bleed: 'rgba(245, 158, 11, 0.24)',
    shadow: 'rgba(217, 119, 6, 0.34)',
    css0: '#451a03',
    css1: '#b45309',
    css2: '#f59e0b'
  }
};

const SIZES = {
  sm: { orb: 32, font: 15, py: 10, pl: 12, pr: 20, gap: 12, radius: 16 },
  md: { orb: 48, font: 21, py: 14, pl: 18, pr: 32, gap: 18, radius: 22 },
  lg: { orb: 60, font: 25, py: 18, pl: 22, pr: 38, gap: 22, radius: 26 }
};

function hexToRgb01(hex, fallback) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255
  ];
}

function hexToRgba(hex, alpha, fallback) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function buildPalette(cfg) {
  if (cfg.colorMode === 'custom' && cfg.customColors) {
    const { deep, mid, bright, highlight } = cfg.customColors;
    const c0 = hexToRgb01(deep, PRESET_PALETTES.cobalt.c0);
    const c1 = hexToRgb01(mid, PRESET_PALETTES.cobalt.c1);
    const c2 = hexToRgb01(bright, PRESET_PALETTES.cobalt.c2);
    const c3 = hexToRgb01(highlight, PRESET_PALETTES.cobalt.c3);
    const rim = [
      Math.min(1, c2[0] * 0.7 + 0.3),
      Math.min(1, c2[1] * 0.7 + 0.3),
      Math.min(1, c2[2] * 0.7 + 0.3)
    ];
    return {
      c0, c1, c2, c3, rim,
      bleed: hexToRgba(mid, 0.25, 'rgba(59, 130, 246, 0.25)'),
      shadow: hexToRgba(mid, 0.36, 'rgba(29, 111, 242, 0.36)'),
      css0: deep || '#06298f',
      css1: mid || '#0f66eb',
      css2: bright || '#38bdf8'
    };
  }
  return PRESET_PALETTES[cfg.theme] || PRESET_PALETTES.cobalt;
}

const VERT = 'attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }';

const FRAG = `
precision highp float;
uniform vec2 u_res; uniform float u_time;
uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3; uniform vec3 u_rim;
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod(i,289.0);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=1.0/7.0; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
mat2 rot2(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
void main(){
  vec2 uv=(gl_FragCoord.xy/u_res)*2.0-1.0; uv*=1.04;
  float r2=dot(uv,uv); float alpha=smoothstep(1.01,0.955,sqrt(r2));
  if(alpha<=0.001){gl_FragColor=vec4(0.0);return;}
  float z=sqrt(max(0.0,1.0-min(r2,1.0))); vec3 n=vec3(uv,z);
  float t=u_time; vec3 p=n*0.78;
  p.xz=rot2(t*0.45)*p.xz; p.yz=rot2(t*0.28)*p.yz;
  vec3 warp=vec3(snoise(p*0.85+vec3(0.0,t*0.34,t*0.22)),snoise(p*0.85+vec3(3.1,-t*0.29,t*0.19)),snoise(p*0.85+vec3(-2.4,t*0.25,-t*0.31)));
  vec3 wp=p+0.52*warp;
  float wave1=snoise(wp*1.05+vec3(t*0.26,-t*0.18,0.0));
  float wave2=sin(wp.x*2.6+wp.y*2.1+t*0.95)*cos(wp.z*2.2-wp.y*1.8-t*0.72);
  vec3 b1=normalize(vec3(cos(t*0.78),sin(t*0.62)*0.85,0.65+0.25*sin(t*0.5)));
  vec3 b2=normalize(vec3(sin(t*0.58+2.1),cos(t*0.74+1.2)*0.8,0.55+0.3*cos(t*0.43)));
  float pool1=pow(max(0.0,dot(normalize(n+0.28*warp),b1)),2.8);
  float pool2=pow(max(0.0,dot(normalize(n-0.25*warp),b2)),3.2);
  float v=clamp(0.46+0.34*wave1+0.18*wave2+0.44*pool1+0.34*pool2,0.0,1.0);
  vec3 col=mix(u_c0,u_c1,smoothstep(0.10,0.52,v));
  col=mix(col,u_c2,smoothstep(0.44,0.78,v));
  col=mix(col,u_c3,smoothstep(0.66,0.93,v)*0.96);
  col*=mix(0.80,1.06,z);
  col=mix(col,u_rim,pow(1.0-z,2.2)*0.78)+u_c3*pow(1.0-z,4.2)*0.32;
  col+=vec3(1.0)*pow(max(0.0,dot(n,normalize(vec3(-0.32,0.52,0.79)))),10.0)*0.22;
  gl_FragColor=vec4(col,alpha);
}`;

export default function AiStatusPill({
  contextKey = 'default',
  text,
  size: sizeProp,
  overrideConfig = null,
  className = ''
}) {
  const { config: globalCfg, resolveLabel } = useAnimationConfig();
  const cfg = overrideConfig || globalCfg;
  const displayText = overrideConfig
    ? text || (overrideConfig.overrideAllTexts ? overrideConfig.defaultText : overrideConfig.contextLabels?.[contextKey] || overrideConfig.defaultText)
    : resolveLabel(contextKey, text);

  const sz = SIZES[sizeProp || cfg.size] || SIZES.md;
  const pal = useMemo(() => buildPalette(cfg), [cfg]);
  const dark = cfg.surface === 'dark';

  const canvasRef = useRef(null);
  const palRef = useRef(pal);
  const speedRef = useRef(cfg.speed || 1.0);
  const [webglFailed, setWebglFailed] = useState(false);

  palRef.current = pal;
  speedRef.current = cfg.speed || 1.0;

  const useWebGL = cfg.engine !== 'css' && !webglFailed;

  useEffect(() => {
    if (!useWebGL) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance'
    });
    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const makeShader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = makeShader(gl.VERTEX_SHADER, VERT);
    const fs = makeShader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uC0 = gl.getUniformLocation(prog, 'u_c0');
    const uC1 = gl.getUniformLocation(prog, 'u_c1');
    const uC2 = gl.getUniformLocation(prog, 'u_c2');
    const uC3 = gl.getUniformLocation(prog, 'u_c3');
    const uRim = gl.getUniformLocation(prog, 'u_rim');

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(sz.orb * dpr);
    canvas.height = Math.round(sz.orb * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);

    let raf = 0;
    let simTime = 0;
    let prev = performance.now();

    const render = (now) => {
      const dt = Math.min(Math.max(now - prev, 0), 50) * 0.001;
      prev = now;
      simTime += dt * speedRef.current;

      const p = palRef.current;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, simTime);
      gl.uniform3fv(uC0, p.c0);
      gl.uniform3fv(uC1, p.c1);
      gl.uniform3fv(uC2, p.c2);
      gl.uniform3fv(uC3, p.c3);
      gl.uniform3fv(uRim, p.rim);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [sz.orb, useWebGL]);

  if (cfg.enabled === false) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={className}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        gap: sz.gap,
        padding: `${sz.py}px ${sz.pr}px ${sz.py}px ${sz.pl}px`,
        borderRadius: sz.radius,
        overflow: 'hidden',
        isolation: 'isolate',
        background: dark
          ? 'linear-gradient(105deg, rgba(18,36,68,0.94), rgba(15,23,42,0.98))'
          : 'linear-gradient(105deg, rgba(232,244,255,0.96) 0%, rgba(246,250,255,0.98) 28%, #fff 65%)',
        border: dark ? '1px solid rgba(148,163,184,0.18)' : '1px solid rgba(255,255,255,0.92)',
        boxShadow: dark
          ? '0 14px 36px -6px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08)'
          : '0 8px 24px -4px rgba(15,23,42,0.08), 0 18px 42px -12px rgba(37,99,235,0.14), inset 0 1px 0 #fff'
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: -18,
          top: '50%',
          width: 150,
          height: 150,
          transform: 'translateY(-50%)',
          pointerEvents: 'none',
          zIndex: 0,
          background: `radial-gradient(circle, ${pal.bleed} 0%, transparent 74%)`
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: sz.orb,
          height: sz.orb,
          flexShrink: 0,
          filter: `drop-shadow(0 4px 12px ${pal.shadow})`
        }}
      >
        {useWebGL ? (
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%', borderRadius: '9999px', display: 'block' }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '9999px',
              background: `radial-gradient(circle at 35% 35%, ${pal.css2}, ${pal.css1} 65%, ${pal.css0} 100%)`,
              animation: 'spin 4s linear infinite'
            }}
          />
        )}
      </div>
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: sz.font,
          fontWeight: 500,
          letterSpacing: '-0.02em',
          color: dark ? '#f1f5f9' : '#1e293b',
          whiteSpace: 'nowrap'
        }}
      >
        {displayText}
      </span>
    </div>
  );
}
```

---

## 5. Thiết kế trang Quản trị Hiệu ứng (`AdminAnimationSettingsPage.jsx`)

Thêm mục **"Hiệu ứng & Trạng thái AI"** vào sidebar/tab của trang Quản trị hiện tại (`AdminPage` / `AdminDashboard`).

### 5.1. Các khối chức năng bắt buộc trên giao diện Admin

1. **Khung Live Preview thời gian thực**:
   - Render trực tiếp `<AiStatusPill overrideConfig={draftConfig} contextKey={previewContextKey} />`.
   - Khi quản trị viên thay đổi màu, chọn bảng màu, kéo thanh tốc độ hoặc gõ chữ mới, quả cầu và chữ ở khung Preview cập nhật tức thì để kiểm tra trước khi xuất bản.
   - Có nút chuyển nhanh **Nền Sáng / Nền Tối** để kiểm tra độ tương phản.
2. **Cấu hình Màu sắc (Color Mode)**:
   - Radio/Tab chuyển giữa **Bảng màu chuẩn** (`Cobalt`, `Indigo`, `Emerald`, `Amber`) và **Màu tùy chỉnh (Custom Hex)**.
   - Ở chế độ **Custom Hex**, hiển thị 4 color picker (`<input type="color">`):
     - `deep` (Màu nền lõi sâu)
     - `mid` (Màu chủ đạo & ánh sáng tỏa ra thanh pill)
     - `bright` (Màu sóng lỏng sáng)
     - `highlight` (Màu phản quang đỉnh)
3. **Quản lý Chữ hiển thị (Label Mapping)**:
   - Input **Chữ mặc định toàn hệ thống (`defaultText`)**.
   - Toggle **Ghi đè toàn bộ chữ bằng chữ mặc định (`overrideAllTexts`)** — hữu ích khi cần thống nhất 1 thông điệp duy nhất trên toàn app.
   - Bảng chỉnh sửa chữ theo từng ngữ cảnh (`contextLabels`):
     - `exam_matrix` — Tạo ma trận đề thi
     - `exam_generate` — Biên soạn câu hỏi AI
     - `math_format` — Chuẩn hóa công thức toán
     - `docx_export` — Xuất file Word (.docx)
     - `save_changes` — Lưu thay đổi chung
     - `qr_arena_sync` — Đồng bộ Live QR Arena
4. **Hiệu năng & Kiểu dáng**:
   - Chọn **Chế độ render**: `WebGL GPU Shader` (mặc định) / `Pure CSS GPU`.
   - Chọn **Kích thước**: `sm` / `md` / `lg`.
   - Thanh trượt **Tốc độ**: `0.4x` – `2.2x`.
   - Toggle **Bật/Tắt Text Shimmer**.
5. **Thanh hành động (Action Bar)**:
   - **Lưu & Áp dụng ngay**: Gọi `PUT /api/admin/settings/animation`, cập nhật `applyLocalConfig(res.config)`, hiện toast xác nhận *"Đã áp dụng hiệu ứng mới lên toàn hệ thống"*.
   - **Khôi phục mặc định**: Gọi `POST /api/admin/settings/animation/reset`.

---

## 6. Kế hoạch triển khai theo từng Gate cho Antigravity

| Gate | Phạm vi công việc | Tệp tin tác động | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| **Gate 1** | Backend SQLite + REST API + SSE Broadcast | `server/routes/animationSettings.routes.js`, `server/index.js` | `GET` trả JSON chuẩn; `PUT` lưu SQLite và đẩy event `animation_updated` qua `/stream` trong `< 100ms`. |
| **Gate 2** | Context đồng bộ tức thì + Component `AiStatusPill` | `src/context/AnimationConfigContext.jsx`, `src/components/AiStatusPill.jsx`, `src/main.jsx` | Quả cầu chạy mượt 60–120fps trên GPU; đổi `theme`/`customColors`/`text` không re-mount WebGL và không khựng khung hình. |
| **Gate 3** | Trang Quản trị hiệu ứng Animation | `src/pages/admin/AdminAnimationSettingsPage.jsx` + route/menu trong trang Admin | Admin đổi màu preset/Hex, sửa chữ hiển thị, xem Live Preview và bấm Lưu có hiệu lực ngay lập tức trên mọi tab đang mở. |
| **Gate 4** | Mapping thay thế toàn App & Dọn dẹp code cũ | `PrimaryExamStudioPage.jsx`, THCS/THPT Exam Studios, Live QR Arena, các modal/overlay loading hiện tại | 100% trạng thái loading/AI dùng `<AiStatusPill contextKey="..." />`; không còn spinner cũ hoặc chữ `"Gemini"`. |
| **Gate 5** | Kiểm thử hiệu năng & Đồng bộ | End-to-End Test trên 2 tab song song (Admin + User) | Mở Tab A (User đang tạo đề) và Tab B (Admin). Đổi màu sang Emerald và sửa chữ ở Tab B -> bấm Lưu -> Tab A đổi màu và chữ **ngay lập tức** mà không F5, quả cầu không khựng. |

---

## 7. Checklist rà soát mapping trong codebase hiện tại

Khi thực hiện **Gate 4**, Antigravity chạy tìm kiếm toàn bộ các component loading cũ trong `src/` theo các từ khóa:
- `animate-spin`, `Spinner`, `LoadingOverlay`, `isGenerating`, `isExporting`, `isSaving`, `Gemini`

Quy tắc mapping đề xuất:

| Vị trí / Tác vụ trong AI Quiz Studio Pro | Component thay thế |
| :--- | :--- |
| Đang tạo ma trận đề thi (Tiểu học / THCS / THPT) | `<AiStatusPill contextKey="exam_matrix" />` |
| Đang sinh câu hỏi AI / Micro-Skinning | `<AiStatusPill contextKey="exam_generate" />` |
| Đang chuẩn hóa công thức KaTeX / Word OMML | `<AiStatusPill contextKey="math_format" />` |
| Đang xuất file Word (`.docx`) / PDF | `<AiStatusPill contextKey="docx_export" />` |
| Đang lưu cấu hình / cập nhật dữ liệu | `<AiStatusPill contextKey="save_changes" />` |
| Đang đồng bộ Live QR Anti-Cheat Arena | `<AiStatusPill contextKey="qr_arena_sync" />` |
| Các tác vụ tải chung khác | `<AiStatusPill contextKey="default" />` |
