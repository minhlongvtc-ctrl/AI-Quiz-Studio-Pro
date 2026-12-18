import React from 'react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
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
  Sparkles,
  Heart,
  Star,
  MoreHorizontal,
  Eye,
  EyeOff
} from 'lucide-react';
import RichStemText from './secondary/RichStemText';

const OPTION_PASTELS = [
  { bg: 'bg-[#FFE5EC]', badge: 'bg-[#FF8FAB] text-[#2D2438]' },
  { bg: 'bg-[#E0F7FA]', badge: 'bg-[#72EFDD] text-[#2D2438]' },
  { bg: 'bg-[#FFF6CC]', badge: 'bg-[#FFD166] text-[#2D2438]' },
  { bg: 'bg-[#EFE9FF]', badge: 'bg-[#C8B6FF] text-[#2D2438]' }
];

export default function CuteHostRoomView({
  code,
  session,
  questions,
  liveScores,
  leaderboard,
  activeQ,
  activeReveal,
  clock,
  view,
  setView,
  customUrl,
  setCustomUrl,
  copied,
  error,
  onStart,
  onFinalize,
  onReset,
  onSaveUrl,
  onCopyPlayUrl
}) {
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [showQuestionsPreview, setShowQuestionsPreview] = useState(false);

  return (
    <div className="min-h-screen cute-canvas flex flex-col">
      {/* Kawaii Header */}
      <header className="sticky top-0 z-20 bg-[#FFFDF9]/95 backdrop-blur border-b-[2.5px] border-[#2D2438] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2.5 rounded-2xl bg-[#FFE5EC] hover:bg-[#FFD1DF] text-[#2D2438] cute-btn"
            title="Quay lại Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-base sm:text-xl font-black tracking-tight text-[#2D2438] flex items-center gap-1.5">
                <span className="inline-block cute-float">🌸</span>
                {session?.title || `Phòng thi ${code}`}
              </h1>
              <span className="px-3 py-0.5 rounded-full bg-[#FFD166] text-[#2D2438] font-mono font-black text-xs cute-pill">
                MÃ PHÒNG: {code}
              </span>
            </div>
            <p className="text-xs font-bold text-[#6B5B7B] mt-0.5">
              Cute-alism Live Arena ✨ Đồng bộ thời lượng từng câu hỏi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {session?.status === 'WAITING' && (
            <button
              onClick={onStart}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#72EFDD] hover:bg-[#5CE1CE] text-[#2D2438] font-black text-xs sm:text-sm cute-btn cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Bắt đầu ngay!
            </button>
          )}
          {session?.status === 'LIVE' && (
            <button
              onClick={onFinalize}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#FFD166] hover:bg-[#FFC43D] text-[#2D2438] font-black text-xs sm:text-sm cute-btn cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              Chốt kết quả
            </button>
          )}
          <button
            onClick={() => setView(view === 'leaderboard' ? 'dashboard' : 'leaderboard')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#EFE9FF] hover:bg-[#E0D4FF] text-[#2D2438] font-extrabold text-xs cute-btn cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#D97706]" />
            {view === 'leaderboard'
              ? 'Màn hình chính'
              : `Bảng xếp hạng (${session?.completedCount || 0})`}
          </button>
          <a
            href={`/api/rooms/${code}/export-csv`}
            className={`${showMoreActions ? 'inline-flex' : 'hidden'} sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#BAE6FD] hover:bg-[#93D5FA] text-[#2D2438] font-extrabold text-xs cute-btn`}
          >
            <Download className="w-4 h-4" />
            Xuất CSV
          </a>
          <button
            onClick={onReset}
            className={`${showMoreActions ? 'inline-flex' : 'hidden'} sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#FFC2D1] hover:bg-[#FFA6BC] text-[#2D2438] font-extrabold text-xs cute-btn cursor-pointer`}
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => setShowMoreActions((value) => !value)}
            aria-expanded={showMoreActions}
            aria-label="Mở thêm điều khiển phòng"
            className="inline-flex sm:hidden items-center justify-center p-2 rounded-2xl bg-white border-2 border-[#2D2438] text-[#2D2438] cute-btn cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </header>

      {error && (
        <div className="max-w-7xl w-full mx-auto px-6 pt-4">
          <div className="p-3.5 rounded-2xl bg-[#FFE5EC] border-2 border-[#2D2438] text-xs font-extrabold text-[#9D174D]">
            ⚠️ {error}
          </div>
        </div>
      )}

      {/* VIEW: LEADERBOARD */}
      {view === 'leaderboard' ? (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#2D2438] flex items-center gap-2">
                <span>🏆</span>
                BẢNG VÀNG VINH DANH — {code}
              </h2>
              <p className="text-xs font-bold text-[#6B5B7B] mt-1">
                {session?.finalized
                  ? `Đã chốt kết quả (${leaderboard.length} bạn hoàn thành xuất sắc!)`
                  : `Đang chờ các bạn hoàn thành (${session?.completedCount || 0}/${session?.registeredCount || 0})`}
              </p>
            </div>
          </div>

          {!session?.finalized ? (
            <div className="cute-card rounded-3xl p-12 text-center space-y-4">
              <div className="text-4xl">🎀</div>
              <div className="text-xl font-black text-[#2D2438]">Phiên thi vẫn đang diễn ra!</div>
              <p className="text-sm font-medium text-[#6B5B7B]">
                Bảng xếp hạng sẽ tự động mở khi bạn cuối cùng nộp bài, hoặc bạn bấm "Chốt kết quả" ngay.
              </p>
              <button
                onClick={onFinalize}
                className="px-6 py-3 rounded-2xl bg-[#FFD166] font-black text-sm text-[#2D2438] cute-btn cursor-pointer"
              >
                Chốt kết quả &amp; Công bố ngay ✨
              </button>
            </div>
          ) : (
            <div className="cute-card rounded-3xl overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FFF0F5] border-b-[2.5px] border-[#2D2438] text-xs uppercase text-[#2D2438] font-black">
                  <tr>
                    <th className="py-3.5 px-5">Hạng</th>
                    <th className="py-3.5 px-5">Họ và tên</th>
                    <th className="py-3.5 px-5">MSSV / Mã</th>
                    <th className="py-3.5 px-5">Câu đúng</th>
                    <th className="py-3.5 px-5">Thời gian</th>
                    <th className="py-3.5 px-5 text-right">Tổng điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-[#2D2438]/10">
                  {leaderboard.map((r, i) => (
                    <tr
                      key={r.id || r.mssv}
                      className={
                        i === 0
                          ? 'bg-[#FFF6CC]'
                          : i === 1
                            ? 'bg-[#F0F9FF]'
                            : i === 2
                              ? 'bg-[#FFF0F5]'
                              : 'bg-white'
                      }
                    >
                      <td className="py-3.5 px-5 font-black text-base">
                        {i === 0 ? '👑 #1' : i === 1 ? '🥈 #2' : i === 2 ? '🥉 #3' : `#${i + 1}`}
                      </td>
                      <td className="py-3.5 px-5 font-extrabold text-[#2D2438]">{r.name}</td>
                      <td className="py-3.5 px-5 font-mono text-xs font-bold text-[#6B5B7B]">{r.mssv}</td>
                      <td className="py-3.5 px-5 font-extrabold text-emerald-700">
                        {r.correctCount}/{r.totalQuestions}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs font-bold text-[#6B5B7B]">
                        {Number(r.totalTime).toFixed(2)}s
                      </td>
                      <td className="py-3.5 px-5 text-right font-black text-lg text-[#E64980]">
                        {r.score.toLocaleString()} ★
                      </td>
                    </tr>
                  ))}
                  {leaderboard.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center font-bold text-[#6B5B7B]">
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
        /* VIEW: DASHBOARD & LIVE ARENA */
        <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: QR & Waiting Stats */}
          <section className="lg:col-span-5 cute-card rounded-3xl p-6 flex flex-col items-center text-center justify-between gap-5">
            <div className="w-full space-y-2">
              <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FFE5EC] text-[#2D2438] text-xs font-black cute-pill">
                <Sparkles className="w-3.5 h-3.5 text-[#E64980]" />
                {session?.status === 'LIVE'
                  ? 'ĐANG THI SÔI ĐỘNG!'
                  : session?.status === 'FINISHED'
                    ? 'PHIÊN THI HOÀN TẤT!'
                    : 'PHÒNG CHỜ ĐANG MỞ — QUÉT QR NÀO!'}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[#2D2438] tracking-tight">
                MÃ PHÒNG: <span className="text-[#E64980]">{code}</span>
              </h2>
            </div>

            {/* Stats Pill Box */}
            <div className="w-full grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#EEFCF6] border-2 border-[#2D2438] p-3.5 shadow-[3px_3px_0px_#2D2438]">
                <div className="text-[11px] uppercase tracking-wider font-extrabold text-[#2D2438]/70">
                  Đã vào phòng
                </div>
                <div className="text-4xl font-black text-[#0F766E] mt-0.5">
                  {session?.registeredCount || 0}
                </div>
              </div>
              <div className="rounded-2xl bg-[#FFF6CC] border-2 border-[#2D2438] p-3.5 shadow-[3px_3px_0px_#2D2438]">
                <div className="text-[11px] uppercase tracking-wider font-extrabold text-[#2D2438]/70">
                  Số câu hỏi
                </div>
                <div className="text-4xl font-black text-[#D97706] mt-0.5">
                  {questions.length}
                </div>
              </div>
            </div>

            {session?.status === 'WAITING' && (
              <button
                onClick={onStart}
                className="w-full py-4 rounded-2xl bg-[#72EFDD] hover:bg-[#5CE1CE] text-[#2D2438] font-black text-base tracking-wide cute-btn cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                BẮT ĐẦU THỬ THÁCH ✨
              </button>
            )}

            {/* Cute Framed QR */}
            {session?.qrDataUrl && (
              <div className="bg-white p-4 rounded-3xl border-[3px] border-[#2D2438] shadow-[6px_6px_0px_#FF8FAB]">
                <img
                  src={session.qrDataUrl}
                  alt="QR Tham gia"
                  className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
                />
              </div>
            )}

            {/* Link & Custom URL */}
            <div className="w-full space-y-2 text-left">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#2D2438]">
                <a
                  href={session?.playUrl || `/play/${code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-[#E64980] truncate"
                >
                  {session?.playUrl || `/play/${code}`}
                </a>
                <button
                  onClick={onCopyPlayUrl}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#EFE9FF] hover:bg-[#E0D4FF] text-[11px] font-extrabold border-2 border-[#2D2438] shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Đã copy' : 'Copy'}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Đổi domain QR (https://...)"
                  className="flex-1 px-3 py-2 rounded-xl bg-[#FFFDF9] border-2 border-[#2D2438] text-xs font-semibold text-[#2D2438] placeholder-[#6B5B7B]/60 focus:outline-none focus:bg-[#FFF6CC]/40"
                />
                <button
                  onClick={onSaveUrl}
                  className="px-3.5 py-2 rounded-xl bg-[#FFD166] hover:bg-[#FFC43D] text-xs font-black text-[#2D2438] cute-btn shrink-0 cursor-pointer"
                >
                  Đổi link
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT: Live Question Monitor + Waiting List / Top 10 */}
          <section className="lg:col-span-7 flex flex-col gap-5">
            {session?.status === 'LIVE' && clock && (
              <div className="cute-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3.5 py-1 rounded-full bg-[#D8F8EC] text-[#065F46] text-xs font-black cute-pill">
                      🛡️ MỖI BẠN 1 MÃ ĐỀ RIÊNG
                    </span>
                    <span className="px-3 py-1 rounded-full bg-[#C8B6FF] text-[#2D2438] text-xs font-black cute-pill">
                      {clock.phase === 'PREPARE'
                        ? '✨ CHUẨN BỊ'
                        : clock.phase === 'ENDED'
                          ? '🏁 HẾT GIỜ'
                          : '🎯 ĐANG THI ĐỒNG BỘ'}
                    </span>
                  </div>

                  <div className="ui-motion inline-flex items-center gap-1.5 rounded-2xl bg-[#FFE5EC] px-4 py-1.5 font-mono text-xl font-black text-[#E64980] cute-pill" role="status" aria-live="polite">
                    <Clock className="w-5 h-5" />
                    {clock.phase === 'PREPARE'
                      ? `${clock.phaseRemainingSec.toFixed(1)}s`
                      : `${Math.max(0, Math.round((clock.totalDurationSec || 0) - (clock.elapsedSec || 0)))}s`}
                  </div>
                </div>

                {clock.phase === 'PREPARE' ? (
                  <div className="py-6 text-center space-y-2">
                    <div className="text-sm font-black text-[#6B5B7B]">CÙNG ĐẾM NGƯỢC NÀO! ✨</div>
                    <div className="text-7xl font-mono font-black text-[#E64980]">
                      {Math.ceil(clock.phaseRemainingSec)}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#2D2438] text-xs sm:text-sm font-semibold text-[#2D2438] leading-relaxed">
                    Mỗi bạn trong phòng đang làm bài theo <strong>mã đề riêng đã đảo thứ tự câu hỏi &amp; đáp án</strong>! Màn hình chính ẩn nội dung câu hỏi để đảm bảo công bằng tuyệt đối và cập nhật <strong>Top 10 Siêu Sao</strong> bên dưới.
                  </div>
                )}
              </div>
            )}

            {/* Waiting Room List OR Top 10 */}
            <div className="cute-card-soft rounded-3xl p-6 flex-1 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-black text-base text-[#2D2438] flex items-center gap-2">
                  {session?.status === 'LIVE' ? (
                    <>
                      <Star className="w-5 h-5 text-[#F59E0B] fill-[#FFD166]" />
                      TOP 10 SIÊU SAO LIVE
                    </>
                  ) : (
                    <>
                      <Users className="w-5 h-5 text-[#E64980]" />
                      CÁC BẠN TRONG PHÒNG CHỜ ({session?.registeredCount || 0})
                    </>
                  )}
                </h3>
                {session?.status === 'FINISHED' && (
                  <button
                    onClick={() => setView('leaderboard')}
                    className="px-4 py-1.5 rounded-xl bg-[#FFD166] text-[#2D2438] text-xs font-black cute-btn cursor-pointer"
                  >
                    Xem Bảng Vàng 🏆
                  </button>
                )}
              </div>

              {session?.status === 'LIVE' ? (
                <div className="space-y-2.5">
                  {liveScores.length === 0 ? (
                    <div className="text-center py-8 text-xs font-bold text-[#6B5B7B]">
                      Đang chờ kết quả câu đầu tiên... ✨
                    </div>
                  ) : (
                    liveScores.map((p, idx) => (
                      <div
                        key={p.mssv}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white border-2 border-[#2D2438] shadow-[3px_3px_0px_#2D2438]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[#FFF6CC] border-2 border-[#2D2438] flex items-center justify-center font-black text-xs text-[#2D2438] shrink-0">
                            {idx === 0 ? '👑' : `#${idx + 1}`}
                          </span>
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm text-[#2D2438] truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] font-mono font-bold text-[#6B5B7B]">
                              {p.mssv} {p.examCode ? `• ${p.examCode}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-[#E64980] text-base">
                            {p.score.toLocaleString()} ★
                          </div>
                          <div className="text-[11px] font-extrabold text-emerald-700">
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
                    <div className="sm:col-span-2 text-center py-12 space-y-2">
                      <div className="text-4xl cute-float">🧸</div>
                      <div className="text-sm font-extrabold text-[#2D2438]">
                        Chưa có bạn nào quét mã QR!
                      </div>
                      <div className="text-xs font-semibold text-[#6B5B7B]">
                        Chiếu mã QR bên trái lên màn hình để mọi người cùng vào phòng chờ nhé.
                      </div>
                    </div>
                  ) : (
                    session.registeredPlayers.map((p) => (
                      <div
                        key={p.id || p.mssv}
                        className="px-3.5 py-2.5 rounded-2xl bg-white border-2 border-[#2D2438] shadow-[2px_2px_0px_#2D2438] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <Heart className="w-3.5 h-3.5 text-[#FF8FAB] fill-[#FF8FAB] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm text-[#2D2438] truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] font-mono font-bold text-[#6B5B7B]">
                              {p.mssv} {p.examCode ? `• ${p.examCode}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-[#EEFCF6] border border-[#2D2438] text-[10px] font-black text-[#0F766E] shrink-0">
                          #{p.order}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {questions.length > 0 && (
              <div className="cute-card-soft rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-[#2D2438]">
                    🌸 Xem trước Bộ đề &amp; Hình ảnh ({questions.length} câu • ẩn đáp án đúng)
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuestionsPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFE9FF] hover:bg-[#E0D4FF] text-[#2D2438] text-xs font-extrabold border-2 border-[#2D2438] cursor-pointer"
                  >
                    {showQuestionsPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showQuestionsPreview ? 'Thu gọn' : 'Xem đề'}
                  </button>
                </div>

                {showQuestionsPreview && (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                    {questions.map((q, qIdx) => {
                      const hasOptImages = (q.options || []).some((o) => Boolean(o.image));
                      return (
                        <div
                          key={q.questionId || q.id || qIdx}
                          className="rounded-2xl bg-white border-2 border-[#2D2438] shadow-[2px_2px_0px_#2D2438] p-4 space-y-3 text-[#2D2438]"
                        >
                          <div className="text-sm font-extrabold leading-snug">
                            <span className="text-[#E64980] mr-1.5">Câu {qIdx + 1}.</span>
                            <RichStemText text={q.question} />
                          </div>

                          {q.questionImage && (
                            <div className="flex justify-center">
                              <img
                                src={q.questionImage}
                                alt={`Minh họa câu ${qIdx + 1}`}
                                className="max-h-52 max-w-full w-auto object-contain rounded-2xl bg-white p-2 border-2 border-[#2D2438]/20"
                              />
                            </div>
                          )}

                          <div className={hasOptImages ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-2'}>
                            {(q.options || []).map((opt, oi) => {
                              const pastel = OPTION_PASTELS[oi % OPTION_PASTELS.length];
                              return (
                                <div
                                  key={opt.id || oi}
                                  className={`rounded-2xl ${pastel.bg} border-2 border-[#2D2438] p-2.5 text-xs ${
                                    opt.image ? 'flex flex-col items-center text-center gap-1.5' : 'flex items-start gap-2'
                                  }`}
                                >
                                  {opt.image && (
                                    <img
                                      src={opt.image}
                                      alt={`Đáp án ${String.fromCharCode(65 + oi)}`}
                                      className="h-20 max-w-full w-auto object-contain rounded-xl bg-white p-1 border border-[#2D2438]/15"
                                    />
                                  )}
                                  <div className="flex items-center gap-1.5">
                                    <span className={`w-5 h-5 rounded-md ${pastel.badge} border border-[#2D2438] font-black text-[11px] flex items-center justify-center shrink-0`}>
                                      {String.fromCharCode(65 + oi)}
                                    </span>
                                    {opt.text && (
                                      <span className="font-bold">
                                        <RichStemText text={opt.text} />
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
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
