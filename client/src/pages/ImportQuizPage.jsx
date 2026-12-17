import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  X,
  Image as ImageIcon,
  Wallet
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import ExamErrorModal from '../components/ExamErrorModal';
import WalletTopupModal from '../components/WalletTopupModal';
import AiBrainLoader from '../components/primary/AiBrainLoader';
import ImagePagePreparer, { materializeRotatedImageFile } from '../components/ImagePagePreparer';
import ImageExamReviewSheet from '../components/ImageExamReviewSheet';
import { api, getCsrfToken } from '../lib/api';
import {
  MAX_DOCUMENT_UPLOAD_MB,
  formatFileSize,
  validateDocumentFileSize
} from '../lib/uploadLimits';
import { shouldUseChunkedUpload, uploadFileInChunks } from '../lib/chunkedUpload';
import { buildPopupErrorPayload, isSystemBusyError, isWalletError } from '../lib/errorHelper';

const IMAGE_BASE_PAGES_INCLUDED = 5;
const IMAGE_BASE_PRICE_VND = 5000;
const IMAGE_EXTRA_PAGE_PRICE_VND = 1000;

function estimateImagePagesBilling(pageCount, freeTrialsRemaining) {
  const count = Math.max(0, Number(pageCount) || 0);
  if (count === 0) return { cost: 0, isFreeTrial: false };
  if (count <= IMAGE_BASE_PAGES_INCLUDED && freeTrialsRemaining > 0) {
    return { cost: 0, isFreeTrial: true };
  }
  const extraPages = Math.max(0, count - IMAGE_BASE_PAGES_INCLUDED);
  return {
    cost: IMAGE_BASE_PRICE_VND + extraPages * IMAGE_EXTRA_PAGE_PRICE_VND,
    isFreeTrial: false
  };
}

