import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Atom,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  Mail,
  Play,
  QrCode,
  Scale,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Zap
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import LegalPolicyModal, { LEGAL_CONTACT } from '../components/LegalPolicyModal';
import { useAuth } from '../context/AuthContext';

const MARQUEE_ITEMS = [
  { icon: FileSpreadsheet, label: 'Hỗ trợ PPTX · PDF · DOCX · XLSX' },
  { icon: Sparkles, label: 'AI tự phân tích & tóm tắt bài giảng' },
  { icon: GraduationCap, label: 'Đề Tiểu học L1–5 chuẩn Thông tư 27' },
  { icon: Atom, label: 'Đề THCS L6–9 chuẩn CV 7991 · Word OMML' },
  { icon: Award, label: 'Đề THPT L10–12 & Thi thử TN 2025 (QĐ 764)' },
  { icon: Layers, label: 'Tự vẽ hình Vector SVG chính xác' },
  { icon: QrCode, label: 'Phòng thi QR đồng bộ hội trường' },
  { icon: ShieldCheck, label: 'Đảo đề Server-side · Chống soi F12' },
  { icon: Download, label: 'Xuất đề chuẩn trường học .DOCX / .ZIP' },
  { icon: Award, label: 'Bảng xếp hạng trực tiếp & Xuất CSV' }
];

const HERO_PREVIEW_TABS = [
  {
    id: 'upload',
    step: '01',
    label: 'Tải tài liệu',
    title: 'Đưa bài giảng lên — AI tự phân tích nội dung',
    badge: 'Xử lý nhanh trong vài giây',
    metrics: [
      { k: 'Định dạng hỗ trợ', v: 'PPTX, PDF, DOCX, XLSX' },
      { k: 'Phân tích cấu trúc', v: 'Tự tách ý chính & độ khó' }
    ],
    highlights: [
      'Không cần copy-paste từng trang slide hay giáo án',
      'Giữ nguyên công thức, bảng số liệu và ý trọng tâm',
      'Tự động gợi ý 4 gói bộ đề theo từng mục tiêu lớp học'
    ]
  },
  {
    id: 'proposal',
    step: '02',
    label: 'Chọn gói đề',
    title: 'AI gợi ý sẵn số câu & thời lượng 15s–45s/câu',
    badge: '4 mục tiêu thiết kế sẵn',
    metrics: [
      { k: 'Khởi động / Mini-game', v: '8–12 câu · 15s–20s/câu' },
      { k: 'Đánh giá chuyên sâu', v: '15–30 câu · 30s–45s/câu' }
    ],
    highlights: [
      'Chỉnh sửa trực tiếp câu hỏi, đáp án & thời gian từng câu',
      'Ghim đáp án tổng hợp ("Tất cả đều đúng") luôn ở cuối',
      'Xuất bản in .DOCX / .ZIP trộn nhiều mã đề ngay lập tức'
    ]
  },
  {
    id: 'live',
    step: '03',
    label: 'Thi QR Live',
    title: 'Quét QR vào phòng chờ · Chống gian lận tuyệt đối',
    badge: 'Đồng bộ thời gian thực',
    metrics: [
      { k: 'Bảo mật đề thi', v: 'Đảo đề Server-side · Ẩn đáp án' },
      { k: 'Xếp hạng tự động', v: 'Điểm → Câu đúng → Tốc độ' }
    ],
    highlights: [
      'Thí sinh tải lại trang (F5) vẫn giữ đúng thứ tự câu hỏi',
      'Màn hình Host chiếu hội trường trực quan, tự chuyển câu',
      'Tải ngay bảng điểm chi tiết định dạng CSV (Excel)'
    ]
  }
];

