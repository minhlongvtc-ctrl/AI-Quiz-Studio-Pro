import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  FileText,
  Gift,
  QrCode,
  ShieldCheck,
  Wallet,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DAY_MS = 24 * 60 * 60 * 1000;

function getDismissStorageKey(event) {
  return `event_popup_dismissed:${event.id}:v${event.version || 1}`;
}

function shouldSuppressPopup(event) {
  if (!event || !event.id) return true;
  const key = getDismissStorageKey(event);
  const freq = event.showFrequency || 'once_per_day';

  try {
    if (freq === 'once_per_session') {
      return sessionStorage.getItem(key) === '1';
    }
    if (freq === 'once_per_day') {
      const rawTs = Number(localStorage.getItem(key) || 0);
      return rawTs > 0 && Date.now() - rawTs < DAY_MS;
    }
    // until_registered: chỉ ẩn tạm trong vòng đời mở hiện tại, tải lại trang vẫn nhắc cho tới khi đăng ký
    return false;
  } catch {
    return false;
  }
}

function recordPopupDismissal(event) {
  if (!event || !event.id) return;
  const key = getDismissStorageKey(event);
  const freq = event.showFrequency || 'once_per_day';
  try {
    if (freq === 'once_per_session') {
      sessionStorage.setItem(key, '1');
    } else if (freq === 'once_per_day') {
      localStorage.setItem(key, String(Date.now()));
    }
  } catch {
    // ignore storage restriction
  }
}

