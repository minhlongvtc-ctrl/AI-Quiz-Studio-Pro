import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const STAGE_SETS = {
  math_generate: [
    {
      title: 'Hệ thống AI đang phân tích ma trận kiến thức TT 27 & 89/2026...',
      sub: 'Khởi tạo bài toán chuẩn phân số, số thập phân chính xác tuyệt đối và vẽ hình vector SVG.'
    },
    {
      title: 'Đang cân bằng mức độ nhận thức M1 – M2 – M3...',
      sub: 'Tự động bố cục trang A4 và kiểm tra tính duy nhất của từng phương án trắc nghiệm.'
    },
    {
      title: 'Đang hoàn thiện cấu trúc đề và bảng đáp án...',
      sub: 'Chuẩn hóa ma trận kiến thức và sẵn sàng xuất file Word sắc nét.'
    }
  ],
  vietnamese_generate: [
    {
      title: 'Hệ thống AI đang phân tích ma trận kiến thức TT 27 & 89/2026...',
      sub: 'Xây dựng khung bài đọc phù hợp lứa tuổi, tốc độ đọc chuẩn và mục tiêu kiểm tra.'
    },
    {
      title: 'Hệ thống AI đang sáng tác bài đọc & kiểm định chính tả...',
      sub: 'Tự động rà soát quy tắc c/k, g/gh, ng/ngh và tách riêng Phiếu Đọc / Phiếu Chính tả GV.'
    },
    {
      title: 'Đang hoàn thiện cấu trúc đề, rubric và đáp án...',
      sub: 'Sắp xếp câu hỏi đọc hiểu, bài tập viết và ma trận đánh giá chuẩn mực.'
    }
  ],
  reroll: [
    {
      title: 'Hệ thống AI đang biên soạn nội dung thay thế mới...',
      sub: 'Đảm bảo đúng mạch kiến thức, mức độ nhận thức và chuẩn chính tả.'
    },
    {
      title: 'Đang kiểm định lại đáp án & cập nhật cấu trúc đề...',
      sub: 'Đồng bộ Phiếu giáo viên và ma trận TT 27 & 89/2026.'
    }
  ],
  secondary_generate: [
    {
      title: 'Hệ thống AI đang phân tích ma trận TT 22 & Công văn 7991...',
      sub: 'Khởi tạo cấu trúc 4 phần, công thức Toán–Lí–Hóa (LaTeX / mhchem) và hình vẽ vector SVG.'
    },
    {
      title: 'Đang cân bằng 3 mức độ Biết 40% – Hiểu 30% – Vận dụng 30%...',
      sub: 'Kiểm định cú pháp LaTeX, cân bằng phương trình hóa học và xác minh tổng điểm 10,00đ.'
    },
    {
      title: 'Đang hoàn thiện đề thi, đáp án chi tiết, ma trận & bản đặc tả...',
      sub: 'Chuẩn hóa bản in A4 và sẵn sàng xuất file Word Equation (OMML) chỉnh sửa được.'
    }
  ],
  secondary_reroll: [
    {
      title: 'Hệ thống AI đang biên soạn câu hỏi THCS thay thế mới...',
      sub: 'Giữ nguyên mạch kiến thức, thang điểm và kiểm tra lại cú pháp công thức.'
    },
    {
      title: 'Đang cập nhật đáp án & đồng bộ cấu trúc đề 7991...',
      sub: 'Kiểm định tính duy nhất của đáp án và chuẩn hóa hiển thị.'
    }
  ],
  highschool_generate: [
    {
      title: 'Hệ thống AI đang lập ma trận THPT (TT 22 · CV 7991 · QĐ 764)...',
      sub: 'Khởi tạo công thức Giải tích, Vật lí, Hóa học hữu cơ/vô cơ (LaTeX / mhchem) và đồ thị vector.'
    },
    {
      title: 'Đang cân bằng 3 mức Biết 40% – Hiểu 30% – Vận dụng 30%...',
      sub: 'Kiểm định cú pháp LaTeX, cân bằng phương trình hóa học và xác minh tổng điểm 10,00đ.'
    },
    {
      title: 'Đang hoàn thiện đề thi THPT, đáp án chi tiết, ma trận & bản đặc tả...',
      sub: 'Chuẩn hóa trang A4 và sẵn sàng xuất file Word Equation (OMML) chỉnh sửa trực tiếp.'
    }
  ],
  highschool_reroll: [
    {
      title: 'Hệ thống AI đang biên soạn câu hỏi THPT thay thế mới...',
      sub: 'Giữ đúng chuyên đề, thang điểm và kiểm tra lại cú pháp LaTeX / mhchem.'
    },
    {
      title: 'Đang đồng bộ đáp án & cấu trúc đề chuẩn Bộ GD&ĐT...',
      sub: 'Kiểm định tính duy nhất của các phương án và cập nhật bản in A4.'
    }
  ]
};