const USE_CASES = [
  {
    id: 'primary',
    label: 'Giáo viên Tiểu học (L1–5)',
    shortLabel: 'Tiểu học L1–5',
    icon: GraduationCap,
    eyebrow: 'Chuẩn CTGDPT 2018 & Thông tư 27',
    headline: 'Soạn trọn bộ đề Toán & Tiếng Việt A4 sẵn sàng in trong vài phút',
    description:
      'Không còn mất hàng giờ căn ô ly, vẽ đồng hồ kim hay biểu đồ trong Word. Hệ thống tự phân bổ 3 mức độ nhận thức và dựng hình minh họa vector SVG sắc nét cho từng khối lớp.',
    bullets: [
      'Đủ 5 khối Lớp 1 đến Lớp 5: đếm vật thể, khối 3D, đồng hồ kim, biểu đồ tranh/cột/quạt tròn, hình học có đường cao.',
      'Định dạng giấy in A4 chuẩn: Ô ly 4 ô (Lớp 1–2) và dòng kẻ ngang chấm (Lớp 2–5), khung Điểm & Nhận xét.',
      'Đi kèm trọn bộ Teacher Pack: Đáp án chi tiết, Ma trận Thông tư 27, Phiếu Đọc thành tiếng, Chính tả Nghe–viết & Rubric chấm văn.'
    ],
    ctaLabel: 'Mở Studio Tiểu học',
    ctaTo: '/primary-studio',
    stats: [
      { value: 'Lớp 1–5', label: 'Toán & Tiếng Việt' },
      { value: '3 Mức độ', label: 'Ma trận Thông tư 27' },
      { value: '100% SVG', label: 'Hình vẽ chuẩn in A4' }
    ]
  },
  {
    id: 'secondary',
    label: 'Giáo viên THCS (L6–9)',
    shortLabel: 'THCS L6–9',
    icon: Atom,
    eyebrow: 'Chuẩn Thông tư 22/2021 & Công văn 7991/BGDĐT-GDTrH',
    headline: 'Soạn trọn bộ đề 8+ môn THCS với công thức Toán–Lí–Hóa sửa được trong Word',
    description:
      'Hỗ trợ đầy đủ Toán, KHTN (Vật lí – Hóa học – Sinh học), Ngữ văn (ngữ liệu ngoài SGK), Tiếng Anh, LS&ĐL, Tin học, Công nghệ, GDCD và luyện thi vào lớp 10 (TT 30/2024). Công thức xuất chuẩn Word Equation (OMML) sắc nét.',
    bullets: [
      'Khóa cứng ma trận 3 mức Biết 40% – Hiểu 30% – Vận dụng 30% và cấu trúc 4 phần (MCQ, Đúng–Sai 4 ý chấm phân tầng 0,1–0,25–0,5–1,0đ, Trả lời ngắn, Tự luận).',
      'Công thức LaTeX & phương trình Hóa học (mhchem) kiểm định cú pháp tự động và xuất thành Office Math Native chỉnh sửa trực tiếp bằng Equation Editor trong Word.',
      'Tự dựng 6 loại hình vẽ vector (đồ thị hàm số, hình học 2D/3D, mạch điện, quang học, biểu đồ) xuất 300 DPI kèm trọn bộ Đề + Đáp án + Ma trận + Bản đặc tả.'
    ],
    ctaLabel: 'Mở Studio THCS (L6–9)',
    ctaTo: '/secondary-studio',
    stats: [
      { value: 'Lớp 6–9', label: 'Đủ 8+ môn & Ôn thi vào 10' },
      { value: 'CV 7991', label: '4 phần · Ma trận & Đặc tả' },
      { value: 'Word OMML', label: 'Công thức sửa được trực tiếp' }
    ]
  },
  {
    id: 'highschool',
    label: 'Giáo viên THPT (L10–12)',
    shortLabel: 'THPT L10–12',
    icon: Award,
    eyebrow: 'Chuẩn CTGDPT 2018 · CV 7991 & Quyết định 764/QĐ-BGDĐT',
    headline: 'Đủ 12 nhóm môn THPT & Chế độ Thi thử Tốt nghiệp THPT 2025',
    description:
      'Bao phủ trọn vẹn Toán, Ngữ văn, Tiếng Anh, Vật lí, Hóa học, Sinh học, Lịch sử, Địa lí, GDKT&PL, Tin học (KHMT/ICT), Công nghệ (Công nghiệp/Nông nghiệp) và nhóm nhận xét. Công thức Giải tích, Hóa hữu cơ xuất chuẩn Word OMML.',
    bullets: [
      'Tích hợp sẵn cấu trúc đề Thi thử Tốt nghiệp THPT 2025 (QĐ 764): Toán 22 câu/90p, Lí–Hóa–Sinh–Địa 28 câu/50p, Sử–GDKT&PL–Công nghệ 28 câu/50p, Tin học 30 câu phân nhánh, Tiếng Anh 40 câu/50p, Ngữ văn 120p.',
      'Hỗ trợ đồ thị hàm bậc 3, đồ thị dao động/sóng cơ hình sin, công thức tích phân/giới hạn/Oxyz và phương trình hữu cơ cân bằng tự động.',
      'Xuất file Word A4 chuẩn Sở GD&ĐT / Trường THPT kèm Đáp án phân tầng TF4, Ma trận và Bản đặc tả.'
    ],
    ctaLabel: 'Mở Studio THPT (L10–12)',
    ctaTo: '/highschool-studio',
    stats: [
      { value: '12 Môn', label: 'Đủ CTGDPT 2018 Lớp 10–12' },
      { value: 'QĐ 764', label: 'Chuẩn Thi TN THPT 2025+' },
      { value: 'Word OMML', label: 'Tích phân & Hóa hữu cơ' }
    ]
  },
  {
    id: 'lecturer',
    label: 'Giảng viên & Đào tạo nội bộ',
    shortLabel: 'Giảng viên',
    icon: Sparkles,
    eyebrow: 'Biến bài giảng thành đề kiểm tra ngay lập tức',
    headline: 'Tải lên Slide hoặc PDF — Có ngay đề đánh giá chống gian lận',
    description:
      'Tận dụng trực tiếp giáo trình PowerPoint, Word, PDF hoặc bảng tính Excel bạn đang có. AI phân tích nội dung, gợi ý nhiều gói bộ đề theo mục tiêu kiểm tra và cho phép xuất đề trộn nhiều mã.',
    bullets: [
      'Tự động phân tích & tóm tắt tài liệu giúp AI xử lý nhanh, bám sát giáo trình và giữ trọn ý trọng tâm.',
      'Trộn câu hỏi & đáp án theo hạt giống từng thí sinh (Seeded Fisher-Yates) tại server, chặn hoàn toàn việc soi đáp án qua DevTools.',
      'Hỗ trợ nhập nhanh bộ đề Word/Excel có sẵn và xuất gói .DOCX / .ZIP nhiều mã đề cho kỳ thi giấy.'
    ],
    ctaLabel: 'Tạo bộ đề từ tài liệu',
    ctaTo: '/studio',
    stats: [
      { value: '4 Định dạng', label: 'PPTX · PDF · DOCX · XLSX' },
      { value: '15s–45s', label: 'Tự tính thời lượng mỗi câu' },
      { value: 'Zero F12', label: 'Ẩn hoàn toàn đáp án ở client' }
    ]
  },
  {
    id: 'event',
    label: 'Ban Tổ Chức Sự kiện & Hội trường',
    shortLabel: 'Sự kiện / QR',
    icon: QrCode,
    eyebrow: 'Mini-game hội trường & Phòng thi đồng bộ',
    headline: 'Khuấy động cả hội trường chỉ bằng 1 mã QR trên màn chiếu',
    description:
      'Sinh viên hoặc khách mời chỉ cần quét QR bằng 4G/Wi-Fi, nhập họ tên vào phòng chờ. Khi Ban Tổ Chức bấm Bắt đầu, toàn bộ hội trường đồng loạt thi đấu và xem bảng xếp hạng trực tiếp.',
    bullets: [
      'Phòng chờ đồng bộ hiển thị danh sách thí sinh tham gia trực tiếp trên màn hình Host.',
      'Tự động chuyển câu khi hết giờ, tính điểm công bằng theo Điểm số → Số câu đúng → Tốc độ trả lời.',
      'Xuất bảng kết quả CSV ngay sau khi kết thúc để vinh danh & trao giải tức thì.'
    ],
    ctaLabel: 'Vào Thư viện mở phòng thi',
    ctaTo: '/dashboard',
    stats: [
      { value: '1 Mã QR', label: 'Quét là vào phòng chờ' },
      { value: 'Live BXH', label: 'Xếp hạng theo tốc độ' },
      { value: '1-Click CSV', label: 'Tải kết quả trao giải' }
    ]
  }
];

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Đưa nội dung đầu vào',
    desc: 'Tải Slide/PDF/Word/Excel, nhập bộ đề có sẵn hoặc chọn môn & khối lớp Tiểu học (L1–5).'
  },
  {
    number: '02',
    title: 'AI đề xuất & tinh chỉnh',
    desc: 'Chọn gói câu hỏi theo mục tiêu, chỉnh sửa nhanh nội dung, thời lượng từng câu hoặc xem trước bản in A4.'
  },
  {
    number: '03',
    title: 'Thi Live QR hoặc Xuất file',
    desc: 'Chiếu mã QR tổ chức thi trực tuyến chống gian lận, hoặc tải ngay gói đề .DOCX / .ZIP và kết quả .CSV.'
  }
];

