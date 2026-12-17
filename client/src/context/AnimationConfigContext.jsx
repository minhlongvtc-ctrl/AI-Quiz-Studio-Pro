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

function mergeConfig(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_ANIMATION_CONFIG;
  return {
    ...DEFAULT_ANIMATION_CONFIG,
    ...raw,
    customColors: {
      ...DEFAULT_ANIMATION_CONFIG.customColors,
      ...(raw.customColors || {})
    },
    contextLabels: {
      ...DEFAULT_ANIMATION_CONFIG.contextLabels,
      ...(raw.contextLabels || {})
    }
  };
}

function loadCached() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? mergeConfig(JSON.parse(raw)) : DEFAULT_ANIMATION_CONFIG;
  } catch {
    return DEFAULT_ANIMATION_CONFIG;
  }
}

const AnimationConfigContext = createContext({
  config: DEFAULT_ANIMATION_CONFIG,
  applyLocalConfig: () => {},
  resolveLabel: () => 'Applying changes...'
});

export function AnimationConfigProvider({ children }) {
  const [config, setConfig] = useState(loadCached);

  const commitConfig = useCallback((nextCfg, { broadcast = false, authoritative = false } = {}) => {
    if (!nextCfg || typeof nextCfg !== 'object') return;
    setConfig((prev) => {
      if (
        !authoritative &&
        nextCfg.version &&
        prev.version &&
        Number(nextCfg.version) < Number(prev.version)
      ) {
        return prev;
      }
      const merged = mergeConfig(nextCfg);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }
      if (broadcast && typeof BroadcastChannel !== 'undefined') {
        try {
          const ch = new BroadcastChannel(CHANNEL_NAME);
          ch.postMessage(merged);
          ch.close();
        } catch {
          // ignore broadcast errors
        }
      }
      return merged;
    });
  }, []);

  useEffect(() => {
    let active = true;

    // 1. Lấy cấu hình mới nhất từ máy chủ
    fetch('/api/settings/animation', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) commitConfig(data, { broadcast: false, authoritative: true });
      })
      .catch(() => {});

    // 2. Kênh SSE thời gian thực (tự động reconnect theo chuẩn EventSource)
    let es = null;
    if (typeof EventSource !== 'undefined') {
      try {
        es = new EventSource('/api/settings/animation/stream');
        es.addEventListener('animation_updated', (ev) => {
          try {
            const data = JSON.parse(ev.data);
            if (active && data) commitConfig(data, { broadcast: false, authoritative: true });
          } catch {
            // ignore malformed SSE event
          }
        });
      } catch {
        // ignore SSE unsupported environment
      }
    }

    // 3. Đồng bộ đa tab cùng trình duyệt (< 5ms) qua BroadcastChannel
    let ch = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        ch = new BroadcastChannel(CHANNEL_NAME);
        ch.onmessage = (ev) => {
          if (active && ev.data) commitConfig(ev.data, { broadcast: false, authoritative: true });
        };
      } catch {
        // ignore
      }
    }

    // 4. Dự phòng đồng bộ tab qua storage event
    const onStorage = (ev) => {
      if (ev.key === STORAGE_KEY && ev.newValue && active) {
        try {
          commitConfig(JSON.parse(ev.newValue), { broadcast: false, authoritative: true });
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      active = false;
      es?.close();
      ch?.close();
      window.removeEventListener('storage', onStorage);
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
        applyLocalConfig: (cfg) => commitConfig(cfg, { broadcast: true, authoritative: true }),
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
