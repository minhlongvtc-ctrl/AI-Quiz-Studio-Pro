import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import AiStatusPill from '../AiStatusPill';

const STAGE_SETS = {
  math_generate: [
    {
      contextKey: 'exam_matrix',
      title: 'Đang tạo ma trận đề thi TT 27 & 89/2026...',
      sub: 'Khởi tạo bài toán chuẩn phân số, số thập phân chính xác tuyệt đối và vẽ hình vector SVG.'
    },
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn câu hỏi & cân bằng mức độ M1 – M2 – M3...',
      sub: 'Tự động bố cục trang A4 và kiểm tra tính duy nhất của từng phương án trắc nghiệm.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang chuẩn hóa công thức & hoàn thiện bảng đáp án...',
      sub: 'Chuẩn hóa ma trận kiến thức và sẵn sàng xuất file Word sắc nét.'
    }
  ],
  vietnamese_generate: [
    {
      contextKey: 'exam_matrix',
      title: 'Đang tạo ma trận kiến thức TT 27 & 89/2026...',
      sub: 'Xây dựng khung bài đọc phù hợp lứa tuổi, tốc độ đọc chuẩn và mục tiêu kiểm tra.'
    },
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn bài đọc & kiểm định chính tả...',
      sub: 'Tự động rà soát quy tắc c/k, g/gh, ng/ngh và tách riêng Phiếu Đọc / Phiếu Chính tả GV.'
    },
    {
      contextKey: 'save_changes',
      title: 'Đang hoàn thiện cấu trúc đề, rubric và đáp án...',
      sub: 'Sắp xếp câu hỏi đọc hiểu, bài tập viết và ma trận đánh giá chuẩn mực.'
    }
  ],
  reroll: [
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn câu hỏi thay thế mới...',
      sub: 'Đảm bảo đúng mạch kiến thức, mức độ nhận thức và chuẩn chính tả.'
    },
    {
      contextKey: 'save_changes',
      title: 'Đang kiểm định lại đáp án & cập nhật cấu trúc đề...',
      sub: 'Đồng bộ Phiếu giáo viên và ma trận TT 27 & 89/2026.'
    }
  ],
  secondary_generate: [
    {
      contextKey: 'exam_matrix',
      title: 'Đang tạo ma trận đề thi THCS (TT 22 · CV 7991)...',
      sub: 'Khởi tạo cấu trúc 4 phần, công thức Toán–Lí–Hóa (LaTeX / mhchem) và hình vẽ vector SVG.'
    },
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn câu hỏi Biết 40% – Hiểu 30% – Vận dụng 30%...',
      sub: 'Kiểm định cú pháp LaTeX, cân bằng phương trình hóa học và xác minh tổng điểm 10,00đ.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang chuẩn hóa công thức toán & sẵn sàng xuất Word OMML...',
      sub: 'Hoàn thiện đề thi, đáp án chi tiết, ma trận và bản đặc tả chuẩn in ấn A4.'
    }
  ],
  secondary_reroll: [
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn câu hỏi THCS thay thế mới...',
      sub: 'Giữ nguyên mạch kiến thức, thang điểm và kiểm tra lại cú pháp công thức.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang cập nhật đáp án & chuẩn hóa công thức đề 7991...',
      sub: 'Kiểm định tính duy nhất của đáp án và chuẩn hóa hiển thị.'
    }
  ],
  highschool_generate: [
    {
      contextKey: 'exam_matrix',
      title: 'Đang tạo ma trận THPT (TT 22 · CV 7991 · QĐ 764)...',
      sub: 'Khởi tạo công thức Giải tích, Vật lí, Hóa học hữu cơ/vô cơ và đồ thị vector.'
    },
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn câu hỏi Biết – Hiểu – Vận dụng chuẩn cấu trúc...',
      sub: 'Kiểm định cú pháp LaTeX, cân bằng phương trình và xác minh tổng điểm 10,00đ.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang chuẩn hóa công thức toán & bảng biến thiên chuẩn SGK...',
      sub: 'Hoàn thiện đề thi THPT, đáp án chi tiết, ma trận & bản đặc tả xuất Word OMML.'
    }
  ],
  highschool_reroll: [
    {
      contextKey: 'exam_generate',
      title: 'Đang biên soạn câu hỏi THPT thay thế mới...',
      sub: 'Giữ đúng chuyên đề, thang điểm và kiểm tra lại cú pháp LaTeX / mhchem.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang đồng bộ đáp án & chuẩn hóa công thức chuẩn Bộ GD&ĐT...',
      sub: 'Kiểm định tính duy nhất của các phương án và cập nhật bản in A4.'
    }
  ],
  image_exam_parse: [
    {
      contextKey: 'exam_matrix',
      title: 'Đang đọc bố cục & định vị hình vẽ từng trang đề thi...',
      sub: 'Nhận diện tiêu đề 2 cột, số câu hỏi, lưới đáp án và cắt phóng to cận cảnh từng đồ thị / bảng biến thiên.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang giải ngược phương trình & dựng lại đồ thị, BBT vector sắc nét...',
      sub: 'Đọc điểm cực trị, tiệm cận, giao trục rồi đối chiếu trực quan ngược với ảnh gốc để tự hiệu chỉnh chính xác.'
    },
    {
      contextKey: 'exam_generate',
      title: 'Đang kiểm định đáp án & hoàn thiện bản xem trước Web + .docx...',
      sub: 'Chuẩn hóa công thức \\dfrac, vectơ chuẩn SGK và chuẩn bị giao diện xác nhận lần cuối.'
    }
  ],
  image_apply_answers: [
    {
      contextKey: 'math_format',
      title: 'Đang đọc file đáp án & đối chiếu trực tiếp lên bản đề...',
      sub: 'Hỗ trợ trích xuất đáp án từ Word, PDF, Excel, TXT hoặc ảnh chụp bảng đáp án.'
    },
    {
      contextKey: 'save_changes',
      title: 'Đang cập nhật đáp án chuẩn & đánh dấu câu cần kiểm tra...',
      sub: 'Ưu tiên 100% đáp án người dùng tải lên để bạn xác nhận lần cuối.'
    }
  ],
  image_doc_ocr: [
    {
      contextKey: 'exam_matrix',
      title: 'Đang đọc nội dung từng trang ảnh tài liệu...',
      sub: 'Nhận diện tiêu đề, bảng biểu, danh sách và công thức Toán–Lí–Hóa chuẩn LaTeX.'
    },
    {
      contextKey: 'math_format',
      title: 'Đang ghép nối các trang & biên tập Markdown cô đọng...',
      sub: 'Tối ưu hóa ngữ cảnh học liệu để bạn nhập Prompt và tạo bộ đề chính xác nhất.'
    }
  ]
};

