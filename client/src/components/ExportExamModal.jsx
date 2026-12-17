import React, { useEffect, useState } from 'react';
import { getCsrfToken } from '../lib/api';
import AiStatusPill from './AiStatusPill';
import { X, FileArchive, Download, Loader2, School, CheckCircle2 } from 'lucide-react';

const EXAM_TERM_PRESETS = [
  'Kiểm tra Học kỳ I',
  'Kiểm tra Học kỳ II',
  'Kiểm tra Giữa kỳ I',
  'Kiểm tra Giữa kỳ II',
  'Kiểm tra 15 phút',
  'Kiểm tra 1 tiết'
];

const LEVEL_OPTIONS = [
  { value: 'tieu_hoc', label: 'Tiểu học', placeholderGov: 'PHÒNG GD&ĐT QUẬN/HUYỆN...' },
  { value: 'thcs', label: 'Trung học cơ sở (THCS)', placeholderGov: 'PHÒNG GD&ĐT QUẬN/HUYỆN...' },
  { value: 'thpt', label: 'Trung học phổ thông (THPT)', placeholderGov: 'SỞ GD&ĐT TỈNH/THÀNH PHỐ...' },
  { value: 'dai_hoc', label: 'Đại học / Cao đẳng', placeholderGov: 'BỘ GIÁO DỤC VÀ ĐÀO TẠO' }
];

export default function ExportExamModal({ quiz, onClose }) {
  const [educationLevel, setEducationLevel] = useState('thpt');
  const [governingBody, setGoverningBody] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [examTerm, setExamTerm] = useState('Kiểm tra Học kỳ I');
  const [subject, setSubject] = useState(quiz?.title || '');
  const [academicYear, setAcademicYear] = useState('2026 - 2027');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [variantCount, setVariantCount] = useState(4);
  const [startCode, setStartCode] = useState(101);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);

  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !exporting) onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [exporting, onClose]);

  const levelInfo = LEVEL_OPTIONS.find((l) => l.value === educationLevel) || LEVEL_OPTIONS[2];
  const safeCount = Math.min(30, Math.max(1, Number(variantCount) || 1));
  const safeStart = Math.max(1, Number(startCode) || 101);
  const endCode = safeStart + safeCount - 1;

  const handleExport = async (e) => {
    e.preventDefault();
    setError('');
    if (!schoolName.trim()) {
      setError('Vui lòng nhập Tên trường.');
      return;
    }

    setExporting(true);
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`/api/quizzes/${quiz.id}/export-zip`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {})
        },
        body: JSON.stringify({
          educationLevel,
          governingBody: governingBody.trim(),
          schoolName: schoolName.trim(),
          examTerm: examTerm.trim(),
          subject: subject.trim() || quiz.title,
          academicYear: academicYear.trim() || '2026 - 2027',
          durationMinutes: Number(durationMinutes) || 45,
          variantCount: safeCount,
          startCode: safeStart,
          includeAnswerKey
        })
      });

      if (!res.ok) {
        const ct = res.headers.get('content-type') || '';
        const errData = ct.includes('application/json') ? await res.json() : null;
        throw new Error(errData?.error || `Lỗi xuất file (HTTP ${res.status})`);
      }

      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fileName = match?.[1] || `Bo_De_Thi_${safeCount}_MaDe.zip`;

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      onClose();
    } catch (err) {
      setError(err.message || 'Không thể tải xuống gói đề thi.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-exam-modal-title"
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-gradient-to-r from-[#0F2429] to-[#008080] text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <FileArchive className="w-5 h-5 text-[#EF8823]" />
            </div>
            <div>
              <h3 id="export-exam-modal-title" className="font-black text-base leading-tight">
                Xuất đề thi chuẩn Việt Nam (.docx → .zip)
              </h3>
              <p className="text-[11px] text-blue-100 truncate max-w-md">
                {quiz?.title} ({quiz?.totalQuestions || quiz?.questions?.length || 0} câu hỏi)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại xuất đề"
            className="p-1.5 rounded-xl hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleExport} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          {/* Row 1: Education Level & School Name */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cấp học <span className="text-rose-500">*</span>
              </label>
              <select
                value={educationLevel}
                onChange={(e) => setEducationLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080]"
              >
                {LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-7">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tên trường <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <School className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="VD: Trường THPT Lê Hồng Phong"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
                />
              </div>
            </div>
          </div>

          {/* Row 2: Governing Body & Academic Year */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sở / Phòng GD&amp;ĐT (tùy chọn)
              </label>
              <input
                type="text"
                value={governingBody}
                onChange={(e) => setGoverningBody(e.target.value)}
                placeholder={levelInfo.placeholderGov}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">Năm học</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2026 - 2027"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#008080]"
              />
            </div>
          </div>

          {/* Row 3: Exam Term + Quick Chips */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Kỳ thi <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={examTerm}
              onChange={(e) => setExamTerm(e.target.value)}
              placeholder="VD: Kiểm tra Học kỳ I"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#008080]"
            />
            <div className="flex flex-wrap gap-1.5">
              {EXAM_TERM_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExamTerm(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    examTerm === preset
                      ? 'bg-[#008080] text-white'
                      : 'bg-slate-100 hover:bg-blue-50 text-slate-600'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Row 4: Subject & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="VD: Tin học / Vật lý / Tự động hóa"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Thời lượng (phút) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min={5}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
              />
            </div>
          </div>

          {/* Row 5: Variant Count (max 30) & Start Code */}
          <div className="rounded-2xl bg-blue-50/60 border border-blue-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-extrabold text-[#0F2429] mb-1">
                  Số lượng mã đề (tối đa 30 mã đề)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={30}
                  value={variantCount}
                  onChange={(e) => setVariantCount(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-blue-300 bg-white text-sm tabular-num font-semibold text-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]"
                />
              </div>
              <div>
                <label className="block text-[13.5px] font-medium text-slate-700 mb-1">
                  Mã đề bắt đầu (VD: 101, 201...)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={9900}
                  value={startCode}
                  onChange={(e) => setStartCode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-blue-300 bg-white text-sm tabular-num font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnswerKey}
                onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                className="w-4 h-4 accent-[#008080]"
              />
              Đính kèm Bảng đáp án tổng hợp (.docx &amp; .xlsx) cho tất cả mã đề trong file .zip
            </label>

            <div className="text-[11px] font-semibold text-[#008080] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Sẽ nén <strong>{safeCount} file đề thi Word (.docx)</strong> từ{' '}
                <strong>Mã {safeStart}</strong> đến <strong>Mã {endCode}</strong>
                {includeAnswerKey ? ' + 2 file Bảng đáp án tổng hợp' : ''} vào 1 file{' '}
                <strong>.zip</strong> (đảo câu hỏi &amp; đáp án độc lập từng mã đề).
              </span>
            </div>
          </div>

          {/* Actions */}
          {exporting ? (
            <div className="flex justify-center pt-2">
              <AiStatusPill
                contextKey="docx_export"
                size="sm"
                text={`Đang tạo ${safeCount} mã đề & nén .zip...`}
              />
            </div>
          ) : (
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={exporting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={exporting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00B050] hover:bg-emerald-600 text-white font-extrabold text-xs sm:text-sm shadow-md transition cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                Tải về bộ đề (.zip)
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
