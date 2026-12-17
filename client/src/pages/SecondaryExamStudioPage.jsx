import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Atom,
  BookOpen,
  Download,
  Loader2,
  QrCode,
  Sparkles,
  Trash2,
  AlertTriangle,
  Zap
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import AiBrainLoader from '../components/primary/AiBrainLoader';
import AiStatusPill from '../components/AiStatusPill';
import SecondaryExamA4Sheet from '../components/secondary/SecondaryExamA4Sheet';
import WalletTopupModal from '../components/WalletTopupModal';
import ExamErrorModal from '../components/ExamErrorModal';
import { api, getCsrfToken } from '../lib/api';

const FALLBACK_SUBJECTS = [
  { id: 'math', name: 'Toán học', defaultDuration: 90, allowedDurations: [45, 60, 90, 120] },
  { id: 'natural_science', name: 'Khoa học tự nhiên (Lí – Hóa – Sinh)', defaultDuration: 60, allowedDurations: [45, 60, 90] },
  { id: 'literature', name: 'Ngữ văn', defaultDuration: 90, allowedDurations: [60, 90, 120] },
  { id: 'english', name: 'Tiếng Anh', defaultDuration: 60, allowedDurations: [45, 60, 90] },
  { id: 'history_geo', name: 'Lịch sử và Địa lí', defaultDuration: 60, allowedDurations: [45, 60, 90] },
  { id: 'informatics', name: 'Tin học', defaultDuration: 45, allowedDurations: [45, 60] },
  { id: 'technology', name: 'Công nghệ', defaultDuration: 45, allowedDurations: [45, 60] },
  { id: 'civic_ed', name: 'Giáo dục công dân', defaultDuration: 45, allowedDurations: [45, 60] },
  { id: 'comment_only', name: 'Môn đánh giá nhận xét (Đ/CĐ)', defaultDuration: 45, allowedDurations: [45, 60] }
];

const TERMS = [
  { code: 'gk1', label: 'Giữa Học kì I' },
  { code: 'ck1', label: 'Cuối Học kì I' },
  { code: 'gk2', label: 'Giữa Học kì II' },
  { code: 'ck2', label: 'Cuối Học kì II' },
  { code: 'grade10_prep', label: 'Luyện thi vào Lớp 10 (Lớp 9)' }
];

