import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Sparkles,
  BookOpen,
  Calculator,
  Download,
  FileArchive,
  FileText,
  Play,
  Edit3,
  Save,
  Trash2,
  FolderOpen,
  Zap,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ChevronDown
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import MathExamA4Sheet from '../components/primary/MathExamA4Sheet';
import VietnameseExamA4Sheet from '../components/primary/VietnameseExamA4Sheet';
import AiBrainLoader from '../components/primary/AiBrainLoader';
import AiStatusPill from '../components/AiStatusPill';
import WalletTopupModal from '../components/WalletTopupModal';
import ExamErrorModal from '../components/ExamErrorModal';
import { api, getCsrfToken } from '../lib/api';

const TRANSIENT_HTTP_STATUSES = new Set([429, 502, 503, 504]);

function sanitizeFriendlyError(rawMsg) {
  const s = String(rawMsg || '').trim();
  if (!s || s.startsWith('{') || s.includes('"error"') || s.includes('RESOURCE_EXHAUSTED') || s.includes('UNAVAILABLE')) {
    return 'Hệ thống AI hiện đang bận hoặc đường truyền tạm gián đoạn. Bạn có thể bấm Thử lại ngay.';
  }
  return s;
}

async function postJsonWithSilentRetry(url, body, { signal, maxRetries = 2, onRetry } = {}) {
  const retryDelays = [1500, 2800];
  let lastErr = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (signal?.aborted) {
      const abortErr = new Error('ABORTED');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    try {
      const csrf = getCsrfToken();
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {})
        },
        body: JSON.stringify(body ?? {}),
        signal
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json().catch(() => ({}))
        : await res.text().catch(() => '');

      if (res.ok) return data;

      const isTransient = TRANSIENT_HTTP_STATUSES.has(res.status) || Boolean(data?.retryable);
      const err = new Error(sanitizeFriendlyError(data?.error || (typeof data === 'string' ? data : '')));
      err.status = res.status;
      err.code = data?.code || null;
      err.data = data;
      err.retryable = isTransient;
      lastErr = err;

      if (isTransient && attempt < maxRetries) {
        onRetry?.(attempt + 1);
        await new Promise((r) => setTimeout(r, retryDelays[attempt] || 2500));
        continue;
      }
      throw err;
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (err?.status === 402) throw err;
      lastErr = err;
      const isNetworkErr = !err?.status;
      if ((isNetworkErr || err?.retryable) && attempt < maxRetries) {
        onRetry?.(attempt + 1);
        await new Promise((r) => setTimeout(r, retryDelays[attempt] || 2500));
        continue;
      }
      throw new Error(sanitizeFriendlyError(err?.message));
    }
  }

  throw new Error(sanitizeFriendlyError(lastErr?.message));
}

const TERMS = [
  { id: 'gk1', label: 'Giữa HK I' },
  { id: 'ck1', label: 'Cuối HK I' },
  { id: 'gk2', label: 'Giữa HK II' },
  { id: 'ck2', label: 'Cuối HK II' }
];

const PROMPT_CHIPS = {
  math: [
    'Tạo đề Toán chuẩn Thông tư 27 & 89/2026, đa dạng hình trực quan',
    'Chủ đề ngày Tết cổ truyền cho các bài toán có lời văn',
    'Chủ đề nông trại và thiên nhiên, tăng bài toán tìm quy luật',
    'Tập trung ôn tập hình học và đổi đơn vị đo lường'
  ],
  vietnamese: [
    'Chủ đề tình cảm gia đình, ông bà cha mẹ ấm áp',
    'Chủ đề thiên nhiên mùa xuân và các loài vật dễ thương',
    'Chủ đề mái trường, thầy cô và tình bạn trong sáng',
    'Chủ đề lòng nhân ái, giúp đỡ mọi người xung quanh'
  ]
};

