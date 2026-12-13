import React, { useEffect, useState } from 'react';
import { Cpu } from 'lucide-react';
import { api } from '../lib/api';

/**
 * Bộ chuyển đổi nhanh qua lại giữa Gemini Free và OpenAI Free (GitHub Models / OpenRouter / OpenAI)
 * Khi cả 2 đều được cấu hình trong .env, hệ thống tự động dự phòng chéo khi một kênh quá tải.
 */
export default function AiProviderToggle({ compact = false }) {
  const [status, setStatus] = useState(null);
  const [switching, setSwitching] = useState(false);
  const [hint, setHint] = useState('');

  useEffect(() => {
    let mounted = true;
    api
      .get('/api/ai/providers')
      .then((res) => {
        if (mounted && res?.ok) setStatus(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  if (!status) return null;

  const active = status.activeProvider || 'gemini';
  const gemReady = Boolean(status.providers?.gemini?.configured);
  const oaiReady = Boolean(status.providers?.openai?.configured);

  const handleSwitch = async (target) => {
    if (target === active || switching) return;
    setHint('');
    if (target === 'openai' && !oaiReady) {
      setHint(
        'Chưa có OPENAI_API_KEY trong .env. Thêm key miễn phí (GitHub Models / OpenRouter) vào .env rồi khởi động lại server để bật OpenAI Free.'
      );
      return;
    }
    setSwitching(true);
    try {
      const res = await api.post('/api/ai/provider', { provider: target });
      if (res?.ok) setStatus(res);
    } catch (err) {
      setHint(err.message || 'Không thể chuyển kênh AI.');
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div
        className={`inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        <span className="inline-flex items-center gap-1 px-2 text-slate-500 font-bold">
          <Cpu className="w-3.5 h-3.5 text-[#1C79C0]" />
          <span className="hidden sm:inline">Kênh AI:</span>
        </span>

        <button
          type="button"
          disabled={switching}
          onClick={() => handleSwitch('gemini')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
            active === 'gemini'
              ? 'bg-[#0E2841] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${gemReady ? 'bg-emerald-400' : 'bg-slate-300'}`} />
          Gemini Free
        </button>

        <button
          type="button"
          disabled={switching}
          onClick={() => handleSwitch('openai')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
            active === 'openai'
              ? 'bg-emerald-600 text-white shadow-xs'
              : oaiReady
                ? 'text-slate-600 hover:bg-slate-100'
                : 'text-slate-400 hover:bg-slate-50'
          }`}
          title={
            oaiReady
              ? `OpenAI (${status.providers?.openai?.model || 'gpt-4o-mini'}) — Tự động dự phòng chéo với Gemini`
              : 'Chưa cấu hình OPENAI_API_KEY trong .env'
          }
        >
          <span className={`w-1.5 h-1.5 rounded-full ${oaiReady ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          OpenAI Free
        </button>
      </div>

      {hint && (
        <div className="max-w-sm text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1 text-right">
          {hint}
        </div>
      )}
    </div>
  );
}
