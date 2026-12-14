import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, RefreshCw, ShieldCheck, X } from 'lucide-react';

export default function ExamErrorModal({
  open,
  title = 'Chưa thể hoàn tất tạo bộ đề',
  message = 'Hệ thống AI tạm thời gặp gián đoạn. Vui lòng thử lại.',
  onRetry,
  onCancel
}) {
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Đóng thông báo lỗi"
        onClick={onCancel}
        className="absolute inset-0 cursor-default bg-slate-950/45 backdrop-blur-[3px] transition-opacity"
      />

      {/* Dialog Card */}
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="exam-error-modal-title"
        aria-describedby="exam-error-modal-desc"
        className="panel-spring-enter relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl"
      >
        {/* Top subtle glow */}
        <div
          className="pointer-events-none absolute -top-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full opacity-35 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(244,63,94,0.45) 0%, rgba(239,136,35,0.22) 55%, transparent 75%)'
          }}
        />

        {/* Close X */}
        <button
          type="button"
          onClick={onCancel}
          aria-label="Đóng"
          className="ui-motion absolute right-4 top-4 z-10 cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative z-10 flex flex-col items-center px-6 pb-6 pt-8 text-center">
          {/* Animated Icon Halo */}
          <div className="relative mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 via-white to-amber-50 shadow-sm">
            <AlertTriangle className="h-8 w-8 text-rose-500" />
          </div>

          <h2 id="exam-error-modal-title" className="text-lg font-black tracking-tight text-[#0F2429]">
            {title}
          </h2>

          <p id="exam-error-modal-desc" className="mt-2 text-sm leading-relaxed text-slate-600">
            {message}
          </p>

          {/* Refund & Wallet Protection Badge */}
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2 text-left text-xs font-bold text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>Số dư ví &amp; lượt dùng thử của bạn đã được bảo toàn / hoàn lại 100%.</span>
          </div>

          {/* Action Buttons */}
          <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="ui-motion inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
              Hủy tác vụ
            </button>

            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="ui-motion inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] px-4 text-sm font-extrabold text-white shadow-md hover:opacity-95"
              >
                <RefreshCw className="h-4 w-4" />
                Thử lại ngay
              </button>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
}
