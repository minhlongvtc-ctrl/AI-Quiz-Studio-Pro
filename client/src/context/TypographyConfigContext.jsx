import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

const STORAGE_KEY = 'ai_quiz_typography_cfg';
const CHANNEL_NAME = 'ai_quiz_typography_channel';

export const FONT_STACKS = {
  'ibm-plex-sans': 'var(--font-ibm)',
  'be-vietnam-pro': 'var(--font-bevn)',
  'system-ui': 'var(--font-system)'
};

export const FONT_OPTIONS = [
  {
    value: 'ibm-plex-sans',
    label: 'IBM Plex Sans',
    badge: 'Chính (Mặc định)',
    description: 'Sắc nét, chuẩn phần mềm giáo dục & LMS chuyên nghiệp'
  },
  {
    value: 'be-vietnam-pro',
    label: 'Be Vietnam Pro',
    badge: 'Phụ (Tiếng Việt)',
    description: 'Mềm mại, tối ưu tỉ lệ dấu tiếng Việt tự nhiên'
  },
  {
    value: 'system-ui',
    label: 'System UI',
    badge: 'Hệ điều hành',
    description: 'Dùng font mặc định của Windows / macOS / iOS'
  }
];

export const TYPOGRAPHY_PRESETS = [
  {
    id: 'ibm_primary',
    name: 'IBM Plex Sans (Mặc định)',
    tag: 'Chuyên nghiệp',
    description: 'Toàn bộ tiêu đề, nội dung và biểu mẫu dùng IBM Plex Sans sắc nét.',
    bodyFont: 'ibm-plex-sans',
    headingFont: 'ibm-plex-sans',
    baseFontSize: 14.5,
    headingWeight: 600,
    useTabularNums: true
  },
  {
    id: 'be_vietnam_primary',
    name: 'Be Vietnam Pro',
    tag: 'Thân thiện',
    description: 'Toàn bộ giao diện dùng Be Vietnam Pro mềm mại, tối ưu dấu tiếng Việt.',
    bodyFont: 'be-vietnam-pro',
    headingFont: 'be-vietnam-pro',
    baseFontSize: 14.5,
    headingWeight: 600,
    useTabularNums: true
  },
  {
    id: 'hybrid_editorial',
    name: 'Phối hợp Biên tập',
    tag: 'Be Vietnam + IBM',
    description: 'Tiêu đề Be Vietnam Pro tạo điểm nhấn, nội dung & biểu mẫu dùng IBM Plex Sans.',
    bodyFont: 'ibm-plex-sans',
    headingFont: 'be-vietnam-pro',
    baseFontSize: 14.5,
    headingWeight: 600,
    useTabularNums: true
  },
  {
    id: 'hybrid_tech',
    name: 'Phối hợp Hiện đại',
    tag: 'IBM + Be Vietnam',
    description: 'Tiêu đề IBM Plex Sans gọn gàng, nội dung & biểu mẫu dùng Be Vietnam Pro.',
    bodyFont: 'be-vietnam-pro',
    headingFont: 'ibm-plex-sans',
    baseFontSize: 14.5,
    headingWeight: 600,
    useTabularNums: true
  }
];

export const DEFAULT_TYPOGRAPHY = {
  version: 1,
  activePreset: 'ibm_primary',
  bodyFont: 'ibm-plex-sans',
  headingFont: 'ibm-plex-sans',
  baseFontSize: 14.5,
  headingWeight: 600,
  useTabularNums: true
};

export function resolveFontStack(fontId) {
  return FONT_STACKS[fontId] || FONT_STACKS['ibm-plex-sans'];
}

export function applyTypographyToDocument(cfg) {
  if (typeof document === 'undefined') return;
  const merged = { ...DEFAULT_TYPOGRAPHY, ...(cfg || {}) };
  const root = document.documentElement;
  root.style.setProperty('--font-app-body', resolveFontStack(merged.bodyFont));
  root.style.setProperty('--font-app-heading', resolveFontStack(merged.headingFont));
  root.style.setProperty('--app-base-size', `${Number(merged.baseFontSize) || 14.5}px`);
  root.style.setProperty('--app-heading-weight', String(Number(merged.headingWeight) || 600));
  root.dataset.tabularNums = merged.useTabularNums === false ? 'off' : 'on';
}

function loadCached() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_TYPOGRAPHY, ...JSON.parse(raw) } : { ...DEFAULT_TYPOGRAPHY };
  } catch {
    return { ...DEFAULT_TYPOGRAPHY };
  }
}

const TypographyContext = createContext({
  typography: DEFAULT_TYPOGRAPHY,
  applyLocalTypography: () => {}
});

export function TypographyConfigProvider({ children }) {
  const [typography, setTypography] = useState(() => {
    const init = loadCached();
    applyTypographyToDocument(init);
    return init;
  });

  const commit = useCallback((nextCfg, { broadcast = false, acceptServer = false } = {}) => {
    if (!nextCfg || typeof nextCfg !== 'object') return;
    setTypography((prev) => {
      if (!acceptServer && nextCfg.version && prev.version && nextCfg.version < prev.version) {
        return prev;
      }
      const merged = { ...DEFAULT_TYPOGRAPHY, ...nextCfg };
      applyTypographyToDocument(merged);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      if (broadcast && typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel(CHANNEL_NAME);
          ch.postMessage(merged);
          ch.close();
        } catch {}
      }
      return merged;
    });
  }, []);

  useEffect(() => {
    let active = true;

    fetch('/api/settings/typography', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) commit(data, { broadcast: false, acceptServer: true });
      })
      .catch(() => {});

    let es = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/settings/typography/stream');
      es.addEventListener('typography_updated', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (active && data) commit(data, { broadcast: false, acceptServer: true });
        } catch {}
      });
    }

    let ch = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        ch = new BroadcastChannel(CHANNEL_NAME);
        ch.onmessage = (ev) => {
          if (active && ev.data) commit(ev.data, { broadcast: false, acceptServer: false });
        };
      } catch {}
    }

    const onStorage = (ev) => {
      if (ev.key === STORAGE_KEY && ev.newValue && active) {
        try {
          commit(JSON.parse(ev.newValue), { broadcast: false, acceptServer: false });
        } catch {}
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      active = false;
      es?.close();
      ch?.close();
      window.removeEventListener('storage', onStorage);
    };
  }, [commit]);

  const applyLocalTypography = useCallback(
    (cfg) => {
      commit(cfg, { broadcast: true, acceptServer: true });
    },
    [commit]
  );

  return (
    <TypographyContext.Provider value={{ typography, applyLocalTypography }}>
      {children}
    </TypographyContext.Provider>
  );
}

export function useTypographyConfig() {
  return useContext(TypographyContext);
}
