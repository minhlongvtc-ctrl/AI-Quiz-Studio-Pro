import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Play,
  Trophy,
  Download,
  RotateCcw,
  CheckSquare,
  ArrowLeft,
  Users,
  Clock,
  Copy,
  Check,
  Eye,
  EyeOff
} from 'lucide-react';
import { api } from '../lib/api';
import AiStatusPill from '../components/AiStatusPill';
import CuteHostRoomView from '../components/CuteHostRoomView';
import RichStemText from '../components/secondary/RichStemText';

export default function HostRoomPage() {
  const { roomCode } = useParams();
  const code = String(roomCode || '').toUpperCase();

  const [session, setSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [liveScores, setLiveScores] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [revealedCache, setRevealedCache] = useState({});
  const [customUrl, setCustomUrl] = useState('');
  const [view, setView] = useState('dashboard'); // 'dashboard' | 'leaderboard'
  const [showQuestionsPreview, setShowQuestionsPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const loadQuestions = useCallback(async () => {
    try {
      const qs = await api.get(`/api/rooms/${code}/questions`);
      setQuestions(qs || []);
    } catch (err) {
      setError(err.message);
    }
  }, [code]);

  const pollSession = useCallback(async () => {
    try {
      const data = await api.get(`/api/rooms/${code}/session`);
      setSession(data);
      if (data.status === 'LIVE') {
        const scores = await api.get(`/api/rooms/${code}/live-scores`);
        setLiveScores(scores || []);
      }
      if (data.finalized) {
        const lb = await api.get(`/api/rooms/${code}/leaderboard`);
        setLeaderboard(lb.leaderboard || []);
      }
    } catch (err) {
      setError(err.message || 'Không thể kết nối tới phòng thi.');
    }
  }, [code]);

  useEffect(() => {
    loadQuestions();
    pollSession();
    const timer = setInterval(pollSession, 1200);
    return () => clearInterval(timer);
  }, [loadQuestions, pollSession]);

  const handleStart = async () => {
    try {
      await api.post(`/api/rooms/${code}/start`);
      setRevealedCache({});
      pollSession();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFinalize = async () => {
    if (!window.confirm('Chốt kết quả ngay bây giờ và công bố Bảng Xếp Hạng chính thức?')) return;
    try {
      await api.post(`/api/rooms/${code}/finalize`);
      await pollSession();
      setView('leaderboard');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset phòng thi này? Toàn bộ điểm & người chơi trong phòng sẽ bị xóa để tổ chức lại.')) return;
    try {
      await api.post(`/api/rooms/${code}/reset`);
      setRevealedCache({});
      setLiveScores([]);
      setLeaderboard([]);
      setView('dashboard');
      pollSession();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveUrl = async () => {
    try {
      await api.post(`/api/rooms/${code}/url`, { customBaseUrl: customUrl });
      pollSession();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopyPlayUrl = () => {
    if (!session?.playUrl) return;
    navigator.clipboard?.writeText(session.playUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const clock = session?.clock;
  const activeQ =
    clock && clock.questionIndex >= 0 ? questions[clock.questionIndex] : null;
  const activeReveal =
    clock && clock.phase === 'REVEAL' ? revealedCache[clock.questionIndex] : null;

  if (session?.roomTheme === 'cute-alism') {
    return (
      <CuteHostRoomView
        code={code}
        session={session}
        questions={questions}
        liveScores={liveScores}
        leaderboard={leaderboard}
        activeQ={activeQ}
        activeReveal={activeReveal}
        clock={clock}
        view={view}
        setView={setView}
        customUrl={customUrl}
        setCustomUrl={setCustomUrl}
        copied={copied}
        error={error}
        onStart={handleStart}
        onFinalize={handleFinalize}
        onReset={handleReset}
        onSaveUrl={handleSaveUrl}
        onCopyPlayUrl={handleCopyPlayUrl}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0E2841] text-white flex flex-col">
      {/* Header */}
      <header className="border-b border-white/15 bg-[#091C2E]/90 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-blue-200 transition"
            title="Quay lại Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-base sm:text-xl font-black tracking-tight">
                {session?.title || `PHÒNG THI ${code}`}
              </h1>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#EF8823] text-white font-mono font-black text-xs">
                MÃ PHÒNG: {code}
              </span>
            </div>
            <p className="text-xs text-blue-200">
              Màn hình điều khiển Host • Đồng bộ thời lượng từng câu hỏi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {session?.status === 'WAITING' && view === 'leaderboard' && (
            <button
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00B050] hover:bg-emerald-600 font-extrabold text-xs sm:text-sm shadow cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Bắt đầu thử thách
            </button>
          )}
          {session?.status === 'LIVE' && (
            <button
              onClick={handleFinalize}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EF8823] hover:bg-orange-600 font-extrabold text-xs sm:text-sm shadow cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              Chốt kết quả ngay
            </button>
          )}
          <button
            onClick={() => setView(view === 'leaderboard' ? 'dashboard' : 'leaderboard')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-300" />
            {view === 'leaderboard'
              ? 'Màn hình điều khiển'
              : `Bảng xếp hạng (${session?.completedCount || 0})`}
          </button>
          <a
            href={`/api/rooms/${code}/export-csv`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1C79C0] hover:bg-blue-600 font-bold text-xs"
          >
            <Download className="w-4 h-4" />
            Xuất CSV
          </a>
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 font-bold text-xs cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
      </header>

      {error && (
        <div className="max-w-7xl w-full mx-auto px-6 pt-4">
          <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200">
            {error}
          </div>
        </div>
      )}

      {/* VIEW: FINAL LEADERBOARD */}
      {view === 'leaderboard' ? (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-2xl font-black flex items-center gap-2">
                <Trophy className="w-7 h-7 text-amber-400" />
                BẢNG XẾP HẠNG CHÍNH THỨC — PHÒNG {code}
              </h2>
              <p className="text-xs text-blue-200 mt-1">
                {session?.finalized
                  ? `Đã chốt kết quả (${leaderboard.length} thí sinh hoàn thành)`
                  : `Đang chờ thí sinh hoàn thành (${session?.completedCount || 0}/${session?.registeredCount || 0})`}
              </p>
            </div>
          </div>

          {!session?.finalized ? (
            <div className="bg-white/10 border border-white/15 rounded-3xl p-12 text-center space-y-4">
              <div className="text-lg font-extrabold">Phiên thi chưa kết thúc</div>
              <p className="text-sm text-blue-200">
                Bảng xếp hạng chính thức sẽ tự động mở khi tất cả thí sinh nộp bài hoặc bạn bấm "Chốt kết quả ngay".
              </p>
              <button
                onClick={handleFinalize}
                className="px-5 py-2.5 rounded-xl bg-[#EF8823] font-extrabold text-sm cursor-pointer"
              >
                Chốt kết quả &amp; Mở BXH ngay
              </button>
            </div>
          ) : (
            <div className="bg-white/10 border border-white/15 rounded-3xl overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#091C2E] text-xs uppercase text-blue-200">
                  <tr>
                    <th className="py-3.5 px-5">Hạng</th>
                    <th className="py-3.5 px-5">Họ và tên</th>
                    <th className="py-3.5 px-5">MSSV / Mã</th>
                    <th className="py-3.5 px-5">Câu đúng</th>
                    <th className="py-3.5 px-5">Thời gian</th>
                    <th className="py-3.5 px-5 text-right">Tổng điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {leaderboard.map((r, i) => (
                    <tr key={r.id || r.mssv} className={i < 3 ? 'bg-amber-400/10' : ''}>
                      <td className="py-3.5 px-5 font-black text-base">
                        {i === 0 ? '🥇 1' : i === 1 ? '🥈 2' : i === 2 ? '🥉 3' : `#${i + 1}`}
                      </td>
                      <td className="py-3.5 px-5 font-bold">{r.name}</td>
                      <td className="py-3.5 px-5 font-mono text-blue-200">{r.mssv}</td>
                      <td className="py-3.5 px-5 font-bold text-emerald-300">
                        {r.correctCount}/{r.totalQuestions}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-blue-200">
                        {Number(r.totalTime).toFixed(2)}s
                      </td>
                      <td className="py-3.5 px-5 text-right font-black text-lg text-[#EF8823]">
                        {r.score.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {leaderboard.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-blue-200">
                        Chưa có dữ liệu nộp bài.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      ) : (
        /* VIEW: DASHBOARD / LIVE ARENA */
        <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: QR & Room Status */}
          <section className="lg:col-span-5 bg-white/8 border border-white/15 rounded-3xl p-6 flex flex-col items-center text-center justify-between gap-5">
            <div className="w-full space-y-1.5">
              <div className="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-[#EF8823] text-white">
                {session?.status === 'LIVE'
                  ? 'ĐANG THI TRỰC TUYẾN'
                  : session?.status === 'FINISHED'
                    ? 'PHIÊN THI ĐÃ KẾT THÚC'
                    : 'PHÒNG CHỜ ĐANG MỞ — QUÉT QR ĐỂ THAM GIA'}
              </div>
              <h2 className="text-2xl font-black">MÃ PHÒNG: {code}</h2>
            </div>

            <div className="w-full bg-[#091C2E] rounded-2xl p-4 border border-white/15 flex items-center justify-around">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-blue-300 font-bold">
                  Đã vào phòng
                </div>
                <div className="text-4xl font-black text-emerald-400 mt-0.5">
                  {session?.registeredCount || 0}
                </div>
              </div>
              <div className="h-10 w-px bg-white/15" />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-blue-300 font-bold">
                  Số câu hỏi
                </div>
                <div className="text-4xl font-black text-[#EF8823] mt-0.5">
                  {questions.length}
                </div>
              </div>
            </div>

            {session?.status === 'WAITING' && (
              <button
                onClick={handleStart}
                className="w-full py-3.5 rounded-2xl bg-[#00B050] hover:bg-emerald-600 font-black text-base tracking-wide shadow-lg cursor-pointer transition"
              >
                BẮT ĐẦU THỬ THÁCH
              </button>
            )}

            {session?.qrDataUrl && (
              <div className="bg-white p-4 rounded-2xl shadow-2xl pulse-ring">
                <img
                  src={session.qrDataUrl}
                  alt="QR Tham gia"
                  className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
                />
              </div>
            )}

            <div className="w-full space-y-2.5 text-left">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-200">
                <a
                  href={session?.playUrl || `/play/${code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-bold text-[#EF8823] break-all"
                >
                  {session?.playUrl || `/play/${code}`}
                </a>
                <button
                  onClick={handleCopyPlayUrl}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Đã copy' : 'Copy link'}
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Đổi domain QR (VD: https://quiz.example.com)"
                  className="flex-1 min-h-10 px-3 py-2 rounded-xl bg-[#091C2E] border border-white/20 text-xs text-white placeholder-blue-300/60 focus:outline-none focus:border-[#EF8823]"
                />
                <button
                  onClick={handleSaveUrl}
                  className="min-h-10 px-4 py-2 rounded-xl bg-[#1C79C0] hover:bg-blue-600 text-xs font-bold shrink-0 cursor-pointer"
                >
                  Đổi link
                </button>
              </div>
            </div>
          </section>

          {/* Right Column: Waiting List OR Live Question + Top 10 */}
          <section className="lg:col-span-7 flex flex-col gap-5">
            {/* LIVE ANTI-CHEAT STATUS MONITOR */}
            {session?.status === 'LIVE' && clock && (
              <div className="bg-white/10 border border-white/20 rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-black">
                      CHỐNG GIAN LẬN: MỖI THÍ SINH 1 MÃ ĐỀ RIÊNG
                    </span>
                    <span className="px-3 py-1 rounded-full bg-[#1C79C0] text-xs font-black">
                      {clock.phase === 'PREPARE'
                        ? 'ĐẾM NGƯỢC BẮT ĐẦU'
                        : clock.phase === 'ENDED'
                          ? 'HẾT GIỜ LÀM BÀI'
                          : 'ĐANG THI ĐỒNG BỘ'}
                    </span>
                  </div>

                  <div className="ui-motion inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#091C2E] px-3.5 py-1.5 font-mono text-xl font-black text-[#EF8823]" role="status" aria-live="polite">
                    <Clock className="w-5 h-5" />
                    {clock.phase === 'PREPARE'
                      ? `${clock.phaseRemainingSec.toFixed(1)}s`
                      : `${Math.max(0, Math.round((clock.totalDurationSec || 0) - (clock.elapsedSec || 0)))}s còn lại`}
                  </div>
                </div>

                {clock.phase === 'PREPARE' ? (
                  <div className="py-6 text-center space-y-2">
                    <div className="text-blue-200 text-sm font-bold">CẢ PHÒNG SẴN SÀNG!</div>
                    <div className="text-7xl font-mono font-black text-[#EF8823]">
                      {Math.ceil(clock.phaseRemainingSec)}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[#091C2E]/70 border border-white/10 text-xs sm:text-sm text-blue-100 leading-relaxed">
                    Mỗi thí sinh đang làm bài theo <strong>thứ tự câu hỏi và đáp án đã đảo riêng biệt</strong> (ID-based). Màn hình chiếu ẩn nội dung câu hỏi để chống lộ đề và cập nhật trực tiếp <strong>Top 10 Live Score</strong> bên dưới.
                  </div>
                )}
              </div>
            )}

            {/* LIVE TOP 10 OR WAITING ROOM LIST */}
            <div className="bg-white/8 border border-white/15 rounded-3xl p-6 flex-1 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base flex items-center gap-2">
                  {session?.status === 'LIVE' ? (
                    <>
                      <Trophy className="w-5 h-5 text-amber-400" />
                      TOP 10 LIVE SCORE
                    </>
                  ) : (
                    <>
                      <Users className="w-5 h-5 text-emerald-400" />
                      DANH SÁCH PHÒNG CHỜ ({session?.registeredCount || 0})
                    </>
                  )}
                </h3>
                {session?.status === 'FINISHED' && (
                  <button
                    onClick={() => setView('leaderboard')}
                    className="px-3.5 py-1.5 rounded-xl bg-[#EF8823] text-xs font-extrabold cursor-pointer"
                  >
                    Xem BXH chính thức
                  </button>
                )}
              </div>

              {session?.status === 'LIVE' ? (
                <div className="space-y-2">
                  {liveScores.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-6 gap-2">
                      <AiStatusPill
                        contextKey="qr_arena_sync"
                        size="sm"
                        text="Đang đồng bộ kết quả phòng thi Live QR..."
                      />
                    </div>
                  ) : (
                    liveScores.map((p, idx) => (
                      <div
                        key={p.mssv}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#091C2E]/80 border border-white/10"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 text-center font-black text-amber-300">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate">{p.name}</div>
                            <div className="text-[11px] font-mono text-blue-300">
                              {p.mssv} {p.examCode ? `• ${p.examCode}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-[#EF8823] text-base">
                            {p.score.toLocaleString()} đ
                          </div>
                          <div className="text-[11px] text-emerald-300 font-semibold">
                            {p.correctCount}/{p.totalQuestions} đúng
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
                  {(session?.registeredPlayers || []).length === 0 ? (
                    <div className="sm:col-span-2 text-center py-12 text-sm text-blue-200/80">
                      Chưa có thí sinh nào quét QR. Hãy chiếu mã QR lên màn hình để thí sinh tham gia!
                    </div>
                  ) : (
                    session.registeredPlayers.map((p) => (
                      <div
                        key={p.id || p.mssv}
                        className="px-3.5 py-2.5 rounded-xl bg-[#091C2E]/70 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{p.name}</div>
                          <div className="text-[11px] font-mono text-blue-300">{p.mssv}</div>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-400 shrink-0">
                          #{p.order}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* OPTIONAL HOST QUESTION & IMAGE PREVIEW (Ẩn đáp án đúng để chống lộ đề khi chiếu) */}
            {questions.length > 0 && (
              <div className="bg-white/8 border border-white/15 rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-blue-100">
                    BỘ ĐỀ TRONG PHÒNG ({questions.length} CÂU • ĐÃ ẨN ĐÁP ÁN ĐÚNG)
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuestionsPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
                  >
                    {showQuestionsPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showQuestionsPreview ? 'Ẩn nội dung đề' : 'Xem đề & Hình ảnh'}
                  </button>
                </div>

                {showQuestionsPreview && (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                    {questions.map((q, qIdx) => {
                      const hasOptImages = (q.options || []).some((o) => Boolean(o.image));
                      return (
                        <div
                          key={q.questionId || q.id || qIdx}
                          className="rounded-2xl bg-[#091C2E]/85 border border-white/15 p-4 space-y-3 text-white"
                        >
                          <div className="text-sm font-extrabold leading-snug">
                            <span className="text-[#EF8823] mr-1.5">Câu {qIdx + 1}.</span>
                            <RichStemText text={q.question} />
                          </div>

                          {q.questionImage && (
                            <div className="flex justify-center">
                              <img
                                src={q.questionImage}
                                alt={`Minh họa câu ${qIdx + 1}`}
                                className="max-h-52 max-w-full w-auto object-contain rounded-xl bg-white p-2 border border-slate-200"
                              />
                            </div>
                          )}

                          <div className={hasOptImages ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-2'}>
                            {(q.options || []).map((opt, oi) => (
                              <div
                                key={opt.id || oi}
                                className={`rounded-xl bg-white/10 border border-white/10 p-2.5 text-xs ${
                                  opt.image ? 'flex flex-col items-center text-center gap-1.5' : 'flex items-start gap-2'
                                }`}
                              >
                                {opt.image && (
                                  <img
                                    src={opt.image}
                                    alt={`Đáp án ${String.fromCharCode(65 + oi)}`}
                                    className="h-20 max-w-full w-auto object-contain rounded-lg bg-white p-1"
                                  />
                                )}
                                <div className="flex items-center gap-1.5">
                                  <span className="w-5 h-5 rounded bg-[#1C79C0] text-white font-black text-[11px] flex items-center justify-center shrink-0">
                                    {String.fromCharCode(65 + oi)}
                                  </span>
                                  {opt.text && (
                                    <span className="text-blue-50">
                                      <RichStemText text={opt.text} />
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