export default function PrimaryExamStudioPage() {
  const { id: routeSetId } = useParams();
  const navigate = useNavigate();

  // Form config state
  const [subject, setSubject] = useState('math');
  const [grade, setGrade] = useState(1);
  const [term, setTerm] = useState('ck1');
  const [count, setCount] = useState(3);
  const [prompt, setPrompt] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [academicYear, setAcademicYear] = useState('2026 – 2027');
  const [enableSkinning, setEnableSkinning] = useState(false);

  // Active set & saved sets
  const [savedSets, setSavedSets] = useState([]);
  const [activeSet, setActiveSet] = useState(null);
  const [selectedExamIdx, setSelectedExamIdx] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Statuses
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingMode, setExportingMode] = useState('');
  const [rerollingKey, setRerollingKey] = useState('');
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [pushingLive, setPushingLive] = useState(false);
  const [error, setError] = useState('');
  const [canRetryAction, setCanRetryAction] = useState(false);
  const [notice, setNotice] = useState('');
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [shortfallInfo, setShortfallInfo] = useState(null);
  const [freeTrialsRemaining, setFreeTrialsRemaining] = useState(3);
  const [errorPopup, setErrorPopup] = useState({ open: false, title: '', message: '' });
  const abortRef = useRef(null);
  const lastRetryFnRef = useRef(null);

  const refreshFreeTrials = async () => {
    try {
      const data = await api.get('/api/billing/me');
      if (typeof data?.freeTrials?.remaining === 'number') {
        setFreeTrialsRemaining(data.freeTrials.remaining);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshFreeTrials();
    window.addEventListener('wallet:updated', refreshFreeTrials);
    return () => window.removeEventListener('wallet:updated', refreshFreeTrials);
  }, []);

  const loadSavedSets = async () => {
    try {
      const data = await api.get('/api/primary-exams');
      setSavedSets(data.sets || []);
    } catch {
      // ignore
    }
  };

  const loadSetById = async (setId) => {
    if (!setId) return;
    try {
      setError('');
      const data = await api.get(`/api/primary-exams/${setId}`);
      if (data.set) {
        setActiveSet(data.set);
        setSubject(data.set.subject);
        setGrade(data.set.grade);
        setTerm(data.set.term);
        setSelectedExamIdx(0);
        setEditMode(false);
        setDirty(false);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSavedSets();
    if (routeSetId) {
      loadSetById(routeSetId);
    }
  }, [routeSetId]);

  const handleCancelAiWork = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setGenerating(false);
    setRerollingKey('');
    setRetryAttempt(0);
    setNotice('Đã dừng thao tác tạo đề theo yêu cầu.');
  };

  const runGenerate = async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastRetryFnRef.current = runGenerate;

    setGenerating(true);
    setRetryAttempt(0);
    setError('');
    setCanRetryAction(false);
    setNotice('');
    try {
      const data = await postJsonWithSilentRetry(
        '/api/primary-exams/generate',
        {
          subject,
          grade,
          term,
          count,
          prompt,
          schoolName,
          academicYear,
          enableSkinning
        },
        {
          signal: controller.signal,
          maxRetries: 2,
          onRetry: (attemptNum) => setRetryAttempt(attemptNum)
        }
      );
      setActiveSet(data.set);
      setSelectedExamIdx(0);
      setEditMode(false);
      setDirty(false);
      const chargedLabel =
        data.billing?.chargedAmount > 0
          ? ` • Đã trừ ${Number(data.billing.chargedAmount).toLocaleString('vi-VN')}đ`
          : '';
      const doneMsg =
        data.tokensUsed === 0
          ? `Sinh tức thì ${data.set.exams.length} đề bằng Bộ sinh chuẩn hóa${chargedLabel}!`
          : `Hoàn tất biên soạn ${data.set.exams.length} đề${chargedLabel}.`;
      setNotice(doneMsg);
      window.dispatchEvent(new Event('wallet:updated'));
      loadSavedSets();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (err?.status === 402 && err?.code === 'INSUFFICIENT_BALANCE') {
        setShortfallInfo(err.data || null);
        setWalletModalOpen(true);
        return;
      }
      setErrorPopup({
        open: true,
        title: 'Chưa thể tạo bộ đề Tiểu học lúc này',
        message: sanitizeFriendlyError(err.message)
      });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      setRetryAttempt(0);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    await runGenerate();
  };

  const handleRerollMath = async (sectionKind, itemIndex) => {
    if (!activeSet) return;
    const key = `${sectionKind}_${itemIndex}`;
    setRerollingKey(key);
    setError('');
    setCanRetryAction(false);
    try {
      const data = await api.post(`/api/primary-exams/${activeSet.id}/reroll-block`, {
        examIndex: selectedExamIdx,
        sectionKind,
        itemIndex
      });
      setActiveSet(data.set);
      window.dispatchEvent(new Event('wallet:updated'));
      setNotice(
        data.chargedAmount > 0
          ? `Đã đổi sang bài Toán khác (-${data.chargedAmount.toLocaleString('vi-VN')}đ).`
          : 'Đã đổi sang câu Toán khác cùng chuẩn kiến thức (lượt miễn phí)!'
      );
    } catch (err) {
      if (err?.status === 402 || err?.data?.code === 'INSUFFICIENT_BALANCE') {
        setShortfallInfo(err?.data || { requiredAmount: 500 });
        setWalletModalOpen(true);
        return;
      }
      lastRetryFnRef.current = () => handleRerollMath(sectionKind, itemIndex);
      setErrorPopup({
        open: true,
        title: 'Chưa thể đổi câu Toán lúc này',
        message: sanitizeFriendlyError(err.message)
      });
    } finally {
      setRerollingKey('');
    }
  };

  const handleRerollViet = async (scope) => {
    if (!activeSet) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastRetryFnRef.current = () => handleRerollViet(scope);

    setRerollingKey(scope);
    setRetryAttempt(0);
    setError('');
    setCanRetryAction(false);
    try {
      const data = await postJsonWithSilentRetry(
        `/api/primary-exams/${activeSet.id}/reroll-block`,
        {
          examIndex: selectedExamIdx,
          scope
        },
        {
          signal: controller.signal,
          maxRetries: 2,
          onRetry: (attemptNum) => setRetryAttempt(attemptNum)
        }
      );
      setActiveSet(data.set);
      window.dispatchEvent(new Event('wallet:updated'));
      setNotice(
        `Hệ thống AI đã làm mới phần ${scope === 'reading' ? 'Đọc hiểu' : 'Kiểm tra Viết'}${
          data.chargedAmount > 0 ? ` (-${data.chargedAmount.toLocaleString('vi-VN')}đ)` : ''
        }.`
      );
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (err?.status === 402 || err?.data?.code === 'INSUFFICIENT_BALANCE') {
        setShortfallInfo(err?.data || { requiredAmount: 2500 });
        setWalletModalOpen(true);
        return;
      }
      setErrorPopup({
        open: true,
        title: 'Chưa thể đổi nội dung Tiếng Việt lúc này',
        message: sanitizeFriendlyError(err.message)
      });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRerollingKey('');
      setRetryAttempt(0);
    }
  };

  const handleUpdateExamLocal = (updatedExam) => {
    if (!activeSet) return;
    const nextExams = [...activeSet.exams];
    nextExams[selectedExamIdx] = updatedExam;
    setActiveSet({ ...activeSet, exams: nextExams });
    setDirty(true);
  };

  const handleSaveEdits = async () => {
    if (!activeSet) return;
    setSaving(true);
    setError('');
    try {
      const data = await api.put(`/api/primary-exams/${activeSet.id}`, {
        title: activeSet.title,
        exams: activeSet.exams
      });
      setActiveSet(data.set);
      setDirty(false);
      setEditMode(false);
      setNotice('Đã lưu mọi chỉnh sửa của bộ đề.');
      loadSavedSets();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (exportMode) => {
    if (!activeSet) return;
    setExportingMode(exportMode);
    setError('');
    try {
      if (dirty) {
        await api.put(`/api/primary-exams/${activeSet.id}`, {
          title: activeSet.title,
          exams: activeSet.exams
        });
        setDirty(false);
      }

      const csrf = getCsrfToken();
      const res = await fetch(`/api/primary-exams/${activeSet.id}/export-zip`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {})
        },
        body: JSON.stringify({
          exportMode,
          schoolName: schoolName || undefined,
          academicYear: academicYear || undefined
        })
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Xuất file thất bại.');
      }

      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const fnMatch = disp.match(/filename="([^"]+)"/);
      const fileName =
        fnMatch?.[1] ||
        (exportMode === 'merged_docx' ? `${activeSet.title}.docx` : `${activeSet.title}.zip`);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice(`Đã tải xuống ${fileName} chuẩn A4 Times New Roman!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExportingMode('');
    }
  };

  const handlePushToLiveQuiz = async () => {
    if (!activeSet) return;
    setPushingLive(true);
    setError('');
    try {
      if (dirty) {
        await api.put(`/api/primary-exams/${activeSet.id}`, {
          title: activeSet.title,
          exams: activeSet.exams
        });
        setDirty(false);
        setEditMode(false);
      }
      const data = await api.post(`/api/primary-exams/${activeSet.id}/to-live-quiz`, {
        examIndex: selectedExamIdx,
        roomTheme: 'cute-alism'
      });
      if (data.quizId) {
        navigate(`/quizzes/${data.quizId}/edit`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPushingLive(false);
    }
  };

  const handleDeleteSet = async (idToDelete) => {
    if (!window.confirm('Xóa bộ đề Tiểu học này?')) return;
    try {
      await api.del(`/api/primary-exams/${idToDelete}`);
      if (activeSet?.id === idToDelete) {
        setActiveSet(null);
      }
      loadSavedSets();
    } catch (err) {
      setError(err.message);
    }
  };

  const currentExam = activeSet?.exams?.[selectedExamIdx] || null;

  return (
    <AppShell>
      <main className="mx-auto max-w-[var(--content-max)] px-[var(--space-page-x)] py-6">
        {/* Header banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              CTGDPT 2018 • TT 27 &amp; TT 89/2026 • Lớp 1 – 5
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Soạn Đề Thi Tiểu Học Thông Minh
            </h1>
            <p className="text-sm text-slate-600">
              Toán (sinh tức thì chuẩn hóa, 18 hàm hình vẽ SVG sắc nét) &amp; Tiếng Việt (tự tách Phiếu Đọc GV, Phiếu Chính tả &amp; kiểm định chính tả c/k, g/gh, ng/ngh).
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-sm font-medium flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{error}</span>
            </div>
            {canRetryAction && lastRetryFnRef.current && (
              <button
                type="button"
                onClick={() => lastRetryFnRef.current?.()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            )}
          </div>
        )}
        {notice && (
          <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            {notice}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* CỘT TRÁI: CẤU HÌNH & PROMPT (4/12) */}
          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={handleGenerate}
              className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4"
            >
              {/* 1. Chọn môn học */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                  1. Chọn môn học
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSubject('math')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl border-2 text-sm font-black transition cursor-pointer ${
                      subject === 'math'
                        ? 'border-[#008080] bg-sky-50 text-[#0F2429]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Calculator className="w-4 h-4 text-[#008080]" />
                    Toán học
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubject('vietnamese')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl border-2 text-sm font-black transition cursor-pointer ${
                      subject === 'vietnamese'
                        ? 'border-amber-500 bg-amber-50 text-amber-950'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-amber-600" />
                    Tiếng Việt
                  </button>
                </div>
              </div>

              {/* 2. Chọn Khối Lớp 1–5 */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                  2. Khối lớp
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGrade(g)}
                      className={`py-2 rounded-xl text-sm font-black transition cursor-pointer ${
                        grade === g
                          ? 'bg-[#0F2429] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Lớp {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Chọn Kỳ thi */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                  3. Thời điểm kiểm tra
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {TERMS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTerm(t.id)}
                      className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                        term === t.id
                          ? 'bg-[#008080] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {grade === 5 && (term === 'ck1' || term === 'ck2') && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                    <Sparkles className="w-3 h-3 shrink-0 text-indigo-600" />
                    Ôn luyện chuẩn cấu trúc đề chung Sở GD&amp;ĐT (TT 89/2026)
                  </div>
                )}
              </div>

              {/* 4. Số lượng đề (1–10) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-500">
                    4. Số lượng đề tạo cùng lúc
                  </label>
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-xs font-black">
                    {count} đề khác nhau
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full accent-[#008080] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 font-bold">
                  <span>1 đề</span>
                  <span>5 đề</span>
                  <span>10 đề</span>
                </div>
              </div>

              {/* 5. Thông tin tiêu đề (tùy chọn) */}
              <details className="group rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2 lg:contents">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 text-xs font-black text-slate-700 lg:hidden">
                  <span>Thông tin nâng cao và prompt</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                </summary>
              <div className="mt-3 grid grid-cols-2 gap-2 lg:mt-0">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Tên trường (tùy chọn)</label>
                  <input
                    type="text"
                    placeholder="VD: Nguyễn Trãi"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Năm học</label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#008080]"
                  />
                </div>
              </div>

              {/* 6. Prompt yêu cầu riêng */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-500">
                    5. Prompt tùy chỉnh {subject === 'math' ? '(tùy chọn chủ đề lời văn)' : '(chủ đề bài đọc)'}
                  </label>
                  {prompt.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt('');
                        setEnableSkinning(false);
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Xóa prompt
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPrompt(nextVal);
                    setEnableSkinning(Boolean(nextVal.trim()));
                  }}
                  placeholder={
                    subject === 'math'
                      ? 'Để trống để sinh tức thì đề chuẩn Thông tư 27 & 89/2026, hoặc nhập yêu cầu riêng (VD: chủ đề ngày Tết, tăng bài toán tìm quy luật, bài thực tế)...'
                      : 'Nhập chủ đề bài đọc & yêu cầu riêng chuẩn Thông tư 27 & 89/2026 (VD: tình cảm gia đình, thiên nhiên mùa xuân)...'
                  }
                  className="w-full p-3 rounded-2xl border border-slate-200 text-sm focus:outline-none focus:border-[#008080]"
                />

                {/* Gợi ý nhanh */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(PROMPT_CHIPS[subject] || []).map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setPrompt(chip);
                        setEnableSkinning(true);
                      }}
                      className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-sky-100 hover:text-sky-900 text-slate-600 font-medium transition cursor-pointer text-left"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                {subject === 'math' && prompt.trim() && (
                  <label className="mt-2.5 flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableSkinning}
                      onChange={(e) => setEnableSkinning(e.target.checked)}
                      className="rounded accent-[#008080]"
                    />
                    Bật <strong>AI Micro-Skinning</strong> viết lại bối cảnh bài toán lời văn theo chủ đề (giữ nguyên 100% đáp số)
                  </label>
                )}
              </div>
              </details>

              <button
                type="submit"
                disabled={generating}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white font-black text-sm shadow-md flex flex-wrap items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <Zap className="w-4 h-4 text-[#EF8823] shrink-0" />
                <span>
                  {generating
                    ? 'Đang biên soạn bộ đề...'
                    : subject === 'math' && !prompt.trim()
                      ? `Sinh ngay ${count} đề Toán Lớp ${grade}`
                      : `Tạo ${count} đề ${subject === 'math' ? 'Toán' : 'Tiếng Việt'} Lớp ${grade}`}
                </span>
                {!generating && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                      count <= 1 && freeTrialsRemaining > 0
                        ? 'bg-emerald-400/25 text-emerald-100'
                        : 'bg-amber-400/25 text-amber-100'
                    }`}
                  >
                    {count <= 1 && freeTrialsRemaining > 0
                      ? `Miễn phí (${freeTrialsRemaining}/3)`
                      : `Phí gói: ${Math.min(50000, count * 5000).toLocaleString('vi-VN')}đ`}
                  </span>
                )}
              </button>
              <p className="text-[11px] text-center text-slate-500">
                {count <= 1
                  ? freeTrialsRemaining > 0
                    ? `Bạn còn ${freeTrialsRemaining}/3 lượt tạo thử 1 đề miễn phí.`
                    : 'Phí tạo 1 đề: 5.000đ. Hoàn tiền tự động nếu AI gặp sự cố.'
                  : `Gói ${count} đề khác nhau: ${Math.min(50000, count * 5000).toLocaleString('vi-VN')}đ (5.000đ/đề, tối đa 50.000đ cho 10 đề). Hoàn tiền tự động nếu AI gặp sự cố.`}
              </p>
            </form>

            {/* Thư viện bộ đề Tiểu học đã lưu */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <FolderOpen className="w-4 h-4 text-[#008080]" />
                  Bộ đề đã tạo ({savedSets.length})
                </h2>
              </div>

              {savedSets.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Chưa có bộ đề Tiểu học nào. Hãy bấm tạo ở phía trên!
                </p>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {savedSets.map((s) => (
                    <div
                      key={s.id}
                      onClick={() => loadSetById(s.id)}
                      className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                        activeSet?.id === s.id
                          ? 'border-[#008080] bg-sky-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 truncate">{s.title}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold ${
                              s.subject === 'math'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {s.subject === 'math' ? 'Toán' : 'Tiếng Việt'} L{s.grade}
                          </span>
                          <span>{s.examCount} đề</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDeleteSet(s.id);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="Xóa bộ đề"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* CỘT PHẢI: LIVE A4 PREVIEW & ACTIONS (8/12) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Hiệu ứng Bộ não đang hoạt động khi đang sinh đề */}
            {generating && (
              <AiBrainLoader
                subject={subject}
                mode="generate"
                retryAttempt={retryAttempt}
                onCancel={handleCancelAiWork}
              />
            )}

            {!generating && !activeSet && (
              <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-50 text-[#008080] flex items-center justify-center">
                  <FileText className="w-8 h-8" />
                </div>
                <h2 className="text-lg font-black text-slate-800">
                  Sẵn sàng biên soạn đề thi Tiểu học Lớp 1 – 5
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Chọn <strong>Môn học</strong>, <strong>Khối lớp</strong>, <strong>Kỳ thi</strong> trong bảng cấu hình rồi bấm tạo để xem trước ngay trang A4 chuẩn Thông tư 27 &amp; 89/2026 và xuất Word (.docx / .zip).
                </p>
              </div>
            )}

            {!generating && activeSet && currentExam && (
              <>
                {/* Action Toolbar */}
                <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-black text-slate-900 text-base">{activeSet.title}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                        {activeSet.tokensUsed === 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                            Chuẩn hóa 100% chính xác
                          </span>
                        )}
                        <span className="text-slate-500">
                          {activeSet.exams.length} đề • Chuẩn A4 Times New Roman
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {editMode ? (
                        <button
                          type="button"
                          onClick={handleSaveEdits}
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {saving ? 'Đang lưu...' : 'Lưu chỉnh sửa'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditMode(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Sửa trực tiếp
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={Boolean(exportingMode)}
                        onClick={() => handleExport('zip')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2429] hover:bg-[#008080] text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
                      >
                        <FileArchive className="w-3.5 h-3.5" />
                        {exportingMode === 'zip' ? 'Đang nén ZIP...' : 'Tải ZIP (.docx + Đáp án)'}
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(exportingMode)}
                        onClick={() => handleExport('merged_docx')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-900 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exportingMode === 'merged_docx' ? 'Đang xuất...' : 'Tải 1 file .docx gộp'}
                      </button>

                      <button
                        type="button"
                        disabled={pushingLive}
                        onClick={handlePushToLiveQuiz}
                        title="Đẩy phần Trắc nghiệm của đề đang chọn vào Phòng thi Live QR giao diện Cute-alism"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 hover:opacity-95 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {pushingLive ? 'Đang chuyển...' : 'Mở Live QR (Cute)'}
                      </button>
                    </div>
                  </div>

                  {/* Chọn Đề số 1..N */}
                  {activeSet.exams.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      <span className="text-[11px] font-bold text-slate-400 mr-1 uppercase">Chọn đề xem:</span>
                      {activeSet.exams.map((ex, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedExamIdx(idx)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                            selectedExamIdx === idx
                              ? 'bg-[#008080] text-white shadow-xs'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          Đề số {ex.examNumber || idx + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Liquid Orb status banner khi lưu / xuất Word / đồng bộ Live QR */}
                {(saving || exportingMode || pushingLive) && (
                  <div className="flex justify-center py-1">
                    <AiStatusPill
                      contextKey={
                        saving
                          ? 'save_changes'
                          : exportingMode
                            ? 'docx_export'
                            : 'qr_arena_sync'
                      }
                      size="sm"
                    />
                  </div>
                )}

                {/* Hiệu ứng AI đang hoạt động khi đổi nhanh 1 phần (reroll Tiếng Việt) */}
                {(rerollingKey === 'reading' || rerollingKey === 'writing') && (
                  <AiBrainLoader
                    subject={activeSet.subject}
                    mode="reroll"
                    retryAttempt={retryAttempt}
                    onCancel={handleCancelAiWork}
                    compact
                  />
                )}

                {/* Live A4 Sheet */}
                {activeSet.subject === 'math' ? (
                  <MathExamA4Sheet
                    exam={currentExam}
                    schoolNameOverride={schoolName}
                    academicYearOverride={academicYear}
                    editMode={editMode}
                    rerollingKey={rerollingKey}
                    onRerollItem={handleRerollMath}
                    onUpdateExam={handleUpdateExamLocal}
                  />
                ) : (
                  <VietnameseExamA4Sheet
                    exam={currentExam}
                    schoolNameOverride={schoolName}
                    academicYearOverride={academicYear}
                    editMode={editMode}
                    rerollingKey={rerollingKey}
                    onRerollScope={handleRerollViet}
                    onUpdateExam={handleUpdateExamLocal}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </main>

      <WalletTopupModal
        open={walletModalOpen}
        onClose={() => {
          setWalletModalOpen(false);
          setShortfallInfo(null);
        }}
        suggestedAmount={shortfallInfo?.shortfall || 0}
        shortfallInfo={shortfallInfo}
        onPaidSuccess={() => {
          window.dispatchEvent(new Event('wallet:updated'));
          setWalletModalOpen(false);
          setShortfallInfo(null);
          runGenerate();
        }}
      />

      <ExamErrorModal
        open={errorPopup.open}
        title={errorPopup.title}
        message={errorPopup.message}
        onRetry={() => {
          setErrorPopup({ open: false, title: '', message: '' });
          if (typeof lastRetryFnRef.current === 'function') {
            lastRetryFnRef.current();
          }
        }}
        onCancel={() => {
          setErrorPopup({ open: false, title: '', message: '' });
          setError('');
          setCanRetryAction(false);
        }}
      />
    </AppShell>
  );
}
