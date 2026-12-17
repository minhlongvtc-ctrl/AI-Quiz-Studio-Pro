import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import NeuralBrainCanvas from './NeuralBrainCanvas';

const GENERATE_STAGE_REGIONS = ['prefrontal', 'semantic', 'synthesis'];
const REROLL_STAGE_REGIONS = ['vector', 'synthesis'];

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
  ],
  image_exam_parse: [
    {
      title: 'Hệ thống AI Vision đang đọc bố cục & định vị hình vẽ từng trang đề thi...',
      sub: 'Nhận diện tiêu đề 2 cột, số câu hỏi, lưới đáp án và cắt phóng to cận cảnh từng đồ thị / bảng biến thiên.'
    },
    {
      title: 'Đang giải ngược phương trình toán học & dựng lại đồ thị, BBT vector sắc nét...',
      sub: 'Đọc điểm cực trị, tiệm cận, giao trục rồi đối chiếu trực quan ngược với ảnh gốc để tự hiệu chỉnh chính xác.'
    },
    {
      title: 'Đang kiểm định đáp án & hoàn thiện bản xem trước Web + .docx...',
      sub: 'Chuẩn hóa công thức \\dfrac, vectơ chuẩn SGK và chuẩn bị giao diện xác nhận lần cuối.'
    }
  ],
  image_apply_answers: [
    {
      title: 'Hệ thống AI đang đọc file đáp án bạn vừa tải lên...',
      sub: 'Hỗ trợ trích xuất đáp án từ Word, PDF, Excel, TXT hoặc ảnh chụp bảng đáp án.'
    },
    {
      title: 'Đang đối chiếu & cập nhật trực tiếp lên bản đề Web App...',
      sub: 'Ưu tiên 100% đáp án người dùng tải lên và đánh dấu câu còn thiếu để bạn kiểm tra.'
    }
  ],
  image_doc_ocr: [
    {
      title: 'Hệ thống AI Vision đang đọc nội dung từng trang ảnh tài liệu...',
      sub: 'Nhận diện tiêu đề, bảng biểu, danh sách và công thức Toán–Lí–Hóa chuẩn LaTeX.'
    },
    {
      title: 'Đang ghép nối các trang & biên tập Markdown cô đọng...',
      sub: 'Tối ưu hóa ngữ cảnh học liệu để bạn nhập Prompt và tạo bộ đề chính xác nhất.'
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
    STAGE_SETS[mode] ||
    (mode === 'reroll'
      ? STAGE_SETS.reroll
      : subject === 'math'
        ? STAGE_SETS.math_generate
        : STAGE_SETS.vietnamese_generate);

  const [stageIdx, setStageIdx] = useState(0);
  const [burstSignal, setBurstSignal] = useState(0);

  const isReroll = mode.includes('reroll');
  const stageRegions = isReroll ? REROLL_STAGE_REGIONS : GENERATE_STAGE_REGIONS;
  const activeRegion = stageRegions[stageIdx % stageRegions.length];

  useEffect(() => {
    setStageIdx(0);
    setBurstSignal((prev) => prev + 1);
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % stages.length);
      setBurstSignal((prev) => prev + 1);
    }, 2800);
    return () => clearInterval(timer);
  }, [stages.length, subject, mode]);

  const currentStage = stages[stageIdx] || stages[0];

  return (
    <div
      className={`bg-white rounded-[var(--radius-panel)] border border-[#DCE7E7] shadow-[var(--shadow-card)] flex flex-col items-center justify-center text-center relative overflow-hidden ${
        compact ? 'p-5 sm:p-6 space-y-2.5' : 'px-6 py-8 sm:px-10 sm:py-10 space-y-4'
      }`}
    >
      {/* Nền ánh sáng mềm */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full opacity-35 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(0,128,128,0.34) 0%, rgba(13,148,136,0.16) 55%, transparent 75%)'
        }}
      />

      {/* Bộ não mạng nơ-ron 3D tương tác (tách từ Cortex Cognition) */}
      <div
        className={`relative z-10 w-full flex items-center justify-center ${
          compact ? 'max-w-[210px] h-[130px]' : 'max-w-[300px] h-[220px]'
        }`}
      >
        <NeuralBrainCanvas
          activeRegion={activeRegion}
          burstSignal={burstSignal}
          speedMultiplier={isReroll ? 1.35 : 1.15}
          pulseRate={isReroll ? 0.09 : 0.075}
          compact={compact}
          ariaLabel="Hệ thống AI đang xử lý"
        />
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
          <p className="text-[11px] font-semibold text-[#006666] bg-[#F0F9F8] border border-[#C6E2E0] rounded-full px-3 py-0.5 inline-block mt-1">
            Đang tự động kết nối dự phòng ổn định hơn (lượt {retryAttempt})...
          </p>
        )}
      </div>

      {/* Thanh tiến trình shimmer mượt */}
      <div className="relative z-10 w-64 sm:w-72 h-2 rounded-full bg-gradient-to-r from-[#DFF2F0] via-[#B2DFDB] to-[#DFF2F0] ai-sweep-bar" />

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
