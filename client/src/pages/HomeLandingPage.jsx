import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Atom,
  Award,
  ChevronDown,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Mail,
  Menu,
  QrCode,
  RefreshCw,
  Scale,
  ShieldCheck,
  FileText,
  X
} from 'lucide-react';
import LegalPolicyModal, { LEGAL_CONTACT } from '../components/LegalPolicyModal';
import JourneyConnector from '../components/landing/JourneyConnector';
import StepNumberBadge from '../components/landing/StepNumberBadge';
import {
  CtaGiftIllustration,
  FloatingPastelAccent,
  HeroIllustration,
  Step01UploadIllustration,
  Step02SchoolLevelsIllustration,
  Step03LiveQrIllustration,
  Step04ExportWordIllustration
} from '../components/landing/JourneyIllustrations';
import { useAuth } from '../context/AuthContext';
import useScrollProgress from '../hooks/useScrollProgress';
import useScrollReveal from '../hooks/useScrollReveal';

const NAV_ITEMS = [
  { id: 'how-it-works', label: 'Cách hoạt động' },
  { id: 'school-levels', label: 'Cấp học' },
  { id: 'anti-cheat', label: 'Chống gian lận' },
  { id: 'faq', label: 'Hỏi đáp' }
];

const SCHOOL_STUDIO_OPTIONS = [
  {
    id: 'primary',
    title: 'Tiểu học (Lớp 1–5)',
    badge: 'Thông tư 27',
    desc: 'Toán & Tiếng Việt in A4 ô ly, tự vẽ đồng hồ kim, khối 3D, biểu đồ & phiếu Giáo viên.',
    path: '/primary-studio',
    icon: GraduationCap,
    accent: 'bg-[#FEF3C7] text-[#92400E]'
  },
  {
    id: 'secondary',
    title: 'THCS (Lớp 6–9)',
    badge: 'Công văn 7991',
    desc: 'Đủ 8+ môn & ôn vào lớp 10, ma trận 4 phần, công thức Word OMML & hình vẽ 300 DPI.',
    path: '/secondary-studio',
    icon: Atom,
    accent: 'bg-[#DCFCE7] text-[#065F46]'
  },
  {
    id: 'highschool',
    title: 'THPT (Lớp 10–12)',
    badge: 'Quyết định 764',
    desc: '12 nhóm môn CTGDPT 2018 & chế độ Thi thử Tốt nghiệp THPT, đồ thị bậc 3 & sóng cơ.',
    path: '/highschool-studio',
    icon: Award,
    accent: 'bg-[#E0F2FE] text-[#075985]'
  }
];

const ANTI_CHEAT_PILLARS = [
  {
    icon: RefreshCw,
    title: 'Đảo đề riêng trên máy chủ',
    desc: 'Thuật toán Seeded Fisher-Yates sinh thứ tự câu hỏi và đáp án độc lập cho từng học sinh ngay tại server.'
  },
  {
    icon: Lock,
    title: 'Ẩn đáp án khỏi DevTools (F12)',
    desc: 'Payload gửi xuống trình duyệt thí sinh không chứa đáp án đúng, loại bỏ hoàn toàn việc soi mã nguồn.'
  },
  {
    icon: Clock,
    title: 'Giữ nguyên bài làm khi F5',
    desc: 'Mất sóng 4G thoáng qua hoặc tải lại trang vẫn tự động khôi phục đúng câu đang làm và thời gian còn lại.'
  }
];

const FAQ_ITEMS = [
  {
    q: 'Công thức Toán, Lý, Hóa khi xuất ra Word có chỉnh sửa trực tiếp được không?',
    a: 'Có. Hệ thống chuyển đổi trực tiếp sang định dạng Office Math Native (OMML), cho phép thầy cô nhấp đúp và chỉnh sửa bằng Equation Editor sẵn có trong Microsoft Word mà không bị vỡ phông hay mờ như ảnh chụp.'
  },
  {
    q: 'Đề thi tạo ra có bám sát quy định ma trận mới của Bộ GD&ĐT không?',
    a: 'Từng cấp học có Studio chuyên biệt: Tiểu học theo Thông tư 27, THCS theo Thông tư 22 & Công văn 7991 (4 phần, Đúng–Sai chấm phân tầng), và THPT theo Công văn 7991 & Quyết định 764 kèm trọn bộ Ma trận, Bản đặc tả và Đáp án.'
  },
  {
    q: 'Học sinh tham gia phòng thi Live QR có cần tải ứng dụng hay tạo tài khoản không?',
    a: 'Không cần. Học sinh chỉ cần dùng điện thoại có 4G hoặc Wi-Fi quét mã QR trên màn chiếu, nhập họ tên (hoặc mã học sinh) là vào ngay phòng chờ đồng bộ.'
  },
  {
    q: 'Tài khoản mới đăng ký được trải nghiệm những gì?',
    a: 'Mỗi tài khoản mới có sẵn bộ đề mẫu trong Thư viện cùng 3 lượt tạo đề AI miễn phí (và thưởng ví sự kiện nếu đang trong đợt ưu đãi) để thầy cô kiểm chứng toàn bộ quy trình từ tạo đề đến xuất Word.'
  }
];

function extractActiveEvent(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const candidate = payload.event && typeof payload.event === 'object' ? payload.event : payload;
  const reward = Number(candidate.rewardVnd ?? candidate.reward_vnd ?? 0);
  const isActive =
    candidate.active !== false &&
    (Boolean(candidate.id || candidate.slug) || reward > 0);
  if (!isActive || reward <= 0) return null;
  return {
    id: candidate.id || '',
    slug: candidate.slug || '',
    name: candidate.name || '',
    rewardVnd: reward
  };
}

