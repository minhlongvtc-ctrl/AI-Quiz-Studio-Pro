# Đặc tả kỹ thuật Chuẩn hóa Typography (IBM Plex Sans + Be Vietnam Pro) & Quản trị Đổi Font Toàn App — AI Quiz Studio Pro (PostgreSQL)

Tài liệu này dành cho **Antigravity** để loại bỏ hoàn toàn cảm giác "giao diện do AI tạo" trên toàn bộ **AI Quiz Studio Pro** (`dat-secc-quiz-server` — Node.js + Express + **PostgreSQL** + React/Vite + Tailwind CSS), chuẩn hóa hệ thống font tự host (**IBM Plex Sans** làm font chính, **Be Vietnam Pro** làm font phụ), sửa các lỗi hiển thị/căn lề đa màn hình và bổ sung **chức năng đổi font trực tiếp trong trang Quản trị** có hiệu lực tức thì trên toàn frontend.

## 1. Mục tiêu & Nguyên tắc kỹ thuật bắt buộc

1. **Hệ thống Font Self-Host (0% phụ thuộc Google Fonts CDN, 0% lỗi dấu tiếng Việt)**:
   - **Font chính (Primary — mặc định)**: **IBM Plex Sans** (`@fontsource/ibm-plex-sans`, weights `400`, `500`, `600`, `700`).
   - **Font phụ (Secondary — tùy chọn chuyển đổi / phối tiêu đề)**: **Be Vietnam Pro** (`@fontsource/be-vietnam-pro`, weights `400`, `500`, `600`, `700`).
   - Bundle trực tiếp qua Vite (`@fontsource/*`) kèm sẵn subset `vietnamese`, đặt `font-display: swap` để tải mượt tức thì, không chớp font (FOUT/FOIT), hoạt động ổn định cả trong mạng LAN trường học.
2. **Bảo vệ tuyệt đối khu vực hiển thị Đề thi & Công thức Toán**:
   - Đổi font UI **tuyệt đối không** ghi đè lên font chuẩn đề thi (`Times New Roman` / `.exam-paper`, `.exam-print-preview`, `.katex`, `.katex *`, `.MathJax`).
3. **Xóa sạch "dấu hiệu AI" trong Typography**:
   - Hạ trọng lượng chữ về chuẩn phần mềm do con người thiết kế: tiêu đề trang `600` (SemiBold), nhãn form & tab `500` (Medium), mô tả & nội dung `400` (Regular). Không lạm dụng `font-bold` / `font-extrabold` tràn lan.
   - Gỡ bỏ `font-mono` khỏi các ô nhập liệu thông thường (số lượng mã đề, mã đề bắt đầu, bảng đáp án, số dư tài khoản) — thay bằng `font-variant-numeric: tabular-nums` trên font sans-serif.
   - Loại bỏ emoji lấp lánh (`✨`) trong tiêu đề/nút bấm điều hướng chính.
4. **Đổi Font từ Trang Quản trị có hiệu lực ngay lập tức (< 100ms, không cần F5)**:
   - Lưu cấu hình vào bảng PostgreSQL `app_ui_settings` (kiểu `JSONB`) và phát đồng bộ tức thì qua **SSE (`Server-Sent Events`) + `BroadcastChannel` + `localStorage`** để mọi tab frontend cập nhật biến CSS `--font-app-body` và `--font-app-heading` ngay khi Admin bấm Lưu.

## 2. Schema PostgreSQL & API Backend (Express + `pg` Pool)

### 2.1. Migration bảng PostgreSQL (`app_ui_settings`)

Tạo bảng dùng chung cho cả cấu hình **Typography (`global_typography`)** và **Animation (`global_animation`)**:

