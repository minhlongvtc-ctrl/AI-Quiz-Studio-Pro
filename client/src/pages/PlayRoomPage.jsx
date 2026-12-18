import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Clock, Trophy, CheckCircle2, XCircle, Zap, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import AiStatusPill from '../components/AiStatusPill';
import RichStemText from '../components/secondary/RichStemText';

export default function PlayRoomPage() {
  const { roomCode } = useParams();
  const code = String(roomCode || '').toUpperCase();
  const sessionStoreKey = `play_session_${code}`;

  const [step, setStep] = useState('register'); // 'register' | 'waiting' | 'quiz' | 'result'
  const [roomTitle, setRoomTitle] = useState(`Phòng thi ${code}`);
  const [roomTheme, setRoomTheme] = useState('default');
  const [name, setName] = useState('');
  const [mssv, setMssv] = useState('');
  const [regError, setRegError] = useState('');
  const [registeredCount, setRegisteredCount] = useState(0);
  const [totalQuestionsCount, setTotalQuestionsCount] = useState(0);

  const [attemptId, setAttemptId] = useState('');
  const [examCode, setExamCode] = useState('');
  const [questions, setQuestions] = useState([]);
  const [clock, setClock] = useState(null);
  // Lưu theo chuẩn ID-based: { [questionId]: selectedOptionId }
  const [selectedByQId, setSelectedByQId] = useState({});
  const [revealByQId, setRevealByQId] = useState({});
  const [score, setScore] = useState(0);
  const [finalResult, setFinalResult] = useState(null);
  const [rankInfo, setRankInfo] = useState(null);

  const submittedRef = useRef(false);
  const playerRef = useRef({ name: '', mssv: '', attemptId: '', examCode: '' });
  const selectedRef = useRef({});
  selectedRef.current = selectedByQId;

  const loadStudentExam = useCallback(
    async (studentMssv) => {
      const exam = await api.get(
        `/api/rooms/${code}/exam?mssv=${encodeURIComponent(studentMssv)}`
      );
      setAttemptId(exam.attemptId || '');
      setExamCode(exam.examCode || '');
      setRoomTitle(exam.roomTitle || `Phòng thi ${code}`);
      if (exam.roomTheme) setRoomTheme(exam.roomTheme);
      setQuestions(exam.questions || []);
      setTotalQuestionsCount((exam.questions || []).length);
      setClock(exam.clock || null);
      if (exam.savedAnswers && typeof exam.savedAnswers === 'object') {
        setSelectedByQId(exam.savedAnswers);
      }
      playerRef.current = {
        name: exam.studentName || playerRef.current.name,
        mssv: studentMssv,
        attemptId: exam.attemptId || '',
        examCode: exam.examCode || ''
      };
      if (exam.submitted && exam.finalRecord) {
        submittedRef.current = true;
        setFinalResult(exam.finalRecord);
        setScore(exam.finalRecord.score || 0);
        setStep('result');
      } else if (exam.status === 'LIVE') {
        setStep('quiz');
      } else if (exam.status === 'FINISHED') {
        setStep('result');
      } else {
        setStep('waiting');
      }
      return exam;
    },
    [code]
  );

  // Khởi tạo phòng + tự động khôi phục phiên làm bài khi thí sinh nhấn F5
  useEffect(() => {
    const init = async () => {
      try {
        const ses = await api.get(`/api/rooms/${code}/session?lite=1`);
        if (ses.title) setRoomTitle(ses.title);
        if (ses.roomTheme) setRoomTheme(ses.roomTheme);
        setRegisteredCount(ses.registeredCount || 0);
        setTotalQuestionsCount(ses.totalQuestions || 0);

        // Kiểm tra phiên F5 trước đó trong sessionStorage
        try {
          const savedRaw = sessionStorage.getItem(sessionStoreKey);
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            if (saved?.mssv && saved?.attemptToken) {
              setName(saved.name || '');
              setMssv(saved.mssv);
              await loadStudentExam(saved.mssv);
            }
          }
        } catch {
          // Nếu phiên cũ không còn (VD: Host đã reset phòng), quay về màn hình đăng ký
          sessionStorage.removeItem(sessionStoreKey);
        }
      } catch (err) {
        setRegError(err.message || 'Mã phòng thi không tồn tại.');
      }
    };
    init();
  }, [code, sessionStoreKey, loadStudentExam]);

  const submitQuiz = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    try {
      const res = await api.post(`/api/rooms/${code}/submit`, {
        attemptId: playerRef.current.attemptId,
        name: playerRef.current.name,
        mssv: playerRef.current.mssv,
        answers: selectedRef.current
      });
      setFinalResult(res.record);
      setScore(res.record?.score || 0);
      setRankInfo(res);
      setStep('result');
    } catch {
      submittedRef.current = false;
    }
  }, [code]);

  // Đồng bộ đồng hồ riêng của thí sinh (theo thứ tự câu hỏi đã đảo của chính thí sinh đó)
  useEffect(() => {
    if (step !== 'waiting' && step !== 'quiz') return;
    let active = true;

    const tick = async () => {
      try {
        const studentMssv = playerRef.current.mssv;
        const ses = await api.get(
          `/api/rooms/${code}/session?lite=1&mssv=${encodeURIComponent(studentMssv)}`
        );
        if (!active) return;
        setRegisteredCount(ses.registeredCount || 0);
        setClock(ses.clock);

        if (ses.status === 'LIVE' && step === 'waiting') {
          if (questions.length === 0) {
            await loadStudentExam(studentMssv);
          } else {
            setStep('quiz');
          }
        }
        if (ses.status === 'FINISHED' || ses.clock?.phase === 'ENDED') {
          submitQuiz();
          return;
        }
        if (ses.clock?.phase === 'REVEAL' && ses.clock.questionId) {
          const qId = ses.clock.questionId;
          setRevealByQId((prev) => {
            if (prev[qId]) return prev;
            api
              .get(
                `/api/rooms/${code}/reveal/${encodeURIComponent(qId)}?mssv=${encodeURIComponent(studentMssv)}`
              )
              .then((rev) => {
                setRevealByQId((curr) => ({ ...curr, [qId]: rev }));
                if (rev.playerResult) {
                  setScore(rev.playerResult.totalScore || 0);
                }
              })
              .catch(() => {});
            return prev;
          });
        }
      } catch {
        // ignore transient network glitches
      }
    };

    tick();
    const interval = setInterval(tick, step === 'quiz' ? 700 : 1500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [step, code, questions.length, loadStudentExam, submitQuiz]);

  // Hỏi lại thứ hạng chính thức sau khi nộp bài
  useEffect(() => {
    if (step !== 'result' || rankInfo?.finalized) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.get(
          `/api/rooms/${code}/my-rank?mssv=${encodeURIComponent(playerRef.current.mssv)}`
        );
        setRankInfo((prev) => ({ ...prev, ...res }));
      } catch {
        // ignore
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [step, rankInfo?.finalized, code]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    try {
      const res = await api.post(`/api/rooms/${code}/register`, {
        name: name.trim(),
        mssv: mssv.trim().toUpperCase()
      });
      playerRef.current = {
        name: res.player.name,
        mssv: res.player.mssv,
        attemptId: res.attemptId,
        examCode: res.examCode,
        attemptToken: res.attemptToken
      };
      sessionStorage.setItem(
        sessionStoreKey,
        JSON.stringify({
          name: res.player.name,
          mssv: res.player.mssv,
          attemptId: res.attemptId,
          examCode: res.examCode,
          attemptToken: res.attemptToken
        })
      );
      setRegisteredCount(res.registeredCount || 1);
      await loadStudentExam(res.player.mssv);
    } catch (err) {
      setRegError(err.message || 'Không thể đăng ký vào phòng.');
    }
  };

  const handleChooseOption = async (questionId, optionId) => {
    if (selectedByQId[questionId] !== undefined) return;
    if (clock?.phase !== 'ANSWER' || clock.questionId !== questionId) return;

    setSelectedByQId((prev) => ({ ...prev, [questionId]: optionId }));
    try {
      await api.post(`/api/rooms/${code}/answer`, {
        attemptId: playerRef.current.attemptId,
        name: playerRef.current.name,
        mssv: playerRef.current.mssv,
        questionId,
        selectedOptionId: optionId
      });
    } catch {
      // ignore if already locked
    }
  };

  const currentQIdx = clock?.questionIndex ?? -1;
  const currentQ =
    (clock?.questionId && questions.find((q) => q.questionId === clock.questionId)) ||
    (currentQIdx >= 0 ? questions[currentQIdx] : null);
  const currentQId = currentQ?.questionId || null;
  const currentReveal = currentQId ? revealByQId[currentQId] : null;
  const selectedOptId = currentQId ? selectedByQId[currentQId] : undefined;
  const isLastQuestion = currentQIdx === questions.length - 1 && questions.length > 0;

  const progressPct =
    clock && clock.phase === 'ANSWER' && clock.currentAnswerDurationSec > 0
      ? Math.max(0, Math.min(100, (clock.phaseRemainingSec / clock.currentAnswerDurationSec) * 100))
      : clock && clock.phase === 'REVEAL' && clock.currentRevealDurationSec > 0
        ? Math.max(0, Math.min(100, (clock.phaseRemainingSec / clock.currentRevealDurationSec) * 100))
        : 100;

  const isCute = roomTheme === 'cute-alism';

  return (
    <div
      data-theme={isCute ? 'live' : undefined}
      className={`min-h-screen flex flex-col ${
        isCute ? 'cute-canvas' : 'bg-[#F4F7FB] text-[#0E2841]'
      }`}
    >
      {/* Top Bar */}
      <header
        className={
          isCute
            ? 'bg-[#FFF0F5] text-[#2D2438] border-b-[2.5px] border-[#2D2438] px-4 py-3.5'
            : 'bg-gradient-to-r from-[#0E2841] to-[#1C79C0] text-white px-4 py-3.5 shadow'
        }
      >
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={
                isCute
                  ? 'w-9 h-9 rounded-xl bg-[#FFD166] border-2 border-[#2D2438] flex items-center justify-center shrink-0 text-base'
                  : 'w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0'
              }
            >
              {isCute ? '🌸' : <Zap className="w-5 h-5 text-[#EF8823]" />}
            </div>
            <div className="min-w-0">
              <div className="font-extrabold text-sm leading-tight truncate">{roomTitle}</div>
              <div className="flex items-center gap-2 text-[11px] font-mono font-bold mt-0.5">
                <span className={isCute ? 'text-[#E64980]' : 'text-blue-200'}>
                  PHÒNG: {code}
                </span>
                {examCode && (
                  <span
                    className={
                      isCute
                        ? 'px-1.5 py-0.2 rounded bg-[#FFD166] border border-[#2D2438] text-[#2D2438]'
                        : 'px-1.5 py-0.2 rounded bg-white/20 text-amber-300'
                    }
                  >
                    ĐỀ: {examCode}
                  </span>
                )}
              </div>
            </div>
          </div>
          {(step === 'quiz' || step === 'result') && (
            <div
              className={
                isCute
                  ? 'px-3 py-1 rounded-xl bg-[#72EFDD] border-2 border-[#2D2438] font-black text-sm shrink-0 text-[#2D2438]'
                  : 'px-3 py-1 rounded-xl bg-white/15 font-black text-sm shrink-0'
              }
            >
              {score.toLocaleString()} {isCute ? '★' : 'đ'}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto p-4 sm:p-6">
        {/* STEP 1: REGISTER */}
        {step === 'register' && (
          <section
            className={
              isCute
                ? 'cute-card rounded-3xl p-6 space-y-5'
                : 'bg-white rounded-3xl p-6 shadow-md border border-slate-200 space-y-5'
            }
          >
            <div className="text-center space-y-1">
              <span
                className={
                  isCute
                    ? 'inline-block px-3.5 py-1 rounded-full bg-[#FFE5EC] text-[#2D2438] text-xs font-black cute-pill'
                    : 'inline-block px-3 py-1 rounded-full bg-blue-50 text-[#1C79C0] text-xs font-extrabold'
                }
              >
                {isCute ? `✨ PHÒNG THI KAWAII • ${code}` : `PHÒNG THI TRỰC TUYẾN • ${code}`}
              </span>
              <h1 className="text-2xl font-black">Đăng ký tham gia</h1>
              <p className="text-xs text-slate-500">
                Nhập Họ tên và Mã số sinh viên để nhận mã đề cá nhân hóa chống gian lận
              </p>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Nguyễn Văn An"
                  className={
                    isCute
                      ? 'w-full px-3.5 py-3 rounded-2xl border-2 border-[#2D2438] bg-[#FFFDF9] text-sm font-semibold focus:outline-none focus:bg-[#FFF6CC]/40'
                      : 'w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1C79C0]'
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  MSSV / Mã định danh <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={mssv}
                  onChange={(e) => setMssv(e.target.value.toUpperCase())}
                  placeholder="VD: HS2026001"
                  className={
                    isCute
                      ? 'w-full px-3.5 py-3 rounded-2xl border-2 border-[#2D2438] bg-[#FFFDF9] text-sm uppercase font-mono font-bold focus:outline-none focus:bg-[#FFF6CC]/40'
                      : 'w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm uppercase font-mono focus:outline-none focus:ring-2 focus:ring-[#1C79C0]'
                  }
                />
              </div>

              {regError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                className={
                  isCute
                    ? 'w-full py-3.5 rounded-2xl bg-[#72EFDD] hover:bg-[#5CE1CE] text-[#2D2438] font-black text-base cute-btn cursor-pointer'
                    : 'w-full py-3.5 rounded-xl bg-[#EF8823] hover:bg-orange-600 text-white font-extrabold text-base shadow-md cursor-pointer'
                }
              >
                {isCute ? 'VÀO PHÒNG CHỜ NGAY ✨' : 'VÀO PHÒNG CHỜ NGAY'}
              </button>
            </form>
          </section>
        )}

        {/* STEP 2: WAITING ROOM */}
        {step === 'waiting' && (
          <section
            className={
              isCute
                ? 'cute-card rounded-3xl p-6 text-center space-y-4'
                : 'bg-white rounded-3xl p-6 shadow-md border border-slate-200 text-center space-y-4'
            }
          >
            <div className="ui-live-status inline-flex items-center gap-2 rounded-2xl bg-blue-50 px-4 py-2 text-sm font-black text-[#1C79C0]" aria-live="polite">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF8823]" />
              PHÒNG CHỜ
            </div>
            <div>
              <h2 className="text-xl font-black">Bạn đã vào phòng chờ!</h2>
              <p className="text-sm font-bold text-[#1C79C0] mt-1">
                {playerRef.current.name} ({playerRef.current.mssv})
              </p>
              {examCode && (
                <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                  Mã đề cá nhân: <span className="font-mono">{examCode}</span>
                </div>
              )}
            </div>
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2.5 flex flex-col items-center">
              <div className="text-xs text-slate-500">Số người đã vào phòng</div>
              <div className="text-3xl font-black text-[#EF8823]">{registeredCount}</div>
              <AiStatusPill
                contextKey="qr_arena_sync"
                size="sm"
                text="Đang đồng bộ phòng thi Live QR..."
              />
              <div className="text-xs font-semibold text-[#0E2841]">
                Đang chờ Host bấm <strong>&ldquo;Bắt đầu thử thách&rdquo;</strong>...
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Bộ đề gồm <strong>{questions.length || totalQuestionsCount} câu hỏi</strong> đã được đảo thứ tự câu hỏi &amp; đáp án riêng cho bạn (không đổi nếu bạn lỡ F5).
            </p>
          </section>
        )}

        {/* STEP 3: QUIZ ARENA */}
        {step === 'quiz' && clock && (
          <section className="space-y-4">
            <div
              className={
                isCute
                  ? 'cute-card rounded-2xl p-4 flex items-center justify-between gap-2'
                  : 'bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center justify-between gap-2'
              }
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-[#1C79C0]">
                    {clock.phase === 'PREPARE'
                      ? 'SẴN SÀNG'
                      : `CÂU ${currentQIdx + 1} / ${clock.totalQuestions}`}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      clock.phase === 'REVEAL'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-blue-50 text-[#1C79C0]'
                    }`}
                  >
                    {clock.phase === 'PREPARE'
                      ? 'Chuẩn bị'
                      : clock.phase === 'ANSWER'
                        ? `Trả lời (${clock.currentAnswerDurationSec}s)`
                        : 'Công bố đáp án'}
                  </span>
                </div>
                {currentQ && (
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {currentQ.section} {currentQ.sourceRef ? `• ${currentQ.sourceRef}` : ''}
                  </div>
                )}
              </div>
              <div className="ui-motion inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 font-mono text-base font-black text-[#EF8823] shrink-0" aria-live="polite">
                <Clock className="w-4 h-4" />
                {clock.phaseRemainingSec.toFixed(1)}s
              </div>
            </div>

            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  clock.phase === 'REVEAL' ? 'bg-emerald-500' : 'bg-[#1C79C0]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {clock.phase === 'PREPARE' ? (
              <div
                className={
                  isCute
                    ? 'cute-card rounded-3xl p-8 text-center space-y-3'
                    : 'bg-white rounded-3xl p-8 shadow-md border border-slate-200 text-center space-y-3'
                }
              >
                <div className="inline-block px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-[#EF8823] text-xs font-extrabold">
                  MÃ ĐỀ CÁ NHÂN: {examCode}
                </div>
                <h2 className="text-xl font-black">BẮT ĐẦU CÂU 1 SAU</h2>
                <div className="text-6xl font-mono font-black text-[#EF8823]">
                  {Math.max(1, Math.ceil(clock.phaseRemainingSec))}
                </div>
              </div>
            ) : currentQ ? (
              <div
                className={
                  isCute
                    ? 'cute-card rounded-3xl p-5 space-y-4'
                    : 'bg-white rounded-3xl p-5 shadow-md border border-slate-200 space-y-4'
                }
              >
                <h2 className="text-base sm:text-lg font-extrabold leading-snug">
                  <RichStemText text={currentQ.content || currentQ.question} />
                </h2>

                {currentQ.questionImage && (
                  <div className="flex justify-center">
                    <img
                      key={currentQ.questionImage}
                      src={currentQ.questionImage}
                      alt="Hình minh họa câu hỏi"
                      className="max-h-64 max-w-full w-auto object-contain rounded-2xl border border-slate-200 bg-white p-2"
                    />
                  </div>
                )}

                <div
                  className={
                    currentQ.options.some((o) => o.image)
                      ? 'grid grid-cols-2 gap-2.5'
                      : 'space-y-2.5'
                  }
                >
                  {currentQ.options.map((opt, idx) => {
                    const isPicked = selectedOptId === opt.id;
                    const isReveal = clock.phase === 'REVEAL' && currentReveal;
                    const isCorrect = isReveal && currentReveal.correctOptionId === opt.id;
                    const isWrongPick = isReveal && isPicked && !isCorrect;
                    const hasImg = Boolean(opt.image);

                    let btnStyle =
                      'border-slate-200 bg-white hover:border-[#1C79C0] hover:bg-blue-50/50 text-slate-800';
                    if (isReveal) {
                      if (isCorrect) {
                        btnStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold';
                      } else if (isWrongPick) {
                        btnStyle = 'border-rose-400 bg-rose-50 text-rose-900';
                      } else {
                        btnStyle = 'border-slate-200 bg-slate-50 text-slate-400';
                      }
                    } else if (isPicked) {
                      btnStyle = 'border-[#1C79C0] bg-blue-50 text-[#0E2841] font-bold ring-2 ring-[#1C79C0]/25';
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={clock.phase !== 'ANSWER' || selectedOptId !== undefined}
                        onClick={() => handleChooseOption(currentQ.questionId, opt.id)}
                        className={`ui-motion w-full rounded-2xl border-2 p-3.5 text-sm cursor-pointer disabled:cursor-default ${
                          hasImg
                            ? 'flex flex-col items-center text-center gap-2'
                            : 'text-left flex items-start gap-3'
                        } ${btnStyle}`}
                      >
                        {hasImg && (
                          <img
                            key={opt.image}
                            src={opt.image}
                            alt={`Đáp án ${String.fromCharCode(65 + idx)}`}
                            className="h-24 sm:h-28 max-w-full w-auto object-contain rounded-xl bg-white p-1"
                          />
                        )}
                        <div className={`flex items-center gap-2 ${hasImg ? 'justify-center' : ''}`}>
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                              isCorrect
                                ? 'bg-[#00B050] text-white'
                                : isWrongPick
                                  ? 'bg-rose-500 text-white'
                                  : isPicked
                                    ? 'bg-[#1C79C0] text-white'
                                    : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}
                          </span>
                          {opt.text && (
                            <span className="leading-snug">
                              <RichStemText text={opt.text} />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Phase 1 Locked Message */}
                {clock.phase === 'ANSWER' && selectedOptId !== undefined && (
                  <div className="rounded-2xl p-4 border border-blue-200 bg-blue-50 text-xs space-y-2.5">
                    <div className="font-extrabold text-[#1C79C0]">
                      Đã ghi nhận lựa chọn! Hệ thống sẽ công bố đáp án khi hết giờ.
                    </div>
                    {isLastQuestion && (
                      <button
                        type="button"
                        onClick={submitQuiz}
                        className="w-full py-2.5 rounded-xl bg-[#00B050] hover:bg-emerald-600 text-white font-extrabold text-sm cursor-pointer"
                      >
                        Hoàn thành &amp; Nộp bài
                      </button>
                    )}
                  </div>
                )}

                {/* Phase 2 Reveal Box */}
                {clock.phase === 'REVEAL' && currentReveal && (
                  <div
                    className={`rounded-2xl p-4 border text-xs space-y-2 ${
                      currentReveal.playerResult?.isRight
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    <div className="font-extrabold text-sm flex items-center gap-1.5">
                      {currentReveal.playerResult?.isRight ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Chính xác! +{currentReveal.playerResult.earned} điểm
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-rose-600" />
                          Chưa chính xác (0 điểm)
                        </>
                      )}
                    </div>
                    {currentReveal.explanation && (
                      <p className="leading-relaxed opacity-90">
                        <RichStemText text={currentReveal.explanation} />
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </section>
        )}

        {/* STEP 4: RESULT */}
        {step === 'result' && (
          <section
            className={
              isCute
                ? 'cute-card rounded-3xl p-7 text-center space-y-5'
                : 'bg-white rounded-3xl p-7 shadow-md border border-slate-200 text-center space-y-5'
            }
          >
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-[#EF8823] flex items-center justify-center mx-auto">
              <Trophy className="w-9 h-9" />
            </div>
            <div>
              <h2 className="text-2xl font-black">Hoàn thành thử thách!</h2>
              <p className="text-sm font-bold text-[#1C79C0] mt-1">
                {playerRef.current.name} ({playerRef.current.mssv}) {examCode ? `• ${examCode}` : ''}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">Tổng điểm</div>
                <div className="text-xl font-black text-[#EF8823] mt-0.5">
                  {(finalResult?.score ?? score).toLocaleString()}
                </div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">Câu đúng</div>
                <div className="text-xl font-black text-emerald-600 mt-0.5">
                  {finalResult?.correctCount ?? 0}/{finalResult?.totalQuestions ?? questions.length}
                </div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">Thời gian</div>
                <div className="text-xl font-black text-[#1C79C0] mt-0.5">
                  {Number(finalResult?.totalTime ?? 0).toFixed(1)}s
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200">
              {rankInfo?.finalized && rankInfo?.rank ? (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-500">THỨ HẠNG CHÍNH THỨC</div>
                  <div className="text-3xl font-black text-[#0E2841]">
                    Hạng #{rankInfo.rank} / {rankInfo.totalPlayers}
                  </div>
                </div>
              ) : (
                <div className="text-xs font-bold text-[#1C79C0]">
                  Đang chờ các thí sinh khác hoàn thành ({rankInfo?.completedCount || 1}/
                  {rankInfo?.registeredCount || 1}) để công bố thứ hạng chính thức...
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
