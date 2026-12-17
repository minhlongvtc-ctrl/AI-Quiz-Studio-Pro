import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Clock, RefreshCw, ShieldCheck, Wallet, X } from 'lucide-react';

const TECHNICAL_BUSY_RE =
  /429|resource_exhausted|quota|rate[_\s-]?limit|overloaded|503|gemini-|flash-lite|api\s*key|free\s*tier|vượt quá giới hạn request/i;

export default function ExamErrorModal({
  open,
  title = 'Hệ thống đang bận',
  message = 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
  walletNote = 'Số dư ví & lượt dùng thử của bạn đã được bảo toàn / hoàn lại 100%.',
  isWallet = false,
  countdownSec = 0,
  onRetry,
  onCancel,
  onOpenWallet
}) {
  // Tự động nhận diện lỗi kỹ thuật/quá tải nếu trang gọi trực tiếp mà chưa chuẩn hóa
  const rawMsg = String(message || '');
  const autoSanitizedBusy = !isWallet && TECHNICAL_BUSY_RE.test(rawMsg);
  const isBusyMsg = !isWallet && (autoSanitizedBusy || /hệ thống đang bận/i.test(rawMsg));
  const displayMessage = autoSanitizedBusy
    ? 'Hệ thống đang bận, vui lòng thử lại sau ít phút.'
    : rawMsg || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.';
  const effectiveCountdown = isWallet ? 0 : Math.max(0, Number(countdownSec) || (isBusyMsg ? 60 : 0));

  const [secondsLeft, setSecondsLeft] = useState(effectiveCountdown);

  useEffect(() => {
    if (!open) return undefined;
    setSecondsLeft(effectiveCountdown);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    document.addEventListener('keydown', onKeyDown);

    let timer = null;
    if (effectiveCountdown > 0) {
      timer = setInterval(() => {
        setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }

    return () => {
      if (timer) clearInterval(timer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, effectiveCountdown, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  const isCoolingDown = effectiveCountdown > 0 && secondsLeft > 0;
  const progressPct =
    effectiveCountdown > 0
      ? Math.min(100, Math.max(0, ((effectiveCountdown - secondsLeft) / effectiveCountdown) * 100))
      : 100;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={onCancel}
        className="absolute inset-0 cursor-default bg-[#071E22]/50 backdrop-blur-[3px] transition-opacity"
      />

      {/* Dialog Card */}
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="exam-error-modal-title"
        aria-describedby="exam-error-modal-desc"
        className="panel-spring-enter relative w-full max-w-md overflow-hidden rounded-3xl border border-[#DCE7E7] bg-white shadow-2xl"
      >
        {/* Top subtle glow */}
        <div
          className="pointer-events-none absolute -top-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full opacity-35 blur-3xl"
          style={{
            background: isWallet
              ? 'radial-gradient(circle, rgba(217,119,6,0.4) 0%, rgba(0,128,128,0.16) 55%, transparent 75%)'
              : 'radial-gradient(circle, rgba(0,128,128,0.36) 0%, rgba(13,148,136,0.16) 55%, transparent 75%)'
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
          {/* Icon */}
          <div
            className={`relative mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border shadow-sm ${
              isWallet
                ? 'border-amber-200 bg-amber-50'
                : 'border-[#C6E2E0] bg-[#F0F9F8]'
            }`}
          >
            {isWallet ? (
              <Wallet className="h-8 w-8 text-amber-600" />
            ) : (
              <AlertTriangle className="h-8 w-8 text-[#008080]" />
            )}
          </div>

          <h2 id="exam-error-modal-title" className="text-lg font-extrabold tracking-tight text-[#0F2429]">
            {isWallet ? title : autoSanitizedBusy ? 'Hệ thống đang bận' : title}
          </h2>

          <p id="exam-error-modal-desc" className="mt-2 text-sm leading-relaxed text-[#475E64]">
            {displayMessage}
          </p>

          {/* 60s Cooldown Bar */}
          {effectiveCountdown > 0 && (
            <div className="mt-4 w-full rounded-xl border border-[#DCE7E7] bg-[#F7FAFA] px-3.5 py-2.5 text-left">
              <div className="flex items-center justify-between text-xs font-bold text-[#0F2429]">
                <span className="inline-flex items-center gap-1.5 text-[#006666]">
                  <Clock className="h-3.5 w-3.5 text-[#008080]" />
                  {isCoolingDown ? 'Tự động sẵn sàng thử lại sau:' : 'Đã sẵn sàng thử lại!'}
                </span>
                <span className="tabular-num text-sm font-semibold text-[#008080]">
                  {isCoolingDown ? `${secondsLeft}s` : '0s'}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#DCE7E7]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#008080] to-[#0D9488] transition-[width] duration-700 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Wallet Clarity Box */}
          <div
            className={`mt-4 flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold ${
              isWallet
                ? 'border-amber-200 bg-amber-50/90 text-amber-900'
                : 'border-[#C6E2E0] bg-[#F0F9F8] text-[#064E4E]'
            }`}
          >
            {isWallet ? (
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            ) : (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#008080]" />
            )}
            <span>{walletNote}</span>
          </div>

          {/* Action Buttons */}
          <div className={`mt-6 grid w-full gap-2.5 ${onRetry || (isWallet && onOpenWallet) ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={onCancel}
              className="ui-motion inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#DCE7E7] bg-white px-4 text-sm font-bold text-[#475E64] hover:bg-[#F4F8F8] hover:text-[#0F2429]"
            >
              <X className="h-4 w-4" />
              Hủy
            </button>

            {isWallet && onOpenWallet ? (
              <button
                type="button"
                onClick={onOpenWallet}
                className="ui-motion inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#008080] to-[#0D9488] px-4 text-sm font-bold text-white shadow-sm hover:from-[#006666] hover:to-[#0F766E]"
              >
                <Wallet className="h-4 w-4" />
                Nạp ví ngay
              </button>
            ) : (
              onRetry && (
                <button
                  type="button"
                  disabled={isCoolingDown}
                  onClick={onRetry}
                  className={`ui-motion inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] px-4 text-sm font-bold text-white shadow-sm ${
                    isCoolingDown
                      ? 'cursor-not-allowed bg-[#9BB7B9]'
                      : 'cursor-pointer bg-gradient-to-r from-[#008080] to-[#0D9488] hover:from-[#006666] hover:to-[#0F766E]'
                  }`}
                >
                  <RefreshCw className="h-4 w-4" />
                  {isCoolingDown ? `Thử lại (${secondsLeft}s)` : 'Thử lại ngay'}
                </button>
              )
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
}