```sql
CREATE TABLE IF NOT EXISTS app_ui_settings (
  setting_key TEXT PRIMARY KEY,
  value_json  JSONB NOT NULL,
  version     INTEGER NOT NULL DEFAULT 1,
  updated_by  TEXT NOT NULL DEFAULT 'admin',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2.2. Cấu trúc JSONB (`setting_key = 'global_typography'`)

```json
{
  "version": 1,
  "activePreset": "ibm_primary",
  "bodyFont": "ibm-plex-sans",
  "headingFont": "ibm-plex-sans",
  "baseFontSize": 14.5,
  "headingWeight": 600,
  "useTabularNums": true
}
```

Các giá trị hợp lệ:
- `bodyFont` / `headingFont`: `'ibm-plex-sans'` | `'be-vietnam-pro'` | `'system-ui'`
- `activePreset`:
  - `'ibm_primary'` *(Mặc định)*: Toàn bộ dùng **IBM Plex Sans** (chuyên nghiệp, sắc nét, chuẩn phần mềm EdTech/LMS).
  - `'be_vietnam_primary'`: Toàn bộ dùng **Be Vietnam Pro** (thân thiện, mềm mại, tối ưu dấu tiếng Việt).
  - `'hybrid_editorial'`: Tiêu đề dùng **Be Vietnam Pro**, nội dung & form dùng **IBM Plex Sans**.
  - `'hybrid_tech'`: Tiêu đề dùng **IBM Plex Sans**, nội dung & form dùng **Be Vietnam Pro**.
- `baseFontSize`: `13.5` – `16` (px, mặc định `14.5`).
- `headingWeight`: `500` | `600` | `700` (mặc định `600`).

### 2.3. API Endpoints & Code mẫu PostgreSQL (`server/routes/typographySettings.routes.js`)

| Method | Endpoint | Phân quyền | Chức năng |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/settings/typography` | Public | Trả về cấu hình font hiện hành từ PostgreSQL + `version` (`Cache-Control: no-store`). |
| `GET` | `/api/settings/typography/stream` | Public | Kênh SSE đẩy sự kiện `typography_updated` ngay khi Admin đổi font; ping mỗi 25s. |
| `PUT` | `/api/admin/settings/typography` | Admin Auth | Validate payload, `INSERT ... ON CONFLICT (setting_key) DO UPDATE` vào PostgreSQL (`JSONB`), tăng `version`, broadcast SSE. |
| `POST` | `/api/admin/settings/typography/reset` | Admin Auth | Khôi phục mặc định (`IBM Plex Sans` chính, `Be Vietnam Pro` phụ) và broadcast SSE. |