function JourneyStepRow({
  id,
  number,
  align,
  title,
  description,
  illustration,
  actionNode,
  badgeRef,
  contentRef
}) {
  const [rowRef, visible] = useScrollReveal({
    threshold: 0.22,
    rootMargin: '0px 0px -8% 0px',
    once: true
  });

  const isIllustLeft = align === 'illust-left';

  return (
    <div
      id={id}
      ref={rowRef}
      className="relative z-10 scroll-mt-24 pl-15 md:pl-0"
    >
      <div className="grid grid-cols-1 items-center gap-7 md:grid-cols-12 md:gap-10 lg:gap-14">
        {/* Khối Minh họa */}
        <div
          className={`order-2 md:col-span-6 ${
            isIllustLeft
              ? 'md:order-1 story-illust-reveal-left'
              : 'md:order-2 story-illust-reveal-right'
          } ${visible ? 'is-visible' : ''}`}
        >
          {illustration}
        </div>

        {/* Khối Nội dung & Huy hiệu số */}
        <div
          ref={contentRef}
          className={`order-1 md:col-span-6 ${
            isIllustLeft ? 'md:order-2 md:pl-4 lg:pl-8' : 'md:order-1 md:pr-4 lg:pr-8'
          }`}
        >
          {/* Trên mobile huy hiệu neo cố định trên trục dọc lề trái; trên desktop nằm ngay trên tiêu đề */}
          <div className="absolute left-0 top-0.5 md:static md:mb-4">
            <StepNumberBadge
              number={number}
              visible={visible}
              badgeRef={badgeRef}
            />
          </div>

          <div className={`story-content-reveal space-y-3.5 ${visible ? 'is-visible' : ''}`}>
            <h3 className="font-heading text-xl font-semibold leading-snug tracking-[-0.015em] text-[#0F2440] sm:text-2xl">
              {title}
            </h3>
            <p className="max-w-lg text-[15px] font-normal leading-relaxed text-[#52627A]">
              {description}
            </p>
            <div className="pt-1">{actionNode}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomeLandingPage() {
  const { user, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [levelDropdownOpen, setLevelDropdownOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [activeEvent, setActiveEvent] = useState(null);
  const [legalModal, setLegalModal] = useState({ open: false, tab: 'privacy' });
  const [activeStepIdx, setActiveStepIdx] = useState(-1);

  const levelDropdownRef = useRef(null);
  const journeyContainerRef = useRef(null);

  const badge01Ref = useRef(null);
  const badge02Ref = useRef(null);
  const badge03Ref = useRef(null);
  const badge04Ref = useRef(null);

  const content01Ref = useRef(null);
  const content02Ref = useRef(null);
  const content03Ref = useRef(null);
  const content04Ref = useRef(null);

  const stepAnchors = useMemo(
    () => [
      { badgeRef: badge01Ref, contentRef: content01Ref },
      { badgeRef: badge02Ref, contentRef: content02Ref },
      { badgeRef: badge03Ref, contentRef: content03Ref },
      { badgeRef: badge04Ref, contentRef: content04Ref }
    ],
    []
  );

  const { progress: journeyProgress } = useScrollProgress(journeyContainerRef, {
    viewportAnchor: 0.62,
    lerpFactor: 0.24
  });

  const [quoteRef, quoteVisible] = useScrollReveal();
  const [levelsRef, levelsVisible] = useScrollReveal();
  const [antiCheatRef, antiCheatVisible] = useScrollReveal();
  const [faqRef, faqVisible] = useScrollReveal();
  const [ctaRef, ctaVisible] = useScrollReveal();

  // Xử lý mở modal xác thực khi được điều hướng từ ProtectedRoute (?auth=login&next=...)
  useEffect(() => {
    const authParam = searchParams.get('auth');
    if ((authParam === 'login' || authParam === 'register') && !user) {
      const next = searchParams.get('next') || '/dashboard';
      openAuthModal(authParam, next);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user, openAuthModal, setSearchParams]);

  // Tự động kiểm tra sự kiện khuyến mãi đang chạy (/api/events/active) & đồng bộ SSE
  useEffect(() => {
    let mounted = true;
    fetch('/api/events/active', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mounted || !data) return;
        const parsed = extractActiveEvent(data.activeEvent || data.event || data);
        setActiveEvent(parsed);
      })
      .catch(() => {
        // Bỏ qua êm ái khi chưa có sự kiện đang bật
      });

    const onPromoUpdated = (ev) => {
      if (!mounted) return;
      setActiveEvent(extractActiveEvent(ev.detail));
    };
    window.addEventListener('promo-event:updated', onPromoUpdated);

    return () => {
      mounted = false;
      window.removeEventListener('promo-event:updated', onPromoUpdated);
    };
  }, []);

  // Đóng dropdown chọn cấp học ở Bước 02 khi nhấn ra ngoài
  useEffect(() => {
    if (!levelDropdownOpen) return undefined;
    const onOutside = (e) => {
      if (levelDropdownRef.current && !levelDropdownRef.current.contains(e.target)) {
        setLevelDropdownOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setLevelDropdownOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [levelDropdownOpen]);

  // Xác định bước đang xem cho thanh chấm theo dõi bên cạnh phải desktop
  useEffect(() => {
    const stepIds = ['step-01', 'step-02', 'step-03', 'step-04'];
    const updateActiveStep = () => {
      const container = journeyContainerRef.current;
      if (!container) return;
      const cRect = container.getBoundingClientRect();
      const inJourneyZone = cRect.top < window.innerHeight * 0.72 && cRect.bottom > window.innerHeight * 0.25;
      if (!inJourneyZone) {
        setActiveStepIdx(-1);
        return;
      }

      const midLine = window.innerHeight * 0.48;
      let bestIdx = 0;
      let bestDist = Infinity;
      stepIds.forEach((id, idx) => {
        const el = document.getElementById(id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(center - midLine);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      setActiveStepIdx(bestIdx);
    };

    updateActiveStep();
    window.addEventListener('scroll', updateActiveStep, { passive: true });
    window.addEventListener('resize', updateActiveStep, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActiveStep);
      window.removeEventListener('resize', updateActiveStep);
    };
  }, []);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenSignupWithEvent = (redirectTo = '/dashboard') => {
    setMobileMenuOpen(false);
    const eventCtx = activeEvent
      ? {
          eventId: activeEvent.id,
          eventSlug: activeEvent.slug,
          name: activeEvent.name,
          rewardVnd: activeEvent.rewardVnd
        }
      : null;
    if (eventCtx) {
      try {
        sessionStorage.setItem('ai_quiz_pending_event', JSON.stringify(eventCtx));
      } catch {
        // ignore sessionStorage error
      }
    }
    openAuthModal('register', redirectTo, eventCtx);
  };

  const handleProtectedLinkClick = (e, targetPath) => {
    if (!user) {
      e.preventDefault();
      handleOpenSignupWithEvent(targetPath);
    }
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    navigate(`/play/${code}`);
  };

  const openLegal = (tab) => setLegalModal({ open: true, tab });

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#0F2440]">
      {/* 1. THANH ĐIỀU HƯỚNG TỐI GIẢN, THOÁNG SÁNG */}
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Trái: Logo + Tên thương hiệu */}
          <Link
            to="/"
            className="group flex shrink-0 items-center gap-2.5"
            onClick={() => setMobileMenuOpen(false)}
          >
            <img
              src="/logo.png"
              alt="AI Quiz Studio Pro"
              className="h-9 w-9 rounded-xl object-contain ring-1 ring-slate-200/80 transition-transform duration-200 group-hover:scale-105"
            />
            <span className="font-heading text-[16px] font-semibold tracking-tight text-[#0F2440]">
              AI Quiz <span className="text-[#0D9488]">Studio Pro</span>
            </span>
          </Link>

          {/* Giữa: 4 liên kết ngắn gọn cuộn mượt */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng trang chủ">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
                className="ui-motion rounded-xl px-3.5 py-2 text-[14px] font-medium text-[#52627A] hover:bg-slate-50 hover:text-[#0F2440]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Phải: Đăng nhập + Dùng thử miễn phí (hoặc Vào Thư viện khi đã đăng nhập) */}
          <div className="flex items-center gap-2.5">
            {user ? (
              <div className="hidden items-center gap-2.5 sm:flex">
                <Link
                  to="/studio"
                  className="ui-motion rounded-xl px-3.5 py-2 text-[14px] font-medium text-[#52627A] hover:bg-slate-50 hover:text-[#0F2440]"
                >
                  Tạo đề AI
                </Link>
                <Link
                  to="/dashboard"
                  className="ui-motion inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#0D9488] px-4.5 text-[14px] font-medium text-white shadow-xs hover:bg-[#0F766E]"
                >
                  <LayoutDashboard className="h-4 w-4" strokeWidth={1.85} />
                  Vào Thư viện
                </Link>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => openAuthModal('login', '/dashboard')}
                  className="ui-motion cursor-pointer rounded-xl px-3.5 py-2 text-[14px] font-medium text-[#0F2440] hover:bg-slate-50 hover:text-[#0D9488]"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenSignupWithEvent('/dashboard')}
                  className="ui-motion inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0D9488] px-4.5 text-[14px] font-medium text-white shadow-xs hover:bg-[#0F766E]"
                >
                  Dùng thử miễn phí
                </button>
              </div>
            )}

            {/* Nút menu Mobile */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-[#0F2440] hover:bg-slate-50 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Ngăn kéo menu Mobile */}
        {mobileMenuOpen && (
          <div className="ui-enter border-t border-slate-100 bg-white px-4 py-3.5 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Điều hướng di động">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className="rounded-xl px-3.5 py-2.5 text-[14.5px] font-medium text-[#0F2440] hover:bg-slate-50"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:hidden">
              {user ? (
                <>
                  <Link
                    to="/studio"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-medium text-[#0F2440]"
                  >
                    Tạo đề AI
                  </Link>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#0D9488] px-3 text-sm font-medium text-white"
                  >
                    Vào Thư viện
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openAuthModal('login', '/dashboard');
                    }}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-medium text-[#0F2440]"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenSignupWithEvent('/dashboard')}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-[#0D9488] px-3 text-sm font-medium text-white"
                  >
                    Dùng thử miễn phí
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Thanh theo dõi tiến trình 4 bước bên mép phải Desktop (4.4) */}
      <aside
        aria-label="Tiến trình 4 bước"
        className={`fixed right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 rounded-full border border-[#1E3A5F]/12 bg-white/90 px-2 py-3 shadow-sm backdrop-blur-xs transition-opacity duration-300 xl:flex ${
          activeStepIdx >= 0 ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {['01', '02', '03', '04'].map((num, idx) => {
          const isCurrent = activeStepIdx === idx;
          return (
            <button
              key={num}
              type="button"
              onClick={() => scrollToSection(`step-${num}`)}
              title={`Bước ${num}`}
              aria-label={`Đi tới bước ${num}`}
              className={`tabular-num flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[11px] font-semibold transition-all ${
                isCurrent
                  ? 'bg-[#0F2440] text-white shadow-2xs scale-105'
                  : 'text-[#52627A] hover:bg-[#FFFBF3] hover:text-[#0F2440]'
              }`}
            >
              {num}
            </button>
          );
        })}
      </aside>

      {/* 2. HERO SECTION TRÊN NỀN TRẮNG TINH SẠCH (#FFFFFF) */}
      <section className="relative bg-white pt-8 pb-10 sm:pt-12 sm:pb-14 lg:pt-16 lg:pb-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Cột trái: Tiêu đề 3 dòng nhấn từ khóa #F59E0B + Phụ đề + 2 Nút */}
            <div className="ui-enter space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/80 bg-[#FFFBF3] px-3.5 py-1.5 text-xs font-medium text-[#92400E]">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                <span>Chuẩn Thông tư 27 · Công văn 7991 · Quyết định 764</span>
              </div>

              <div className="space-y-4">
                <h1 className="font-heading text-[2.05rem] font-semibold leading-[1.2] tracking-[-0.022em] text-[#0F2440] sm:text-[2.6rem] lg:text-[2.95rem]">
                  Soạn đề chuẩn công văn
                  <br className="hidden sm:inline" />{' '}
                  &amp; thi trực tuyến cho
                  <br className="hidden sm:inline" />{' '}
                  <span className="text-[#F59E0B]">giáo viên Việt</span>
                </h1>

                <p className="max-w-xl text-[15.5px] font-normal leading-relaxed text-[#52627A] sm:text-base">
                  Tải tài liệu hoặc ảnh chụp đề lên để AI dựng trọn bộ đề in A4 có công thức Word OMML, hình vẽ SVG và mở phòng thi Live QR chống gian lận trong vài phút.
                </p>
              </div>

              {/* 2 Nút hành động cạnh nhau */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {user ? (
                  <Link
                    to="/dashboard"
                    className="ui-motion inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#0D9488] px-6 text-[15px] font-medium text-white shadow-sm hover:bg-[#0F766E]"
                  >
                    <LayoutDashboard className="h-4 w-4" strokeWidth={1.85} />
                    Vào Thư viện
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenSignupWithEvent('/dashboard')}
                    className="ui-motion inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#0D9488] px-6 text-[15px] font-medium text-white shadow-sm hover:bg-[#0F766E]"
                  >
                    Dùng thử miễn phí
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => scrollToSection('step-01')}
                  className="ui-motion inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-[15px] font-medium text-[#0F2440] hover:border-[#1E3A5F]/45 hover:bg-[#FFFBF3]"
                >
                  Xem cách hoạt động
                </button>
              </div>

              {/* Ô vào nhanh phòng thi Live cho học sinh có mã phòng */}
              <form
                onSubmit={handleJoinRoom}
                className="flex max-w-md items-center gap-2 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-1.5 transition focus-within:border-[#0D9488] focus-within:bg-white"
              >
                <div className="flex flex-1 items-center gap-2 pl-2.5">
                  <QrCode className="h-4 w-4 shrink-0 text-[#0D9488]" strokeWidth={1.85} />
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={10}
                    placeholder="Học sinh có mã phòng? Nhập mã (VD: K7M9P2)"
                    aria-label="Nhập mã phòng thi trực tuyến"
                    className="tabular-num w-full bg-transparent py-1.5 text-xs font-medium uppercase tracking-wide text-[#0F2440] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#52627A] focus:outline-none sm:text-[13px]"
                  />
                </div>
                <button
                  type="submit"
                  className="ui-motion inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#0F2440] px-3.5 text-xs font-medium text-white hover:bg-[#1E3A5F]"
                >
                  Vào thi
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>

            {/* Cột phải: Minh họa trung tâm */}
            <div className="lg:col-span-6">
              <HeroIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* 3. ĐƯỜNG CHUYỂN NỀN LƯỢN SÓNG MỀM (CLOUD / WAVE DIVIDER #FFFFFF -> #FFFBF3) */}
      <div className="relative -mb-px w-full overflow-hidden bg-white leading-none" aria-hidden="true">
        <svg
          viewBox="0 0 1440 84"
          preserveAspectRatio="none"
          className="block h-12 w-full sm:h-16 lg:h-20"
        >
          <path
            d="M0,36 C240,86 480,4 720,38 C960,72 1200,12 1440,42 L1440,84 L0,84 Z"
            fill="#FFFBF3"
          />
        </svg>
      </div>

      {/* KHU VỰC KỂ CHUYỆN TRÊN NỀN KEM ẤM (#FFFBF3) */}
      <main className="relative bg-[#FFFBF3] pb-20">
        {/* 4. KHU VỰC "CÁCH HOẠT ĐỘNG" DẠNG ZIG-ZAG NỐI ĐƯỜNG NÉT ĐỨT 01 -> 04 */}
        <section
          id="how-it-works"
          className="relative mx-auto max-w-6xl scroll-mt-20 px-4 pt-8 pb-6 sm:px-6 sm:pt-12 lg:px-8"
        >
          {/* Họa tiết viền trang trí lơ lửng (Floating Accents) */}
          <FloatingPastelAccent
            tint="#FEF3C7"
            size={26}
            rotate={-14}
            className="absolute left-6 top-16 hidden lg:block"
          />
          <FloatingPastelAccent
            tint="#DCFCE7"
            size={24}
            rotate={18}
            className="absolute right-10 top-[34%] hidden lg:block"
          />
          <FloatingPastelAccent
            tint="#FFE4E6"
            size={28}
            rotate={-12}
            className="absolute left-8 top-[64%] hidden lg:block"
          />
          <FloatingPastelAccent
            tint="#E0F2FE"
            size={22}
            rotate={15}
            className="absolute right-14 bottom-24 hidden lg:block"
          />

          {/* Tiêu đề giữa trang */}
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-[#0F2440] sm:text-3xl lg:text-[2.1rem]">
              Cách hoạt động
            </h2>
            <p className="mt-2.5 text-[15px] font-normal text-[#52627A] sm:text-base">
              Bốn bước liền mạch từ tài liệu thô trên máy tính đến tờ đề in A4 và phòng thi trực tuyến.
            </p>
          </div>

          {/* Trục hành trình có SVG JourneyConnector vẽ theo cuộn trang */}
          <div
            ref={journeyContainerRef}
            className="relative mt-12 space-y-16 sm:mt-16 md:space-y-28 lg:space-y-32 pb-16 md:pb-24"
          >
            <JourneyConnector
              containerRef={journeyContainerRef}
              stepAnchors={stepAnchors}
              progress={journeyProgress}
            />

            {/* BƯỚC 01 — Hình Trái · Chữ Phải */}
            <JourneyStepRow
              id="step-01"
              number="01"
              align="illust-left"
              badgeRef={badge01Ref}
              contentRef={content01Ref}
              title="Tải tài liệu hoặc ảnh đề"
              description="Đưa file PDF, Word, Excel, Slide hoặc ảnh chụp đề giấy lên. AI tự đọc hiểu cấu trúc, công thức và ý trọng tâm trong vài giây."
              illustration={<Step01UploadIllustration />}
              actionNode={
                <Link
                  to="/studio"
                  onClick={(e) => handleProtectedLinkClick(e, '/studio')}
                  className="ui-motion inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/18 bg-white px-4 py-2.5 text-sm font-medium text-[#0F2440] shadow-2xs hover:border-[#0D9488] hover:text-[#0D9488]"
                >
                  <span>Thử tạo từ tài liệu</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />

            {/* BƯỚC 02 — Chữ Trái · Hình Phải */}
            <JourneyStepRow
              id="step-02"
              number="02"
              align="illust-right"
              badgeRef={badge02Ref}
              contentRef={content02Ref}
              title="Soạn đề chuẩn 3 cấp"
              description="Tự động lập ma trận, bảng đặc tả và đề thi Tiểu học (TT 27), THCS (CV 7991), THPT (QĐ 764) kèm hình vẽ SVG sắc nét."
              illustration={<Step02SchoolLevelsIllustration />}
              actionNode={
                <div className="relative inline-block" ref={levelDropdownRef}>
                  <div className="inline-flex items-center rounded-xl border border-[#1E3A5F]/18 bg-white shadow-2xs">
                    <Link
                      to="/primary-studio"
                      onClick={(e) => handleProtectedLinkClick(e, '/primary-studio')}
                      className="ui-motion inline-flex items-center gap-1.5 rounded-l-xl px-4 py-2.5 text-sm font-medium text-[#0F2440] hover:text-[#0D9488]"
                    >
                      <span>Mở Studio 3 cấp</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setLevelDropdownOpen((v) => !v)}
                      aria-haspopup="menu"
                      aria-expanded={levelDropdownOpen}
                      aria-label="Chọn cấp học cần soạn đề"
                      className="ui-motion inline-flex h-full cursor-pointer items-center border-l border-slate-200 px-2.5 py-2.5 text-[#52627A] hover:text-[#0F2440]"
                    >
                      <ChevronDown className={`h-4 w-4 transition-transform ${levelDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                  </div>

                  {levelDropdownOpen && (
                    <div
                      role="menu"
                      className="panel-spring-enter absolute left-0 top-full z-30 mt-2 w-68 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg"
                    >
                      {SCHOOL_STUDIO_OPTIONS.map((opt) => (
                        <Link
                          key={opt.id}
                          to={opt.path}
                          role="menuitem"
                          onClick={(e) => {
                            setLevelDropdownOpen(false);
                            handleProtectedLinkClick(e, opt.path);
                          }}
                          className="flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-[#FFFBF3]"
                        >
                          <span className="text-xs font-semibold text-[#0F2440]">{opt.title}</span>
                          <span className={`tabular-num rounded-md px-2 py-0.5 text-[10.5px] font-medium ${opt.accent}`}>
                            {opt.badge}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              }
            />

            {/* BƯỚC 03 — Hình Trái · Chữ Phải */}
            <JourneyStepRow
              id="step-03"
              number="03"
              align="illust-left"
              badgeRef={badge03Ref}
              contentRef={content03Ref}
              title="Tổ chức thi Live QR"
              description="Mở phòng thi đồng bộ, học sinh quét QR bằng 4G/Wi-Fi. Hệ thống đảo đề phía máy chủ, ẩn đáp án chống gian lận và giữ tiến độ khi F5."
              illustration={<Step03LiveQrIllustration />}
              actionNode={
                <Link
                  to="/import"
                  onClick={(e) => handleProtectedLinkClick(e, '/import')}
                  className="ui-motion inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/18 bg-white px-4 py-2.5 text-sm font-medium text-[#0F2440] shadow-2xs hover:border-[#0D9488] hover:text-[#0D9488]"
                >
                  <span>Tạo bộ đề &amp; Thi thử</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />

            {/* BƯỚC 04 — Chữ Trái · Hình Phải */}
            <JourneyStepRow
              id="step-04"
              number="04"
              align="illust-right"
              badgeRef={badge04Ref}
              contentRef={content04Ref}
              title="Xuất Word & Bảng điểm"
              description="Tải tệp .docx giữ nguyên công thức Toán gốc (OMML), ma trận in A4 chuẩn và bảng xếp hạng .CSV mở ngay bằng Excel."
              illustration={<Step04ExportWordIllustration />}
              actionNode={
                user ? (
                  <Link
                    to="/dashboard"
                    className="ui-motion inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4.5 py-2.5 text-sm font-medium text-white shadow-2xs hover:bg-[#0F766E]"
                  >
                    <span>Vào Thư viện xuất đề</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenSignupWithEvent('/dashboard')}
                    className="ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0D9488] px-4.5 py-2.5 text-sm font-medium text-white shadow-2xs hover:bg-[#0F766E]"
                  >
                    <span>Dùng thử miễn phí</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )
              }
            />
          </div>
        </section>

        {/* 5. CÂU TRÍCH DẪN NỔI BẬT CĂN GIỮA (CENTERED PULL-QUOTE) */}
        <section
          ref={quoteRef}
          className={`story-content-reveal mx-auto max-w-4xl px-4 py-8 text-center sm:px-6 sm:py-12 ${
            quoteVisible ? 'is-visible' : ''
          }`}
        >
          <figure className="relative mx-auto inline-block max-w-3xl px-6 py-4 sm:px-12">
            {/* Dấu mở ngoặc kép pastel vàng nhạt */}
            <svg
              aria-hidden="true"
              viewBox="0 0 48 40"
              className="pointer-events-none absolute -top-2 left-0 h-9 w-9 text-[#FDE68A] sm:h-12 sm:w-12"
              fill="currentColor"
            >
              <path d="M13.5 4C6.8 9.2 3 16.4 3 24.8C3 31.6 7.4 36 13.2 36C18.5 36 22.4 32.2 22.4 27C22.4 22.1 18.8 18.6 14.2 18.6C13.2 18.6 12.1 18.8 11.4 19.1C12.2 14.3 15.6 9.8 20.4 6.8L13.5 4ZM37.5 4C30.8 9.2 27 16.4 27 24.8C27 31.6 31.4 36 37.2 36C42.5 36 46.4 32.2 46.4 27C46.4 22.1 42.8 18.6 38.2 18.6C37.2 18.6 36.1 18.8 35.4 19.1C36.2 14.3 39.6 9.8 44.4 6.8L37.5 4Z" />
            </svg>

            <blockquote className="relative z-10 font-heading text-xl font-semibold italic leading-relaxed tracking-[-0.015em] text-[#0F2440] sm:text-2xl lg:text-[1.75rem]">
              “Dễ dùng, chuẩn xác và tiết kiệm hàng giờ soạn đề!”
            </blockquote>

            {/* Dấu đóng ngoặc kép pastel vàng nhạt */}
            <svg
              aria-hidden="true"
              viewBox="0 0 48 40"
              className="pointer-events-none absolute -bottom-2 right-0 h-9 w-9 rotate-180 text-[#FDE68A] sm:h-12 sm:w-12"
              fill="currentColor"
            >
              <path d="M13.5 4C6.8 9.2 3 16.4 3 24.8C3 31.6 7.4 36 13.2 36C18.5 36 22.4 32.2 22.4 27C22.4 22.1 18.8 18.6 14.2 18.6C13.2 18.6 12.1 18.8 11.4 19.1C12.2 14.3 15.6 9.8 20.4 6.8L13.5 4ZM37.5 4C30.8 9.2 27 16.4 27 24.8C27 31.6 31.4 36 37.2 36C42.5 36 46.4 32.2 46.4 27C46.4 22.1 42.8 18.6 38.2 18.6C37.2 18.6 36.1 18.8 35.4 19.1C36.2 14.3 39.6 9.8 44.4 6.8L37.5 4Z" />
            </svg>
          </figure>
        </section>

        {/* DẢI 3 CẤP HỌC NGẮN GỌN (#school-levels) */}
        <section
          id="school-levels"
          ref={levelsRef}
          className={`story-content-reveal mx-auto max-w-6xl scroll-mt-24 px-4 pt-10 sm:px-6 lg:px-8 ${
            levelsVisible ? 'is-visible' : ''
          }`}
        >
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-heading text-xl font-semibold tracking-[-0.015em] text-[#0F2440] sm:text-2xl">
                Studio chuyên biệt cho từng cấp học
              </h2>
              <p className="mt-1 text-sm text-[#52627A]">
                Mỗi cấp học tuân thủ đúng văn bản hướng dẫn đánh giá định kỳ hiện hành.
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {SCHOOL_STUDIO_OPTIONS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="ui-motion flex flex-col justify-between rounded-2xl border border-[#1E3A5F]/10 bg-white p-5 shadow-[0_8px_24px_rgba(15,36,64,0.04)] hover:-translate-y-0.5 hover:border-[#0D9488]/40"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFFBF3] text-[#0F2440] ring-1 ring-[#1E3A5F]/10">
                        <Icon className="h-5 w-5" strokeWidth={1.8} />
                      </span>
                      <span className={`tabular-num rounded-lg px-2.5 py-1 text-xs font-medium ${item.accent}`}>
                        {item.badge}
                      </span>
                    </div>
                    <h3 className="font-heading text-[17px] font-semibold text-[#0F2440]">
                      {item.title}
                    </h3>
                    <p className="text-sm font-normal leading-relaxed text-[#52627A]">
                      {item.desc}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-3.5">
                    <Link
                      to={item.path}
                      onClick={(e) => handleProtectedLinkClick(e, item.path)}
                      className="ui-motion inline-flex items-center gap-1.5 text-sm font-medium text-[#0D9488] hover:text-[#0F766E]"
                    >
                      <span>Mở {item.title}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* KHỐI CHỐNG GIAN LẬN NGẮN GỌN (#anti-cheat) */}
        <section
          id="anti-cheat"
          ref={antiCheatRef}
          className={`story-content-reveal mx-auto max-w-6xl scroll-mt-24 px-4 pt-14 sm:px-6 lg:px-8 ${
            antiCheatVisible ? 'is-visible' : ''
          }`}
        >
          <div className="rounded-3xl border border-[#1E3A5F]/10 bg-white p-6 shadow-[0_10px_30px_rgba(15,36,64,0.04)] sm:p-8">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488]">
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.9} />
                  <span>Kiến trúc thi trực tuyến công bằng</span>
                </div>
                <h2 className="mt-1 font-heading text-xl font-semibold tracking-[-0.015em] text-[#0F2440] sm:text-2xl">
                  Chống gian lận ngay từ phía máy chủ
                </h2>
              </div>
              <Link
                to="/dashboard"
                onClick={(e) => handleProtectedLinkClick(e, '/dashboard')}
                className="ui-motion inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-[#0F2440] hover:border-[#0D9488] hover:text-[#0D9488] sm:self-auto"
              >
                <span>Mở phòng thi Live QR</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
              {ANTI_CHEAT_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div key={pillar.title} className="space-y-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0D9488]">
                      <Icon className="h-4.5 w-4.5" strokeWidth={1.85} />
                    </span>
                    <h3 className="font-heading text-[15.5px] font-semibold text-[#0F2440]">
                      {pillar.title}
                    </h3>
                    <p className="text-sm font-normal leading-relaxed text-[#52627A]">
                      {pillar.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* HỎI ĐÁP NHANH (#faq) */}
        <section
          id="faq"
          ref={faqRef}
          className={`story-content-reveal mx-auto max-w-3xl scroll-mt-24 px-4 pt-14 sm:px-6 lg:px-8 ${
            faqVisible ? 'is-visible' : ''
          }`}
        >
          <div className="text-center">
            <h2 className="font-heading text-xl font-semibold tracking-[-0.015em] text-[#0F2440] sm:text-2xl">
              Câu hỏi thường gặp
            </h2>
          </div>

          <div className="mt-6 space-y-2.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-[#1E3A5F]/10 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="font-heading text-[15px] font-semibold text-[#0F2440]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#52627A] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#0D9488]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-5 py-3.5 text-sm font-normal leading-relaxed text-[#52627A]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. THẺ CTA CUỐI TRANG DẠNG GRADIENT PASTEL ẤM ÁP + HÌNH OVERLAP */}
        <section
          ref={ctaRef}
          className={`story-content-reveal mx-auto max-w-6xl px-4 pt-20 sm:px-6 lg:px-8 ${
            ctaVisible ? 'is-visible' : ''
          }`}
        >
          <div
            style={{
              background: 'linear-gradient(110deg, #FFE4E6 0%, #FEF3C7 55%, #DCFCE7 100%)'
            }}
            className="relative rounded-[28px] border border-[#1E3A5F]/10 px-6 py-8 shadow-[0_18px_48px_rgba(15,36,64,0.07)] sm:px-10 sm:py-10 lg:px-12"
          >
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              {/* Cột trái: Tiêu đề động theo /api/events/active + Mô tả + Nút CTA */}
              <div className="space-y-4 lg:col-span-7">
                {user ? (
                  <>
                    <h2 className="font-heading text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#0F2440] sm:text-3xl">
                      Sẵn sàng tạo đề in A4 hoặc mở phòng thi Live QR?
                    </h2>
                    <p className="max-w-xl text-[15px] font-normal leading-relaxed text-[#52627A]">
                      Toàn bộ bộ đề AI, Studio 3 cấp học và phòng thi trực tuyến của bạn đã sẵn sàng trong Thư viện.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link
                        to="/dashboard"
                        className="ui-motion inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#0D9488] px-6 text-[15px] font-medium text-white shadow-sm hover:bg-[#0F766E]"
                      >
                        <LayoutDashboard className="h-4 w-4" strokeWidth={1.85} />
                        Vào Thư viện
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        to="/studio"
                        className="ui-motion inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#0F2440]/15 bg-white/85 px-5 text-[15px] font-medium text-[#0F2440] hover:bg-white"
                      >
                        Tạo đề từ tài liệu
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="font-heading text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#0F2440] sm:text-3xl">
                      {activeEvent ? (
                        <>
                          Đăng ký ngay và nhận{' '}
                          <span className="tabular-num text-[#0F766E]">
                            {activeEvent.rewardVnd.toLocaleString('vi-VN')}đ
                          </span>{' '}
                          ví miễn phí!
                        </>
                      ) : (
                        <>
                          Đăng ký ngay và nhận{' '}
                          <span className="tabular-num text-[#0F766E]">3</span> lượt tạo đề miễn phí!
                        </>
                      )}
                    </h2>
                    <p className="max-w-xl text-[15px] font-normal leading-relaxed text-[#52627A]">
                      {activeEvent
                        ? 'Khởi tạo tài khoản giáo viên trong 30 giây, kích hoạt ưu đãi ví tự động và trải nghiệm trọn vẹn xuất Word OMML cùng phòng thi Live QR.'
                        : 'Khởi tạo tài khoản giáo viên trong 30 giây, có sẵn bộ đề mẫu trong Thư viện để thử xuất Word OMML và mở phòng thi Live QR ngay lập tức.'}
                    </p>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenSignupWithEvent('/dashboard')}
                        className="ui-motion inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#0D9488] px-6 text-[15px] font-medium text-white shadow-sm hover:bg-[#0F766E]"
                      >
                        Dùng thử miễn phí
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Cột phải: Hình minh họa hơi vượt nhẹ mép trên khung gradient (Overlapping effect) */}
              <div className="lg:col-span-5 lg:-mt-16">
                <CtaGiftIllustration
                  rewardVnd={activeEvent?.rewardVnd || 0}
                  isLoggedIn={Boolean(user)}
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 7. FOOTER PHÁP LÝ & LIÊN KẾT SẢN PHẨM */}
      <footer className="border-t border-slate-200/80 bg-[#0F2440] text-slate-300">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            {/* Thương hiệu & Tuân thủ pháp lý */}
            <div className="space-y-3 md:col-span-5">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo.png"
                  alt={LEGAL_CONTACT.brandName}
                  className="h-9 w-9 rounded-xl bg-white/95 object-contain p-0.5"
                />
                <div>
                  <div className="font-heading text-base font-semibold tracking-tight text-white">
                    AI Quiz <span className="text-[#5EEAD4]">Studio Pro</span>
                  </div>
                  <div className="text-xs font-normal text-slate-400">
                    Nền tảng soạn đề AI 3 cấp học &amp; phòng thi QR đồng bộ
                  </div>
                </div>
              </div>

              <p className="max-w-md text-xs font-normal leading-relaxed text-slate-300/90">
                {LEGAL_CONTACT.operatorNote}. Tuân thủ{' '}
                <strong className="font-medium text-white">Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15</strong>,{' '}
                <strong className="font-medium text-white">Luật Sở hữu trí tuệ</strong>,{' '}
                <strong className="font-medium text-white">Luật An ninh mạng</strong> và các quy chuẩn kiểm tra đánh giá của Bộ Giáo dục và Đào tạo.
              </p>

              <div className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <Mail className="h-3.5 w-3.5 text-[#5EEAD4]" />
                <span>Liên hệ dữ liệu &amp; bản quyền:</span>
                <a
                  href={`mailto:${LEGAL_CONTACT.email}`}
                  className="font-medium text-[#5EEAD4] hover:underline"
                >
                  {LEGAL_CONTACT.email}
                </a>
              </div>
            </div>

            {/* Liên kết các Route chính */}
            <div className="space-y-3 md:col-span-3">
              <div className="font-heading text-xs font-semibold uppercase tracking-wider text-white">
                Công cụ Studio
              </div>
              <ul className="space-y-2 text-xs font-normal text-slate-300">
                <li>
                  <Link
                    to="/studio"
                    onClick={(e) => handleProtectedLinkClick(e, '/studio')}
                    className="transition hover:text-[#5EEAD4]"
                  >
                    AI Tạo đề từ tài liệu (/studio)
                  </Link>
                </li>
                <li>
                  <Link
                    to="/primary-studio"
                    onClick={(e) => handleProtectedLinkClick(e, '/primary-studio')}
                    className="transition hover:text-[#5EEAD4]"
                  >
                    Studio Tiểu học L1–5 (TT 27)
                  </Link>
                </li>
                <li>
                  <Link
                    to="/secondary-studio"
                    onClick={(e) => handleProtectedLinkClick(e, '/secondary-studio')}
                    className="transition hover:text-[#5EEAD4]"
                  >
                    Studio THCS L6–9 (CV 7991)
                  </Link>
                </li>
                <li>
                  <Link
                    to="/highschool-studio"
                    onClick={(e) => handleProtectedLinkClick(e, '/highschool-studio')}
                    className="transition hover:text-[#5EEAD4]"
                  >
                    Studio THPT L10–12 (QĐ 764)
                  </Link>
                </li>
                <li>
                  <Link
                    to="/import"
                    onClick={(e) => handleProtectedLinkClick(e, '/import')}
                    className="transition hover:text-[#5EEAD4]"
                  >
                    Nhập &amp; Trộn bộ đề có sẵn
                  </Link>
                </li>
                <li>
                  <Link
                    to="/dashboard"
                    onClick={(e) => handleProtectedLinkClick(e, '/dashboard')}
                    className="transition hover:text-[#5EEAD4]"
                  >
                    Thư viện &amp; Phòng thi Live QR
                  </Link>
                </li>
              </ul>
            </div>

            {/* Chính sách Pháp lý Việt Nam */}
            <div className="space-y-3 md:col-span-4">
              <div className="font-heading text-xs font-semibold uppercase tracking-wider text-white">
                Chính sách &amp; Quy định pháp lý (VN)
              </div>
              <ul className="space-y-2 text-xs font-normal text-slate-300">
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('privacy')}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-left transition hover:text-[#5EEAD4]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" />
                    <span>Chính sách bảo vệ dữ liệu cá nhân (Luật 91/2025/QH15)</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('documents')}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-left transition hover:text-[#5EEAD4]"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" />
                    <span>Chính sách tài liệu tải lên &amp; Bản quyền (Luật SHTT)</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('terms')}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-left transition hover:text-[#5EEAD4]"
                  >
                    <Scale className="h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" />
                    <span>Điều khoản sử dụng, Ví &amp; Hoàn tiền (NĐ 52/2013)</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('security')}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-left transition hover:text-[#5EEAD4]"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" />
                    <span>Cam kết an toàn thông tin &amp; Chống gian lận thi</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-[11px] text-slate-400 sm:flex-row">
            <div>
              © <span className="tabular-num">{new Date().getFullYear()}</span> {LEGAL_CONTACT.brandName}. Bảo lưu mọi quyền.
            </div>
            <div>
              Chính sách pháp lý có hiệu lực từ{' '}
              <span className="tabular-num">{LEGAL_CONTACT.effectiveDate}</span> · Hỗ trợ: {LEGAL_CONTACT.email}
            </div>
          </div>
        </div>
      </footer>

      <LegalPolicyModal
        open={legalModal.open}
        initialTab={legalModal.tab}
        onClose={() => setLegalModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