function PopupRightIllustration({ preset = 'wallet_gift_3d', imageUrl = '', rewardVnd = 50000 }) {
  const formattedBonus = `${Number(rewardVnd || 0).toLocaleString('vi-VN')}đ`;

  if (imageUrl) {
    return (
      <div className="relative flex h-full w-full items-center justify-center p-4">
        <img
          src={imageUrl}
          alt="Minh họa chương trình ưu đãi"
          className="max-h-[290px] w-auto rounded-2xl object-contain shadow-md"
        />
      </div>
    );
  }

  if (preset === 'exam_studio_pack') {
    return (
      <div className="relative mx-auto w-full max-w-[300px] select-none py-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_18px_38px_rgba(15,23,42,0.09)]">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2440]">
              <FileText className="h-4 w-4 text-[#0D9488]" />
              Studio Đề 3 Cấp
            </span>
            <span className="tabular-num rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              +{formattedBonus}
            </span>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            {[
              { name: 'Tiểu học L1–5', tag: 'TT 27 · Ô ly SVG' },
              { name: 'THCS L6–9', tag: 'CV 7991 · Word OMML' },
              { name: 'THPT L10–12', tag: 'QĐ 764 · Đồ thị SVG' }
            ].map((it) => (
              <div
                key={it.name}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"
              >
                <span className="font-medium text-slate-800">{it.name}</span>
                <span className="text-[11px] text-slate-500">{it.tag}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (preset === 'live_qr_trophy') {
    return (
      <div className="relative mx-auto w-full max-w-[300px] select-none py-4">
        <div className="rounded-2xl border border-slate-200/80 bg-[#0F2440] p-5 text-white shadow-[0_20px_42px_rgba(15,36,64,0.18)]">
          <div className="flex items-center justify-between">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#0F2440]">
              <QrCode className="h-6 w-6" />
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-medium text-amber-200">
              <Award className="h-3.5 w-3.5" />
              Live Arena
            </span>
          </div>
          <div className="mt-4">
            <div className="text-xs text-slate-300">Quà kích hoạt email thật</div>
            <div className="tabular-num mt-0.5 font-heading text-2xl font-semibold text-[#5EEAD4]">
              +{formattedBonus}
            </div>
            <div className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-[11.5px] text-slate-200">
              Tặng kèm <span className="tabular-num font-semibold text-white">3</span> lượt tạo đề AI miễn phí
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Mặc định: wallet_gift_3d (Thẻ Ví +50.000đ + Thẻ Đề thi AI + Huy hiệu kích hoạt)
  return (
    <div className="relative mx-auto w-full max-w-[310px] select-none py-3">
      {/* Thẻ đề thi A4 nghiêng nhẹ phía sau */}
      <div className="-rotate-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_14px_32px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <FileText className="h-4 w-4 text-[#0D9488]" />
            Đề chuẩn Ma trận &amp; OMML
          </span>
          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-800">
            In A4
          </span>
        </div>
        <div className="mt-2.5 space-y-1.5">
          <div className="h-2 w-4/5 rounded-full bg-slate-100" />
          <div className="h-2 w-3/5 rounded-full bg-slate-100" />
        </div>
      </div>

      {/* Thẻ Ví thưởng nổi bật phía trước */}
      <div className="relative z-10 -mt-3 ml-3 rotate-1 rounded-2xl bg-gradient-to-br from-[#0F2440] via-[#16345B] to-[#0F766E] p-5 text-white shadow-[0_20px_44px_rgba(15,36,64,0.22)]">
        <div className="flex items-center justify-between">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-amber-300">
            <Wallet className="h-5 w-5" strokeWidth={1.85} />
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Cộng ví tự động
          </span>
        </div>

        <div className="mt-4">
          <div className="text-xs font-normal text-slate-200">Tặng tự động vào ví mới</div>
          <div className="tabular-num mt-0.5 font-heading text-[28px] font-semibold leading-tight tracking-tight text-amber-300">
            +{formattedBonus}
          </div>
        </div>

        <div className="mt-3.5 flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs">
          <span className="text-slate-200">Lượt dùng thử sẵn có</span>
          <span className="tabular-num font-semibold text-white">+3 lượt miễn phí</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Xây dựng tài liệu HTML cô lập cho Sandboxed <iframe> (Chế độ custom_code — Hàng rào 2 chống XSS).
 * Tự chèn CSP nghiêm ngặt và cầu nối postMessage 10 dòng cho data-event-action="register" | "close".
 */
function buildSandboxedSrcDoc(event) {
  const safeIdJson = JSON.stringify(String(event?.id || ''));
  const cleanCss = String(event?.sanitizedCustomCss ?? event?.customCss ?? '');
  const cleanHtml = String(event?.sanitizedCustomHtml ?? event?.customHtml ?? '');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; script-src 'unsafe-inline';" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: transparent; color: #0f172a; }
  [data-event-action] { cursor: pointer; }
  ${cleanCss}
</style>
</head>
<body>
${cleanHtml}
<script>
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-event-action]') : null;
    if (!btn) return;
    e.preventDefault();
    var act = btn.getAttribute('data-event-action');
    if (act === 'register' || act === 'close') {
      window.parent.postMessage({ type: 'EVENT_POPUP_ACTION', action: act, eventId: ${safeIdJson} }, '*');
    }
  });
</script>
</body>
</html>`;
}

/**
 * Bề mặt hiển thị Popup (dùng chung cho cả Popup thật trên trang khách & Live Preview trong Admin).
 */
export function EventPopupSurface({ event, onRegister, onClose }) {
  const iframeRef = useRef(null);
  const isCustomCode = event?.popupMode === 'custom_code';
  const cfg = event?.popupConfig || {};
  const rewardVnd = Number(event?.rewardVnd) || 0;
  const ctaColor = cfg.ctaColor || '#0D9488';

  const srcDoc = useMemo(() => {
    if (!isCustomCode) return '';
    return buildSandboxedSrcDoc(event);
  }, [isCustomCode, event]);

  useEffect(() => {
    if (!isCustomCode) return undefined;
    const handleMessage = (ev) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) return;
      const data = ev.data;
      if (!data || data.type !== 'EVENT_POPUP_ACTION' || data.eventId !== event?.id) return;
      if (data.action === 'register') {
        onRegister?.();
      } else if (data.action === 'close') {
        onClose?.();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isCustomCode, event?.id, onRegister, onClose]);

  if (isCustomCode) {
    return (
      <div className="relative w-full max-w-[820px] overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo sự kiện"
          className="absolute right-3.5 top-3.5 z-20 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-600 shadow-sm ring-1 ring-slate-200/80 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4.5 w-4.5" />
        </button>
        <iframe
          ref={iframeRef}
          title={event?.name || 'Thông báo sự kiện'}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={srcDoc}
          className="block h-[440px] w-full border-0 sm:h-[420px]"
        />
      </div>
    );
  }

  const trustItems =
    Array.isArray(cfg.trustItems) && cfg.trustItems.length > 0
      ? cfg.trustItems
      : ['Cộng ví tự động', '3 cấp TH–THCS–THPT', 'Xuất Word chuẩn'];

  return (
    <div
      style={{
        backgroundImage:
          'radial-gradient(circle at 100% 0%, rgba(204, 251, 241, 0.55) 0%, transparent 48%), radial-gradient(circle at 0% 100%, rgba(237, 233, 254, 0.5) 0%, transparent 45%)'
      }}
      className="relative w-full max-w-[820px] overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
    >
      {/* Nút đóng × góc trên phải */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng cửa sổ ưu đãi"
        className="absolute right-4 top-4 z-20 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-500 ring-1 ring-slate-200/80 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <X className="h-4.5 w-4.5" />
      </button>

      <div className="grid grid-cols-1 items-center md:grid-cols-12">
        {/* Cột trái (52% ~ 7/12 cột) */}
        <div className="space-y-4 p-6 sm:p-8 md:col-span-7">
          {/* Nhãn thương hiệu + Badge sự kiện */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2">
              <img
                src="/logo.png"
                alt="AI Quiz Studio Pro"
                className="h-7 w-7 rounded-lg object-contain ring-1 ring-slate-200"
              />
              <span className="font-heading text-xs font-semibold text-[#0F2440]">
                AI Quiz <span className="text-[#0D9488]">Studio Pro</span>
              </span>
            </div>
            {cfg.badgeText && (
              <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50/80 px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
                <Gift className="h-3 w-3" />
                {cfg.badgeText}
              </span>
            )}
          </div>

          {/* Tiêu đề lớn 2–3 dòng */}
          <h2 className="tabular-num font-heading text-[24px] font-semibold leading-[1.22] tracking-tight text-[#0F172A] sm:text-[30px]">
            {cfg.headline ||
              (rewardVnd > 0
                ? `Nhận ngay ${rewardVnd.toLocaleString('vi-VN')}đ Ví & 3 lượt tạo đề AI miễn phí`
                : 'Đăng ký nhận ngay 3 lượt tạo đề AI miễn phí')}
          </h2>

          {/* Mô tả ngắn 2 dòng */}
          <p className="text-[14.5px] font-normal leading-relaxed text-slate-600">
            {cfg.description ||
              `Đăng ký bằng email thật và kích hoạt trong 1 phút để hệ thống tự động cộng ${rewardVnd.toLocaleString('vi-VN')}đ vào ví cùng 3 lượt tạo đề trải nghiệm.`}
          </p>

          {/* Nút hành động chính (CTA) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={onRegister}
              style={{ backgroundColor: ctaColor }}
              className="ui-motion inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-6 text-[14.5px] font-medium text-white shadow-sm hover:opacity-92"
            >
              <span className="tabular-num">
                {cfg.ctaLabel ||
                  (rewardVnd > 0
                    ? `Đăng ký nhận ${rewardVnd.toLocaleString('vi-VN')}đ`
                    : 'Đăng ký miễn phí ngay')}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Hàng thông tin tin cậy chân cột trái */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3.5 text-xs font-medium text-slate-500">
            {trustItems.map((item) => (
              <span key={item} className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Cột phải (48% ~ 5/12 cột) */}
        <div className="flex h-full items-center justify-center border-t border-slate-100/80 bg-gradient-to-br from-[#F8FAFC]/80 via-[#FFFBF3]/70 to-[#F0FDFA]/80 p-5 sm:p-6 md:col-span-5 md:border-t-0 md:border-l">
          <PopupRightIllustration
            preset={cfg.illustrationPreset || 'wallet_gift_3d'}
            imageUrl={cfg.imageUrl || ''}
            rewardVnd={rewardVnd}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Modal Popup Sự kiện toàn cục cho khách chưa đăng nhập.
 * Lắng nghe GET /api/events/active + SSE /api/events/active/stream thời gian thực.
 */
export default function EventPopupModal() {
  const { user, loading, authModal, verificationModal, openAuthModal } = useAuth();
  const location = useLocation();
  const [activeEvent, setActiveEvent] = useState(null);
  const [open, setOpen] = useState(false);

  const isExcludedRoute =
    location.pathname.startsWith('/play/') ||
    location.pathname.startsWith('/host/') ||
    location.pathname.startsWith('/verify-email') ||
    location.pathname.startsWith('/admin');

  useEffect(() => {
    let mounted = true;

    const applyIncomingEvent = (nextEvent) => {
      if (!mounted) return;
      setActiveEvent(nextEvent || null);
      window.dispatchEvent(
        new CustomEvent('promo-event:updated', { detail: nextEvent || null })
      );

      if (!nextEvent) {
        setOpen(false);
        return;
      }

      if (!shouldSuppressPopup(nextEvent)) {
        setOpen(true);
      }
    };

    fetch('/api/events/active', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mounted) return;
        const ev = data?.activeEvent ?? data?.event ?? null;
        applyIncomingEvent(ev);
      })
      .catch(() => {});

    let es = null;
    if (typeof EventSource !== 'undefined') {
      try {
        es = new EventSource('/api/events/active/stream');
        es.addEventListener('events_updated', (ev) => {
          try {
            const parsed = JSON.parse(ev.data);
            applyIncomingEvent(parsed?.activeEvent ?? null);
          } catch {
            // ignore malformed payload
          }
        });
      } catch {
        // ignore SSE unsupported error
      }
    }

    return () => {
      mounted = false;
      es?.close();
    };
  }, []);

  useEffect(() => {
    if (!open || user || loading || isExcludedRoute) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        recordPopupDismissal(activeEvent);
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, user, loading, isExcludedRoute, activeEvent]);

  if (
    loading ||
    user ||
    isExcludedRoute ||
    !open ||
    !activeEvent ||
    authModal.open ||
    verificationModal.open
  ) {
    return null;
  }

  const handleDismiss = () => {
    recordPopupDismissal(activeEvent);
    setOpen(false);
  };

  const handleRegisterCta = () => {
    const eventCtx = {
      eventId: activeEvent.id,
      eventSlug: activeEvent.slug,
      name: activeEvent.name,
      rewardVnd: Number(activeEvent.rewardVnd) || 0
    };
    try {
      sessionStorage.setItem('ai_quiz_pending_event', JSON.stringify(eventCtx));
    } catch {
      // ignore sessionStorage error
    }
    recordPopupDismissal(activeEvent);
    setOpen(false);
    openAuthModal('register', '/dashboard', eventCtx);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeEvent.name || 'Chương trình ưu đãi đăng ký mới'}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
      className="panel-spring-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
    >
      <EventPopupSurface
        event={activeEvent}
        onRegister={handleRegisterCta}
        onClose={handleDismiss}
      />
    </div>,
    document.body
  );
}