function useScrollReveal() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, visible];
}

export default function HomeLandingPage() {
  const { user, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [previewTab, setPreviewTab] = useState(HERO_PREVIEW_TABS[0].id);
  const [activeUseCase, setActiveUseCase] = useState(USE_CASES[0].id);
  const [joinCode, setJoinCode] = useState('');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [legalModal, setLegalModal] = useState({ open: false, tab: 'privacy' });

  const openLegal = (tab) => setLegalModal({ open: true, tab });

  const [featuresRef, featuresVisible] = useScrollReveal();
  const [useCasesRef, useCasesVisible] = useScrollReveal();
  const [workflowRef, workflowVisible] = useScrollReveal();
  const [ctaRef, ctaVisible] = useScrollReveal();

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const authParam = searchParams.get('auth');
    if ((authParam === 'login' || authParam === 'register') && !user) {
      const next = searchParams.get('next') || '/dashboard';
      openAuthModal(authParam, next);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user, openAuthModal, setSearchParams]);

  const handleFeatureAction = (authedPath) => {
    if (user) {
      navigate(authedPath);
    } else {
      openAuthModal('register', authedPath);
    }
  };

  const currentPreview =
    HERO_PREVIEW_TABS.find((item) => item.id === previewTab) || HERO_PREVIEW_TABS[0];
  const currentUseCase =
    USE_CASES.find((item) => item.id === activeUseCase) || USE_CASES[0];

  const handleJoinRoom = (e) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    navigate(`/play/${code}`);
  };

  const handleUseCaseKeyDown = (e, idx) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % USE_CASES.length
        : (idx - 1 + USE_CASES.length) % USE_CASES.length;
    setActiveUseCase(USE_CASES[nextIdx].id);
  };

  return (
    <AppShell className="flex flex-col">
      {/* Subtle Determinate Reading Progress Bar */}
      <div
        role="progressbar"
        aria-label="Tiến độ xem trang chủ"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(scrollProgress)}
        className="pointer-events-none fixed left-0 right-0 top-16 z-20 h-[2.5px] bg-transparent"
      >
        <div
          className="h-full bg-gradient-to-r from-[#008080] via-[#0D9488] to-[#2DD4BF] transition-[width] duration-150 ease-out"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <main className="mx-auto flex w-full max-w-[var(--content-max)] flex-1 flex-col gap-10 px-[var(--space-page-x)] py-8 sm:gap-14 sm:py-10">
        {/* 1. HERO SECTION — EduQuiz Airy Light Hero + Teal Mist */}
        <section className="ui-enter relative overflow-hidden rounded-[var(--radius-panel)] border border-[#DCE7E7] bg-gradient-to-br from-white via-[#F6FBFA] to-[#EBF6F5] p-6 text-[#0F2429] shadow-[var(--shadow-card)] sm:p-10 lg:p-12">
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#008080]/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#0D9488]/10 blur-3xl" />

          <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Hero Left */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-3.5 py-1.5 text-xs font-bold text-[#006666]">
                <Sparkles className="h-3.5 w-3.5 text-[#008080]" />
                AI Quiz Studio Pro · Nền tảng tạo đề AI &amp; thi trực tuyến đồng bộ
              </div>

              <div className="space-y-3.5">
                <h1 className="text-3xl font-extrabold leading-[1.18] tracking-tight text-[#0F2429] sm:text-4xl lg:text-[2.65rem]">
                  Từ tài liệu có sẵn đến{' '}
                  <span className="bg-gradient-to-r from-[#008080] to-[#0D9488] bg-clip-text text-transparent">
                    phòng thi QR &amp; đề in A4
                  </span>{' '}
                  chỉ trong 60 giây.
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-[#475E64] sm:text-base">
                  Tải lên Slide, PDF, Word hoặc Excel để AI đề xuất bộ đề bám sát bài giảng, soạn đề
                  Tiểu học (L1–5 · TT 27), THCS (L6–9 · CV 7991) &amp; THPT (L10–12 · QĐ 764) có công thức Word OMML + hình vẽ vector SVG, và mở phòng thi QR
                  chống gian lận — tất cả trên một studio duy nhất.
                </p>
              </div>

              {/* Primary CTAs */}
              {user ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    to="/studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#008080] to-[#0D9488] px-5 text-sm font-bold text-white shadow-sm hover:from-[#006666] hover:to-[#0F766E]"
                  >
                    <Zap className="h-4 w-4" />
                    Tạo bộ đề mới với AI
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/primary-studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-[#DCE7E7] bg-white px-4 text-sm font-semibold text-[#0F2429] hover:border-[#008080]/45 hover:bg-[#F0F9F8]"
                  >
                    <GraduationCap className="h-4 w-4 text-[#008080]" />
                    Tiểu học (L1–5)
                  </Link>
                  <Link
                    to="/secondary-studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-[#DCE7E7] bg-white px-4 text-sm font-semibold text-[#0F2429] hover:border-[#008080]/45 hover:bg-[#F0F9F8]"
                  >
                    <Atom className="h-4 w-4 text-[#008080]" />
                    THCS (L6–9)
                  </Link>
                  <Link
                    to="/highschool-studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-[#DCE7E7] bg-white px-4 text-sm font-semibold text-[#0F2429] hover:border-[#008080]/45 hover:bg-[#F0F9F8]"
                  >
                    <Award className="h-4 w-4 text-[#008080]" />
                    THPT (L10–12)
                  </Link>
                  <Link
                    to="/dashboard"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-[#DCE7E7] bg-white px-4 text-sm font-semibold text-[#475E64] hover:border-[#008080]/45 hover:bg-[#F0F9F8] hover:text-[#0F2429]"
                  >
                    <LayoutDashboard className="h-4 w-4 text-[#008080]" />
                    Thư viện
                  </Link>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openAuthModal('register', '/dashboard')}
                    className="ui-motion inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#008080] to-[#0D9488] px-6 text-sm font-bold text-white shadow-sm hover:from-[#006666] hover:to-[#0F766E]"
                  >
                    <UserPlus className="h-4 w-4" />
                    Đăng ký miễn phí ngay
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login', '/dashboard')}
                    className="ui-motion inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-[#DCE7E7] bg-white px-5 text-sm font-semibold text-[#0F2429] hover:border-[#008080]/45 hover:bg-[#F0F9F8]"
                  >
                    <LogIn className="h-4 w-4 text-[#008080]" />
                    Đăng nhập tài khoản
                  </button>
                </div>
              )}

              {/* Quick Room Join */}
              <form
                onSubmit={handleJoinRoom}
                className="flex max-w-md flex-col gap-2 rounded-xl border border-[#DCE7E7] bg-white p-1.5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-2 px-2.5">
                  <QrCode className="h-4 w-4 shrink-0 text-[#008080]" />
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Có mã phòng? Nhập nhanh (VD: K7M9P2)"
                    maxLength={10}
                    aria-label="Nhập mã phòng thi nhanh"
                    className="w-full bg-transparent py-1.5 text-xs tabular-num font-semibold tracking-wide uppercase text-[#0F2429] placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-[#647A80] focus:outline-none sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="ui-motion inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#0F2429] px-4 text-xs font-bold text-white hover:bg-[#006666]"
                >
                  Vào phòng thi
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>

            {/* Hero Right: EduQuiz-style Browser Window Preview */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white shadow-[var(--shadow-panel)]">
                {/* Subtle Browser Chrome Bar */}
                <div className="flex items-center justify-between border-b border-[#EDF4F4] bg-[#F7FAFA] px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
                  </div>
                  <div className="rounded-md border border-[#E2ECEC] bg-white px-3 py-0.5 font-mono text-[11px] font-medium text-[#647A80]">
                    aiquiz.studio / {currentPreview.id}
                  </div>
                  <span className="w-8" />
                </div>

                <div className="p-5">
                  <div
                    className="grid grid-cols-3 gap-1 rounded-[10px] bg-[#F0F6F6] p-1"
                    role="tablist"
                    aria-label="Xem trước quy trình 3 bước"
                  >
                    {HERO_PREVIEW_TABS.map((item) => {
                      const active = item.id === currentPreview.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setPreviewTab(item.id)}
                          className={`ui-motion cursor-pointer rounded-lg px-2 py-2 text-center text-xs font-bold ${
                            active
                              ? 'bg-[#008080] text-white shadow-xs'
                              : 'text-[#475E64] hover:bg-white/80 hover:text-[#0F2429]'
                          }`}
                        >
                          <span className="mr-1 opacity-75">{item.step}.</span>
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <div key={currentPreview.id} className="panel-spring-enter mt-4 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-[15px] font-bold leading-snug text-[#0F2429]">
                        {currentPreview.title}
                      </h2>
                      <span className="shrink-0 rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-2.5 py-0.5 text-[11px] font-bold text-[#006666]">
                        {currentPreview.badge}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {currentPreview.metrics.map((m) => (
                        <div
                          key={m.k}
                          className="rounded-xl border border-[#E6EFEF] bg-[#F7FAFA] px-3.5 py-2.5"
                        >
                          <div className="text-[11px] font-medium text-[#647A80]">{m.k}</div>
                          <div className="mt-0.5 text-xs font-bold text-[#0F2429]">{m.v}</div>
                        </div>
                      ))}
                    </div>

                    <ul className="space-y-2 border-t border-[#EDF4F4] pt-3">
                      {currentPreview.highlights.map((line) => (
                        <li
                          key={line}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[#475E64]"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#008080]" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. CAPABILITIES MARQUEE */}
        <section aria-label="Điểm nổi bật kỹ thuật" className="landing-marquee-shell overflow-hidden py-1">
          <div className="landing-marquee-track flex w-max items-center gap-3">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={`${item.label}-${idx}`}
                  aria-hidden={idx >= MARQUEE_ITEMS.length}
                  className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#DCE7E7] bg-white px-4 py-2 text-xs font-semibold text-[#0F2429]"
                >
                  <Icon className="h-3.5 w-3.5 text-[#008080]" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. BENTO GRID SHOWCASE */}
        <section
          id="features"
          ref={featuresRef}
          className={`reveal-section scroll-mt-20 space-y-6 ${featuresVisible ? 'is-visible' : ''}`}
        >
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <div className="inline-flex items-center rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#006666]">
                Hệ sinh thái tính năng
              </div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F2429] sm:text-3xl">
                Mọi công cụ soạn đề &amp; tổ chức thi trên một màn hình
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#475E64]">
              Chọn đúng công cụ cho buổi học, kỳ kiểm tra hay sự kiện của bạn — không cần cài thêm phần mềm ngoài.
            </p>
          </div>

          <div className={`reveal-stagger grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 ${featuresVisible ? 'is-visible' : ''}`}>
            {/* Bento Tile 1 (Span 2): AI Tạo Bộ đề */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F0F9F8] text-[#008080]">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-2.5 py-1 text-[11px] font-bold text-[#006666]">
                    PPTX · PDF · DOCX · XLSX
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2429]">
                  AI Tạo Bộ đề theo mục tiêu
                </h3>
                <p className="text-sm leading-relaxed text-[#475E64]">
                  Tải tài liệu bài giảng lên, AI tự động phân tích nội dung và đề xuất nhiều phương án bộ đề kèm thời lượng riêng 15s–45s cho từng câu hỏi.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['Khởi động nhanh', 'Mini-game Hội trường', 'Đánh giá chuyên sâu', 'Prompt riêng'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-[#F4F8F8] px-2.5 py-1 text-[11px] font-semibold text-[#475E64]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EDF4F4] pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/studio')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#008080] hover:text-[#006666]"
                >
                  {user ? 'Mở AI Tạo Bộ đề' : 'Đăng ký để tạo đề AI'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>

            {/* Bento Tile 2 (Span 2): Soạn đề Tiểu học */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F0F9F8] text-[#008080]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-2.5 py-1 text-[11px] font-bold text-[#006666]">
                    Chuẩn Thông tư 27 · Lớp 1–5
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2429]">
                  Studio Soạn Đề Tiểu học &amp; Vector SVG
                </h3>
                <p className="text-sm leading-relaxed text-[#475E64]">
                  Sinh đề Toán &amp; Tiếng Việt đúng ma trận 3 mức độ nhận thức, tự vẽ hình minh họa SVG (đồng hồ kim, khối 3D, biểu đồ, hình học) và xuất phiếu A4 ô ly 4 ô / dòng kẻ ngang kèm trọn bộ tài liệu Giáo viên.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['Phiếu A4 Ô ly', 'Đáp án & Ma trận', 'Phiếu Đọc & Chính tả', 'Rubric TLV'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-[#F4F8F8] px-2.5 py-1 text-[11px] font-semibold text-[#475E64]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EDF4F4] pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/primary-studio')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#008080] hover:text-[#006666]"
                >
                  {user ? 'Soạn đề Tiểu học ngay' : 'Đăng ký để soạn đề Tiểu học'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>

            {/* Bento Tile 3 (Span 2): Studio Soạn Đề THCS (L6–9) */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F0F9F8] text-[#008080]">
                    <Atom className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-2.5 py-1 text-[11px] font-bold text-[#006666]">
                    Chuẩn TT 22 &amp; CV 7991 · Lớp 6–9
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2429]">
                  Studio Soạn Đề THCS (L6–9) &amp; Công thức Word OMML
                </h3>
                <p className="text-sm leading-relaxed text-[#475E64]">
                  Đủ 8+ môn THCS (Toán, KHTN Lí–Hóa–Sinh, Ngữ văn, Tiếng Anh, LS&amp;ĐL, Tin, Công nghệ, GDCD) và luyện thi vào 10. Công thức LaTeX &amp; Hóa học xuất chuẩn Word Equation chỉnh sửa được, kèm Ma trận &amp; Bản đặc tả.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['4 Phần CV 7991', 'Word OMML', 'Đồ thị & Mạch điện SVG', 'Ôn thi Lớp 10'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-[#F4F8F8] px-2.5 py-1 text-[11px] font-semibold text-[#475E64]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EDF4F4] pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/secondary-studio')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#008080] hover:text-[#006666]"
                >
                  {user ? 'Mở Studio THCS (L6–9)' : 'Đăng ký để soạn đề THCS'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>

            {/* Bento Tile: Studio Soạn Đề THPT (L10–12) */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F0F9F8] text-[#008080]">
                    <Award className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-2.5 py-1 text-[11px] font-bold text-[#006666]">
                    CV 7991 &amp; QĐ 764 · Lớp 10–12
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#0F2429]">
                  Studio Soạn Đề THPT (L10–12) &amp; Thi thử TN 2025
                </h3>
                <p className="text-sm leading-relaxed text-[#475E64]">
                  Đủ 12 nhóm môn THPT (Toán, Văn, Anh, Lí, Hóa, Sinh, Sử, Địa, GDKT&amp;PL, Tin học, Công nghệ &amp; nhận xét). Tích hợp chuẩn Thi thử Tốt nghiệp THPT 2025 (22–40 câu), đồ thị bậc 3 &amp; sóng cơ, xuất Word OMML.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['12 Nhóm môn THPT', 'Thi thử TN QĐ 764', 'Đồ thị bậc 3 & Sóng', 'Word OMML'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-[#F4F8F8] px-2.5 py-1 text-[11px] font-semibold text-[#475E64]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EDF4F4] pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/highschool-studio')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#008080] hover:text-[#006666]"
                >
                  {user ? 'Mở Studio THPT (L10–12)' : 'Đăng ký để soạn đề THPT'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>

            {/* Bento Tile 4 (Span 2): Phòng thi Live QR & Anti-cheat (Refined Deep Teal Anchor) */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#0E3A40] bg-gradient-to-br from-[#072429] to-[#0B363C] p-6 text-white shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-white/10 text-[#5EEAD4]">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-[#CCFBF1]">
                    Live Arena · Anti-Cheat
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  Phòng thi QR Đồng bộ &amp; Chống gian lận Server-side
                </h3>
                <p className="text-sm leading-relaxed text-[#CFE5E4]">
                  Mỗi thí sinh nhận một thứ tự câu hỏi &amp; đáp án xáo trộn riêng bằng thuật toán Seeded Fisher-Yates ngay trên server. Loại bỏ hoàn toàn đáp án khỏi payload để chống soi DevTools (F12) và giữ nguyên phiên khi F5.
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <Lock className="h-4 w-4 text-[#5EEAD4]" />
                    <div className="mt-1 text-xs font-bold">Ẩn đáp án F12</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <Clock className="h-4 w-4 text-[#5EEAD4]" />
                    <div className="mt-1 text-xs font-bold">Tự chuyển câu</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <Users className="h-4 w-4 text-[#5EEAD4]" />
                    <div className="mt-1 text-xs font-bold">BXH &amp; Xuất CSV</div>
                  </div>
                </div>
              </div>
              <div className="border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/dashboard')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#5EEAD4] hover:text-white"
                >
                  {user ? 'Mở phòng thi từ Thư viện' : 'Đăng ký để mở phòng thi QR'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>

            {/* Bento Tile 5 (Span 2): Nhập Bộ đề có sẵn */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F0F9F8] text-[#008080]">
                  <FileUp className="h-5 w-5" />
                </span>
                <h3 className="text-base font-extrabold text-[#0F2429]">
                  Nhập Bộ đề có sẵn
                </h3>
                <p className="text-sm leading-relaxed text-[#475E64]">
                  Đã có sẵn ngân hàng câu hỏi Word hoặc Excel? Tải lên để chuyển thành bộ đề trực tuyến và chỉnh sửa chi tiết trong vài giây.
                </p>
              </div>
              <div className="border-t border-[#EDF4F4] pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/import')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#008080] hover:text-[#006666]"
                >
                  {user ? 'Tải bộ đề lên' : 'Đăng ký để nhập đề'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>

            {/* Bento Tile 6 (Span 2): Xuất đề chuẩn trường học */}
            <article className="ui-motion flex flex-col justify-between gap-5 rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:border-[#008080]/40 hover:shadow-[var(--shadow-panel)] lg:col-span-2">
              <div className="space-y-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F0F9F8] text-[#008080]">
                  <FileText className="h-5 w-5" />
                </span>
                <h3 className="text-base font-extrabold text-[#0F2429]">
                  Trộn &amp; Xuất đề .DOCX / .ZIP
                </h3>
                <p className="text-sm leading-relaxed text-[#475E64]">
                  Từ bất kỳ bộ đề nào trong Thư viện, trộn tự động nhiều mã đề kèm đáp án và tải file Word chuẩn trường học để in phát ngay.
                </p>
              </div>
              <div className="border-t border-[#EDF4F4] pt-4">
                <button
                  type="button"
                  onClick={() => handleFeatureAction('/dashboard')}
                  className="ui-motion inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#008080] hover:text-[#006666]"
                >
                  {user ? 'Vào Thư viện Bộ đề' : 'Đăng ký để xuất đề'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          </div>
        </section>

        {/* 4. INTERACTIVE USE-CASE TABS */}
        <section
          id="use-cases"
          ref={useCasesRef}
          className={`reveal-section scroll-mt-20 rounded-[var(--radius-panel)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)] sm:p-8 ${useCasesVisible ? 'is-visible' : ''}`}
        >
          <div className="flex flex-col justify-between gap-4 border-b border-[#EDF4F4] pb-5 lg:flex-row lg:items-end">
            <div>
              <div className="inline-flex items-center rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#006666]">
                Thiết kế cho từng vai trò
              </div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F2429]">
                Bạn đang cần giải quyết bài toán nào hôm nay?
              </h2>
            </div>

            <div
              className="flex flex-wrap gap-1 rounded-[10px] bg-[#F0F6F6] p-1"
              role="tablist"
              aria-label="Chọn nhóm người dùng"
            >
              {USE_CASES.map((uc, idx) => {
                const Icon = uc.icon;
                const active = uc.id === currentUseCase.id;
                return (
                  <button
                    key={uc.id}
                    id={`usecase-tab-${uc.id}`}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls={`usecase-panel-${uc.id}`}
                    onClick={() => setActiveUseCase(uc.id)}
                    onKeyDown={(e) => handleUseCaseKeyDown(e, idx)}
                    className={`ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold sm:text-sm ${
                      active
                        ? 'bg-[#008080] text-white shadow-xs'
                        : 'text-[#475E64] hover:text-[#0F2429]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">{uc.label}</span>
                    <span className="sm:hidden">{uc.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            key={currentUseCase.id}
            id={`usecase-panel-${currentUseCase.id}`}
            role="tabpanel"
            aria-labelledby={`usecase-tab-${currentUseCase.id}`}
            className="panel-spring-enter mt-6 grid grid-cols-1 items-center gap-6 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-8">
              <div className="text-xs font-bold text-[#008080]">{currentUseCase.eyebrow}</div>
              <h3 className="text-xl font-extrabold leading-snug text-[#0F2429] sm:text-2xl">
                {currentUseCase.headline}
              </h3>
              <p className="text-sm leading-relaxed text-[#475E64]">
                {currentUseCase.description}
              </p>
              <ul className="space-y-2.5 pt-1">
                {currentUseCase.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm text-[#0F2429]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#008080]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleFeatureAction(currentUseCase.ctaTo)}
                  className="ui-motion inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#008080] to-[#0D9488] px-5 text-sm font-bold text-white shadow-xs hover:from-[#006666] hover:to-[#0F766E]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {user ? currentUseCase.ctaLabel : 'Đăng ký miễn phí để trải nghiệm'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-4 lg:grid-cols-1">
              {currentUseCase.stats.map((st) => (
                <div
                  key={st.label}
                  className="rounded-2xl border border-[#E2ECEC] bg-[#F7FAFA] p-4"
                >
                  <div className="text-xl font-extrabold text-[#006666]">{st.value}</div>
                  <div className="mt-0.5 text-xs font-medium text-[#475E64]">{st.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. 3-STEP WORKFLOW */}
        <section
          id="workflow"
          ref={workflowRef}
          className={`reveal-section scroll-mt-20 space-y-6 ${workflowVisible ? 'is-visible' : ''}`}
        >
          <div className="text-center">
            <div className="inline-flex items-center rounded-full border border-[#C6E2E0] bg-[#F0F9F8] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#006666]">
              Quy trình tinh gọn
            </div>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F2429]">
              Bắt đầu sử dụng chỉ với 3 bước
            </h2>
          </div>

          <div className={`reveal-stagger grid grid-cols-1 gap-4 md:grid-cols-3 ${workflowVisible ? 'is-visible' : ''}`}>
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-[var(--radius-card)] border border-[#DCE7E7] bg-white p-6 shadow-[var(--shadow-card)]"
              >
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#008080] font-mono text-xs font-bold text-white">
                  {step.number}
                </div>
                <h3 className="mt-4 text-base font-extrabold text-[#0F2429]">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#475E64]">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. CLOSING CTA BANNER — EduQuiz-style Teal Gradient Banner */}
        <section
          ref={ctaRef}
          className={`reveal-section rounded-[var(--radius-panel)] bg-gradient-to-r from-[#006666] via-[#008080] to-[#0D9488] p-6 text-white shadow-[var(--shadow-panel)] sm:p-10 ${ctaVisible ? 'is-visible' : ''}`}
        >
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Sẵn sàng tạo bộ đề đầu tiên của bạn?
              </h2>
              <p className="text-sm text-[#E0F2F1]">
                Bắt đầu ngay với AI Tạo Bộ đề, mở Studio Tiểu học L1–5 hoặc sử dụng sẵn bộ đề mẫu trong Thư viện để mở phòng thi QR thử nghiệm.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {user ? (
                <>
                  <Link
                    to="/studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-white px-5 text-sm font-bold text-[#006666] shadow-sm hover:bg-[#F0F9F8]"
                  >
                    <Sparkles className="h-4 w-4" />
                    Bắt đầu với AI ngay
                  </Link>
                  <Link
                    to="/primary-studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-white/30 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
                  >
                    <GraduationCap className="h-4 w-4" />
                    Soạn đề Tiểu học
                  </Link>
                  <Link
                    to="/secondary-studio"
                    className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-white/30 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
                  >
                    <Atom className="h-4 w-4" />
                    Soạn đề THCS (L6–9)
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuthModal('register', '/dashboard')}
                    className="ui-motion inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-white px-6 text-sm font-bold text-[#006666] shadow-sm hover:bg-[#F0F9F8]"
                  >
                    <UserPlus className="h-4 w-4" />
                    Đăng ký tài khoản miễn phí
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login', '/dashboard')}
                    className="ui-motion inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-white/30 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
                  >
                    <LogIn className="h-4 w-4" />
                    Đăng nhập
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* 7. FOOTER & PHÁP LÝ VIỆT NAM — EduQuiz-style Deep Dark Teal Footer */}
      <footer className="mt-12 border-t border-white/10 bg-[#071E22] text-[#B7D0D1]">
        <div className="mx-auto max-w-[var(--content-max)] px-[var(--space-page-x)] py-12">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            {/* Brand & Legal Compliance Summary */}
            <div className="space-y-3 md:col-span-5">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo.png"
                  alt={LEGAL_CONTACT.brandName}
                  className="h-9 w-9 rounded-[10px] bg-white/95 object-contain p-0.5"
                />
                <div>
                  <div className="text-base font-extrabold tracking-tight text-white">
                    AI Quiz <span className="text-[#5EEAD4]">Studio Pro</span>
                  </div>
                  <div className="text-[11px] font-medium text-[#8FB1B3]">
                    Nền tảng soạn đề AI (Tiểu học, THCS &amp; THPT) và phòng thi QR đồng bộ
                  </div>
                </div>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-[#9BB7B9]">
                {LEGAL_CONTACT.operatorNote}. Tuân thủ <strong className="text-white">Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15</strong>,{' '}
                <strong className="text-white">Luật Sở hữu trí tuệ</strong>, <strong className="text-white">Luật An ninh mạng</strong> và các quy chuẩn kiểm tra đánh giá của Bộ Giáo dục và Đào tạo.
              </p>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B7D0D1]">
                <Mail className="h-3.5 w-3.5 text-[#5EEAD4]" />
                <span>Tiếp nhận yêu cầu dữ liệu &amp; bản quyền:</span>
                <a href={`mailto:${LEGAL_CONTACT.email}`} className="font-bold text-[#5EEAD4] hover:underline">
                  {LEGAL_CONTACT.email}
                </a>
              </div>
            </div>

            {/* Product Links */}
            <div className="space-y-3 md:col-span-3">
              <div className="text-xs font-bold uppercase tracking-wider text-white">
                Tính năng chính
              </div>
              <ul className="space-y-2 text-xs font-medium text-[#B7D0D1]">
                <li>
                  <button
                    type="button"
                    onClick={() => handleFeatureAction('/studio')}
                    className="cursor-pointer transition hover:text-[#5EEAD4]"
                  >
                    AI Tạo Bộ đề từ Slide / PDF / Word
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleFeatureAction('/primary-studio')}
                    className="cursor-pointer transition hover:text-[#5EEAD4]"
                  >
                    Studio Đề Tiểu học (Lớp 1–5 · TT 27)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleFeatureAction('/secondary-studio')}
                    className="cursor-pointer transition hover:text-[#5EEAD4]"
                  >
                    Studio Đề THCS (Lớp 6–9 · CV 7991)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleFeatureAction('/highschool-studio')}
                    className="cursor-pointer transition hover:text-[#5EEAD4]"
                  >
                    Studio Đề THPT (Lớp 10–12 · QĐ 764)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleFeatureAction('/dashboard')}
                    className="cursor-pointer transition hover:text-[#5EEAD4]"
                  >
                    Phòng thi Live QR &amp; Chống gian lận
                  </button>
                </li>
              </ul>
            </div>

            {/* Legal Policy Links */}
            <div className="space-y-3 md:col-span-4">
              <div className="text-xs font-bold uppercase tracking-wider text-white">
                Chính sách &amp; Quy định pháp lý (VN)
              </div>
              <ul className="space-y-2 text-xs font-medium text-[#B7D0D1]">
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('privacy')}
                    className="inline-flex cursor-pointer items-center gap-1.5 transition hover:text-[#5EEAD4]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#5EEAD4]" />
                    Chính sách bảo vệ dữ liệu cá nhân (Luật 91/2025/QH15)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('documents')}
                    className="inline-flex cursor-pointer items-center gap-1.5 transition hover:text-[#5EEAD4]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#5EEAD4]" />
                    Chính sách tài liệu tải lên &amp; Bản quyền (Luật SHTT)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('terms')}
                    className="inline-flex cursor-pointer items-center gap-1.5 transition hover:text-[#5EEAD4]"
                  >
                    <Scale className="h-3.5 w-3.5 text-[#5EEAD4]" />
                    Điều khoản sử dụng, Ví &amp; Hoàn tiền (NĐ 52/2013)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('security')}
                    className="inline-flex cursor-pointer items-center gap-1.5 transition hover:text-[#5EEAD4]"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#5EEAD4]" />
                    Cam kết an toàn thông tin &amp; Chống gian lận thi
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-[11px] text-[#7E9EA0] sm:flex-row">
            <div>© {new Date().getFullYear()} {LEGAL_CONTACT.brandName}. Bảo lưu mọi quyền.</div>
            <div>Chính sách pháp lý có hiệu lực từ {LEGAL_CONTACT.effectiveDate} · Hỗ trợ: {LEGAL_CONTACT.email}</div>
          </div>
        </div>
      </footer>

      <LegalPolicyModal
        open={legalModal.open}
        initialTab={legalModal.tab}
        onClose={() => setLegalModal((prev) => ({ ...prev, open: false }))}
      />
    </AppShell>
  );
}