export default function ImportQuizPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = ['import', 'image_exam', 'shuffle'].includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'import';
  const [activeTab, setActiveTab] = useState(initialTab); // 'import' | 'image_exam' | 'shuffle'

  // ==================== TAB 2: DIGITIZE IMAGE EXAM -> WEB & DOCX ====================
  const imgAnswerInputRef = useRef(null);
  const imageParseAbortRef = useRef(null);
  const [examImagePages, setExamImagePages] = useState([]);
  const [imgExamTitle, setImgExamTitle] = useState('');
  const [imgAnswerFiles, setImgAnswerFiles] = useState([]);
  const [imgAnswerKeyText, setImgAnswerKeyText] = useState('');
  const [parsingImageExam, setParsingImageExam] = useState(false);
  const [digitizedAst, setDigitizedAst] = useState(null);
  const [savingImageDocx, setSavingImageDocx] = useState(false);
  const [savedImageFileMeta, setSavedImageFileMeta] = useState(null);
  const [freeTrialsRemaining, setFreeTrialsRemaining] = useState(0);
  const [walletShortfall, setWalletShortfall] = useState(null);
  const [imageBillingNotice, setImageBillingNotice] = useState('');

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
  const [uploadProgress, setUploadProgress] = useState(null);
  const [errorPopup, setErrorPopup] = useState({
    open: false,
    title: '',
    message: '',
    walletNote: '',
    isWallet: false,
    countdownSec: 0
  });
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const lastRetryFnRef = useRef(null);

  // ==================== TAB 2: SHUFFLE EXISTING FILE -> ZIP ====================
  const shuffleFileRef = useRef(null);
  const [shuffleFile, setShuffleFile] = useState(null);
  const [variantCount, setVariantCount] = useState(4);
  const [startCode, setStartCode] = useState(101);
  const [shuffleAnswerKey, setShuffleAnswerKey] = useState('');
  const [shuffling, setShuffling] = useState(false);
  const [shuffleSuccess, setShuffleSuccess] = useState('');

  const [error, setError] = useState('');

  const loadBillingInfo = async () => {
    try {
      const data = await api.get('/api/billing/me');
      if (data?.freeTrials && typeof data.freeTrials.remaining === 'number') {
        setFreeTrialsRemaining(data.freeTrials.remaining);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadBillingInfo();
    const onWalletUpdated = () => loadBillingInfo();
    window.addEventListener('wallet:updated', onWalletUpdated);
    return () => window.removeEventListener('wallet:updated', onWalletUpdated);
  }, []);

  const handleCancelImageParse = () => {
    if (imageParseAbortRef.current) {
      imageParseAbortRef.current.abort();
      imageParseAbortRef.current = null;
    }
    setParsingImageExam(false);
    setError('Đã hủy tiến trình số hóa ảnh đề thi.');
  };

  const handleParseImageExam = async (e) => {
    e?.preventDefault?.();
    setError('');
    setImageBillingNotice('');
    if (examImagePages.length === 0) {
      setError('Vui lòng chọn ít nhất 1 ảnh chụp đề thi (.jpg, .jpeg, .png, .webp).');
      return;
    }

    const controller = new AbortController();
    imageParseAbortRef.current = controller;
    setParsingImageExam(true);
    try {
      const formData = new FormData();
      if (imgExamTitle.trim()) formData.append('title', imgExamTitle.trim());
      if (imgAnswerKeyText.trim()) formData.append('answerKeyText', imgAnswerKeyText.trim());

      for (const item of examImagePages) {
        const prepared = await materializeRotatedImageFile(item);
        formData.append('examImages', prepared);
      }
      for (const af of imgAnswerFiles) {
        formData.append('answerFiles', af);
      }

      const res = await fetch('/api/image-exams/parse', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': getCsrfToken() },
        body: formData,
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 402 || data.code === 'INSUFFICIENT_BALANCE') {
        const pageCount = data.pageCount || examImagePages.length;
        setWalletShortfall({
          label: `Số hóa đề thi từ ${pageCount} trang ảnh`,
          pageCount,
          requiredAmount: Number(data.requiredAmount) || estimateImagePagesBilling(pageCount, 0).cost,
          currentBalance: Number(data.currentBalance) || 0,
          shortfall: Number(data.shortfall) || Number(data.requiredAmount) || 5000
        });
        setWalletModalOpen(true);
        setError(data.error || 'Số dư ví không đủ để số hóa số trang ảnh này. Vui lòng nạp thêm vào ví.');
        return;
      }

      if (!res.ok) {
        window.dispatchEvent(new Event('wallet:updated'));
        throw new Error(data.error || 'Không thể số hóa ảnh đề thi lúc này.');
      }

      setDigitizedAst(data.ast);
      setSavedImageFileMeta(null);
      if (data.freeTrials && typeof data.freeTrials.remaining === 'number') {
        setFreeTrialsRemaining(data.freeTrials.remaining);
      }
      if (data.usedFreeTrial) {
        setImageBillingNotice(
          `Đã dùng 1 lượt miễn phí (còn ${data.freeTrials?.remaining ?? Math.max(0, freeTrialsRemaining - 1)}/3 lượt dùng thử cho gói 1–5 trang).`
        );
      } else if (Number(data.chargedAmount) > 0) {
        setImageBillingNotice(
          `Đã thanh toán ${Number(data.chargedAmount).toLocaleString('vi-VN')}đ từ ví cho ${examImagePages.length} trang ảnh (đối chiếu đáp án miễn phí).`
        );
      }
      window.dispatchEvent(new Event('wallet:updated'));
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Lỗi khi số hóa ảnh chụp đề thi.');
    } finally {
      if (imageParseAbortRef.current === controller) {
        imageParseAbortRef.current = null;
      }
      setParsingImageExam(false);
    }
  };

  const handleSaveDigitizedDocx = async ({ includeAnswers = true } = {}) => {
    if (!digitizedAst) return false;
    setSavingImageDocx(true);
    setError('');
    try {
      const data = await api.post('/api/image-exams/save-docx', {
        ast: digitizedAst,
        title: digitizedAst.title,
        includeAnswers
      });
      setSavedImageFileMeta(data.file || null);
      return true;
    } catch (err) {
      setError(err.message || 'Không thể lưu file .docx vào Thư viện của tôi.');
      return false;
    } finally {
      setSavingImageDocx(false);
    }
  };

  const pickSingleFile = (file, setter, inputRef) => {
    if (!file) {
      setter(null);
      return;
    }
    const sizeErr = validateDocumentFileSize(file);
    if (sizeErr) {
      setError(sizeErr);
      setter(null);
      if (inputRef?.current) inputRef.current.value = '';
      return;
    }
    setError('');
    setter(file);
  };

  const handleImportSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!quizFile) {
      setError('Vui lòng chọn file bộ đề cần tải lên.');
      return;
    }
    const quizSizeErr = validateDocumentFileSize(quizFile);
    if (quizSizeErr) {
      setError(quizSizeErr);
      return;
    }
    if (answerMode === 'file' && !answerFile) {
      setError('Vui lòng chọn file đáp án đi kèm.');
      return;
    }
    if (answerMode === 'file' && answerFile) {
      const answerSizeErr = validateDocumentFileSize(answerFile);
      if (answerSizeErr) {
        setError(answerSizeErr);
        return;
      }
    }
    if (answerMode === 'text' && !answerKeyText.trim()) {
      setError('Vui lòng nhập hoặc dán bảng đáp án đi kèm (VD: 1A, 2C, 3B...).');
      return;
    }

    setImporting(true);
    setUploadProgress(null);
    try {
      const formData = new FormData();
      if (shouldUseChunkedUpload(quizFile)) {
        const done = await uploadFileInChunks(quizFile, {
          onProgress: (info) => setUploadProgress(info)
        });
        formData.append('quizUploadToken', done.uploadToken);
      } else {
        formData.append('quizFile', quizFile);
      }
      formData.append('answerMode', answerMode);
      if (answerMode === 'file' && answerFile) {
        if (shouldUseChunkedUpload(answerFile)) {
          const doneAns = await uploadFileInChunks(answerFile, {
            onProgress: (info) => setUploadProgress(info)
          });
          formData.append('answerUploadToken', doneAns.uploadToken);
        } else {
          formData.append('answerFile', answerFile);
        }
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
      if (isSystemBusyError(err) || isWalletError(err)) {
        lastRetryFnRef.current = () => handleImportSubmit({ preventDefault: () => {} });
        setErrorPopup({ open: true, ...buildPopupErrorPayload(err, 'Hệ thống đang bận') });
      } else {
        setError(err.message || 'Không thể nhập bộ đề. Vui lòng kiểm tra lại file và đáp án đi kèm.');
      }
    } finally {
      setImporting(false);
      setUploadProgress(null);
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
    const shuffleSizeErr = validateDocumentFileSize(shuffleFile);
    if (shuffleSizeErr) {
      setError(shuffleSizeErr);
      return;
    }

    const safeCount = Math.min(30, Math.max(1, Number(variantCount) || 1));
    const safeStart = Math.max(1, Number(startCode) || 101);

    setShuffling(true);
    setUploadProgress(null);
    try {
      const formData = new FormData();
      if (shouldUseChunkedUpload(shuffleFile)) {
        const done = await uploadFileInChunks(shuffleFile, {
          onProgress: (info) => setUploadProgress(info)
        });
        formData.append('examUploadToken', done.uploadToken);
      } else {
        formData.append('examFile', shuffleFile);
      }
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
      setUploadProgress(null);
    }
  };

  const safeCount = Math.min(30, Math.max(1, Number(variantCount) || 1));
  const safeStart = Math.max(1, Number(startCode) || 101);
  const imageExamPricing = estimateImagePagesBilling(examImagePages.length, freeTrialsRemaining);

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
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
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
            Nhập file vào App
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('image_exam');
              setError('');
            }}
            className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'image_exam'
                ? 'bg-gradient-to-r from-[#0F2429] to-[#008080] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ImageIcon className="w-4 h-4 text-[#EF8823]" />
            Ảnh chụp Đề thi → Web &amp; .docx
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
            Xáo đề từ file mẫu → .zip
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
                      {uploadProgress
                        ? uploadProgress.phase === 'uploading'
                          ? `Đang tải tệp lớn (${uploadProgress.percent}%) — mảnh ${uploadProgress.chunkIndex}/${uploadProgress.totalChunks}...`
                          : uploadProgress.phase === 'assembling'
                            ? 'Đang ghép nối tệp trên máy chủ...'
                            : 'Đang đọc file, đối chiếu đáp án & render bộ đề vào app...'
                        : 'Đang đọc file, đối chiếu đáp án & render bộ đề vào app...'}
                    </div>
                    <p className="text-xs text-slate-500">
                      {uploadProgress
                        ? `${formatFileSize(uploadProgress.loadedBytes)} / ${formatFileSize(uploadProgress.totalBytes)}`
                        : 'Hệ thống tự động gán ID chống gian lận cho từng đáp án và chuẩn bị trình chỉnh sửa.'}
                    </p>
                  </div>
                  {uploadProgress ? (
                    <div className="w-64 h-2 rounded-full bg-[#DCE7E7] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#008080] to-[#0D9488] transition-[width] duration-200"
                        style={{ width: `${uploadProgress.percent}%` }}
                      />
                    </div>
                  ) : (
                    <div className="w-60 h-1.5 rounded-full bg-slate-200 ai-sweep-bar">
                      <div className="h-full w-full bg-gradient-to-r from-[#008080] via-[#0D9488] to-[#2DD4BF] opacity-85" />
                    </div>
                  )}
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
                    if (f) pickSingleFile(f, setQuizFile, quizInputRef);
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
                    accept=".docx,.pdf,.xlsx,.xls,.csv,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => pickSingleFile(e.target.files?.[0] || null, setQuizFile, quizInputRef)}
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
                        Hỗ trợ Word (.docx), PDF (.pdf), Excel (.xlsx), PowerPoint (.pptx), Text (.txt/.md) — tối đa {MAX_DOCUMENT_UPLOAD_MB}MB/tệp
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
                      accept=".docx,.pdf,.xlsx,.xls,.csv,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => pickSingleFile(e.target.files?.[0] || null, setAnswerFile, answerInputRef)}
                      className="hidden"
                    />
                    {answerFile ? (
                      <div className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-800">
                        <KeyRound className="w-4 h-4" />
                        File đáp án: {answerFile.name} ({formatFileSize(answerFile.size)})
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-800">
                        <KeyRound className="w-4 h-4" />
                        Bấm để chọn file Đáp án (.docx, .pdf, .xlsx, .txt — tối đa {MAX_DOCUMENT_UPLOAD_MB}MB/tệp)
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
                  if (f) pickSingleFile(f, setShuffleFile, shuffleFileRef);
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
                  onChange={(e) => pickSingleFile(e.target.files?.[0] || null, setShuffleFile, shuffleFileRef)}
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
                      Tự nhận diện Mã đề trên đầu trang, câu hỏi và 4 đáp án A, B, C, D — tối đa {MAX_DOCUMENT_UPLOAD_MB}MB/tệp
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

        {/* ==================== TAB 2: DIGITIZE IMAGE EXAM -> WEB & DOCX ==================== */}
        {activeTab === 'image_exam' && (
          parsingImageExam ? (
            <AiBrainLoader
              mode="image_exam_parse"
              onCancel={handleCancelImageParse}
            />
          ) : digitizedAst ? (
            <div className="space-y-3">
              {imageBillingNotice && (
                <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200 text-xs font-bold text-teal-800 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#008080] shrink-0" />
                  <span>{imageBillingNotice}</span>
                </div>
              )}
              <ImageExamReviewSheet
                ast={digitizedAst}
                onChangeAst={setDigitizedAst}
                onSaveDocxToApp={handleSaveDigitizedDocx}
                savingDocx={savingImageDocx}
                savedFileMeta={savedImageFileMeta}
                onBack={() => {
                  setDigitizedAst(null);
                  setSavedImageFileMeta(null);
                  setImageBillingNotice('');
                }}
              />
            </div>
          ) : (
            <form
              onSubmit={handleParseImageExam}
              className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6"
            >
              <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 text-xs sm:text-sm text-sky-900 space-y-2">
                <div className="font-extrabold">
                  Số hóa Đề thi từ ảnh chụp giữ nguyên bố cục (Web App + .docx Word OMML &amp; SVG vector)
                </div>
                <p className="text-xs text-sky-800">
                  Hỗ trợ tối đa <strong>100 trang ảnh</strong> (.jpg, .jpeg, .png, .webp). AI giữ nguyên Header 2 cột, chia 1–2 cột, lưới đáp án, công thức LaTeX/OMML, bảng biểu và tự phóng to đọc cận cảnh để <strong>dựng lại đồ thị, Bảng biến thiên bằng SVG vector chuẩn SGK đen-trắng</strong> (kèm đối chiếu trực quan với ảnh gốc &amp; công cụ chỉnh sửa tức thời). Nếu ảnh là đề trắng, AI sẽ tự giải gợi ý; bạn cũng có thể tải kèm file đáp án ở đây hoặc ở bước xác nhận sau.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold text-teal-900">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-sky-200">
                    <Wallet className="w-3.5 h-3.5 text-[#008080]" />
                    Biểu phí: 1–5 trang = 5.000đ{freeTrialsRemaining > 0 ? ` (còn ${freeTrialsRemaining}/3 lượt miễn phí)` : ''} · Từ trang 6: +1.000đ/trang
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100/80 text-emerald-800">
                    Đối chiếu đáp án: Miễn phí · Hoàn 100% nếu AI lỗi
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-slate-700">
                  Tên bộ đề (tùy chọn — để trống AI sẽ tự đọc từ tiêu đề ảnh đề thi)
                </label>
                <input
                  type="text"
                  value={imgExamTitle}
                  onChange={(e) => setImgExamTitle(e.target.value)}
                  placeholder="VD: Đề kiểm tra cuối HK1 Toán 12 — Mã đề 101"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
                />
              </div>

              {/* Bước 1: Chọn & Sắp xếp ảnh chụp đề thi */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#008080] text-white text-xs font-black flex items-center justify-center">
                    1
                  </span>
                  <h2 className="font-extrabold text-slate-900 text-sm">
                    Tải lên ảnh chụp các trang đề thi (tối đa 100 trang)
                  </h2>
                </div>
                <ImagePagePreparer
                  items={examImagePages}
                  onChange={setExamImagePages}
                  disabled={parsingImageExam}
                  title="Sắp xếp thứ tự trang & xoay đúng chiều trước khi AI đọc"
                  subtitle="Kéo thả đổi thứ tự trang, bấm xoay trái/phải 90°, hoặc nhấn Ctrl+V dán ảnh chụp."
                />
              </div>

              {/* Bước 2: Upload file đáp án của bộ đề (tùy chọn) */}
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center">
                    2
                  </span>
                  <h2 className="font-extrabold text-emerald-950 text-sm">
                    Upload đáp án của bộ đề (tùy chọn, miễn phí — hỗ trợ Word, TXT, PDF, Excel, JPG, PNG, WEBP)
                  </h2>
                </div>
                <p className="text-xs text-emerald-800">
                  Nếu bạn có file đáp án / hướng dẫn chấm riêng, hãy tải lên ở đây (hoặc tải bổ sung ở màn hình Xác nhận). AI sẽ tự động nhận diện và cập nhật lên bản Web App để bạn rà soát lần cuối.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <input
                      ref={imgAnswerInputRef}
                      type="file"
                      multiple
                      accept=".docx,.pdf,.xlsx,.xls,.csv,.txt,.md,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => setImgAnswerFiles(Array.from(e.target.files || []))}
                      className="block w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
                    />
                    {imgAnswerFiles.length > 0 && (
                      <div className="text-[11px] font-bold text-emerald-800">
                        Đã chọn {imgAnswerFiles.length} file đáp án:{' '}
                        {imgAnswerFiles.map((f) => f.name).join(', ')}
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={imgAnswerKeyText}
                    onChange={(e) => setImgAnswerKeyText(e.target.value)}
                    placeholder="Hoặc dán nhanh bảng đáp án (VD: 1A, 2C, 3B, 4D...)"
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={parsingImageExam || examImagePages.length === 0}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white font-extrabold text-sm shadow-md inline-flex flex-wrap items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-5 h-5 text-[#EF8823]" />
                <span>
                  Số hóa {examImagePages.length || ''} trang ảnh đề thi → Xem trước &amp; Xác nhận
                </span>
                {examImagePages.length > 0 && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-black text-[#FDE047]">
                    {imageExamPricing.isFreeTrial
                      ? `Miễn phí (${freeTrialsRemaining}/3)`
                      : `${imageExamPricing.cost.toLocaleString('vi-VN')}đ`}
                  </span>
                )}
              </button>
            </form>
          )
        )}
      </main>
      <WalletTopupModal
        open={walletModalOpen}
        shortfallInfo={walletShortfall}
        onClose={() => {
          setWalletModalOpen(false);
          setWalletShortfall(null);
        }}
        onPaidSuccess={() => {
          window.dispatchEvent(new Event('wallet:updated'));
          loadBillingInfo();
          setWalletModalOpen(false);
          setWalletShortfall(null);
        }}
      />

      <ExamErrorModal
        open={errorPopup.open}
        title={errorPopup.title}
        message={errorPopup.message}
        walletNote={errorPopup.walletNote}
        isWallet={errorPopup.isWallet}
        countdownSec={errorPopup.countdownSec}
        onOpenWallet={() => {
          setErrorPopup((prev) => ({ ...prev, open: false }));
          setWalletModalOpen(true);
        }}
        onRetry={() => {
          setErrorPopup((prev) => ({ ...prev, open: false }));
          if (typeof lastRetryFnRef.current === 'function') {
            lastRetryFnRef.current();
          }
        }}
        onCancel={() => {
          setErrorPopup((prev) => ({ ...prev, open: false }));
          setError('');
        }}
      />
    </AppShell>
  );
}