export default function SecondaryExamStudioPage() {
  const { id: routeSetId } = useParams();
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState(FALLBACK_SUBJECTS);
  const [savedSets, setSavedSets] = useState([]);
  const [activeSet, setActiveSet] = useState(null);
  const [activeExamIndex, setActiveExamIndex] = useState(0);

  // Form state
  const [subject, setSubject] = useState('math');
  const [grade, setGrade] = useState(9);
  const [term, setTerm] = useState('ck1');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [count, setCount] = useState(1);
  const [schoolName, setSchoolName] = useState('');
  const [academicYear, setAcademicYear] = useState('2026 – 2027');
  const [prompt, setPrompt] = useState('');

  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [converting, setConverting] = useState(false);
  const [rerollingKey, setRerollingKey] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [freeTrialsRemaining, setFreeTrialsRemaining] = useState(3);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletRequiredAmount, setWalletRequiredAmount] = useState(0);
  const [errorPopup, setErrorPopup] = useState({ open: false, title: '', message: '' });
  const abortRef = useRef(null);
  const lastRetryFnRef = useRef(null);

  const selectedSubjectObj = subjects.find((s) => s.id === subject) || FALLBACK_SUBJECTS[0];

  const loadList = async () => {
    try {
      const [metaRes, listRes, billRes] = await Promise.all([
        api.get('/api/secondary-exams/meta').catch(() => null),
        api.get('/api/secondary-exams'),
        api.get('/api/billing/me').catch(() => null)
      ]);
      if (metaRes?.subjects?.length) setSubjects(metaRes.subjects);
      if (typeof billRes?.freeTrials?.remaining === 'number') {
        setFreeTrialsRemaining(billRes.freeTrials.remaining);
      }
      setSavedSets(listRes.sets || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const loadDetail = async (setId) => {
    if (!setId) return;
    setError('');
    try {
      const res = await api.get(`/api/secondary-exams/${setId}`);
      setActiveSet(res.set);
      setActiveExamIndex(0);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (routeSetId) loadDetail(routeSetId);
  }, [routeSetId]);

  const handleSubjectChange = (nextSubj) => {
    setSubject(nextSubj);
    const obj = subjects.find((s) => s.id === nextSubj);
    if (obj?.defaultDuration) setDurationMinutes(obj.defaultDuration);
  };

  const handleCancelAiWork = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setGenerating(false);
    setRerollingKey('');
    setNotice('Đã dừng thao tác tạo đề theo yêu cầu.');
  };

  const runGenerate = async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastRetryFnRef.current = runGenerate;

    setGenerating(true);
    setError('');
    setNotice('');
    setWarnings([]);
    setErrorPopup({ open: false, title: '', message: '' });
    try {
      const examMode =
        subject === 'comment_only'
          ? 'rubric_comment'
          : term === 'grade10_prep' && grade === 9
            ? 'grade10_prep'
            : 'periodic_7991';

      const csrf = getCsrfToken();
      const resp = await fetch('/api/secondary-exams/generate', {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {})
        },
        body: JSON.stringify({
          subject,
          grade,
          term,
          examMode,
          durationMinutes,
          count,
          schoolName,
          academicYear,
          prompt
        })
      });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (resp.status === 402 || res.code === 'INSUFFICIENT_BALANCE') {
          setWalletRequiredAmount(Number(res.requiredAmount || count * 5000));
          setWalletModalOpen(true);
          return;
        }
        throw new Error(res.error || 'Không thể sinh bộ đề THCS lúc này.');
      }
      setActiveSet(res.set);
      setActiveExamIndex(0);
      setWarnings(res.warnings || []);
      if (typeof res.freeTrials?.remaining === 'number') {
        setFreeTrialsRemaining(res.freeTrials.remaining);
      }
      window.dispatchEvent(new Event('wallet:updated'));
      loadList();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setErrorPopup({
          open: true,
          title: 'Chưa thể tạo bộ đề THCS lúc này',
          message: err.message || 'Hệ thống AI tạm thời quá tải hoặc mất kết nối. Bạn có thể thử lại ngay.'
        });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    await runGenerate();
  };

  const handleRerollQuestion = async (examIndex, section, questionIndex) => {
    if (!activeSet) return;
    lastRetryFnRef.current = () => handleRerollQuestion(examIndex, section, questionIndex);
    const key = `${examIndex}:${section}:${questionIndex}`;
    setRerollingKey(key);
    setError('');
    setErrorPopup({ open: false, title: '', message: '' });
    try {
      const res = await api.post(`/api/secondary-exams/${activeSet.id}/reroll-question`, {
        examIndex,
        section,
        questionIndex
      });
      setActiveSet(res.set);
      window.dispatchEvent(new Event('wallet:updated'));
      setNotice(
        res.chargedAmount > 0
          ? `Đã đổi câu hỏi thành công (-${res.chargedAmount.toLocaleString('vi-VN')}đ).`
          : 'Đã đổi câu hỏi thành công.'
      );
    } catch (err) {
      if (err?.status === 402 || err?.data?.code === 'INSUFFICIENT_BALANCE') {
        setWalletRequiredAmount(Number(err?.data?.requiredAmount || 1000));
        setWalletModalOpen(true);
        return;
      }
      setErrorPopup({
        open: true,
        title: 'Chưa thể đổi câu hỏi này',
        message: err.message || 'Hệ thống AI tạm thời chưa phản hồi. Bạn có thể bấm Thử lại ngay.'
      });
    } finally {
      setRerollingKey('');
    }
  };

  const handleExportDocx = async () => {
    if (!activeSet) return;
    setExporting(true);
    setError('');
    try {
      const csrf = getCsrfToken();
      const resp = await fetch(`/api/secondary-exams/${activeSet.id}/export`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {})
        },
        body: JSON.stringify({ includeAnswers: true, includeMatrix: true })
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Lỗi xuất file Word.');
      }
      const blob = await resp.blob();
      const disp = resp.headers.get('content-disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/);
      const filename = nameMatch ? nameMatch[1] : `De_THCS_${activeSet.subject}_Lop${activeSet.grade}.docx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Không thể xuất file Word.');
    } finally {
      setExporting(false);
    }
  };

  const handleConvertToQuiz = async () => {
    if (!activeSet) return;
    setConverting(true);
    setError('');
    try {
      const res = await api.post(`/api/secondary-exams/${activeSet.id}/convert-to-quiz`, {
        examIndex: activeExamIndex
      });
      navigate(`/quizzes/${res.quizId}/edit`);
    } catch (err) {
      setError(err.message || 'Không thể chuyển sang Phòng thi QR.');
    } finally {
      setConverting(false);
    }
  };

  const handleDeleteSet = async (setId) => {
    if (!window.confirm('Xóa bộ đề THCS này?')) return;
    try {
      await api.del(`/api/secondary-exams/${setId}`);
      setSavedSets((prev) => prev.filter((s) => s.id !== setId));
      if (activeSet?.id === setId) setActiveSet(null);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell className="flex flex-col">
      <main className="mx-auto flex w-full max-w-[var(--content-max)] flex-1 flex-col gap-6 px-[var(--space-page-x)] py-6">
        {/* Header banner (hidden when printing) */}
        <section className="print:hidden rounded-[var(--radius-panel)] bg-gradient-to-br from-[#0F2429] via-[#12385c] to-[#008080] p-6 text-white shadow-[var(--shadow-panel)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-amber-300">
                <Atom className="h-3.5 w-3.5" />
                Chuẩn TT 22/2021 · Công văn 7991/BGDĐT-GDTrH · OMML Word Native
              </div>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                Studio Soạn Đề Thi AI Cấp THCS (Lớp 6 – Lớp 9)
              </h1>
              <p className="max-w-3xl text-sm text-blue-100/90">
                Hỗ trợ đầy đủ môn Toán, KHTN (Lí–Hóa–Sinh), Ngữ văn, Tiếng Anh, LS&amp;ĐL, Tin học, Công nghệ, GDCD. Công thức LaTeX &amp; Hóa học (\ce) xuất chuẩn Word Equation chỉnh sửa được, kèm Ma trận &amp; Bản đặc tả.
              </p>
            </div>
          </div>
        </section>

        {error && (
          <div className="print:hidden rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="print:hidden rounded-2xl border border-sky-200 bg-sky-50 p-3.5 text-xs font-semibold text-sky-800">
            {notice}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="print:hidden rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="flex items-center gap-1.5 font-extrabold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Lưu ý rà soát nhanh từ bộ kiểm tra công thức:
            </div>
            <ul className="mt-1 list-disc pl-5">
              {warnings.flatMap((w) => w.items || []).slice(0, 5).map((item, i) => (
                <li key={i}>{item.message}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Config & History Panel (hidden when printing) */}
          <aside className="print:hidden space-y-5 lg:col-span-4">
            <form
              onSubmit={handleGenerate}
              className="space-y-4 rounded-[var(--radius-card)] border border-slate-200 bg-white p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Sparkles className="h-4 w-4 text-[#EF8823]" />
                <h2 className="text-sm font-black text-[#0F2429]">Cấu hình sinh bộ đề THCS</h2>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">Môn học</label>
                <select
                  value={subject}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 focus:border-[#008080] focus:outline-none"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Khối lớp</label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    {[6, 7, 8, 9].map((g) => (
                      <option key={g} value={g}>Lớp {g}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Thời gian (phút)</label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    {(selectedSubjectObj.allowedDurations || [45, 60, 90]).map((d) => (
                      <option key={d} value={d}>{d} phút</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Kỳ kiểm tra</label>
                  <select
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800"
                  >
                    {TERMS.map((t) => (
                      <option key={t.code} value={t.code} disabled={t.code === 'grade10_prep' && grade !== 9}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Số lượng đề (1–10)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={count}
                    onChange={(e) => setCount(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Tên trường THCS</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="VD: THCS Nguyễn Du"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Năm học</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Phạm vi kiến thức / Yêu cầu riêng (tùy chọn)
                </label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="VD: Tập trung vào hệ phương trình, định lí Viète, bài toán hình học đường tròn và thêm 1 sơ đồ mạch điện song song..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs leading-relaxed focus:border-[#008080] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={generating}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white font-black text-sm shadow-md flex flex-wrap items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <Zap className="w-4 h-4 text-[#EF8823] shrink-0" />
                <span>
                  {generating
                    ? 'Đang biên soạn bộ đề...'
                    : `Tạo ${count} đề ${selectedSubjectObj.shortName || selectedSubjectObj.name} Lớp ${grade}`}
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
                      : `${(count * 5000).toLocaleString('vi-VN')}đ`}
                  </span>
                )}
              </button>
            </form>

            {/* Saved THCS Exam Sets */}
            <div className="space-y-3 rounded-[var(--radius-card)] border border-slate-200 bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#0F2429]">Bộ đề THCS đã lưu ({savedSets.length})</h2>
              </div>
              {savedSets.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có bộ đề THCS nào. Hãy tạo bộ đề đầu tiên phía trên.</p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {savedSets.map((s) => (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                        activeSet?.id === s.id
                          ? 'border-[#008080] bg-sky-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadDetail(s.id)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className="truncate font-extrabold text-slate-900">{s.title}</div>
                        <div className="text-[11px] text-slate-500">
                          Lớp {s.grade} · {s.durationMinutes}p · {s.examCount} đề
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSet(s.id)}
                        title="Xóa bộ đề"
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Right Preview & Export Area */}
          <section className="space-y-4 lg:col-span-8">
            {/* Hiệu ứng Bộ não đang hoạt động giống hệt trang Tiểu học */}
            {generating && (
              <AiBrainLoader
                subject={subject}
                mode="secondary_generate"
                onCancel={handleCancelAiWork}
              />
            )}

            {!generating && !activeSet && (
              <div className="print:hidden flex min-h-[420px] flex-col items-center justify-center rounded-[var(--radius-panel)] border border-dashed border-slate-300 bg-white p-10 text-center">
                <BookOpen className="h-10 w-10 text-[#008080]" />
                <h2 className="mt-3 text-lg font-black text-[#0F2429]">
                  Sẵn sàng soạn đề THCS chuẩn Công văn 7991
                </h2>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  Chọn môn học, khối lớp 6–9 và kỳ kiểm tra ở cột bên trái. Hệ thống tự lập Ma trận 40–30–30, kiểm tra cú pháp LaTeX/Hóa học và xuất bản in A4 chuẩn Microsoft Word OMML.
                </p>
              </div>
            )}

            {!generating && activeSet && (
              <>
                {rerollingKey && (
                  <AiBrainLoader
                    subject={activeSet.subject}
                    mode="secondary_reroll"
                    compact
                    onCancel={handleCancelAiWork}
                  />
                )}
                {/* Top Action Bar for active set (hidden when printing) */}
                <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeSet.exams.map((ex, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveExamIndex(idx)}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                          activeExamIndex === idx
                            ? 'bg-[#008080] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Đề {idx + 1} (Mã {ex.examCode || 101 + idx})
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportDocx}
                      disabled={exporting}
                      className="ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#008080] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#006666] disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {exporting ? 'Đang xuất Word...' : 'Tải Word (.DOCX/.ZIP) OMML'}
                    </button>
                    {activeSet.exams[activeExamIndex]?.mcq4?.length > 0 && (
                      <button
                        type="button"
                        onClick={handleConvertToQuiz}
                        disabled={converting}
                        className="ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#138A52] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {converting ? 'Đang chuyển...' : 'Đưa sang Phòng thi QR'}
                      </button>
                    )}
                  </div>
                </div>

                {(exporting || converting) && (
                  <div className="flex justify-center py-1">
                    <AiStatusPill
                      contextKey={exporting ? 'docx_export' : 'qr_arena_sync'}
                      size="sm"
                    />
                  </div>
                )}

                <SecondaryExamA4Sheet
                  examSet={activeSet}
                  examIndex={activeExamIndex}
                  onRerollQuestion={handleRerollQuestion}
                  rerollingKey={rerollingKey}
                />
              </>
            )}
          </section>
        </div>
      </main>

      <WalletTopupModal
        open={walletModalOpen}
        suggestedAmount={walletRequiredAmount || 5000}
        onClose={() => setWalletModalOpen(false)}
        onPaidSuccess={() => {
          window.dispatchEvent(new Event('wallet:updated'));
          setWalletModalOpen(false);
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
        }}
      />
    </AppShell>
  );
}
