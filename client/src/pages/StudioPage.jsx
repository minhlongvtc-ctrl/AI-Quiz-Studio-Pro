import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  FileText,
  Sparkles,
  CheckCircle2,
  Clock,
  HelpCircle,
  Trash2,
  Eye,
  X,
  Loader2,
  ChevronRight,
  Image as ImageIcon,
  Wallet
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import ExamErrorModal from '../components/ExamErrorModal';
import WalletTopupModal from '../components/WalletTopupModal';
import AiBrainLoader from '../components/primary/AiBrainLoader';
import ImagePagePreparer, { materializeRotatedImageFile } from '../components/ImagePagePreparer';
import { api, getCsrfToken, formatDuration, GOAL_META } from '../lib/api';
import {
  MAX_DOCUMENT_UPLOAD_MB,
  formatFileSize,
  validateDocumentFileSize
} from '../lib/uploadLimits';
import { shouldUseChunkedUpload, uploadFileInChunks } from '../lib/chunkedUpload';
import { buildPopupErrorPayload, isSystemBusyError, isWalletError } from '../lib/errorHelper';

const QUICK_PROMPTS = [
  'Tạo bộ đề cho buổi workshop sinh viên, tập trung kiến thức thực tế & số liệu nổi bật, không khí hào hứng.',
  'Kiểm tra mức độ nắm bắt kiến thức trọng tâm sau buổi đào tạo nội bộ, có giải thích chi tiết.',
  'Tạo bộ câu hỏi ôn tập chuyên sâu gồm các câu tình huống và so sánh giữa các khái niệm trong tài liệu.'
];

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

