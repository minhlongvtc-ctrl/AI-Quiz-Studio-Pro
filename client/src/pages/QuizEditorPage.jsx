import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Save,
  Play,
  Plus,
  Trash2,
  Clock,
  Wand2,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  History,
  RotateCcw,
  Send,
  X,
  Pin,
  Download,
  ImagePlus,
  Images,
  ChevronDown
} from 'lucide-react';
import Navbar from '../components/Navbar';
import AppShell from '../components/layout/AppShell';
import ExportExamModal from '../components/ExportExamModal';
import AiStatusPill from '../components/AiStatusPill';
import ExamErrorModal from '../components/ExamErrorModal';
import WalletTopupModal from '../components/WalletTopupModal';
import { api, formatDuration, GOAL_META, DIFFICULTY_META } from '../lib/api';
import { buildPopupErrorPayload, isSystemBusyError, isWalletError } from '../lib/errorHelper';
import {
  PRIMARY_CLIPART,
  CLIPART_CATEGORIES,
  getClipartById,
  svgToDataUrl,
  clipartToPngFile,
  composeClipartUnitsToPngFile
} from '../lib/primaryClipart';

const QUICK_REWRITE_PROMPTS = [
  'Viết lại câu hỏi rõ ràng hơn, giữ nguyên đáp án đúng',
  'Tăng độ khó các đáp án nhiễu cho sát thực tế hơn',
  'Chuyển thành câu hỏi tình huống thực tế và chỉnh lại thời lượng',
  'Rút gọn câu hỏi và các đáp án cho ngắn gọn, dễ đọc trên điện thoại'
];

function normalizeOptionsForEditor(rawOptions, correctIndex = 0) {
  const arr = Array.isArray(rawOptions) ? rawOptions : ['', '', '', ''];
  return arr.map((opt, i) => {
    if (typeof opt === 'string') {
      return { id: undefined, text: opt, image: '', isCorrect: i === Number(correctIndex), pinToBottom: false };
    }
    return {
      id: opt.id,
      text: opt.text ?? '',
      image: opt.image || '',
      isCorrect: typeof opt.isCorrect === 'boolean' ? opt.isCorrect : i === Number(correctIndex),
      pinToBottom: Boolean(opt.pinToBottom)
    };
  });
}

function cloneQuestionSnapshot(q) {
  const opts = normalizeOptionsForEditor(q.options, q.correctIndex);
  return {
    section: q.section || '',
    sourceRef: q.sourceRef || '',
    difficulty: q.difficulty || 'medium',
    timeLimitSec: Number(q.timeLimitSec) || 20,
    revealDurationSec: Number(q.revealDurationSec) || 5,
    question: q.question || '',
    questionImage: q.questionImage || '',
    questionType: q.questionType || 'mcq',
    options: opts.map((o) => ({ ...o })),
    correctIndex: Number(q.correctIndex) || 0,
    explanation: q.explanation || ''
  };
}

function summarizeChanges(prevQ, nextQ, userPrompt) {
  const diffs = [];
  if (prevQ.question !== nextQ.question) diffs.push('câu hỏi');
  if ((prevQ.questionImage || '') !== (nextQ.questionImage || '')) diffs.push('ảnh câu hỏi');
  const optsChanged =
    prevQ.options.length !== nextQ.options.length ||
    prevQ.options.some((o, i) => (o?.text ?? o) !== (nextQ.options[i]?.text ?? nextQ.options[i]));
  if (optsChanged) diffs.push('đáp án');
  const optImgsChanged = prevQ.options.some(
    (o, i) => (o?.image || '') !== (nextQ.options[i]?.image || '')
  );
  if (optImgsChanged) diffs.push('ảnh đáp án');
  if (Number(prevQ.correctIndex) !== Number(nextQ.correctIndex)) diffs.push('đáp án đúng');
  if (Number(prevQ.timeLimitSec) !== Number(nextQ.timeLimitSec)) {
    diffs.push(`thời lượng ${prevQ.timeLimitSec}s → ${nextQ.timeLimitSec}s`);
  }
  if (prevQ.difficulty !== nextQ.difficulty) diffs.push('độ khó');
  if (prevQ.explanation !== nextQ.explanation) diffs.push('giải thích');

  const diffText = diffs.length > 0 ? `Cập nhật: ${diffs.join(', ')}` : 'Tinh chỉnh câu chữ';
  const promptShort = userPrompt ? userPrompt.trim().slice(0, 72) : '';
  return promptShort ? `"${promptShort}${userPrompt.trim().length > 72 ? '…' : ''}" • ${diffText}` : diffText;
}

function formatCheckpointTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      ' • ' +
      d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