export default function AiBrainLoader({
  subject = 'vietnamese',
  mode = 'generate',
  contextKey: explicitContextKey,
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

  useEffect(() => {
    setStageIdx(0);
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % stages.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [stages.length, subject, mode]);

  const currentStage = stages[stageIdx] || stages[0];
  const resolvedContextKey = explicitContextKey || currentStage.contextKey || 'exam_generate';

  return (
    <div
      className={`bg-white rounded-[var(--radius-panel)] border border-[#DCE7E7] shadow-[var(--shadow-card)] flex flex-col items-center justify-center text-center relative overflow-hidden ${
        compact ? 'p-5 sm:p-6 space-y-3' : 'px-6 py-10 sm:px-10 sm:py-12 space-y-4'
      }`}
    >
      {/* Quả cầu lỏng 3D GPU WebGL thống nhất toàn ứng dụng (không re-mount khi đổi stage) */}
      <div className="relative z-10 flex justify-center">
        <AiStatusPill
          contextKey={resolvedContextKey}
          text={currentStage.title}
          size={compact ? 'sm' : undefined}
        />
      </div>

      {/* Mô tả chi tiết giai đoạn hiện tại */}
      <div className="relative z-10 max-w-lg space-y-1.5">
        <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed">
          {currentStage.sub}
        </p>
        {retryAttempt > 0 && (
          <p className="text-[11px] font-semibold text-[#006666] bg-[#F0F9F8] border border-[#C6E2E0] rounded-full px-3 py-0.5 inline-block mt-1">
            Đang tự động kết nối dự phòng ổn định hơn (lượt {retryAttempt})...
          </p>
        )}
      </div>

      {/* Nút Hủy nhỏ gọn */}
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="relative z-10 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 text-xs font-bold transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Hủy
        </button>
      )}
    </div>
  );
}
