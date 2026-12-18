export function getCsrfToken() {
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const parts = String(document.cookie || '').split('; ');
  const primaryPrefix = isHttps ? '__Host-quiz_csrf=' : 'quiz_csrf=';
  const fallbackPrefix = isHttps ? 'quiz_csrf=' : '__Host-quiz_csrf=';
  const hit =
    parts.find((p) => p.startsWith(primaryPrefix)) ||
    parts.find((p) => p.startsWith(fallbackPrefix));
  if (!hit) return '';
  const rawVal = hit.slice(hit.indexOf('=') + 1);
  try {
    return decodeURIComponent(rawVal);
  } catch {
    return rawVal;
  }
}

async function request(url, options = {}) {
  const csrf = getCsrfToken();
  const roomMatch = String(url).match(/\/api\/rooms\/([^/]+)/);
  let attemptToken = '';
  if (roomMatch) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`play_session_${roomMatch[1].toUpperCase()}`) || '{}');
      attemptToken = saved.attemptToken || '';
    } catch {
      attemptToken = '';
    }
  }
  const method = String(options.method || 'GET').toUpperCase();
  const res = await fetch(url, {
    credentials: 'include',
    ...(method === 'GET' ? { cache: 'no-cache' } : {}),
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...(attemptToken ? { 'X-Attempt-Token': attemptToken } : {}),
      ...(options.headers || {})
    },
    ...options
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    let msg = (data && data.error) || '';
    if (!msg && typeof data === 'string') {
      const trimmed = data.trim();
      if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
        const cannotMatch = trimmed.match(/Cannot\s+(GET|POST|PUT|PATCH|DELETE)\s+(\/api\/[^\s<]+)/i);
        if (cannotMatch) {
          msg = `Máy chủ backend đang chạy phiên bản cũ (chưa nạp API ${cannotMatch[1]} ${cannotMatch[2]}). Vui lòng khởi động lại server (Ctrl+C rồi chạy lại npm start hoặc npm run dev:server).`;
        } else {
          msg = `Lỗi máy chủ (HTTP ${res.status}). Vui lòng thử lại hoặc khởi động lại server.`;
        }
      } else {
        msg = trimmed;
      }
    }
    const err = new Error(msg || `Lỗi HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (url) => request(url, { method: 'GET' }),
  post: (url, body) =>
    request(url, {
      method: 'POST',
      body: JSON.stringify(body ?? {})
    }),
  put: (url, body) =>
    request(url, {
      method: 'PUT',
      body: JSON.stringify(body ?? {})
    }),
  patch: (url, body) =>
    request(url, {
      method: 'PATCH',
      body: JSON.stringify(body ?? {})
    }),
  del: (url) => request(url, { method: 'DELETE' }),
  upload: (url, formData) =>
    request(url, {
      method: 'POST',
      body: formData
    })
};

export function formatDuration(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} giây`;
  if (s === 0) return `${m} phút`;
  return `${m} phút ${s} giây`;
}

export const GOAL_META = {
  icebreaker: {
    label: 'Khởi động nhanh',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    desc: 'Nhịp độ nhanh, khuấy động không khí'
  },
  minigame: {
    label: 'Mini-game Hội trường',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    desc: 'Cân bằng tốc độ & kiến thức trọng tâm'
  },
  assessment: {
    label: 'Đánh giá chuyên sâu',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    desc: 'Câu hỏi tình huống, phân tích & ôn tập'
  },
  custom_prompt: {
    label: 'Theo Prompt riêng',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    desc: 'Thiết kế bám sát yêu cầu tùy chỉnh'
  }
};

export const DIFFICULTY_META = {
  easy: { label: 'Dễ', className: 'bg-emerald-100 text-emerald-800' },
  medium: { label: 'Trung bình', className: 'bg-amber-100 text-amber-800' },
  hard: { label: 'Khó', className: 'bg-rose-100 text-rose-800' }
};
