import React from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  QrCode,
  ShieldCheck,
  Wifi
} from 'lucide-react';

/**
 * Họa tiết hình vuông nhỏ bo góc nghiêng nhẹ kèm vệt bóng pastel lơ lửng
 * (Floating Accents trang trí khoảng trống theo phong cách vẽ tay hiện đại).
 */
export function FloatingPastelAccent({
  tint = '#FEF3C7',
  size = 26,
  rotate = 14,
  className = ''
}) {
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size, '--accent-rot': `${rotate}deg` }}
      className={`journey-accent-drift pointer-events-none select-none ${className}`}
    >
      <div
        className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-[7px]"
        style={{ backgroundColor: tint }}
      />
      <div className="relative h-full w-full rounded-[7px] border-[1.5px] border-[#1E3A5F]/45 bg-white/40" />
    </div>
  );
}

/**
 * 1. Minh họa Hero: Tờ đề thi A4 chuẩn + Khung mã QR Live + Huy hiệu 3 cấp học
 * nổi bồng bềnh trên các mảng tròn pastel ấm áp.
 */
export function HeroIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-[490px] select-none py-4">
      {/* Các mảng tròn pastel mềm phía sau */}
      <svg
        viewBox="0 0 480 420"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
        fill="none"
      >
        <circle cx="252" cy="212" r="168" fill="#FFFBEB" />
        <circle cx="145" cy="135" r="88" fill="#FFE4E6" opacity="0.65" />
        <circle cx="348" cy="278" r="96" fill="#DCFCE7" opacity="0.72" />
        <circle cx="356" cy="112" r="54" fill="#FEF3C7" opacity="0.9" />
        {/* Đường quỹ đạo nét đứt trang trí */}
        <circle
          cx="252"
          cy="212"
          r="188"
          stroke="#1E3A5F"
          strokeOpacity="0.14"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        {/* Các chấm nhỏ cân bằng bố cục */}
        <circle cx="64" cy="240" r="5" fill="#F59E0B" opacity="0.75" />
        <circle cx="424" cy="176" r="6" fill="#0D9488" opacity="0.65" />
        <rect
          x="74"
          y="78"
          width="18"
          height="18"
          rx="5"
          transform="rotate(-14 74 78)"
          fill="#FEF3C7"
          stroke="#1E3A5F"
          strokeOpacity="0.45"
          strokeWidth="1.4"
        />
      </svg>

      {/* Khối thẻ nổi trung tâm */}
      <div className="journey-float relative z-10 mx-auto max-w-[430px] pt-2">
        {/* Tờ đề thi A4 chính */}
        <div className="relative rounded-[24px] border border-[#1E3A5F]/14 bg-white p-5 shadow-[0_20px_50px_rgba(15,36,64,0.09)] sm:p-6">
          {/* Header tờ đề */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                <GraduationCap className="h-5 w-5" strokeWidth={1.85} />
              </span>
              <div>
                <div className="text-[11px] font-medium text-[#52627A]">
                  Đề kiểm tra định kỳ · Mã đề <span className="tabular-num font-semibold text-[#0F2440]">104</span>
                </div>
                <div className="font-heading text-sm font-semibold text-[#0F2440]">
                  Toán &amp; KHTN — Chuẩn Ma trận Bộ GD&amp;ĐT
                </div>
              </div>
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
              In A4 · OMML
            </span>
          </div>

          {/* Câu hỏi + Hình vẽ Vector SVG mẫu */}
          <div className="mt-4 grid grid-cols-12 items-center gap-3.5">
            <div className="col-span-7 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-md bg-[#FFFBF3] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                <span className="tabular-num font-semibold">Câu 12</span> · Mức Vận dụng
              </div>
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-slate-200/90" />
                <div className="h-2.5 w-4/5 rounded-full bg-slate-200/75" />
              </div>
              {/* 4 Đáp án trắc nghiệm */}
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {[
                  { label: 'A. 24 cm²', active: false },
                  { label: 'B. 36 cm²', active: true },
                  { label: 'C. 42 cm²', active: false },
                  { label: 'D. 48 cm²', active: false }
                ].map((opt) => (
                  <div
                    key={opt.label}
                    className={`tabular-num rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      opt.active
                        ? 'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-slate-200/80 bg-slate-50/70 text-[#52627A]'
                    }`}
                  >
                    {opt.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Khung hình học Vector SVG tự sinh */}
            <div className="col-span-5 rounded-2xl border border-[#1E3A5F]/10 bg-[#FFFBF3] p-3">
              <svg viewBox="0 0 120 100" className="h-24 w-full" fill="none">
                {/* Lưới nhẹ */}
                <line x1="12" y1="84" x2="108" y2="84" stroke="#CBD5E1" strokeWidth="1" />
                <line x1="22" y1="14" x2="22" y2="90" stroke="#CBD5E1" strokeWidth="1" />
                {/* Tam giác có đường cao nét đứt */}
                <polygon
                  points="26,80 98,80 54,24"
                  fill="#FEF3C7"
                  fillOpacity="0.65"
                  stroke="#0F2440"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <line
                  x1="54"
                  y1="24"
                  x2="54"
                  y2="80"
                  stroke="#0D9488"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <rect x="54" y="73" width="7" height="7" stroke="#0D9488" strokeWidth="1.2" />
                <circle cx="54" cy="24" r="2.8" fill="#F59E0B" />
                <circle cx="26" cy="80" r="2.5" fill="#0F2440" />
                <circle cx="98" cy="80" r="2.5" fill="#0F2440" />
                <text x="49" y="18" fontSize="9" fontWeight="600" fill="#0F2440">A</text>
                <text x="16" y="92" fontSize="9" fontWeight="600" fill="#0F2440">B</text>
                <text x="98" y="92" fontSize="9" fontWeight="600" fill="#0F2440">C</text>
                <text x="58" y="56" fontSize="8.5" fontWeight="600" fill="#0F766E">h</text>
              </svg>
              <div className="mt-1 text-center text-[10px] font-medium text-[#52627A]">
                Hình Vector SVG 300 DPI
              </div>
            </div>
          </div>

          {/* Thanh ma trận 3 mức độ */}
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
            <span className="font-medium text-[#52627A]">Ma trận chuẩn:</span>
            <div className="tabular-num flex items-center gap-2 font-medium text-[#0F2440]">
              <span className="rounded bg-amber-100/80 px-1.5 py-0.5 text-amber-900">Biết 40%</span>
              <span className="rounded bg-sky-100/80 px-1.5 py-0.5 text-sky-900">Hiểu 30%</span>
              <span className="rounded bg-emerald-100/80 px-1.5 py-0.5 text-emerald-900">VD 30%</span>
            </div>
          </div>
        </div>

        {/* Thẻ nổi góc trái dưới: 3 cấp học Việt Nam */}
        <div className="-mt-5 ml-2 inline-flex items-center gap-2.5 rounded-2xl border border-[#1E3A5F]/12 bg-white px-3.5 py-2.5 shadow-[0_12px_28px_rgba(15,36,64,0.08)] sm:-ml-5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#0F766E]">
            <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="leading-tight">
            <div className="text-xs font-semibold text-[#0F2440]">Đủ chuẩn 3 cấp học</div>
            <div className="tabular-num text-[11px] text-[#52627A]">TT 27 · CV 7991 · QĐ 764</div>
          </div>
        </div>

        {/* Thẻ nổi góc phải dưới: Phòng thi Live QR */}
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[#1E3A5F]/12 bg-[#0F2440] px-4 py-3 text-white shadow-[0_16px_34px_rgba(15,36,64,0.16)] sm:absolute sm:-bottom-5 sm:-right-4 sm:mt-0 sm:w-[228px]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0F2440]">
              <QrCode className="h-6 w-6" strokeWidth={1.85} />
            </span>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Phòng Live QR
              </div>
              <div className="tabular-num text-xs font-semibold text-white">
                38 học sinh đang thi
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 2. Minh họa Bước 01: Tải tài liệu hoặc ảnh đề
 */
export function Step01UploadIllustration() {
  return (
    <div className="journey-float relative mx-auto w-full max-w-[420px] select-none py-3">
      {/* Đốm nền pastel */}
      <div className="pointer-events-none absolute -left-4 top-4 h-44 w-44 rounded-full bg-[#FEF3C7]/75" />
      <div className="pointer-events-none absolute bottom-2 right-2 h-36 w-36 rounded-full bg-[#FFE4E6]/60" />

      <div className="relative z-10 rounded-[24px] border border-[#1E3A5F]/12 bg-white p-5 shadow-[0_16px_40px_rgba(15,36,64,0.07)]">
        {/* Các tệp nguồn đầu vào */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { ext: 'PDF', bg: 'bg-rose-50 border-rose-200 text-rose-700' },
            { ext: 'DOCX', bg: 'bg-sky-50 border-sky-200 text-sky-700' },
            { ext: 'PPTX', bg: 'bg-amber-50 border-amber-200 text-amber-800' },
            { ext: 'ẢNH ĐỀ', bg: 'bg-emerald-50 border-emerald-200 text-emerald-800' }
          ].map((item) => (
            <div
              key={item.ext}
              className={`rounded-xl border px-2 py-2.5 text-center text-[11px] font-semibold ${item.bg}`}
            >
              {item.ext}
            </div>
          ))}
        </div>

        {/* Khung quét & tách cấu trúc câu hỏi */}
        <div className="mt-4 rounded-2xl border border-dashed border-[#1E3A5F]/25 bg-[#FFFBF3] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0F2440]">Đang nhận diện cấu trúc &amp; công thức</span>
            <span className="tabular-num font-semibold text-[#0D9488]">100%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1E3A5F]/10">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-[#0D9488] to-[#F59E0B]" />
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl border border-[#1E3A5F]/10 bg-white px-3 py-2">
              <div className="text-[#52627A]">Ý trọng tâm tách được</div>
              <div className="tabular-num mt-0.5 font-semibold text-[#0F2440]">24 chủ điểm</div>
            </div>
            <div className="rounded-xl border border-[#1E3A5F]/10 bg-white px-3 py-2">
              <div className="text-[#52627A]">Công thức Toán / Hóa</div>
              <div className="tabular-num mt-0.5 font-semibold text-[#0F766E]">Chuẩn LaTeX</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 3. Minh họa Bước 02: Soạn đề chuẩn 3 cấp (TT 27, CV 7991, QĐ 764 + SVG)
 */
export function Step02SchoolLevelsIllustration() {
  const levels = [
    {
      grade: 'Tiểu học · Lớp 1–5',
      rule: 'Thông tư 27',
      detail: 'Phiếu A4 ô ly, đồng hồ kim & khối 3D SVG',
      pillBg: 'bg-[#FEF3C7] text-[#92400E]',
      dot: 'bg-[#F59E0B]'
    },
    {
      grade: 'THCS · Lớp 6–9',
      rule: 'Công văn 7991',
      detail: '4 phần chuẩn, mạch điện & hình học 300 DPI',
      pillBg: 'bg-[#DCFCE7] text-[#065F46]',
      dot: 'bg-[#0D9488]'
    },
    {
      grade: 'THPT · Lớp 10–12',
      rule: 'Quyết định 764',
      detail: '12 môn & Thi thử TN, đồ thị bậc 3 & sóng cơ',
      pillBg: 'bg-[#E0F2FE] text-[#075985]',
      dot: 'bg-[#0284C7]'
    }
  ];

  return (
    <div className="journey-float relative mx-auto w-full max-w-[420px] select-none py-3">
      <div className="pointer-events-none absolute -right-3 top-2 h-44 w-44 rounded-full bg-[#DCFCE7]/75" />
      <div className="pointer-events-none absolute bottom-0 left-2 h-36 w-36 rounded-full bg-[#FEF3C7]/80" />

      <div className="relative z-10 space-y-2.5 rounded-[24px] border border-[#1E3A5F]/12 bg-white p-5 shadow-[0_16px_40px_rgba(15,36,64,0.07)]">
        <div className="flex items-center justify-between pb-1">
          <span className="font-heading text-xs font-semibold text-[#0F2440]">
            Ma trận &amp; Bản đặc tả tự động theo cấp
          </span>
          <span className="tabular-num rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#52627A]">
            Lớp 1 → 12
          </span>
        </div>

        {levels.map((lv) => (
          <div
            key={lv.grade}
            className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-[#FFFDF9] p-3 transition hover:border-[#1E3A5F]/20"
          >
            <div className="flex items-start gap-2.5">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${lv.dot}`} />
              <div>
                <div className="text-xs font-semibold text-[#0F2440]">{lv.grade}</div>
                <div className="mt-0.5 text-[11px] text-[#52627A]">{lv.detail}</div>
              </div>
            </div>
            <span className={`tabular-num shrink-0 rounded-lg px-2 py-1 text-[10.5px] font-semibold ${lv.pillBg}`}>
              {lv.rule}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 4. Minh họa Bước 03: Tổ chức thi Live QR & Chống gian lận Server-side
 */
export function Step03LiveQrIllustration() {
  return (
    <div className="journey-float relative mx-auto w-full max-w-[420px] select-none py-3">
      <div className="pointer-events-none absolute left-2 top-2 h-44 w-44 rounded-full bg-[#E0F2FE]/75" />
      <div className="pointer-events-none absolute bottom-2 right-4 h-36 w-36 rounded-full bg-[#FEF3C7]/75" />

      <div className="relative z-10 rounded-[24px] border border-[#1E3A5F]/12 bg-white p-5 shadow-[0_16px_40px_rgba(15,36,64,0.07)]">
        <div className="grid grid-cols-12 items-center gap-4">
          {/* Cột mã QR phòng chờ */}
          <div className="col-span-5 rounded-2xl border border-[#1E3A5F]/12 bg-[#FFFBF3] p-3 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-xl border border-[#1E3A5F]/15 bg-white text-[#0F2440] shadow-xs">
              <QrCode className="h-13 w-13" strokeWidth={1.6} />
            </div>
            <div className="mt-2 text-[10px] font-medium text-[#52627A]">Mã phòng Live</div>
            <div className="tabular-num font-heading text-sm font-semibold tracking-wider text-[#0F2440]">
              K7M9P2
            </div>
          </div>

          {/* Cột bảo mật chống gian lận */}
          <div className="col-span-7 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
              <Wifi className="h-3.5 w-3.5 text-[#0D9488]" />
              Quét bằng 4G hoặc Wi-Fi
            </div>

            <div className="space-y-2">
              {[
                'Đảo câu & đáp án riêng từng học sinh',
                'Ẩn tuyệt đối đáp án khỏi F12 DevTools',
                'Tải lại trang (F5) vẫn giữ nguyên bài làm'
              ].map((txt) => (
                <div key={txt} className="flex items-start gap-2 text-xs text-[#0F2440]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" strokeWidth={1.9} />
                  <span>{txt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 5. Minh họa Bước 04: Xuất Word (.docx OMML) & Bảng điểm (.CSV Excel)
 */
export function Step04ExportWordIllustration() {
  return (
    <div className="journey-float relative mx-auto w-full max-w-[420px] select-none py-3">
      <div className="pointer-events-none absolute -left-2 bottom-2 h-40 w-40 rounded-full bg-[#FFE4E6]/70" />
      <div className="pointer-events-none absolute right-0 top-2 h-40 w-40 rounded-full bg-[#DCFCE7]/70" />

      <div className="relative z-10 space-y-3 rounded-[24px] border border-[#1E3A5F]/12 bg-white p-5 shadow-[0_16px_40px_rgba(15,36,64,0.07)]">
        {/* Thẻ file Word OMML */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-sky-50/60 p-3.5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-sky-700 shadow-xs">
              <FileText className="h-5 w-5" strokeWidth={1.85} />
            </span>
            <div>
              <div className="text-xs font-semibold text-[#0F2440]">De_Kiem_Tra_4_Ma.docx</div>
              <div className="text-[11px] text-[#52627A]">Công thức Toán Word OMML sửa trực tiếp</div>
            </div>
          </div>
          <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 shadow-2xs">
            .DOCX
          </span>
        </div>

        {/* Thẻ Bảng điểm Excel CSV */}
        <div className="rounded-2xl border border-emerald-100 bg-[#FFFDF9] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2440]">
              <FileSpreadsheet className="h-4 w-4 text-[#0D9488]" strokeWidth={1.85} />
              Bang_Diem_Lop_12A1.csv
            </div>
            <span className="text-[11px] font-medium text-[#0F766E]">Mở ngay bằng Excel</span>
          </div>

          <div className="space-y-1.5 text-xs">
            {[
              { rank: '01', name: 'Nguyễn Minh Anh', score: '9,75đ', time: '14p 20s' },
              { rank: '02', name: 'Trần Hoàng Nam', score: '9,50đ', time: '15p 05s' }
            ].map((row) => (
              <div
                key={row.rank}
                className="tabular-num flex items-center justify-between rounded-xl bg-slate-50 px-3 py-1.5 text-[11.5px]"
              >
                <span className="font-medium text-[#0F2440]">
                  <span className="mr-2 text-[#52627A]">#{row.rank}</span>
                  {row.name}
                </span>
                <span className="font-semibold text-[#0F766E]">
                  {row.score} <span className="font-normal text-[#52627A]">· {row.time}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 6. Minh họa Thẻ CTA Cuối trang (Overlapping Pastel Card Illustration)
 */
export function CtaGiftIllustration({ rewardVnd = 0, isLoggedIn = false }) {
  const hasBonus = Number(rewardVnd) > 0;
  const formattedVnd = hasBonus ? `${Number(rewardVnd).toLocaleString('vi-VN')}đ` : '3 lượt';

  return (
    <div className="relative mx-auto w-full max-w-[300px] select-none">
      <svg
        viewBox="0 0 280 230"
        className="h-auto w-full drop-shadow-[0_16px_28px_rgba(15,36,64,0.10)]"
        fill="none"
        aria-hidden="true"
      >
        {/* Vầng sáng tròn phía sau */}
        <circle cx="148" cy="122" r="88" fill="#FFFFFF" fillOpacity="0.72" />

        {/* Tờ đề A4 nghiêng nhẹ phía sau */}
        <g transform="rotate(-7 110 115)">
          <rect
            x="54"
            y="34"
            width="126"
            height="156"
            rx="16"
            fill="#FFFDF9"
            stroke="#0F2440"
            strokeWidth="1.75"
          />
          <rect x="72" y="54" width="54" height="8" rx="4" fill="#FEF3C7" />
          <rect x="72" y="72" width="90" height="5" rx="2.5" fill="#E2E8F0" />
          <rect x="72" y="84" width="76" height="5" rx="2.5" fill="#E2E8F0" />
          <rect x="72" y="102" width="88" height="36" rx="8" fill="#F0FDFA" stroke="#0D9488" strokeWidth="1.2" />
          <path d="M84 128 L104 110 L124 124 L146 108" stroke="#0D9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Thẻ quà tặng ví / lượt miễn phí nổi phía trước */}
        <g transform="rotate(4 176 136)">
          <rect
            x="104"
            y="86"
            width="148"
            height="102"
            rx="18"
            fill="#0F2440"
          />
          <circle cx="132" cy="116" r="14" fill="#F59E0B" />
          <path
            d="M127 116.5L130.5 120L137.5 112.5"
            stroke="#0F2440"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="154"
            y="114"
            fontSize="10.5"
            fontWeight="500"
            fill="#CBD5E1"
            style={{ fontFamily: 'var(--font-app-body)' }}
          >
            {isLoggedIn ? 'Sẵn sàng sử dụng' : hasBonus ? 'Quà tặng ví mới' : 'Tài khoản mới'}
          </text>
          <text
            x="154"
            y="131"
            fontSize="15"
            fontWeight="600"
            fill="#FDE68A"
            style={{ fontFamily: 'var(--font-app-heading)', fontVariantNumeric: 'tabular-nums' }}
          >
            {isLoggedIn ? 'Studio Pro' : `+${formattedVnd}`}
          </text>
          <rect x="120" y="150" width="114" height="22" rx="7" fill="#1E3A5F" />
          <text
            x="177"
            y="165"
            textAnchor="middle"
            fontSize="10"
            fontWeight="500"
            fill="#CCFBF1"
            style={{ fontFamily: 'var(--font-app-body)' }}
          >
            {isLoggedIn ? 'In A4 · Live QR' : 'Kích hoạt tức thì'}
          </text>
        </g>

        {/* Ngôi sao 4 cánh vector vẽ tay (không dùng emoji) */}
        <path
          d="M226 36 L229.5 46.5 L240 50 L229.5 53.5 L226 64 L222.5 53.5 L212 50 L222.5 46.5 Z"
          fill="#F59E0B"
        />
        <circle cx="44" cy="150" r="6" fill="#0D9488" opacity="0.8" />
        <rect
          x="232"
          y="194"
          width="15"
          height="15"
          rx="4"
          transform="rotate(18 232 194)"
          fill="#FEF3C7"
          stroke="#0F2440"
          strokeWidth="1.4"
        />
      </svg>
    </div>
  );
}
