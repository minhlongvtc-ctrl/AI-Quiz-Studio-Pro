import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileUp,
  FileCheck2,
  KeyRound,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Shuffle,
  Download,
  X
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import { api, getCsrfToken } from '../lib/api';

export default function ImportQuizPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('import'); // 'import' | 'shuffle'

  // ==================== TAB 1: IMPORT INTO APP ====================
  const quizInputRef = useRef(null);
  const answerInputRef = useRef(null);

  const [quizFile, setQuizFile] = useState(null);
  const [answerMode, setAnswerMode] = useState('inline'); // 'inline' | 'file' | 'text'
  const [answerFile, setAnswerFile] = useState(null);
  const [answerKeyText, setAnswerKeyText] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [roomTheme, setRoomTheme] = useState('default');
  const [importing, setImporting] = useState(false);

  // ==================== TAB 2: SHUFFLE EXISTING FILE -> ZIP ====================
  const shuffleFileRef = useRef(null);
  const [shuffleFile, setShuffleFile] = useState(null);
  const [variantCount, setVariantCount] = useState(4);
  const [startCode, setStartCode] = useState(101);
  const [shuffleAnswerKey, setShuffleAnswerKey] = useState('');
  const [shuffling, setShuffling] = useState(false);
  const [shuffleSuccess, setShuffleSuccess] = useState('');

  const [error, setError] = useState('');

  const MAX_UPLOAD_MB = 100;
  const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

  const formatFileSize = (bytes) => {
    if (!bytes || bytes < 1024 * 1024) return `${(Number(bytes || 0) / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!quizFile) {
      setError('Vui lòng chọn file bộ đề cần tải lên.');
      return;
    }
    if (quizFile.size > MAX_UPLOAD_BYTES) {
      setError(`Tệp "${quizFile.name}" vượt quá dung lượng tối đa ${MAX_UPLOAD_MB}MB. Vui lòng chọn tệp nhỏ hơn.`);
      return;
    }
    if (answerMode === 'file' && !answerFile) {
      setError('Vui lòng chọn file đáp án đi kèm.');
      return;
    }
    if (answerMode === 'file' && answerFile && answerFile.size > MAX_UPLOAD_BYTES) {
      setError(`Tệp đáp án "${answerFile.name}" vượt quá dung lượng tối đa ${MAX_UPLOAD_MB}MB.`);
      return;
    }
    if (answerMode === 'text' && !answerKeyText.trim()) {
      setError('Vui lòng nhập hoặc dán bảng đáp án đi kèm (VD: 1A, 2C, 3B...).');
      return;
    }

    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('quizFile', quizFile);
      formData.append('answerMode', answerMode);
      if (answerMode === 'file' && answerFile) {
        formData.append('answerFile', answerFile);
      }
      if (answerMode === 'text' && answerKeyText.trim()) {
        formData.append('answerKeyText', answerKeyText.trim());
      }
      if (customTitle.trim()) {
        formData.append('title', customTitle.trim());
      }
      formData.append('roomTheme', roomTheme);

      const res = await api.upload('/api/quizzes/import', formData);
      navigate(`/quizzes/${res.quiz.id}/edit`);
    } catch (err) {
      setError(err.message || 'Không thể nhập bộ đề. Vui lòng kiểm tra lại file và đáp án đi kèm.');
    } finally {
      setImporting(false);
    }
  };

  const handleShuffleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setShuffleSuccess('');

    if (!shuffleFile) {
      setError('Vui lòng chọn file bộ đề có sẵn cần xáo trộn.');
      return;
    }
    if (shuffleFile.size > MAX_UPLOAD_BYTES) {
      setError(`Tệp "${shuffleFile.name}" vượt quá dung lượng tối đa ${MAX_UPLOAD_MB}MB. Vui lòng chọn tệp nhỏ hơn.`);
      return;
    }

    const safeCount = Math.min(30, Math.max(1, Number(variantCount) || 1));
    const safeStart = Math.max(1, Number(startCode) || 101);

    setShuffling(true);
    try {
      const formData = new FormData();
      formData.append('examFile', shuffleFile);
      formData.append('variantCount', String(safeCount));
      formData.append('startCode', String(safeStart));
      if (shuffleAnswerKey.trim()) {
        formData.append('answerKeyText', shuffleAnswerKey.trim());
      }

      const csrf = getCsrfToken();
      const res = await fetch('/api/quizzes/shuffle-file', {
        method: 'POST',
        credentials: 'include',
        headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
        body: formData
      });

      if (!res.ok) {
        const ct = res.headers.get('content-type') || '';
        const errData = ct.includes('application/json') ? await res.json() : null;
        throw new Error(errData?.error || `Lỗi xáo đề (HTTP ${res.status})`);
      }

      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fileName = match?.[1] || `Xao_De_${safeCount}_MaDe.zip`;

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setShuffleSuccess(
        `Đã xáo xong ${safeCount} mã đề (${safeStart} → ${safeStart + safeCount - 1}) giữ đúng mẫu file và tự động tải về "${fileName}"!`
      );
    } catch (err) {
      setError(err.message || 'Không thể xáo trộn file bộ đề này.');
    } finally {
      setShuffling(false);
    }
  };

  const safeCount = Math.min(30, Math.max(1, Number(variantCount) || 1));
  const safeStart = Math.max(1, Number(startCode) || 101);

  return (
    <AppShell className="flex flex-col">
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-[var(--space-page-x)] py-8">
        {/* Header */}
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
            <FileUp className="w-7 h-7 text-[#008080]" />
            Nhập &amp; Xáo Bộ Đề Có Sẵn
          </h1>
          <p className="text-sm text-slate-500">
            Tải lên file bộ đề của bạn để render vào app mở phòng thi trực tuyến, hoặc xáo nhanh thành nhiều mã đề giữ đúng mẫu gốc và tải về file <code>.zip</code>.
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setActiveTab('import');
              setError('');
            }}
            className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'import'
                ? 'bg-[#0F2429] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileUp className="w-4 h-4" />
            Nhập vào App để mở phòng thi
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('shuffle');
              setError('');
            }}
            className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'shuffle'
                ? 'bg-[#008080] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            Xáo đề từ file mẫu → Tải .zip
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}

        {shuffleSuccess && activeTab === 'shuffle' && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{shuffleSuccess}</span>
          </div>
        )}

        {/* ==================== TAB 1: IMPORT INTO APP ==================== */}
        {activeTab === 'import' && (
          <>
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-900">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-extrabold">Yêu cầu bắt buộc:</strong> Bộ đề tải lên{' '}
                <strong>phải có đáp án đi kèm</strong> (ghi sẵn trong file bộ đề, tải kèm file đáp án riêng, hoặc dán nhanh bảng đáp án). Hệ thống sẽ giữ nguyên văn câu hỏi của bạn và từ chối nhập nếu thiếu đáp án.
              </div>
            </div>

            <form
              onSubmit={handleImportSubmit}
              className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6 relative overflow-hidden"
            >
              {importing && (
                <div className="absolute inset-0 z-20 bg-white/90 backdrop-blur-[3px] flex flex-col items-center justify-center p-6 text-center space-y-5">
                  <div className="relative flex items-center justify-center w-20 h-20">
                    <span className="absolute inset-0 rounded-full ai-orb-halo" />
                    <span
                      className="absolute inset-1 rounded-full ai-orb-halo"
                      style={{ animationDelay: '0.65s' }}
                    />
                    <div className="relative w-14 h-14 rounded-full ai-orb-core flex items-center justify-center text-white">
                      <Sparkles className="w-7 h-7 animate-pulse" />
                    </div>
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <div className="text-base sm:text-lg font-black ai-shimmer-text">
                      Đang đọc file, đối chiếu đáp án &amp; render bộ đề vào app...
                    </div>
                    <p className="text-xs text-slate-500">
                      Hệ thống tự động gán ID chống gian lận cho từng đáp án và chuẩn bị trình chỉnh sửa.
                    </p>
                  </div>
                  <div className="w-60 h-1.5 rounded-full bg-slate-200 ai-sweep-bar">
                    <div className="h-full w-full bg-gradient-to-r from-sky-400 via-[#008080] to-indigo-500 opacity-85" />
                  </div>
                </div>
              )}

              {/* STEP 1: Quiz File */}
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#008080] text-white text-xs font-black flex items-center justify-center">
                    1
                  </span>
                  <h2 className="font-extrabold text-slate-900">Chọn file Bộ đề của bạn</h2>
                </div>

                <div
                  onClick={() => quizInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) setQuizFile(f);
                  }}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
                    quizFile
                      ? 'border-emerald-400 bg-emerald-50/50'
                      : 'border-slate-300 hover:border-[#008080] hover:bg-blue-50/40'
                  }`}
                >
                  <input
                    ref={quizInputRef}
                    type="file"
                    accept=".docx,.pdf,.xlsx,.xls,.csv,.pptx,.txt,.md"
                    onChange={(e) => setQuizFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  {quizFile ? (
                    <div className="flex items-center justify-center gap-3">
                      <FileCheck2 className="w-8 h-8 text-emerald-600 shrink-0" />
                      <div className="text-left">
                        <div className="text-sm font-extrabold text-slate-900">{quizFile.name}</div>
                        <div className="text-xs text-slate-500">
                          {formatFileSize(quizFile.size)} • Bấm để đổi file khác
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuizFile(null);
                          if (quizInputRef.current) quizInputRef.current.value = '';
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <FileUp className="w-8 h-8 text-[#008080] mx-auto" />
                      <div className="text-sm font-extrabold text-slate-800">
                        Kéo thả hoặc bấm để chọn file Bộ đề
                      </div>
                      <div className="text-xs text-slate-500">
                        Hỗ trợ Word (.docx), PDF (.pdf), Excel (.xlsx), PowerPoint (.pptx), Text (.txt/.md) — tối đa 100MB/tệp
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* STEP 2: Answer Key Provision */}
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#EF8823] text-white text-xs font-black flex items-center justify-center">
                    2
                  </span>
                  <h2 className="font-extrabold text-slate-900">
                    Cung cấp Đáp án đi kèm <span className="text-rose-500">*</span>
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswerMode('inline')}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer space-y-1 ${
                      answerMode === 'inline'
                        ? 'border-[#008080] bg-blue-50/50 ring-2 ring-[#008080]/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-black text-slate-900 flex items-center justify-between">
                      <span>Có sẵn trong file đề</span>
                      {answerMode === 'inline' && <CheckCircle2 className="w-4 h-4 text-[#008080]" />}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      File đã có dòng "Đáp án: B", cột đáp án Excel, hoặc bảng đáp án cuối file
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAnswerMode('file')}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer space-y-1 ${
                      answerMode === 'file'
                        ? 'border-[#008080] bg-blue-50/50 ring-2 ring-[#008080]/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-black text-slate-900 flex items-center justify-between">
                      <span>Tải file Đáp án riêng</span>
                      {answerMode === 'file' && <CheckCircle2 className="w-4 h-4 text-[#008080]" />}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Đính kèm thêm 1 file Word / PDF / Excel / TXT chứa đáp án
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAnswerMode('text')}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer space-y-1 ${
                      answerMode === 'text'
                        ? 'border-[#008080] bg-blue-50/50 ring-2 ring-[#008080]/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-black text-slate-900 flex items-center justify-between">
                      <span>Dán bảng đáp án nhanh</span>
                      {answerMode === 'text' && <CheckCircle2 className="w-4 h-4 text-[#008080]" />}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Nhập trực tiếp dạng: 1A, 2C, 3B, 4D... hoặc từng dòng
                    </p>
                  </button>
                </div>

                {answerMode === 'file' && (
                  <div
                    onClick={() => answerInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition ${
                      answerFile
                        ? 'border-emerald-400 bg-emerald-50/50'
                        : 'border-amber-300 bg-amber-50/30 hover:border-[#EF8823]'
                    }`}
                  >
                    <input
                      ref={answerInputRef}
                      type="file"
                      accept=".docx,.pdf,.xlsx,.xls,.csv,.pptx,.txt,.md"
                      onChange={(e) => setAnswerFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    {answerFile ? (
                      <div className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-800">
                        <KeyRound className="w-4 h-4" />
                        File đáp án: {answerFile.name}
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-800">
                        <KeyRound className="w-4 h-4" />
                        Bấm để chọn file Đáp án (.docx, .pdf, .xlsx, .txt)
                      </div>
                    )}
                  </div>
                )}

                {answerMode === 'text' && (
                  <textarea
                    rows={3}
                    value={answerKeyText}
                    onChange={(e) => setAnswerKeyText(e.target.value)}
                    placeholder="VD: 1A, 2C, 3B, 4D, 5A, 6B, 7D, 8C, 9B, 10A"
                    className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#008080]"
                  />
                )}
              </div>

              {/* Optional Title & Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-2 border-t border-slate-100">
                <div className="sm:col-span-7">
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Tên bộ đề (tùy chọn — để trống sẽ tự lấy theo file)
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="VD: Kiểm tra giữa kỳ Mạng máy tính"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Giao diện phòng thi mặc định
                  </label>
                  <select
                    value={roomTheme}
                    onChange={(e) => setRoomTheme(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                  >
                    <option value="default">Mặc định (Hội trường — Dark Navy)</option>
                    <option value="cute-alism">🌸 Cute-alism (Kawaii Pastel)</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={importing || !quizFile}
                className="w-full py-3.5 rounded-2xl bg-[#00B050] hover:bg-emerald-600 text-white font-extrabold text-sm shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
              >
                Render bộ đề vào ứng dụng &amp; Mở trình chỉnh sửa
                <ArrowRight className="w-5 h-5" />
              </button>
            </form>
          </>
        )}

        {/* ==================== TAB 2: SHUFFLE EXISTING FILE -> ZIP ==================== */}
        {activeTab === 'shuffle' && (
          <form
            onSubmit={handleShuffleSubmit}
            className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6 relative overflow-hidden"
          >
            {shuffling && (
              <div className="absolute inset-0 z-20 bg-white/90 backdrop-blur-[3px] flex flex-col items-center justify-center p-6 text-center space-y-5">
                <div className="relative flex items-center justify-center w-20 h-20">
                  <span className="absolute inset-0 rounded-full ai-orb-halo" />
                  <span
                    className="absolute inset-1 rounded-full ai-orb-halo"
                    style={{ animationDelay: '0.65s' }}
                  />
                  <div className="relative w-14 h-14 rounded-full ai-orb-core flex items-center justify-center text-white">
                    <Shuffle className="w-7 h-7 animate-pulse" />
                  </div>
                </div>
                <div className="space-y-1.5 max-w-md">
                  <div className="text-base sm:text-lg font-black ai-shimmer-text">
                    Đang xáo trộn {safeCount} mã đề theo đúng mẫu file &amp; nén .zip...
                  </div>
                  <p className="text-xs text-slate-500">
                    Giữ nguyên định dạng, đầu đề, logo gốc và tự động gán mã đề {safeStart} → {safeStart + safeCount - 1}.
                  </p>
                </div>
                <div className="w-60 h-1.5 rounded-full bg-slate-200 ai-sweep-bar">
                  <div className="h-full w-full bg-gradient-to-r from-sky-400 via-[#008080] to-indigo-500 opacity-85" />
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-4 text-xs sm:text-sm text-[#0F2429] space-y-1">
              <div className="font-extrabold flex items-center gap-1.5 text-[#008080]">
                <Sparkles className="w-4 h-4" />
                Giữ đúng mẫu đề thi của trường bạn!
              </div>
              <p className="text-slate-600 text-xs">
                Khi tải lên file Word <strong>.docx</strong> chuẩn (có tiêu đề <code>Câu 1:</code>, đáp án <code>A. B. C. D.</code>), hệ thống sẽ <strong>giữ nguyên 100% khung đầu đề, logo, font chữ &amp; định dạng gốc</strong>, tự động thay/gán <strong>Mã đề</strong> mới cho từng file, xáo trộn câu hỏi + đáp án và nén tất cả vào 1 file <strong>.zip</strong>.
              </p>
            </div>

            {/* File upload */}
            <div className="space-y-2.5">
              <label className="block text-xs font-extrabold text-slate-800">
                1. Chọn file bộ đề mẫu có sẵn (.docx khuyên dùng, hỗ trợ thêm .pdf, .xlsx, .txt)
              </label>
              <div
                onClick={() => shuffleFileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) setShuffleFile(f);
                }}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
                  shuffleFile
                    ? 'border-emerald-400 bg-emerald-50/50'
                    : 'border-slate-300 hover:border-[#008080] hover:bg-blue-50/40'
                }`}
              >
                <input
                  ref={shuffleFileRef}
                  type="file"
                  accept=".docx,.pdf,.xlsx,.xls,.txt,.md"
                  onChange={(e) => setShuffleFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                {shuffleFile ? (
                  <div className="flex items-center justify-center gap-3">
                    <FileCheck2 className="w-8 h-8 text-emerald-600 shrink-0" />
                    <div className="text-left">
                      <div className="text-sm font-extrabold text-slate-900">{shuffleFile.name}</div>
                      <div className="text-xs text-slate-500">
                        {formatFileSize(shuffleFile.size)} • Bấm để đổi file khác
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShuffleFile(null);
                        if (shuffleFileRef.current) shuffleFileRef.current.value = '';
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Shuffle className="w-8 h-8 text-[#008080] mx-auto" />
                    <div className="text-sm font-extrabold text-slate-800">
                      Kéo thả hoặc bấm để chọn file Bộ đề mẫu (.docx)
                    </div>
                    <div className="text-xs text-slate-500">
                      Tự nhận diện Mã đề trên đầu trang, câu hỏi và 4 đáp án A, B, C, D — tối đa 100MB/tệp
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Variant Count & Start Code */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">
                  2. Số lượng mã đề cần xáo (tối đa 30 mã đề)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={30}
                  value={variantCount}
                  onChange={(e) => setVariantCount(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-black text-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">
                  Mã đề bắt đầu (VD: 101 → 101, 102...)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={9900}
                  value={startCode}
                  onChange={(e) => setStartCode(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-mono font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                />
              </div>
            </div>

            {/* Optional Answer Key to generate mapped answer sheet */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                3. Bảng đáp án đề gốc (tùy chọn — điền để tự xuất kèm file Excel đáp án cho cả {safeCount} mã đề mới)
              </label>
              <textarea
                rows={4}
                value={shuffleAnswerKey}
                onChange={(e) => setShuffleAnswerKey(e.target.value)}
                placeholder="VD: 1A, 2C, 3B, 4D, 5A... (bắt buộc nếu tải file PDF/TXT không có sẵn đáp án bên trong)"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#008080]"
              />
            </div>

            <button
              type="submit"
              disabled={shuffling || !shuffleFile}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white font-extrabold text-sm shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:bg-none disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
            >
              <Download className="w-5 h-5" />
              Xáo {safeCount} mã đề ({safeStart} → {safeStart + safeCount - 1}) &amp; Tải file .zip
            </button>
          </form>
        )}
      </main>
    </AppShell>
  );
}