export default function StudioPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const imageOcrAbortRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadMode, setUploadMode] = useState('files'); // 'files' | 'images'
  const [imagePages, setImagePages] = useState([]);
  const [imageDocTitle, setImageDocTitle] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [freeTrialsRemaining, setFreeTrialsRemaining] = useState(0);
  const [walletShortfall, setWalletShortfall] = useState(null);
  const [imageBillingNotice, setImageBillingNotice] = useState('');

  const [prompt, setPrompt] = useState('');
  const [proposing, setProposing] = useState(false);
  const [proposalData, setProposalData] = useState(null); // { proposalId, documentOverview, proposals }
  const [selectedKey, setSelectedKey] = useState('');
  const [overrideCount, setOverrideCount] = useState('');
  const [extraPrompt, setExtraPrompt] = useState('');
  const [generating, setGenerating] = useState(false);

  const [previewDoc, setPreviewDoc] = useState(null);
  const [summarizingIds, setSummarizingIds] = useState([]);
  const [aiSummarizedIds, setAiSummarizedIds] = useState({});
  const [error, setError] = useState('');
  const [studioStep, setStudioStep] = useState(1);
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
    const init = async () => {
      try {
        const docRes = await api.get('/api/documents');
        setDocuments(docRes.documents || []);
      } catch (err) {
        setError(err.message);
      }
    };
    init();
    loadBillingInfo();
    const onWalletUpdated = () => loadBillingInfo();
    window.addEventListener('wallet:updated', onWalletUpdated);
    return () => window.removeEventListener('wallet:updated', onWalletUpdated);
  }, []);

  const runBackgroundMarkdown = async (docId) => {
    setSummarizingIds((prev) => (prev.includes(docId) ? prev : [...prev, docId]));
    try {
      const res = await api.post('/api/ai/summarize-document', {
        documentId: docId
      });
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId ? { ...d, summaryCharCount: res.summaryChars } : d
        )
      );
      setAiSummarizedIds((prev) => ({ ...prev, [docId]: true }));
      setPreviewDoc((p) =>
        p && p.id === docId ? { ...p, summaryMarkdown: res.summaryMarkdown } : p
      );
    } catch (err) {
      // Nếu Gemini bận hoặc lỗi mạng, vẫn giữ bản nén Markdown cục bộ sẵn có và thông báo nhẹ
      console.warn('Auto AI Markdown warning:', err?.message);
    } finally {
      setSummarizingIds((prev) => prev.filter((x) => x !== docId));
    }
  };

  const handleFilesSelected = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const filesArr = Array.from(fileList);
    for (const f of filesArr) {
      const sizeErr = validateDocumentFileSize(f);
      if (sizeErr) {
        setError(sizeErr);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }
    setUploading(true);
    setUploadProgress(null);
    setError('');
    try {
      const smallFiles = filesArr.filter((f) => !shouldUseChunkedUpload(f));
      const largeFiles = filesArr.filter((f) => shouldUseChunkedUpload(f));
      const added = [];
      const uploadErrors = [];

      // 1. Tệp nhỏ (<= 8MB): tải trực tiếp 1 bước cho nhanh
      if (smallFiles.length > 0) {
        const formData = new FormData();
        for (const f of smallFiles) {
          formData.append('files', f);
        }
        const res = await api.upload('/api/documents/upload', formData);
        if (res.documents?.length) added.push(...res.documents);
        if (res.errors?.length) uploadErrors.push(...res.errors);
      }

      // 2. Tệp lớn (> 8MB tới 100MB): tự động chia mảnh 5MB kèm thanh tiến trình %
      if (largeFiles.length > 0) {
        const uploadTokens = [];
        for (const lf of largeFiles) {
          const completed = await uploadFileInChunks(lf, {
            onProgress: (info) => setUploadProgress(info)
          });
          uploadTokens.push(completed.uploadToken);
        }
        setUploadProgress((prev) =>
          prev ? { ...prev, phase: 'processing', percent: 100 } : null
        );
        const res = await api.post('/api/documents/from-uploads', { uploadTokens });
        if (res.documents?.length) added.push(...res.documents);
        if (res.errors?.length) uploadErrors.push(...res.errors);
      }

      setDocuments((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const uniqueAdded = added.filter((d) => !existingIds.has(d.id));
        return [...uniqueAdded, ...prev];
      });
      setSelectedDocIds((prev) => Array.from(new Set([...prev, ...added.map((d) => d.id)])));
      if (uploadErrors.length) {
        setError(`Một số file không đọc được: ${uploadErrors.map((e) => `${e.file}: ${e.error}`).join('; ')}`);
      }
      // Tự động chạy tạo Markdown tối ưu bằng Gemini ở nền CHỈ cho các file chưa có cache AI
      added.forEach((doc) => {
        if (doc.aiSummarized) {
          setAiSummarizedIds((prev) => ({ ...prev, [doc.id]: true }));
        } else {
          runBackgroundMarkdown(doc.id);
        }
      });
    } catch (err) {
      setError(err.message || 'Lỗi tải lên tệp tin.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCancelImageOcr = () => {
    if (imageOcrAbortRef.current) {
      imageOcrAbortRef.current.abort();
      imageOcrAbortRef.current = null;
    }
    setUploadingImages(false);
    setError('Đã hủy tiến trình đọc ảnh tài liệu.');
  };

  const handleUploadImageDocument = async () => {
    if (imagePages.length === 0) {
      setError('Vui lòng chọn ít nhất 1 ảnh chụp tài liệu.');
      return;
    }
    const controller = new AbortController();
    imageOcrAbortRef.current = controller;
    setUploadingImages(true);
    setError('');
    setImageBillingNotice('');
    try {
      const formData = new FormData();
      if (imageDocTitle.trim()) formData.append('title', imageDocTitle.trim());
      for (const item of imagePages) {
        const preparedFile = await materializeRotatedImageFile(item);
        formData.append('images', preparedFile);
      }

      const res = await fetch('/api/documents/upload-images', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': getCsrfToken() },
        body: formData,
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 402 || data.code === 'INSUFFICIENT_BALANCE') {
        const pageCount = data.pageCount || imagePages.length;
        setWalletShortfall({
          label: `Đọc tài liệu từ ${pageCount} trang ảnh`,
          pageCount,
          requiredAmount: Number(data.requiredAmount) || estimateImagePagesBilling(pageCount, 0).cost,
          currentBalance: Number(data.currentBalance) || 0,
          shortfall: Number(data.shortfall) || Number(data.requiredAmount) || 5000
        });
        setWalletModalOpen(true);
        setError(data.error || 'Số dư ví không đủ để đọc số trang ảnh này. Vui lòng nạp thêm vào ví.');
        return;
      }

      if (!res.ok) {
        window.dispatchEvent(new Event('wallet:updated'));
        throw new Error(data.error || 'Không thể đọc ảnh tài liệu lúc này.');
      }

      if (data.freeTrials && typeof data.freeTrials.remaining === 'number') {
        setFreeTrialsRemaining(data.freeTrials.remaining);
      }
      if (data.cacheHit) {
        setImageBillingNotice('Tài liệu ảnh trùng khớp bộ nhớ đệm — miễn phí (0đ).');
      } else if (data.usedFreeTrial) {
        setImageBillingNotice(
          `Đã dùng 1 lượt miễn phí (còn ${data.freeTrials?.remaining ?? Math.max(0, freeTrialsRemaining - 1)}/3 lượt dùng thử cho gói 1–5 trang).`
        );
      } else if (Number(data.chargedAmount) > 0) {
        setImageBillingNotice(
          `Đã thanh toán ${Number(data.chargedAmount).toLocaleString('vi-VN')}đ từ ví cho ${imagePages.length} trang ảnh tài liệu.`
        );
      }
      window.dispatchEvent(new Event('wallet:updated'));

      if (data.document) {
        setDocuments((prev) => {
          const rest = prev.filter((d) => d.id !== data.document.id);
          return [data.document, ...rest];
        });
        setSelectedDocIds((prev) => Array.from(new Set([data.document.id, ...prev])));
        setAiSummarizedIds((prev) => ({ ...prev, [data.document.id]: true }));
        imagePages.forEach((it) => it.previewUrl && URL.revokeObjectURL(it.previewUrl));
        setImagePages([]);
        setImageDocTitle('');
        setUploadMode('files');
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Lỗi đọc ảnh tài liệu thành Markdown.');
    } finally {
      if (imageOcrAbortRef.current === controller) {
        imageOcrAbortRef.current = null;
      }
      setUploadingImages(false);
    }
  };

  const toggleDoc = (id) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDeleteDoc = async (id, e) => {
    e.stopPropagation();
    try {
      await api.del(`/api/documents/${id}`);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      setSelectedDocIds((prev) => prev.filter((x) => x !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const handlePreviewDoc = async (id, e) => {
    e.stopPropagation();
    try {
      const res = await api.get(`/api/documents/${id}`);
      setPreviewDoc(res.document);
    } catch (err) {
      setError(err.message);
    }
  };

  const runPropose = async () => {
    if (selectedDocIds.length === 0) {
      setError('Vui lòng tải lên và chọn ít nhất 1 tài liệu trước khi phân tích.');
      return;
    }
    setProposing(true);
    setError('');
    setProposalData(null);
    try {
      const res = await api.post('/api/ai/propose-sets', {
        documentIds: selectedDocIds,
        prompt
      });
      setProposalData(res);
      setStudioStep(3);
      const rec = (res.proposals || []).find((p) => p.recommended) || res.proposals?.[0];
      if (rec) {
        setSelectedKey(rec.key);
        setOverrideCount(String(rec.questionCount));
      }
    } catch (err) {
      if (isSystemBusyError(err) || isWalletError(err)) {
        lastRetryFnRef.current = runPropose;
        setErrorPopup({ open: true, ...buildPopupErrorPayload(err, 'Hệ thống đang bận') });
      } else {
        setError(err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.');
      }
    } finally {
      setProposing(false);
    }
  };

  const handlePropose = async (e) => {
    e?.preventDefault?.();
    await runPropose();
  };

  const handleGenerateQuiz = async () => {
    if (!proposalData || !selectedKey) return;
    setGenerating(true);
    setError('');
    try {
      const res = await api.post('/api/ai/generate-quiz', {
        proposalId: proposalData.proposalId,
        selectedKey,
        questionCount: overrideCount ? Number(overrideCount) : undefined,
        prompt: prompt.trim() || undefined,
        extraPrompt: extraPrompt || undefined
      });
      navigate(`/quizzes/${res.quiz.id}/edit`);
    } catch (err) {
      if (isSystemBusyError(err) || isWalletError(err)) {
        lastRetryFnRef.current = handleGenerateQuiz;
        setErrorPopup({ open: true, ...buildPopupErrorPayload(err, 'Hệ thống đang bận') });
      } else {
        setError(err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.');
      }
    } finally {
      setGenerating(false);
    }
  };

  const selectedProposal = proposalData?.proposals?.find((p) => p.key === selectedKey);
  const imageDocPricing = estimateImagePagesBilling(imagePages.length, freeTrialsRemaining);

  return (
    <AppShell className="flex flex-col">
      <main className="mx-auto flex w-full max-w-[var(--content-max)] flex-1 flex-col gap-6 px-[var(--space-page-x)] py-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
              <Sparkles className="w-7 h-7 text-[#EF8823]" />
              AI Quiz Studio Pro
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Tải tài liệu (Slide / PDF / Word / Excel) → AI tự phân tích nội dung → Đề xuất bộ đề theo mục tiêu → Sinh bộ đề hoàn chỉnh.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}

        {imageBillingNotice && (
          <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200 text-xs font-bold text-teal-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#008080] shrink-0" />
              {imageBillingNotice}
            </span>
            <button
              type="button"
              onClick={() => setImageBillingNotice('')}
              className="p-1 rounded-lg text-teal-600 hover:bg-teal-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <nav className="lg:hidden sticky top-2 z-10 -mx-1 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-sm backdrop-blur" aria-label="Tiến trình tạo bộ đề">
          <div className="grid grid-cols-3 gap-1">
            {[
              { step: 1, label: 'Tài liệu', disabled: false },
              { step: 2, label: 'Mục tiêu', disabled: selectedDocIds.length === 0 },
              { step: 3, label: 'Đề xuất', disabled: !proposalData }
            ].map(({ step, label, disabled }) => (
              <button
                key={step}
                type="button"
                disabled={disabled}
                onClick={() => setStudioStep(step)}
                className={`rounded-xl px-2 py-2 text-[11px] font-extrabold transition ${
                  studioStep === step
                    ? 'bg-[#0F2429] text-white shadow-sm'
                    : disabled
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-600 hover:bg-slate-100 cursor-pointer'
                }`}
              >
                {step}. {label}
              </button>
            ))}
          </div>
        </nav>

        {/* STEP 1 & STEP 2 GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* STEP 1: Upload & Document List */}
          <section className={`${studioStep === 1 ? '' : 'hidden'} lg:block lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#008080] text-white text-xs font-black flex items-center justify-center shrink-0">
                  1
                </span>
                <h2 className="font-extrabold text-slate-900">Tải tài liệu nguồn</h2>
              </div>
              <span className="text-[11px] font-bold text-slate-400 pl-9 sm:pl-0">
                PPTX • PDF • DOCX • XLSX • CSV
              </span>
            </div>

            {/* Chuyển đổi nhanh File tài liệu ↔ Ảnh chụp tài liệu */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => setUploadMode('files')}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  uploadMode === 'files'
                    ? 'bg-white text-[#0F2429] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-[#008080]" />
                File tài liệu
              </button>
              <button
                type="button"
                onClick={() => setUploadMode('images')}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  uploadMode === 'images'
                    ? 'bg-white text-[#0F2429] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#EF8823]" />
                Ảnh chụp (→ Markdown)
              </button>
            </div>

            {uploadMode === 'images' ? (
              uploadingImages ? (
                <AiBrainLoader
                  mode="image_doc_ocr"
                  compact
                  onCancel={handleCancelImageOcr}
                />
              ) : (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="rounded-xl bg-teal-50/80 border border-teal-200 px-3 py-2 text-[11px] font-bold text-teal-900 flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-[#008080]" />
                      1–5 trang: 5.000đ{freeTrialsRemaining > 0 ? ` (còn ${freeTrialsRemaining}/3 lượt miễn phí)` : ''} · Từ trang 6: +1.000đ/trang
                    </span>
                    <span className="text-emerald-700">Hoàn 100% nếu AI lỗi</span>
                  </div>
                  <input
                    type="text"
                    value={imageDocTitle}
                    onChange={(e) => setImageDocTitle(e.target.value)}
                    placeholder="Tên tài liệu (tùy chọn, VD: Chương 3 Vật lí 11)..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#008080]"
                  />
                  <ImagePagePreparer
                    items={imagePages}
                    onChange={setImagePages}
                    disabled={uploadingImages}
                    title="Chọn ảnh chụp trang sách / tài liệu"
                    subtitle="Tối đa 100 trang (.jpg, .jpeg, .png, .webp). Kéo thả đổi thứ tự, xoay 90° hoặc Ctrl+V."
                  />
                  <button
                    type="button"
                    disabled={uploadingImages || imagePages.length === 0}
                    onClick={handleUploadImageDocument}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs font-extrabold flex flex-wrap items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4 text-[#EF8823]" />
                    <span>Đọc {imagePages.length || ''} trang ảnh &amp; tạo Markdown</span>
                    {imagePages.length > 0 && (
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-black text-[#FDE047]">
                        {imageDocPricing.isFreeTrial
                          ? `Miễn phí (${freeTrialsRemaining}/3)`
                          : `${imageDocPricing.cost.toLocaleString('vi-VN')}đ`}
                      </span>
                    )}
                  </button>
                </div>
              )
            ) : (
            /* Dropzone */
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesSelected(e.dataTransfer.files);
              }}
              className="border-2 border-dashed border-slate-300 hover:border-[#008080] hover:bg-blue-50/40 rounded-2xl p-6 text-center cursor-pointer transition space-y-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pptx,.pdf,.docx,.xlsx,.xls,.csv,.md,.txt,.jpg,.jpeg,.png,.webp"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              {uploading ? (
                <div className="flex flex-col items-center gap-3 py-2">
                  <div className="relative flex items-center justify-center w-14 h-14">
                    <span className="absolute inset-0 rounded-full ai-orb-halo" />
                    <div className="relative w-10 h-10 rounded-full ai-orb-core flex items-center justify-center text-white">
                      <Sparkles className="w-5 h-5 animate-pulse" />
                    </div>
                  </div>
                  <div className="text-sm font-black ai-shimmer-text">
                    {uploadProgress
                      ? uploadProgress.phase === 'uploading'
                        ? `Đang tải lên (${uploadProgress.percent}%) — mảnh ${uploadProgress.chunkIndex}/${uploadProgress.totalChunks}...`
                        : uploadProgress.phase === 'assembling'
                          ? 'Đang ghép nối tệp lớn trên máy chủ...'
                          : 'Đang trích xuất cấu trúc tài liệu...'
                      : 'Đang tải lên & trích xuất cấu trúc tài liệu...'}
                  </div>
                  {uploadProgress ? (
                    <div className="w-full max-w-xs space-y-1.5">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE7E7]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#008080] to-[#0D9488] transition-[width] duration-200"
                          style={{ width: `${uploadProgress.percent}%` }}
                        />
                      </div>
                      <div className="text-[11px] font-semibold text-[#475E64]">
                        {formatFileSize(uploadProgress.loadedBytes)} / {formatFileSize(uploadProgress.totalBytes)}
                      </div>
                    </div>
                  ) : (
                    <div className="w-44 h-1.5 rounded-full bg-slate-200 ai-sweep-bar">
                      <div className="h-full w-full bg-gradient-to-r from-[#008080] via-[#0D9488] to-[#2DD4BF] opacity-80" />
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-[#008080] mx-auto" />
                  <div className="text-sm font-extrabold text-slate-800">
                    Kéo thả hoặc bấm để chọn tệp
                  </div>
                  <div className="text-xs text-slate-500">
                    Hỗ trợ PowerPoint (.pptx), PDF (.pdf), Word (.docx), Excel (.xlsx), Ảnh (.jpg, .png, .webp) — tối đa {MAX_DOCUMENT_UPLOAD_MB}MB/tệp
                  </div>
                </>
              )}
            </div>
            )}

            {/* Document List */}
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {documents.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">
                  Chưa có tài liệu nào. Hãy tải lên ít nhất 1 tệp để bắt đầu.
                </div>
              ) : (
                documents.map((doc) => {
                  const checked = selectedDocIds.includes(doc.id);
                  const isSummarizing = summarizingIds.includes(doc.id);
                  const isAiDone = Boolean(aiSummarizedIds[doc.id] || doc.aiSummarized);
                  const savedPct =
                    doc.charCount > 0
                      ? Math.max(0, Math.round((1 - doc.summaryCharCount / doc.charCount) * 100))
                      : 0;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => toggleDoc(doc.id)}
                      className={`p-3.5 rounded-2xl border transition cursor-pointer relative overflow-hidden space-y-2.5 ${
                        isSummarizing
                          ? 'border-sky-300 bg-gradient-to-r from-sky-50/70 via-white to-indigo-50/60 shadow-xs'
                          : checked
                            ? 'border-[#008080] bg-blue-50/60'
                            : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="mt-1 w-4 h-4 accent-[#008080] cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 truncate flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-[#008080] shrink-0" />
                              <span className="truncate">{doc.originalName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold uppercase text-slate-700">
                                {doc.fileType}
                              </span>
                              <span>
                                {doc.unitCount} {doc.unitLabel}
                              </span>
                              {!isSummarizing && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                  {isAiDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                                  {isAiDone ? 'Đã phân tích AI' : 'Sẵn sàng'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handlePreviewDoc(doc.id, e)}
                            title="Xem bản tóm tắt nội dung"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteDoc(doc.id, e)}
                            title="Xóa tài liệu"
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-600 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* AI Pulse & Shimmer background Markdown progress */}
                      {isSummarizing && (
                        <div className="pt-1 space-y-2">
                          <div className="flex items-center gap-2.5">
                            <div className="relative flex items-center justify-center w-7 h-7 shrink-0">
                              <span className="absolute inset-0 rounded-full ai-orb-halo" />
                              <div className="relative w-5 h-5 rounded-full ai-orb-core flex items-center justify-center text-white">
                                <Sparkles className="w-3 h-3 animate-pulse" />
                              </div>
                            </div>
                            <span className="text-xs font-black ai-shimmer-text">
                              Hệ thống AI đang tự động phân tích nội dung ở nền...
                            </span>
                          </div>
                          <div className="w-full h-1 rounded-full bg-slate-200/80 ai-sweep-bar">
                            <div className="h-full w-full bg-gradient-to-r from-sky-400 via-[#008080] to-indigo-500 opacity-85" />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              disabled={selectedDocIds.length === 0}
              onClick={() => setStudioStep(2)}
              className="lg:hidden inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F2429] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#163d5d] cursor-pointer disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
            >
              {selectedDocIds.length === 0
                ? 'Hãy tải lên ít nhất 1 tài liệu để tiếp tục'
                : <>Tiếp tục chọn mục tiêu <ChevronRight className="h-4 w-4" /></>}
            </button>
          </section>

          {/* STEP 2: Prompt Input */}
          <section className={`${studioStep === 2 ? '' : 'hidden'} lg:block lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between gap-5`}>
            <form onSubmit={handlePropose} className="space-y-4 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#EF8823] text-white text-xs font-black flex items-center justify-center">
                    2
                  </span>
                  <h2 className="font-extrabold text-slate-900">Nhập Prompt yêu cầu</h2>
                </div>
                <span className="text-xs font-bold text-[#008080]">
                  Đã chọn {selectedDocIds.length} tài liệu
                </span>
              </div>

              <textarea
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="VD: Tôi sắp tổ chức buổi ôn tập cho 60 học viên. Hãy đề xuất bộ đề tập trung vào các khái niệm cốt lõi, tình huống thực tế và câu hỏi vận dụng nhanh..."
                className="w-full flex-1 px-4 py-3 rounded-2xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080] resize-none"
              />

              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Gợi ý nhanh:
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((qp, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPrompt(qp)}
                      className="text-left text-xs leading-snug px-3 py-2 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-[#008080] text-slate-700 font-medium transition cursor-pointer"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  proposing ||
                  selectedDocIds.length === 0 ||
                  selectedDocIds.some((id) => summarizingIds.includes(id))
                }
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition cursor-pointer disabled:bg-none disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed"
              >
                {proposing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Hệ thống AI đang phân tích nội dung &amp; đề xuất bộ đề...
                  </>
                ) : selectedDocIds.some((id) => summarizingIds.includes(id)) ? (
                  <>
                    <Sparkles className="w-5 h-5 text-sky-300 animate-pulse" />
                    Đang hoàn tất phân tích tài liệu ở nền...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 text-[#EF8823]" />
                    Phân tích &amp; Đề xuất các phương án bộ đề
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setStudioStep(1)}
                className="lg:hidden w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-extrabold text-slate-600 hover:bg-slate-50"
              >
                Quay lại tài liệu
              </button>
            </form>
          </section>
        </div>

        {/* STEP 3: AI PROPOSALS BY GOAL */}
        {proposalData && (
          <section className={`${studioStep === 3 ? '' : 'hidden'} lg:block bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#008080] text-white text-xs font-black flex items-center justify-center">
                    3
                  </span>
                  <h2 className="text-xl font-black text-slate-900">
                    Đề xuất bộ đề theo các mục tiêu khác nhau
                  </h2>
                </div>
                <p className="text-sm text-slate-600 pl-9">{proposalData.documentOverview}</p>
              </div>
            </div>

            {/* Proposal Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {(proposalData.proposals || []).map((p) => {
                const isSelected = p.key === selectedKey;
                const goal = GOAL_META[p.goalType] || GOAL_META.minigame;
                const totalMix = Math.max(
                  1,
                  (p.difficultyMix?.easy || 0) +
                    (p.difficultyMix?.medium || 0) +
                    (p.difficultyMix?.hard || 0)
                );

                return (
                  <div
                    key={p.key}
                    onClick={() => {
                      setSelectedKey(p.key);
                      setOverrideCount(String(p.questionCount));
                    }}
                    className={`rounded-2xl p-5 border-2 transition cursor-pointer flex flex-col justify-between gap-4 relative ${
                      isSelected
                        ? 'border-[#008080] bg-blue-50/40 shadow-md ring-2 ring-[#008080]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${goal.badgeClass}`}>
                          {p.goalLabel || goal.label}
                        </span>
                        {p.recommended && (
                          <span className="px-2 py-0.5 rounded-full bg-[#EF8823] text-white text-[10px] font-extrabold">
                            Khuyên dùng
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-black text-slate-900 text-base leading-snug">
                          {p.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                          {p.rationale}
                        </p>
                      </div>

                      {/* Metrics */}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                          <div className="text-[10px] font-bold uppercase text-slate-400">Số lượng câu</div>
                          <div className="text-base font-black text-slate-900 flex items-center gap-1 mt-0.5">
                            <HelpCircle className="w-4 h-4 text-[#008080]" />
                            {p.questionCount} câu
                          </div>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                          <div className="text-[10px] font-bold uppercase text-slate-400">Tổng thời lượng</div>
                          <div className="text-base font-black text-slate-900 flex items-center gap-1 mt-0.5">
                            <Clock className="w-4 h-4 text-[#EF8823]" />
                            {formatDuration(p.estimatedTotalSec)}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs font-semibold text-slate-600">
                        Thời lượng mỗi câu: <span className="font-extrabold text-slate-900">{p.timePerQuestionRange}</span>
                      </div>

                      {/* Difficulty Mix Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold text-slate-500">
                          <span className="text-emerald-700">Dễ: {p.difficultyMix?.easy || 0}</span>
                          <span className="text-amber-700">TB: {p.difficultyMix?.medium || 0}</span>
                          <span className="text-rose-700">Khó: {p.difficultyMix?.hard || 0}</span>
                        </div>
                        <div className="h-2 rounded-full overflow-hidden flex bg-slate-100">
                          <div
                            className="bg-emerald-500"
                            style={{ width: `${((p.difficultyMix?.easy || 0) / totalMix) * 100}%` }}
                          />
                          <div
                            className="bg-amber-400"
                            style={{ width: `${((p.difficultyMix?.medium || 0) / totalMix) * 100}%` }}
                          />
                          <div
                            className="bg-rose-500"
                            style={{ width: `${((p.difficultyMix?.hard || 0) / totalMix) * 100}%` }}
                          />
                        </div>
                      </div>

                      {/* Focus Topics */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(p.focusTopics || []).slice(0, 5).map((t, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold">
                      <span className={isSelected ? 'text-[#008080]' : 'text-slate-400'}>
                        {isSelected ? 'Đang chọn phương án này' : 'Bấm để chọn'}
                      </span>
                      {isSelected && <CheckCircle2 className="w-5 h-5 text-[#008080]" />}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Fine-tune & Generate Action Bar */}
            {selectedProposal && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 flex-1">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Số câu muốn sinh
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={40}
                      value={overrideCount}
                      onChange={(e) => setOverrideCount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#008080]"
                    />
                  </div>
                  <div className="sm:col-span-9">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ghi chú tinh chỉnh thêm (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={extraPrompt}
                      onChange={(e) => setExtraPrompt(e.target.value)}
                      placeholder="VD: Thêm 2 câu hỏi tình huống thực tế, không hỏi năm thành lập..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateQuiz}
                  disabled={generating}
                  className="px-6 py-3 rounded-xl bg-[#00B050] hover:bg-emerald-600 text-white font-extrabold text-sm shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Đang sinh bộ đề chi tiết...
                    </>
                  ) : (
                    <>
                      Sinh bộ đề &amp; Mở trình chỉnh sửa
                      <ChevronRight className="w-5 h-5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Markdown Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-slate-900">{previewDoc.originalName}</h3>
                <p className="text-xs text-slate-500">
                  Bản tóm tắt nội dung tài liệu ({previewDoc.summaryMarkdown?.length || 0} ký tự)
                </p>
              </div>
              <button
                onClick={() => setPreviewDoc(null)}
                className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 bg-slate-50">
              <pre className="whitespace-pre-wrap text-xs font-mono text-slate-800 leading-relaxed">
                {previewDoc.summaryMarkdown}
              </pre>
            </div>
          </div>
        </div>
      )}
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