```javascript
// server/routes/typographySettings.routes.js (PostgreSQL + pg Pool)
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

function sanitizeTypography(input, nextVersion) {
  const validFonts = ['ibm-plex-sans', 'be-vietnam-pro', 'system-ui'];
  const validPresets = ['ibm_primary', 'be_vietnam_primary', 'hybrid_editorial', 'hybrid_tech', 'custom'];
  const validWeights = [500, 600, 700];

  const baseSize = Number(input?.baseFontSize);
  const weight = Number(input?.headingWeight);

  return {
    version: nextVersion,
    activePreset: validPresets.includes(input?.activePreset) ? input.activePreset : 'ibm_primary',
    bodyFont: validFonts.includes(input?.bodyFont) ? input.bodyFont : 'ibm-plex-sans',
    headingFont: validFonts.includes(input?.headingFont) ? input.headingFont : 'ibm-plex-sans',
    baseFontSize: Number.isFinite(baseSize) ? Math.min(16, Math.max(13.5, Math.round(baseSize * 2) / 2)) : 14.5,
    headingWeight: validWeights.includes(weight) ? weight : 600,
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

module.exports = function createTypographySettingsRouter(pool, requireAdmin) {
  const router = express.Router();

  // Đảm bảo bảng tồn tại khi khởi động server
  pool.query(`
    CREATE TABLE IF NOT EXISTS app_ui_settings (
      setting_key TEXT PRIMARY KEY,
      value_json  JSONB NOT NULL,
      version     INTEGER NOT NULL DEFAULT 1,
      updated_by  TEXT NOT NULL DEFAULT 'admin',
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch((err) => console.error('[TypographySettings] Migration error:', err));

  async function readConfig() {
    const { rows } = await pool.query(
      'SELECT value_json, version FROM app_ui_settings WHERE setting_key = $1',
      [SETTING_KEY]
    );
    if (!rows.length) return { ...DEFAULT_TYPOGRAPHY };
    return { ...DEFAULT_TYPOGRAPHY, ...rows[0].value_json, version: rows[0].version };
  }

  async function upsertConfig(payload, updatedBy = 'admin') {
    const current = await readConfig();
    const nextConfig = sanitizeTypography(payload, current.version + 1);
    await pool.query(
      `INSERT INTO app_ui_settings (setting_key, value_json, version, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (setting_key) DO UPDATE SET
         value_json = EXCLUDED.value_json,
         version    = EXCLUDED.version,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [SETTING_KEY, JSON.stringify(nextConfig), nextConfig.version, updatedBy]
    );
    return nextConfig;
  }

  // 1. Public GET current typography
  router.get('/settings/typography', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const config = await readConfig();
      res.json(config);
    } catch (err) {
      console.error('[GET /settings/typography]', err);
      res.json({ ...DEFAULT_TYPOGRAPHY });
    }
  });

  // 2. Public SSE stream
  router.get('/settings/typography/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    try {
      const current = await readConfig();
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

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // 3. Admin PUT update typography
  router.put('/admin/settings/typography', requireAdmin, async (req, res) => {
    try {
      const nextConfig = await upsertConfig(req.body, req.user?.username || 'admin');
      broadcastTypography(nextConfig);
      res.json({ ok: true, config: nextConfig });
    } catch (err) {
      console.error('[PUT /admin/settings/typography]', err);
      res.status(500).json({ ok: false, error: 'Không thể lưu cấu hình font chữ' });
    }
  });

  // 4. Admin POST reset to default
  router.post('/admin/settings/typography/reset', requireAdmin, async (req, res) => {
    try {
      const resetConfig = await upsertConfig(DEFAULT_TYPOGRAPHY, req.user?.username || 'admin');
      broadcastTypography(resetConfig);
      res.json({ ok: true, config: resetConfig });
    } catch (err) {
      console.error('[POST /admin/settings/typography/reset]', err);
      res.status(500).json({ ok: false, error: 'Không thể khôi phục font mặc định' });
    }
  });

  return router;
};
```

*(Ghi chú mở rộng: Nếu hệ thống chạy nhiều instance Node.js phía sau Load Balancer, có thể bổ sung `LISTEN ui_settings_changed` / `NOTIFY ui_settings_changed` của PostgreSQL để đồng bộ SSE giữa các instance.)*

## 3. Cài đặt gói Font & Hệ thống CSS chuẩn hóa (Frontend)

### 3.1. Cài đặt thư viện Self-Host Font

Chạy trong thư mục frontend (React/Vite):

```bash
npm install @fontsource/ibm-plex-sans @fontsource/be-vietnam-pro
```

### 3.2. Import Font trong `src/main.jsx`

```javascript
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';

import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
```

### 3.3. Biến CSS & Quy tắc Typography chuẩn (`src/styles/typography.css`)

Import file này vào `src/index.css`:

```css
:root {
  --font-ibm: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-bevn: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-system: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;

  /* Hai biến động do TypographyConfigProvider cập nhật tức thì */
  --font-app-body: var(--font-ibm);
  --font-app-heading: var(--font-ibm);
  --app-base-size: 14.5px;
  --app-heading-weight: 600;
}

html {
  font-family: var(--font-app-body);
  font-size: 16px;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

body {
  font-family: var(--font-app-body);
  font-size: var(--app-base-size);
  line-height: 1.6;
  color: #334155;
}

h1, .page-title {
  font-family: var(--font-app-heading);
  font-size: clamp(1.35rem, 1.1rem + 0.85vw, 1.75rem);
  font-weight: var(--app-heading-weight);
  line-height: 1.3;
  letter-spacing: -0.02em;
  color: #0f172a;
}

h2, .section-title {
  font-family: var(--font-app-heading);
  font-size: clamp(1.05rem, 0.98rem + 0.35vw, 1.25rem);
  font-weight: var(--app-heading-weight);
  line-height: 1.35;
  letter-spacing: -0.015em;
  color: #0f172a;
}

label, .form-label {
  font-family: var(--font-app-body);
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.45;
  color: #334155;
}

input, textarea, select, button {
  font-family: var(--font-app-body);
}

.tabular-num,
input[type="number"],
.balance-badge {
  font-family: var(--font-app-body);
  font-variant-numeric: tabular-nums;
}

/* BẢO VỆ TUYỆT ĐỐI FONT ĐỀ THI & CÔNG THỨC TOÁN */
.exam-paper,
.exam-print-preview {
  font-family: "Times New Roman", Times, serif !important;
}

.katex, .katex * {
  font-family: KaTeX_Main, "Times New Roman", serif;
}
```

### 3.4. Context đồng bộ Font tức thì (`src/context/TypographyConfigContext.jsx`)

Bọc `<App />` trong `<TypographyConfigProvider>`:

```jsx
// src/context/TypographyConfigContext.jsx
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

const STORAGE_KEY = 'ai_quiz_typography_cfg';
const CHANNEL_NAME = 'ai_quiz_typography_channel';

const FONT_STACKS = {
  'ibm-plex-sans': 'var(--font-ibm)',
  'be-vietnam-pro': 'var(--font-bevn)',
  'system-ui': 'var(--font-system)'
};

export const DEFAULT_TYPOGRAPHY = {
  version: 1,
  activePreset: 'ibm_primary',
  bodyFont: 'ibm-plex-sans',
  headingFont: 'ibm-plex-sans',
  baseFontSize: 14.5,
  headingWeight: 600,
  useTabularNums: true
};

function applyToDocument(cfg) {
  const root = document.documentElement;
  root.style.setProperty('--font-app-body', FONT_STACKS[cfg.bodyFont] || FONT_STACKS['ibm-plex-sans']);
  root.style.setProperty('--font-app-heading', FONT_STACKS[cfg.headingFont] || FONT_STACKS['ibm-plex-sans']);
  root.style.setProperty('--app-base-size', `${cfg.baseFontSize || 14.5}px`);
  root.style.setProperty('--app-heading-weight', String(cfg.headingWeight || 600));
}

function loadCached() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_TYPOGRAPHY, ...JSON.parse(raw) } : DEFAULT_TYPOGRAPHY;
  } catch {
    return DEFAULT_TYPOGRAPHY;
  }
}

const TypographyContext = createContext({
  typography: DEFAULT_TYPOGRAPHY,
  applyLocalTypography: () => {}
});

export function TypographyConfigProvider({ children }) {
  const [typography, setTypography] = useState(() => {
    const init = loadCached();
    applyToDocument(init);
    return init;
  });

  const commit = useCallback((nextCfg, broadcast = false) => {
    setTypography((prev) => {
      if (nextCfg.version && prev.version && nextCfg.version < prev.version) return prev;
      const merged = { ...DEFAULT_TYPOGRAPHY, ...nextCfg };
      applyToDocument(merged);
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
    fetch('/api/settings/typography', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) commit(data, false);
      })
      .catch(() => {});

    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/settings/typography/stream');
      es.addEventListener('typography_updated', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (active) commit(data, false);
        } catch {}
      });
    }

    let ch = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(CHANNEL_NAME);
      ch.onmessage = (ev) => {
        if (active && ev.data) commit(ev.data, false);
      };
    }

    return () => {
      active = false;
      es?.close();
      ch?.close();
    };
  }, [commit]);

  return (
    <TypographyContext.Provider
      value={{
        typography,
        applyLocalTypography: (cfg) => commit(cfg, true)
      }}
    >
      {children}
    </TypographyContext.Provider>
  );
}

export function useTypographyConfig() {
  return useContext(TypographyContext);
}
```

## 4. Chức năng Đổi Font trong Trang Quản trị (`AdminTypographySettings.jsx`)

Tích hợp ngay bên cạnh tab **Hiệu ứng & Trạng thái AI** trong trang Quản trị (mục **Giao diện & Font chữ**):

1. **Chọn nhanh Bộ Font (Quick Presets — 1 click)**:
   - **IBM Plex Sans (Mặc định — Chuyên nghiệp)**: Font chính `IBM Plex Sans`, tiêu đề `IBM Plex Sans`.
   - **Be Vietnam Pro (Thân thiện — Tối ưu tiếng Việt)**: Font chính `Be Vietnam Pro`, tiêu đề `Be Vietnam Pro`.
   - **Phối hợp (Be Vietnam Pro tiêu đề + IBM Plex Sans nội dung)**: Tạo điểm nhấn nhẹ nhàng giữa tiêu đề và form nhập liệu.
2. **Tùy chỉnh độc lập Font chính & Font phụ**:
   - Dropdown **Font nội dung & Form (`bodyFont`)**: `IBM Plex Sans` / `Be Vietnam Pro` / `System UI`.
   - Dropdown **Font tiêu đề (`headingFont`)**: `IBM Plex Sans` / `Be Vietnam Pro` / `System UI`.
   - Thanh trượt **Cỡ chữ cơ sở (`baseFontSize`)**: `13.5px` → `16px` (bước nhảy `0.5px`, mặc định `14.5px`).
   - Chọn **Độ đậm tiêu đề (`headingWeight`)**: `500 (Medium)` | `600 (SemiBold — Khuyên dùng)` | `700 (Bold)`.
3. **Khung Live Preview đối chiếu thực tế**:
   - Hiển thị mẫu thu nhỏ gồm: Tiêu đề tiếng Việt nhiều dấu (`Nhập & Xáo Bộ Đề Có Sẵn — Lớp 12`), mô tả, nhãn form, ô số (`5.025.500đ`, `101 → 104`) và nút bấm áp dụng trực tiếp `draftConfig` để Admin so sánh trước khi lưu.
4. **Hành động**:
   - **Lưu & Áp dụng toàn App**: Gọi `PUT /api/admin/settings/typography`, gọi `applyLocalTypography(res.config)`, hiện toast xác nhận.
   - **Khôi phục mặc định (IBM Plex Sans)**: Gọi `POST /api/admin/settings/typography/reset`.

## 5. Checklist dọn dẹp "mùi AI" & sửa lỗi hiển thị trong Codebase hiện tại

| Hạng mục cần sửa | Trạng thái hiện tại (Mùi AI / Lỗi) | Chuẩn mới cần áp dụng |
| :--- | :--- | :--- |
| **Font-weight nhãn form & mô tả** | Dùng `font-bold` / `font-extrabold` cho nhãn `1. Chọn file...`, `2. Số lượng...`, và nhiều cụm từ trong hộp callout xanh | Đổi nhãn form sang `font-medium text-slate-700 text-[13.5px]`; đoạn mô tả trong callout dùng `font-normal` (chỉ giữ `font-medium` cho tiêu đề callout) |
| **Font Monospace ở ô nhập liệu** | Ô input `4`, `101`, textarea `VD: 1A, 2C...` dùng `font-mono` | Gỡ `font-mono`, thay bằng `tabular-num font-medium` trên font chính |
| **Tiêu đề bị Navbar che mất nửa trên** | Trang `/import` bị Navbar `sticky/fixed` cắt phần trên của `<h1>Nhập & Xáo Bộ Đề Có Sẵn</h1>` | Đảm bảo container `<main>` có `pt-20` (nếu Navbar `fixed h-16`) hoặc `pt-8` (nếu Navbar `sticky`) để tiêu đề luôn có khoảng thở tối thiểu `24px` dưới Navbar |
| **Tab giữa bị rớt 2 dòng lệch hàng** | Tab `Ảnh chụp Đề thi → Web & .docx` bị xuống dòng so với 2 tab bên cạnh | Thêm `whitespace-nowrap` cho các nút tab, rút gọn nhãn thành `Ảnh chụp đề → .docx`, cho phép `overflow-x-auto` trên màn hình nhỏ |
| **Ký tự "chữ ký AI"** | Dùng `✨` trong `✨ AI Tạo đề`, `✨ Giữ đúng mẫu đề thi của trường bạn!` | Thay `✨` bằng icon vector mảnh (`lucide-react` `Sparkles` / `ShieldCheck` kích thước `15px–16px`, `strokeWidth={1.75}`) |
| **Tailwind config** | `fontFamily.sans` đang trỏ mặc định hoặc Google Font ngoài | Cập nhật `tailwind.config.js`: `fontFamily: { sans: ['var(--font-app-body)', 'sans-serif'], heading: ['var(--font-app-heading)', 'sans-serif'] }` |

## 6. Lộ trình triển khai theo từng Gate cho Antigravity

| Gate | Nội dung triển khai | Tiêu chí nghiệm thu |
| :--- | :--- | :--- |
| **Gate 1** | Cài `@fontsource/ibm-plex-sans` và `@fontsource/be-vietnam-pro`; cập nhật `main.jsx`, `typography.css`, `tailwind.config.js` | Network tab không gọi Google Fonts ngoài; dấu tiếng Việt hiển thị sắc nét trên Edge Windows; `.exam-paper` và KaTeX giữ nguyên font cũ. |
| **Gate 2** | Tạo bảng PostgreSQL `app_ui_settings` (`JSONB`), mount `/api/settings/typography` + `/stream` + `/api/admin/settings/typography` và bọc `TypographyConfigProvider` | Đổi font qua API lưu bền vững vào PostgreSQL và cập nhật biến CSS trên `<html>` trong `< 100ms` không cần F5. |
| **Gate 3** | Xây dựng khối **Quản trị Font chữ** (`AdminTypographySettings.jsx`) trong trang Admin | Admin chuyển qua lại giữa **IBM Plex Sans** (chính) và **Be Vietnam Pro** (phụ), xem Live Preview và áp dụng tức thì sang tab người dùng. |
| **Gate 4** | Quét và sửa lỗi typography + layout toàn app (gỡ `font-mono` ở form, hạ `font-bold`, sửa Navbar che `<h1>`, sửa tab rớt dòng) | Kiểm tra ở 3 độ phân giải: `390px` (Mobile), `1280px` (Laptop), `1920px` (Desktop) — không tràn chữ, không rớt dòng lệch tab, không cắt tiêu đề. |