export default function AiBrainLoader({
  subject = 'vietnamese',
  mode = 'generate',
  retryAttempt = 0,
  onCancel,
  compact = false
}) {
  const stages =
    mode === 'highschool_reroll'
      ? STAGE_SETS.highschool_reroll
      : mode === 'highschool_generate'
        ? STAGE_SETS.highschool_generate
        : mode === 'secondary_reroll'
          ? STAGE_SETS.secondary_reroll
          : mode === 'secondary_generate'
            ? STAGE_SETS.secondary_generate
            : mode === 'reroll'
              ? STAGE_SETS.reroll
              : subject === 'math'
                ? STAGE_SETS.math_generate
                : STAGE_SETS.vietnamese_generate;

  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    setStageIdx(0);
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % stages.length);
    }, 2800);
    return () => clearInterval(timer);
  }, [stages.length, subject, mode]);

  const currentStage = stages[stageIdx] || stages[0];

  return (
    <div
      className={`bg-white rounded-3xl border border-sky-200/80 shadow-sm flex flex-col items-center justify-center text-center relative overflow-hidden ${
        compact ? 'p-6 space-y-3' : 'p-10 sm:p-12 space-y-5'
      }`}
    >
      {/* Nền ánh sáng mềm */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full opacity-35 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(56,189,248,0.55) 0%, rgba(99,102,241,0.28) 55%, transparent 75%)'
        }}
      />

      {/* Bộ não 2 bán cầu SVG + mạch thần kinh & synapse phát sáng */}
      <div className="relative flex items-center justify-center w-28 h-28">
        <span className="ai-orb-halo absolute inset-0 rounded-full" />
        <span
          className="ai-orb-halo absolute inset-2 rounded-full"
          style={{ animationDelay: '0.9s' }}
        />

        <div className="ai-brain-float relative z-10 w-24 h-24 rounded-full bg-gradient-to-br from-sky-50 via-white to-indigo-50 border border-sky-200/90 shadow-lg flex items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className="w-20 h-20"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="Hệ thống AI đang xử lý"
          >
            <defs>
              <linearGradient id="brainGradL" x1="18" y1="22" x2="60" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="55%" stopColor="#1C79C0" />
                <stop offset="100%" stopColor="#4F46E5" />
              </linearGradient>
              <linearGradient id="brainGradR" x1="102" y1="22" x2="60" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#818CF8" />
                <stop offset="55%" stopColor="#4F46E5" />
                <stop offset="100%" stopColor="#0EA5E9" />
              </linearGradient>
              <filter id="synapseGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Bán cầu trái */}
            <path
              d="M57 26C47 22 35 26 30 35C22 37 17 45 19 54C15 62 18 73 26 78C26 88 35 95 45 94C51 94 55 91 57 86V26Z"
              fill="url(#brainGradL)"
              fillOpacity="0.14"
              stroke="url(#brainGradL)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Bán cầu phải */}
            <path
              d="M63 26C73 22 85 26 90 35C98 37 103 45 101 54C105 62 102 73 94 78C94 88 85 95 75 94C69 94 65 91 63 86V26Z"
              fill="url(#brainGradR)"
              fillOpacity="0.14"
              stroke="url(#brainGradR)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Các rãnh nếp nhăn & đường dẫn thần kinh phát sáng */}
            <path
              d="M49 36C41 36 37 42 39 49M48 53C39 52 33 57 34 65M51 71C44 71 39 76 41 83"
              stroke="#1C79C0"
              strokeWidth="2"
              strokeLinecap="round"
              className="ai-neural-path"
            />
            <path
              d="M71 36C79 36 83 42 81 49M72 53C81 52 87 57 86 65M69 71C76 71 81 76 79 83"
              stroke="#4F46E5"
              strokeWidth="2"
              strokeLinecap="round"
              className="ai-neural-path"
              style={{ animationDelay: '0.6s' }}
            />

            {/* Cầu nối giao tiếp giữa 2 bán cầu */}
            <path
              d="M52 44H68M50 60H70M53 76H67"
              stroke="#38BDF8"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="ai-neural-path"
              style={{ animationDelay: '0.3s' }}
            />

            {/* Các điểm Synapse nhấp nháy theo nhịp */}
            <g filter="url(#synapseGlow)">
              <circle cx="40" cy="40" r="3.4" fill="#38BDF8" className="ai-synapse-node" style={{ animationDelay: '0s' }} />
              <circle cx="31" cy="59" r="3.2" fill="#0EA5E9" className="ai-synapse-node" style={{ animationDelay: '0.45s' }} />
              <circle cx="43" cy="79" r="3.4" fill="#6366F1" className="ai-synapse-node" style={{ animationDelay: '0.9s' }} />
              <circle cx="80" cy="40" r="3.4" fill="#818CF8" className="ai-synapse-node" style={{ animationDelay: '0.25s' }} />
              <circle cx="89" cy="59" r="3.2" fill="#38BDF8" className="ai-synapse-node" style={{ animationDelay: '0.7s' }} />
              <circle cx="77" cy="79" r="3.4" fill="#4F46E5" className="ai-synapse-node" style={{ animationDelay: '1.15s' }} />
              <circle cx="60" cy="60" r="3.8" fill="#EF8823" className="ai-synapse-node" style={{ animationDelay: '0.55s' }} />
            </g>
          </svg>
        </div>
      </div>

      {/* Dòng tiêu đề & mô tả xoay vòng mượt */}
      <div className="relative z-10 max-w-lg space-y-1.5">
        <div className="ai-shimmer-text text-base sm:text-lg font-black leading-snug">
          {currentStage.title}
        </div>
        <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed">
          {currentStage.sub}
        </p>
        {retryAttempt > 0 && (
          <p className="text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-100 rounded-full px-3 py-0.5 inline-block mt-1">
            Đang tự động kết nối dự phòng ổn định hơn (lượt {retryAttempt})...
          </p>
        )}
      </div>

      {/* Thanh tiến trình shimmer mượt */}
      <div className="relative z-10 w-64 sm:w-72 h-2 rounded-full bg-gradient-to-r from-sky-100 via-indigo-100 to-sky-100 ai-sweep-bar" />

      {/* Nút Hủy nhỏ gọn */}
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="relative z-10 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 text-xs font-bold transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Hủy
        </button>
      )}
    </div>
  );
}