export default function QuizEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openingRoom, setOpeningRoom] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showClipartTray, setShowClipartTray] = useState(false);
  const [clipartCategory, setClipartCategory] = useState('Tất cả');
  const [questionUnitsMap, setQuestionUnitsMap] = useState({});
  const [dragOverTarget, setDragOverTarget] = useState(null);
  const [uploadingMediaTarget, setUploadingMediaTarget] = useState(null);
  const [savedToast, setSavedToast] = useState('');
  const [error, setError] = useState('');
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
  const [editorStep, setEditorStep] = useState(1);
  const [collapsedMap, setCollapsedMap] = useState({});
  const [clipartTarget, setClipartTarget] = useState(null); // { idx, qKey } for tap-to-insert on mobile/desktop

  // Inline AI Rewrite state
  const [openPromptKey, setOpenPromptKey] = useState(null);
  const [rewritePrompt, setRewritePrompt] = useState('');
  const [rewritingKey, setRewritingKey] = useState(null);

  // Per-question checkpoint history: { [qKey]: { activeId, items: [{ id, version, type, label, summary, timestamp, snapshot }] } }
  const [historyMap, setHistoryMap] = useState({});

  const storageKey = `quiz_checkpoints_${id}`;

  const getQKey = (q, idx) => q.id || `tmp_${idx}`;

  const persistHistory = (nextMap) => {
    setHistoryMap(nextMap);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextMap));
    } catch {
      // ignore storage quota errors
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get(`/api/quizzes/${id}`);
        const loadedQuiz = res.quiz;
        setQuiz(loadedQuiz);

        let savedHistory = {};
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) savedHistory = JSON.parse(raw) || {};
        } catch {
          savedHistory = {};
        }

        // Ensure every loaded question has an initial v1 baseline checkpoint
        const initialized = { ...savedHistory };
        (loadedQuiz.questions || []).forEach((q, idx) => {
          const qKey = getQKey(q, idx);
          if (!initialized[qKey] || !Array.isArray(initialized[qKey].items) || initialized[qKey].items.length === 0) {
            const cpId = `cp_init_${qKey}`;
            initialized[qKey] = {
              activeId: cpId,
              items: [
                {
                  id: cpId,
                  version: 1,
                  type: 'original',
                  label: 'Bản gốc',
                  summary: 'Phiên bản ban đầu khi mở trình chỉnh sửa',
                  timestamp: loadedQuiz.updatedAt || new Date().toISOString(),
                  snapshot: cloneQuestionSnapshot(q)
                }
              ]
            };
          }
        });
        setHistoryMap(initialized);
        // On mobile viewports, keep only Question 1 expanded initially to avoid huge scroll
        if (typeof window !== 'undefined' && window.innerWidth < 1024 && (loadedQuiz.questions || []).length > 1) {
          const initialCollapsed = {};
          (loadedQuiz.questions || []).forEach((q, idx) => {
            if (idx > 0) initialCollapsed[getQKey(q, idx)] = true;
          });
          setCollapsedMap(initialCollapsed);
        }
      } catch (err) {
        setError(err.message || 'Không tìm thấy bộ đề.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id, storageKey]);

  const updateQuestion = (idx, patch) => {
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    }));
  };

  const updateOptionText = (qIdx, optIdx, val) => {
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = normalizeOptionsForEditor(q.options, q.correctIndex);
        nextOpts[optIdx] = { ...nextOpts[optIdx], text: val };
        return { ...q, options: nextOpts };
      })
    }));
  };

  const updateOptionImage = (qIdx, optIdx, imageUrl) => {
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = normalizeOptionsForEditor(q.options, q.correctIndex);
        nextOpts[optIdx] = { ...nextOpts[optIdx], image: imageUrl };
        return { ...q, options: nextOpts };
      })
    }));
  };

  const uploadImageFile = async (file, targetKey, onUrl) => {
    if (!file) return;
    setUploadingMediaTarget(targetKey);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await api.upload('/api/media/upload', fd);
      if (res?.media?.url) {
        onUrl(res.media.url);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải hình ảnh lên.');
    } finally {
      setUploadingMediaTarget(null);
    }
  };

  const syncQuestionUnits = async (idx, qKey, nextUnits) => {
    setQuestionUnitsMap((prev) => ({ ...prev, [qKey]: nextUnits }));
    if (nextUnits.length === 0) {
      updateQuestion(idx, { questionImage: '' });
      return;
    }
    const pngFile = await composeClipartUnitsToPngFile(nextUnits);
    if (pngFile) {
      await uploadImageFile(pngFile, `q_${qKey}`, (url) =>
        updateQuestion(idx, { questionImage: url })
      );
    }
  };

  const handleAddClipartToQuestion = async (clipartId, idx, qKey) => {
    const item = getClipartById(clipartId);
    if (!item) return;
    const currentUnits = questionUnitsMap[qKey] || [];
    if (currentUnits.length >= 20) {
      setError('Mỗi câu hỏi hỗ trợ ghép tối đa 20 hình đơn vị để đảm bảo bố cục in đẹp.');
      return;
    }
    await syncQuestionUnits(idx, qKey, [...currentUnits, clipartId]);
  };

  const toggleQuestionCollapsed = (qKey) => {
    setCollapsedMap((prev) => ({ ...prev, [qKey]: !prev[qKey] }));
  };

  const jumpToQuestion = (idx, qKey) => {
    setCollapsedMap((prev) => ({ ...prev, [qKey]: false }));
    setTimeout(() => {
      const el = document.getElementById(`question-card-${idx}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleDropQuestionImage = async (e, idx, qKey) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTarget(null);

    const clipartId = e.dataTransfer.getData('application/x-primary-clipart');
    if (clipartId) {
      const item = getClipartById(clipartId);
      if (item) {
        const currentUnits = questionUnitsMap[qKey] || [];
        if (currentUnits.length >= 20) {
          setError('Mỗi câu hỏi hỗ trợ ghép tối đa 20 hình đơn vị để đảm bảo bố cục in đẹp.');
          return;
        }
        await syncQuestionUnits(idx, qKey, [...currentUnits, clipartId]);
      }
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setQuestionUnitsMap((prev) => {
        const next = { ...prev };
        delete next[qKey];
        return next;
      });
      await uploadImageFile(file, `q_${qKey}`, (url) =>
        updateQuestion(idx, { questionImage: url })
      );
    }
  };

  const handleDropImage = async (e, targetKey, onUrl) => {
    e.preventDefault();
    e.stopPropagation();
    const clipartId = e.dataTransfer.getData('application/x-primary-clipart');
    if (clipartId) {
      const item = getClipartById(clipartId);
      if (item) {
        const pngFile = await clipartToPngFile(item);
        await uploadImageFile(pngFile, targetKey, onUrl);
      }
      return;
    }
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await uploadImageFile(file, targetKey, onUrl);
    }
  };

  const toggleOptionPin = (qIdx, optIdx) => {
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = normalizeOptionsForEditor(q.options, q.correctIndex);
        nextOpts[optIdx] = { ...nextOpts[optIdx], pinToBottom: !nextOpts[optIdx].pinToBottom };
        return { ...q, options: nextOpts };
      })
    }));
  };

  const setCorrectOption = (qIdx, optIdx) => {
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = normalizeOptionsForEditor(q.options, optIdx).map((o, idx) => ({
          ...o,
          isCorrect: idx === optIdx
        }));
        return { ...q, correctIndex: optIdx, options: nextOpts };
      })
    }));
  };

  const addQuestion = () => {
    const newQ = {
      id: `new_${Date.now()}`,
      section: 'Phần mới',
      sourceRef: '',
      difficulty: 'medium',
      timeLimitSec: 20,
      revealDurationSec: 5,
      question: 'Nhập nội dung câu hỏi mới tại đây?',
      options: [
        { text: 'Phương án A', isCorrect: true, pinToBottom: false },
        { text: 'Phương án B', isCorrect: false, pinToBottom: false },
        { text: 'Phương án C', isCorrect: false, pinToBottom: false },
        { text: 'Phương án D', isCorrect: false, pinToBottom: false }
      ],
      correctIndex: 0,
      explanation: ''
    };
    setQuiz((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ]
    }));

    const cpId = `cp_init_${newQ.id}`;
    persistHistory({
      ...historyMap,
      [newQ.id]: {
        activeId: cpId,
        items: [
          {
            id: cpId,
            version: 1,
            type: 'original',
            label: 'Bản gốc',
            summary: 'Câu hỏi mới được thêm vào bộ đề',
            timestamp: new Date().toISOString(),
            snapshot: cloneQuestionSnapshot(newQ)
          }
        ]
      }
    });
  };

  const removeQuestion = (idx) => {
    if (quiz.questions.length <= 1) {
      setError('Bộ đề cần có ít nhất 1 câu hỏi.');
      return;
    }
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx)
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSavedToast('');
    try {
      const res = await api.put(`/api/quizzes/${id}`, {
        title: quiz.title,
        description: quiz.description,
        goalType: quiz.goalType,
        roomTheme: quiz.roomTheme || 'default',
        questions: quiz.questions.map((q) => {
          const correctIdx = Number(q.correctIndex) || 0;
          const normOpts = normalizeOptionsForEditor(q.options, correctIdx).map((o, oIdx) => ({
            ...o,
            isCorrect: oIdx === correctIdx
          }));
          return {
            ...q,
            options: normOpts,
            timeLimitSec: Number(q.timeLimitSec) || 20,
            revealDurationSec: Number(q.revealDurationSec) || 5,
            correctIndex: correctIdx
          };
        })
      });
      setQuiz(res.quiz);
      setSavedToast('Đã lưu bộ đề thành công!');
      setTimeout(() => setSavedToast(''), 2500);
      return true;
    } catch (err) {
      setError(err.message || 'Không thể lưu bộ đề.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleOpenRoom = async () => {
    const ok = await handleSave();
    if (!ok) return;
    setOpeningRoom(true);
    try {
      const res = await api.post('/api/rooms', { quizSetId: id });
      navigate(`/host/${res.room.roomCode}`);
    } catch (err) {
      setError(err.message || 'Không thể mở phòng thi.');
    } finally {
      setOpeningRoom(false);
    }
  };

  const togglePromptPanel = (qKey) => {
    if (rewritingKey) return;
    if (openPromptKey === qKey) {
      setOpenPromptKey(null);
      setRewritePrompt('');
    } else {
      setOpenPromptKey(qKey);
      setRewritePrompt('');
    }
  };

  const handleSubmitAiRewrite = async (idx, e) => {
    e?.preventDefault();
    const currentQ = quiz.questions[idx];
    const qKey = getQKey(currentQ, idx);
    const instruction = rewritePrompt.trim() || 'Viết lại câu hỏi và đáp án rõ ràng, hấp dẫn hơn';

    setRewritingKey(qKey);
    setOpenPromptKey(null);
    setError('');

    const beforeSnapshot = cloneQuestionSnapshot(currentQ);

    try {
      const res = await api.post('/api/ai/regenerate-question', {
        quizId: id,
        currentQuestion: beforeSnapshot,
        instruction
      });

      const prevNormOpts = normalizeOptionsForEditor(currentQ.options, currentQ.correctIndex);
      const nextCorrectIdx =
        typeof res.question?.correctIndex === 'number'
          ? res.question.correctIndex
          : Number(currentQ.correctIndex) || 0;
      const mergedOptions = Array.isArray(res.question?.options)
        ? res.question.options.map((rawOpt, oi) => {
            const prevOpt = prevNormOpts[oi] || {};
            if (typeof rawOpt === 'string') {
              return {
                id: prevOpt.id,
                text: rawOpt,
                image: prevOpt.image || '',
                isCorrect: oi === nextCorrectIdx,
                pinToBottom: Boolean(prevOpt.pinToBottom)
              };
            }
            return {
              id: rawOpt?.id || prevOpt.id,
              text: rawOpt?.text ?? '',
              image: rawOpt?.image || prevOpt.image || '',
              isCorrect: oi === nextCorrectIdx,
              pinToBottom:
                typeof rawOpt?.pinToBottom === 'boolean'
                  ? rawOpt.pinToBottom
                  : Boolean(prevOpt.pinToBottom)
            };
          })
        : prevNormOpts;

      const nextQ = {
        ...currentQ,
        ...res.question,
        questionImage: res.question?.questionImage || currentQ.questionImage || '',
        correctIndex: nextCorrectIdx,
        options: mergedOptions
      };
      const afterSnapshot = cloneQuestionSnapshot(nextQ);

      // Update question immediately
      updateQuestion(idx, afterSnapshot);

      // Record checkpoint history
      const existingEntry = historyMap[qKey] || {
        activeId: `cp_init_${qKey}`,
        items: [
          {
            id: `cp_init_${qKey}`,
            version: 1,
            type: 'original',
            label: 'Bản gốc',
            summary: 'Phiên bản trước khi dùng AI viết lại',
            timestamp: new Date().toISOString(),
            snapshot: beforeSnapshot
          }
        ]
      };

      const nextItems = [...existingEntry.items];
      // If user manually edited before running AI, save a manual checkpoint right before AI rewrite so they can always revert to exact pre-AI state
      const activeItem = nextItems.find((item) => item.id === existingEntry.activeId);
      if (activeItem && JSON.stringify(activeItem.snapshot) !== JSON.stringify(beforeSnapshot)) {
        const manualVer = nextItems.length + 1;
        nextItems.unshift({
          id: `cp_manual_${Date.now()}`,
          version: manualVer,
          type: 'manual',
          label: `Sửa tay • v${manualVer}`,
          summary: 'Bản chỉnh sửa thủ công trước khi gọi AI',
          timestamp: new Date().toISOString(),
          snapshot: beforeSnapshot
        });
      }

      const aiVer = nextItems.length + 1;
      const newCpId = `cp_ai_${Date.now()}`;
      nextItems.unshift({
        id: newCpId,
        version: aiVer,
        type: 'ai',
        label: `AI viết lại • v${aiVer}`,
        summary: summarizeChanges(beforeSnapshot, afterSnapshot, instruction),
        timestamp: new Date().toISOString(),
        snapshot: afterSnapshot
      });

      persistHistory({
        ...historyMap,
        [qKey]: {
          activeId: newCpId,
          items: nextItems
        }
      });
      setRewritePrompt('');
    } catch (err) {
      if (isSystemBusyError(err) || isWalletError(err)) {
        lastRetryFnRef.current = () => handleSubmitAiRewrite(idx);
        setErrorPopup({ open: true, ...buildPopupErrorPayload(err, 'Hệ thống đang bận') });
      } else {
        setError(err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.');
      }
    } finally {
      setRewritingKey(null);
    }
  };

  const handleRestoreCheckpoint = (idx, qKey, checkpoint) => {
    const currentQ = quiz.questions[idx];
    const currentSnapshot = cloneQuestionSnapshot(currentQ);
    const entry = historyMap[qKey];
    if (!entry) return;

    const nextItems = [...entry.items];
    const activeItem = nextItems.find((item) => item.id === entry.activeId);
    // Preserve unsaved manual edits before restoring another checkpoint
    if (activeItem && JSON.stringify(activeItem.snapshot) !== JSON.stringify(currentSnapshot)) {
      const manualVer = nextItems.length + 1;
      nextItems.unshift({
        id: `cp_manual_${Date.now()}`,
        version: manualVer,
        type: 'manual',
        label: `Sửa tay • v${manualVer}`,
        summary: 'Tự động lưu bản sửa tay trước khi khôi phục',
        timestamp: new Date().toISOString(),
        snapshot: currentSnapshot
      });
    }

    updateQuestion(idx, cloneQuestionSnapshot(checkpoint.snapshot));
    persistHistory({
      ...historyMap,
      [qKey]: {
        activeId: checkpoint.id,
        items: nextItems
      }
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="py-20 text-center text-sm text-slate-500">Đang tải bộ đề...</div>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-4">
          <div className="text-rose-600 font-bold">{error || 'Không tìm thấy bộ đề.'}</div>
          <Link to="/dashboard" className="text-sm font-bold text-[#008080] underline">
            Quay lại Thư viện
          </Link>
        </div>
      </div>
    );
  }

  const totalSec = quiz.questions.reduce(
    (acc, q) => acc + (Number(q.timeLimitSec) || 20) + (Number(q.revealDurationSec) || 5),
    3
  );

  return (
    <AppShell className="flex flex-col">
      <main className="mx-auto flex w-full max-w-[var(--content-max)] flex-1 flex-col gap-6 px-[var(--space-page-x)] py-8">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại Thư viện
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {savedToast && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                <CheckCircle2 className="w-4 h-4" />
                {savedToast}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-[#008080] hover:text-[#008080] text-slate-700 font-extrabold text-xs shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Tải đề thi (.zip)
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-extrabold text-xs shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Đang lưu...' : 'Lưu bộ đề'}
            </button>
            <button
              onClick={handleOpenRoom}
              disabled={openingRoom || saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00B050] hover:bg-emerald-600 text-white font-extrabold text-xs shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4 fill-current" />
              {openingRoom ? 'Đang mở phòng...' : 'Lưu & Mở phòng thi'}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}

        <nav className="lg:hidden sticky top-2 z-30 -mx-1 rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-sm backdrop-blur" aria-label="Các bước chỉnh sửa bộ đề">
          <div className="grid grid-cols-2 gap-1">
            {[
              ['1', 'Thông tin bộ đề'],
              ['2', 'Câu hỏi']
            ].map(([step, label]) => (
              <button
                key={step}
                type="button"
                onClick={() => setEditorStep(Number(step))}
                className={`rounded-xl px-2 py-2 text-[11px] font-extrabold transition ${
                  editorStep === Number(step)
                    ? 'bg-[#0F2429] text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                {step}. {label}
              </button>
            ))}
          </div>
        </nav>

        {/* Quiz Metadata Card */}
        <section className={`${editorStep === 1 ? '' : 'hidden'} lg:block bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4`}>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label className="block text-xs font-bold text-slate-600 mb-1">Tên bộ đề</label>
              <input
                type="text"
                value={quiz.title}
                onChange={(e) => setQuiz((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-600 mb-1">Mục tiêu bộ đề</label>
              <select
                value={quiz.goalType}
                onChange={(e) => setQuiz((p) => ({ ...p, goalType: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#008080]"
              >
                {Object.entries(GOAL_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Mô tả bộ đề</label>
            <textarea
              rows={4}
              value={quiz.description}
              onChange={(e) => setQuiz((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#008080]"
            />
          </div>

          {/* Room Theme Picker */}
          <div className="space-y-2 pt-1">
            <label className="block text-xs font-bold text-slate-600">
              Phong cách giao diện phòng thi (Host &amp; Thí sinh)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Default Theme */}
              <button
                type="button"
                onClick={() => setQuiz((p) => ({ ...p, roomTheme: 'default' }))}
                className={`text-left p-3.5 rounded-2xl border-2 transition flex items-center gap-3.5 cursor-pointer ${
                  (quiz.roomTheme || 'default') === 'default'
                    ? 'border-[#008080] bg-blue-50/50 ring-2 ring-[#008080]/20'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#0F2429] to-[#008080] border border-slate-700 flex items-center justify-center shrink-0 shadow-xs">
                  <span className="w-3.5 h-3.5 rounded-full bg-[#EF8823]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    Mặc định (Hội trường)
                    {(quiz.roomTheme || 'default') === 'default' && (
                      <CheckCircle2 className="w-4 h-4 text-[#008080]" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Nền tối Dark Navy chuyên nghiệp, tương phản cao cho máy chiếu
                  </div>
                </div>
              </button>

              {/* Cute-alism Theme */}
              <button
                type="button"
                onClick={() => setQuiz((p) => ({ ...p, roomTheme: 'cute-alism' }))}
                className={`text-left p-3.5 rounded-2xl border-2 transition flex items-center gap-3.5 cursor-pointer ${
                  quiz.roomTheme === 'cute-alism'
                    ? 'border-[#2D2438] bg-[#FFF4F8] shadow-[3px_3px_0px_#2D2438]'
                    : 'border-slate-200 hover:border-pink-300 bg-white'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-[#FFF9F2] border-2 border-[#2D2438] shadow-[2px_2px_0px_#FF8FAB] flex items-center justify-center shrink-0">
                  <span className="text-lg">🌸</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-[#2D2438] flex items-center gap-1.5">
                    Cute-alism (Kawaii)
                    {quiz.roomTheme === 'cute-alism' && (
                      <CheckCircle2 className="w-4 h-4 text-[#E64980]" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Pastel tươi sáng, viền đậm tinh nghịch &amp; siêu dễ nhìn
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
              <span className="px-3 py-1 rounded-full bg-blue-50 text-[#008080]">
                Tổng số câu: {quiz.questions.length} câu
              </span>
              <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Tổng thời lượng dự kiến: {formatDuration(totalSec)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowClipartTray((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                showClipartTray
                  ? 'bg-[#0F2429] text-white border-[#0F2429]'
                  : 'bg-blue-50 text-[#008080] border-blue-200 hover:bg-blue-100'
              }`}
            >
              <Images className="w-4 h-4" />
              {showClipartTray ? 'Ẩn kho hình Tiểu học' : 'Kho hình mẫu Tiểu học (Kéo thả)'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEditorStep(2)}
            className="lg:hidden inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F2429] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#163d5d]"
          >
            Chuyển sang chỉnh sửa câu hỏi <ArrowLeft className="h-4 w-4 rotate-180" />
          </button>
        </section>

        {/* Draggable / Tap-to-insert Primary School 1-Unit Clipart Tray */}
        {showClipartTray && (
          <section className="sticky top-18 z-20 bg-white/95 backdrop-blur rounded-3xl border-2 border-[#008080]/30 p-4 shadow-md space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#0F2429] flex items-center gap-1.5">
                <Images className="w-4 h-4 text-[#008080] shrink-0" />
                <span>
                  {clipartTarget
                    ? `Đang chọn hình cho Câu ${clipartTarget.idx + 1} — Chạm vào hình để ghép ngay (hoặc kéo thả trên máy tính)`
                    : `Kho ${PRIMARY_CLIPART.length} hình 1 đơn vị — Kéo thả vào ô ảnh Câu hỏi / Đáp án, hoặc bấm "Chọn từ kho" ở từng câu để chạm ghép nhanh`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowClipartTray(false);
                  setClipartTarget(null);
                }}
                aria-label="Đóng kho hình Tiểu học"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category filter pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {CLIPART_CATEGORIES.map((cat) => {
                const count =
                  cat === 'Tất cả'
                    ? PRIMARY_CLIPART.length
                    : PRIMARY_CLIPART.filter((c) => c.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setClipartCategory(cat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      clipartCategory === cat
                        ? 'bg-[#0F2429] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            {/* Compact draggable + tappable grid of 1-unit items */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
              {PRIMARY_CLIPART.filter(
                (item) => clipartCategory === 'Tất cả' || item.category === clipartCategory
              ).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  draggable
                  onClick={() => {
                    const target = clipartTarget || (quiz.questions[0] ? { idx: 0, qKey: getQKey(quiz.questions[0], 0) } : null);
                    if (target) {
                      handleAddClipartToQuestion(item.id, target.idx, target.qKey);
                    }
                  }}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-primary-clipart', item.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="shrink-0 p-1.5 rounded-2xl border border-slate-200 hover:border-[#008080] hover:scale-[1.03] bg-slate-50 hover:bg-blue-50/50 cursor-pointer lg:cursor-grab active:cursor-grabbing flex flex-col items-center gap-1 w-20 transition shadow-2xs"
                  title={
                    clipartTarget
                      ? `Bấm để thêm "${item.label}" vào Câu ${clipartTarget.idx + 1}`
                      : `Kéo hoặc bấm để thêm "${item.label}" vào câu hỏi`
                  }
                >
                  <img
                    src={svgToDataUrl(item.svg)}
                    alt={item.label}
                    className="h-11 w-11 object-contain pointer-events-none rounded-lg bg-white border border-slate-100 p-0.5"
                  />
                  <span className="text-[10px] font-bold text-slate-700 truncate w-full text-center">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Questions List with Right Checkpoint History Column */}
        <div className={`${editorStep === 2 ? '' : 'hidden'} lg:block space-y-5`}>
          {/* Sticky Question Navigator & Toolbar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-700">
                Danh sách câu hỏi ({quiz.questions.length} câu)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowClipartTray((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    showClipartTray
                      ? 'bg-[#0F2429] text-white border-[#0F2429]'
                      : 'bg-blue-50 text-[#008080] border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  <Images className="w-3.5 h-3.5" />
                  {showClipartTray ? 'Ẩn kho hình' : 'Kho hình Tiểu học'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const allCollapsed = quiz.questions.every((q, i) => collapsedMap[getQKey(q, i)]);
                    if (allCollapsed) {
                      setCollapsedMap({});
                    } else {
                      const next = {};
                      quiz.questions.forEach((q, i) => {
                        next[getQKey(q, i)] = true;
                      });
                      setCollapsedMap(next);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-600 cursor-pointer"
                >
                  {quiz.questions.every((q, i) => collapsedMap[getQKey(q, i)]) ? 'Mở tất cả' : 'Thu gọn tất cả'}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {quiz.questions.map((q, idx) => {
                const qKey = getQKey(q, idx);
                const isCollapsed = Boolean(collapsedMap[qKey]);
                return (
                  <button
                    key={qKey}
                    type="button"
                    onClick={() => jumpToQuestion(idx, qKey)}
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      !isCollapsed
                        ? 'bg-[#0F2429] text-white border-[#0F2429]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#008080]'
                    }`}
                  >
                    Câu {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {quiz.questions.map((q, idx) => {
            const qKey = getQKey(q, idx);
            const diff = DIFFICULTY_META[q.difficulty] || DIFFICULTY_META.medium;
            const isPromptOpen = openPromptKey === qKey;
            const isRewriting = rewritingKey === qKey;
            const isCollapsed = Boolean(collapsedMap[qKey]);
            const historyEntry = historyMap[qKey] || { activeId: null, items: [] };

            return (
              <div
                id={`question-card-${idx}`}
                key={qKey}
                className="scroll-mt-24 bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12"
              >
                {/* LEFT COLUMN: Question Editor */}
                <div className={`${isCollapsed ? 'lg:col-span-12' : 'lg:col-span-8'} p-5 sm:p-6 space-y-4 relative`}>
                  {/* Liquid Orb GPU Processing Overlay */}
                  {isRewriting && (
                    <div className="absolute inset-0 z-20 bg-white/88 backdrop-blur-[3px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <AiStatusPill
                        contextKey="exam_generate"
                        text={`Đang biên soạn lại câu ${idx + 1}...`}
                      />
                      <p className="text-xs text-slate-500 max-w-sm">
                        Hệ thống tự động lưu Checkpoint phiên bản cũ trước khi cập nhật kết quả mới.
                      </p>
                    </div>
                  )}

                  {/* Card Header */}
                  <div className={`flex flex-wrap items-center justify-between gap-2 ${isCollapsed ? '' : 'pb-3 border-b border-slate-100'}`}>
                    <button
                      type="button"
                      onClick={() => toggleQuestionCollapsed(qKey)}
                      className={`flex flex-wrap items-center gap-1.5 text-left cursor-pointer ${isCollapsed ? 'flex-1 min-w-0 flex-nowrap' : ''}`}
                    >
                      <span className="px-3 py-1 rounded-xl bg-[#0F2429] text-white text-xs font-black shrink-0">
                        Câu {idx + 1}
                      </span>
                      <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 ${diff.className}`}>
                        {diff.label}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-[#EF8823] text-xs font-black shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        {q.timeLimitSec}s
                      </span>
                      {isCollapsed && (
                        <span className="truncate text-xs font-semibold text-slate-600 ml-1">
                          {q.question || '(Chưa có nội dung)'}
                        </span>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isCollapsed && (
                        <button
                          type="button"
                          onClick={() => togglePromptPanel(qKey)}
                          disabled={Boolean(rewritingKey)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer disabled:opacity-50 ${
                            isPromptOpen
                              ? 'bg-[#008080] text-white shadow-sm'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/70'
                          }`}
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          AI viết lại
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="p-1.5 rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Xóa câu này"
                        aria-label={`Xóa câu ${idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleQuestionCollapsed(qKey)}
                        className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                        title={isCollapsed ? 'Mở rộng câu hỏi' : 'Thu gọn câu hỏi'}
                        aria-label={isCollapsed ? `Mở rộng câu ${idx + 1}` : `Thu gọn câu ${idx + 1}`}
                      >
                        <ChevronDown className={`w-4 h-4 transition-transform ${isCollapsed ? '' : 'rotate-180'}`} />
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <>

                  {/* Inline AI Prompt Input Box */}
                  {isPromptOpen && (
                    <form
                      onSubmit={(e) => handleSubmitAiRewrite(idx, e)}
                      className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/60 p-4 space-y-3 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0F2429]">
                          <Sparkles className="w-4 h-4 text-[#008080]" />
                          Nhập yêu cầu cho AI viết lại Câu {idx + 1}
                        </div>
                        <button
                          type="button"
                          onClick={() => setOpenPromptKey(null)}
                          className="p-1 rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        autoFocus
                        value={rewritePrompt}
                        onChange={(e) => setRewritePrompt(e.target.value)}
                        placeholder="VD: Giữ nguyên câu hỏi nhưng viết lại 3 đáp án nhiễu hợp lý hơn, khó phân biệt hơn..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#008080] resize-none"
                      />

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_REWRITE_PROMPTS.map((qp, qIdx) => (
                          <button
                            key={qIdx}
                            type="button"
                            onClick={() => setRewritePrompt(qp)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#008080] hover:text-[#008080] text-[11px] font-semibold text-slate-600 transition cursor-pointer"
                          >
                            {qp}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setOpenPromptKey(null)}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Gửi lệnh AI viết lại
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Question text + Drag-and-Drop Illustration Image */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[11px] font-bold text-slate-500">
                        Nội dung câu hỏi
                      </label>
                      <select
                        value={q.questionType || 'mcq'}
                        onChange={(e) => updateQuestion(idx, { questionType: e.target.value })}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700"
                      >
                        <option value="mcq">Trắc nghiệm (A/B/C/D)</option>
                        <option value="essay">Tự luận (In đề giấy)</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={q.question}
                      onChange={(e) => updateQuestion(idx, { question: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                    />

                    {/* Question Image Multi-Unit Dropzone */}
                    {(() => {
                      const units = questionUnitsMap[qKey] || [];
                      const isOver = dragOverTarget === `q_${qKey}`;
                      const isUploading = uploadingMediaTarget === `q_${qKey}`;

                      return (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dragOverTarget !== `q_${qKey}`) setDragOverTarget(`q_${qKey}`);
                          }}
                          onDragLeave={() => {
                            if (dragOverTarget === `q_${qKey}`) setDragOverTarget(null);
                          }}
                          onDrop={(e) => handleDropQuestionImage(e, idx, qKey)}
                          className={`rounded-2xl border-2 border-dashed p-3 transition ${
                            isOver
                              ? 'border-[#008080] bg-sky-50/80 ring-2 ring-[#008080]/20'
                              : units.length > 0 || q.questionImage
                                ? 'border-blue-300 bg-blue-50/30'
                                : 'border-slate-200 hover:border-[#008080] bg-slate-50/50'
                          }`}
                        >
                          {units.length > 0 ? (
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#0F2429] text-white text-[11px] font-extrabold">
                                    Đã ghép {units.length} hình
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    {isUploading
                                      ? 'Đang ghép ảnh PNG chuẩn in Word...'
                                      : 'Kéo thêm hình từ thư viện vào đây để ghép tiếp'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {units.length < 20 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        syncQuestionUnits(idx, qKey, [...units, units[units.length - 1]])
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 text-[11px] font-extrabold transition cursor-pointer"
                                      title="Nhân đôi nhanh hình vừa thả"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Thêm 1 hình nữa
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => syncQuestionUnits(idx, qKey, [])}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold transition cursor-pointer"
                                    title="Xóa toàn bộ hình đã ghép"
                                  >
                                    <X className="w-3 h-3" />
                                    Xóa hết
                                  </button>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-white border border-slate-200">
                                {units.map((uId, uIdx) => {
                                  const uItem = getClipartById(uId);
                                  if (!uItem) return null;
                                  return (
                                    <div
                                      key={`${uId}_${uIdx}`}
                                      className="group relative w-12 h-12 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-center p-1"
                                      title={uItem.label}
                                    >
                                      <img
                                        src={svgToDataUrl(uItem.svg)}
                                        alt={uItem.label}
                                        className="w-full h-full object-contain pointer-events-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          syncQuestionUnits(
                                            idx,
                                            qKey,
                                            units.filter((_, i) => i !== uIdx)
                                          )
                                        }
                                        className="opacity-90 sm:opacity-0 group-hover:opacity-100 absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center shadow cursor-pointer transition"
                                        title={`Xóa ${uItem.label}`}
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : q.questionImage ? (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
                              <img
                                key={q.questionImage}
                                src={q.questionImage}
                                alt="Minh họa câu hỏi"
                                className="max-h-44 max-w-full sm:max-w-[360px] w-auto object-contain rounded-xl bg-white border border-slate-200 p-1.5"
                              />
                              <div className="flex-1 text-[11px] text-slate-500">
                                Ảnh minh họa sẽ tự động căn giữa &amp; giữ đúng tỷ lệ trên phòng thi Live và khi in đề Word (.docx). Kéo hình từ kho hoặc chọn ảnh khác để thay thế.
                              </div>
                              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                <label
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#008080] text-[11px] font-bold text-slate-700 hover:text-[#008080] cursor-pointer transition"
                                  title="Thay ảnh minh họa khác"
                                >
                                  Đổi ảnh
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        setQuestionUnitsMap((prev) => {
                                          const next = { ...prev };
                                          delete next[qKey];
                                          return next;
                                        });
                                        uploadImageFile(f, `q_${qKey}`, (url) =>
                                          updateQuestion(idx, { questionImage: url })
                                        );
                                      }
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => updateQuestion(idx, { questionImage: '' })}
                                  className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
                                  title="Gỡ ảnh câu hỏi"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <label className="flex-1 flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                                <ImagePlus className="w-4 h-4 text-[#008080] shrink-0" />
                                <span className="font-semibold leading-snug">
                                  {isUploading
                                    ? 'Đang tải ảnh lên...'
                                    : 'Tải ảnh từ máy hoặc kéo thả hình từ kho Tiểu học vào đây'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/gif"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      setQuestionUnitsMap((prev) => {
                                        const next = { ...prev };
                                        delete next[qKey];
                                        return next;
                                      });
                                      uploadImageFile(f, `q_${qKey}`, (url) =>
                                        updateQuestion(idx, { questionImage: url })
                                      );
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  setClipartTarget({ idx, qKey });
                                  setShowClipartTray(true);
                                }}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#008080] text-[11px] font-extrabold border border-blue-200 shrink-0 cursor-pointer"
                              >
                                <Images className="w-3.5 h-3.5" />
                                Chọn từ kho Tiểu học
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Per-question Metadata & Timer */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Thời lượng trả lời (giây)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={q.timeLimitSec}
                        onChange={(e) =>
                          updateQuestion(idx, { timeLimitSec: Number(e.target.value) || 20 })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-orange-300 bg-orange-50/40 text-sm font-black text-[#EF8823] focus:outline-none focus:ring-2 focus:ring-[#EF8823]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">Độ khó</label>
                      <select
                        value={q.difficulty}
                        onChange={(e) => updateQuestion(idx, { difficulty: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                      >
                        <option value="easy">Dễ (12–15s)</option>
                        <option value="medium">Trung bình (20–25s)</option>
                        <option value="hard">Khó (30–45s)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Nguồn (Slide / Trang / Sheet)
                      </label>
                      <input
                        type="text"
                        value={q.sourceRef}
                        onChange={(e) => updateQuestion(idx, { sourceRef: e.target.value })}
                        placeholder="VD: Slide 6"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        Chủ đề / Phần
                      </label>
                      <input
                        type="text"
                        value={q.section}
                        onChange={(e) => updateQuestion(idx, { section: e.target.value })}
                        placeholder="VD: Phần 01"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>

                  {/* Options (chỉ hiển thị cho câu Trắc nghiệm) */}
                  {(q.questionType || 'mcq') !== 'essay' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 flex-wrap gap-1">
                        <span>Các phương án trả lời (hỗ trợ chữ hoặc kéo thả hình ảnh vào từng ô A/B/C/D)</span>
                        <span className="text-[10px] text-slate-400">
                          Bấm <Pin className="w-3 h-3 inline -mt-0.5" /> để ghim cuối • <ImagePlus className="w-3 h-3 inline -mt-0.5" /> để gắn ảnh
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {normalizeOptionsForEditor(q.options, q.correctIndex).map((opt, optIdx) => {
                          const isCorrect = Number(q.correctIndex) === optIdx;
                          const letter = String.fromCharCode(65 + optIdx);
                          const optTargetKey = `opt_${qKey}_${optIdx}`;
                          return (
                            <div
                              key={opt.id || optIdx}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) =>
                                handleDropImage(e, optTargetKey, (url) =>
                                  updateOptionImage(idx, optIdx, url)
                                )
                              }
                              className={`p-2 rounded-xl border transition space-y-2 ${
                                isCorrect
                                  ? 'border-emerald-400 bg-emerald-50/70'
                                  : 'border-slate-200 bg-slate-50/50'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <button
                                  type="button"
                                  onClick={() => setCorrectOption(idx, optIdx)}
                                  className={`w-7 h-7 mt-0.5 rounded-lg text-xs font-black shrink-0 cursor-pointer transition ${
                                    isCorrect
                                      ? 'bg-[#00B050] text-white'
                                      : 'bg-white border border-slate-300 text-slate-600 hover:border-[#00B050]'
                                  }`}
                                  title="Đặt làm đáp án đúng"
                                >
                                  {letter}
                                </button>
                                <textarea
                                  rows={2}
                                  value={opt.text}
                                  placeholder={opt.image ? '(Tùy chọn) Chú thích thêm...' : `Nội dung đáp án ${letter}`}
                                  onChange={(e) => updateOptionText(idx, optIdx, e.target.value)}
                                  className="flex-1 min-w-0 bg-transparent text-xs font-semibold leading-snug text-slate-800 focus:outline-none resize-y py-0.5"
                                />
                                <label
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#008080] hover:bg-blue-50 shrink-0 cursor-pointer transition"
                                  title="Tải ảnh cho phương án này (hoặc kéo thả ảnh vào ô)"
                                >
                                  <ImagePlus className="w-3.5 h-3.5" />
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        uploadImageFile(f, optTargetKey, (url) =>
                                          updateOptionImage(idx, optIdx, url)
                                        );
                                      }
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => toggleOptionPin(idx, optIdx)}
                                  className={`p-1.5 rounded-lg shrink-0 transition cursor-pointer ${
                                    opt.pinToBottom
                                      ? 'bg-amber-100 text-amber-700 border border-amber-300'
                                      : 'text-slate-300 hover:text-slate-600 hover:bg-slate-200/60'
                                  }`}
                                  title={
                                    opt.pinToBottom
                                      ? 'Đang ghim ở vị trí cuối (không bị đảo lên trên)'
                                      : 'Ghim đáp án này luôn nằm cuối cùng khi đảo đề'
                                  }
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {opt.image && (
                                <div className="flex items-center justify-between gap-2 pl-9 pr-1">
                                  <img
                                    key={opt.image}
                                    src={opt.image}
                                    alt={`Đáp án ${letter}`}
                                    className="h-20 max-w-[180px] w-auto object-contain rounded-lg bg-white border border-slate-200 p-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => updateOptionImage(idx, optIdx, '')}
                                    className="p-1 rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
                                    title="Xóa ảnh đáp án"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Explanation */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      Giải thích đáp án (hiển thị ở Pha Công Bố)
                    </label>
                    <textarea
                      rows={2}
                      value={q.explanation}
                      onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs leading-relaxed text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                    />
                  </div>
                    </>
                  )}
                </div>

                {/* RIGHT COLUMN: Checkpoint & Change History */}
                {!isCollapsed && (
                <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50/75 p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <History className="w-4 h-4 text-[#008080]" />
                      Lịch sử thay đổi
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-[10px] font-extrabold text-slate-600">
                      {historyEntry.items.length} bản
                    </span>
                  </div>

                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {historyEntry.items.map((cp) => {
                      const isActive = cp.id === historyEntry.activeId;
                      return (
                        <div
                          key={cp.id}
                          className={`rounded-2xl p-3 border transition space-y-2 ${
                            isActive
                              ? 'bg-white border-[#008080] shadow-xs ring-1 ring-[#008080]/20'
                              : 'bg-white/70 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                cp.type === 'ai'
                                  ? 'bg-blue-100 text-[#008080]'
                                  : cp.type === 'manual'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {cp.label}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {formatCheckpointTime(cp.timestamp)}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {cp.summary}
                          </p>

                          <div className="flex items-center justify-between pt-0.5">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đang sử dụng
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestoreCheckpoint(idx, qKey, cp)}
                                disabled={isRewriting}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-[#008080] text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Khôi phục bản này
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </aside>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={addQuestion}
            className="w-full py-3.5 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#008080] hover:bg-blue-50/40 text-slate-600 hover:text-[#008080] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            Thêm câu hỏi mới
          </button>
        </div>
      </main>

      {showExportModal && quiz && (
        <ExportExamModal quiz={quiz} onClose={() => setShowExportModal(false)} />
      )}

      <WalletTopupModal
        open={walletModalOpen}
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
