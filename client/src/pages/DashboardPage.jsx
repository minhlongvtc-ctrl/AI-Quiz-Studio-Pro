import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  Play,
  Pencil,
  Trash2,
  Clock,
  HelpCircle,
  Users,
  Download,
  ExternalLink,
  Plus,
  FileUp,
  GraduationCap,
  CheckCircle2,
  X
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import { LoadingState } from '../components/ui';
import ExportExamModal from '../components/ExportExamModal';
import { api, formatDuration, GOAL_META } from '../lib/api';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState('quizzes'); // 'quizzes' | 'rooms'
  const [quizzes, setQuizzes] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openingQuizId, setOpeningQuizId] = useState(null);
  const [exportingQuiz, setExportingQuiz] = useState(null);
  const [error, setError] = useState('');
  const [welcomeBonusNotice, setWelcomeBonusNotice] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [qRes, rRes] = await Promise.all([api.get('/api/quizzes'), api.get('/api/rooms')]);
      setQuizzes(qRes.quizzes || []);
      setRooms(rRes.rooms || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (searchParams.get('verified') === '1') {
      const bonus = Number(searchParams.get('bonus') || 0);
      setWelcomeBonusNotice({
        bonusVnd: bonus
      });
      window.dispatchEvent(new Event('wallet:updated'));
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleOpenRoom = async (quizId) => {
    setOpeningQuizId(quizId);
    setError('');
    try {
      const res = await api.post('/api/rooms', { quizSetId: quizId });
      navigate(`/host/${res.room.roomCode}`);
    } catch (err) {
      setError(err.message || 'Không thể mở phòng thi.');
    } finally {
      setOpeningQuizId(null);
    }
  };

  const handleDeleteQuiz = async (quizId, title) => {
    if (!window.confirm(`Xóa bộ đề "${title}"?`)) return;
    try {
      await api.del(`/api/quizzes/${quizId}`);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <AppShell className="flex flex-col">
      <main className="mx-auto flex w-full max-w-[var(--content-max)] flex-1 flex-col gap-8 px-[var(--space-page-x)] py-8">
        {welcomeBonusNotice && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-950 shadow-xs">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <div className="font-heading font-semibold">
                  {welcomeBonusNotice.bonusVnd > 0 ? (
                    <>
                      Kích hoạt tài khoản thành công! Ví của bạn đã được cộng{' '}
                      <span className="tabular-num text-emerald-700">
                        +{welcomeBonusNotice.bonusVnd.toLocaleString('vi-VN')}đ
                      </span>{' '}
                      cùng <span className="tabular-num">3</span> lượt tạo đề AI miễn phí.
                    </>
                  ) : (
                    <>
                      Kích hoạt tài khoản thành công! Bạn có sẵn{' '}
                      <span className="tabular-num">3</span> lượt tạo đề AI miễn phí và bộ đề mẫu dưới đây.
                    </>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWelcomeBonusNotice(null)}
              aria-label="Đóng thông báo"
              className="cursor-pointer rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Hero Banner */}
        <section className="rounded-[var(--radius-panel)] bg-gradient-to-br from-[#0F2429] via-[#12385c] to-[#008080] p-6 text-white shadow-[var(--shadow-panel)] sm:p-8">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              AI Quiz Studio Pro
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Tải Slide, PDF, Word hoặc Excel → Tạo bộ đề theo mục tiêu
            </h1>
            <p className="text-sm text-blue-100/90">
              AI tự phân tích tài liệu bài giảng, gợi ý nhiều gói bộ đề kèm số câu &amp; thời lượng riêng từng câu hỏi để bạn chọn và mở phòng thi QR ngay lập tức.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link
              to="/primary-studio"
              className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-extrabold text-white hover:bg-emerald-600"
            >
              <GraduationCap className="w-5 h-5" />
              Soạn đề Tiểu học (L1–5)
            </Link>
            <Link
              to="/import"
              className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-4 text-sm font-extrabold text-white hover:bg-white/25"
            >
              <FileUp className="w-5 h-5" />
              Tải bộ đề có sẵn
            </Link>
            <Link
              to="/studio"
              className="ui-motion inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#EF8823] px-5 text-sm font-extrabold text-white shadow-md hover:bg-orange-600"
            >
              <Plus className="w-5 h-5" />
              Tạo bộ đề mới với AI
            </Link>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700" role="alert">
            {error}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
            <button
              onClick={() => setTab('quizzes')}
              role="tab"
              aria-selected={tab === 'quizzes'}
              className={`ui-motion rounded-lg px-3.5 py-2 text-sm font-extrabold cursor-pointer ${
                tab === 'quizzes'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Thư viện Bộ đề ({quizzes.length})
            </button>
            <button
              onClick={() => setTab('rooms')}
              role="tab"
              aria-selected={tab === 'rooms'}
              className={`ui-motion rounded-lg px-3.5 py-2 text-sm font-extrabold cursor-pointer ${
                tab === 'rooms'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Phòng thi đã mở ({rooms.length})
            </button>
          </div>
        </div>

        {/* Tab 1: Quiz Library */}
        {tab === 'quizzes' && (
          loading ? (
            <LoadingState label="Đang tải thư viện bộ đề..." />
          ) : quizzes.length === 0 ? (
            <div className="rounded-[var(--radius-panel)] border border-dashed border-slate-300 bg-white p-12 text-center shadow-[var(--shadow-card)]">
              <Sparkles className="w-10 h-10 text-[#008080] mx-auto" />
              <h2 className="text-lg font-extrabold text-slate-800">Chưa có bộ đề nào</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Hãy tải lên slide hoặc tài liệu của bạn để AI đề xuất và tạo bộ đề hoàn chỉnh đầu tiên.
              </p>
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008080] text-white font-bold text-sm"
              >
                Vào AI Quiz Studio Pro
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {quizzes.map((quiz) => {
                const goal = GOAL_META[quiz.goalType] || GOAL_META.minigame;
                return (
                  <div
                    key={quiz.id}
                    className="ui-motion flex flex-col justify-between gap-4 rounded-[var(--radius-card)] border border-slate-200 bg-white p-5 shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-panel)]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${goal.badgeClass}`}>
                          {goal.label}
                        </span>
                        {quiz.isTemplate && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                            Bộ đề mẫu
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-extrabold text-slate-900 text-base leading-snug line-clamp-2">
                          {quiz.title}
                        </h3>
                        {quiz.description && (
                          <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                            {quiz.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-xs font-bold text-slate-600 pt-1">
                        <span className="inline-flex items-center gap-1">
                          <HelpCircle className="w-3.5 h-3.5 text-[#008080]" />
                          {quiz.totalQuestions} câu hỏi
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#EF8823]" />
                          ~{formatDuration(quiz.estimatedDurationSec)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                      <button
                        onClick={() => handleOpenRoom(quiz.id)}
                        disabled={openingQuizId === quiz.id}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#00B050] hover:bg-emerald-600 text-white font-extrabold text-xs shadow-sm transition cursor-pointer disabled:opacity-60"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {openingQuizId === quiz.id ? 'Đang mở...' : 'Mở phòng thi'}
                      </button>
                      <Link
                        to={`/quizzes/${quiz.id}/edit`}
                        className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                        title="Chỉnh sửa bộ đề"
                      >
                        <Pencil className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExportingQuiz(quiz)}
                        className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 text-[#008080] hover:bg-blue-50 hover:border-blue-200 transition cursor-pointer"
                        title="Tải đề thi chuẩn trường học (.docx / .zip)"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteQuiz(quiz.id, quiz.title)}
                        className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                        title="Xóa bộ đề"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* Tab 2: Live Rooms History */}
        {tab === 'rooms' && (
          rooms.length === 0 ? (
            <div className="rounded-[var(--radius-panel)] border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 shadow-[var(--shadow-card)]">
              Bạn chưa mở phòng thi nào. Hãy chọn một bộ đề ở tab Thư viện và bấm <strong>"Mở phòng thi"</strong>.
            </div>
          ) : (
            <>
              {/* Mobile stacked cards (< md) */}
              <div className="md:hidden space-y-3">
                {rooms.map((r) => (
                  <div
                    key={r.sessionId}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-black text-base text-[#008080]">{r.roomCode}</span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                          r.status === 'LIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'FINISHED'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.status === 'LIVE'
                          ? 'Đang thi'
                          : r.status === 'FINISHED'
                            ? 'Đã kết thúc'
                            : 'Phòng chờ'}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-slate-900 leading-snug">{r.title}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                        <Users className="w-3.5 h-3.5" />
                        {r.completedCount}/{r.participantCount} nộp bài
                      </span>
                      <span>{new Date(r.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <Link
                        to={`/host/${r.roomCode}`}
                        className="flex-1 inline-flex min-h-10 items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2429] text-white text-xs font-bold hover:bg-[#008080]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Màn hình Host
                      </Link>
                      <a
                        href={`/api/rooms/${r.roomCode}/export-csv`}
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </a>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table (>= md) */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-3 px-4">Mã phòng</th>
                        <th className="py-3 px-4">Bộ đề</th>
                        <th className="py-3 px-4">Trạng thái</th>
                        <th className="py-3 px-4">Thí sinh</th>
                        <th className="py-3 px-4">Thời điểm tạo</th>
                        <th className="py-3 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rooms.map((r) => (
                        <tr key={r.sessionId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono font-black text-[#008080]">
                            {r.roomCode}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-800">{r.title}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap ${
                                r.status === 'LIVE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'FINISHED'
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {r.status === 'LIVE'
                                ? 'Đang thi'
                                : r.status === 'FINISHED'
                                  ? 'Đã kết thúc'
                                  : 'Phòng chờ'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-600 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" />
                              {r.completedCount}/{r.participantCount} nộp bài
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                            {new Date(r.createdAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <Link
                                to={`/host/${r.roomCode}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2429] text-white text-xs font-bold hover:bg-[#008080]"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Màn hình Host
                              </Link>
                              <a
                                href={`/api/rooms/${r.roomCode}/export-csv`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                              >
                                <Download className="w-3.5 h-3.5" />
                                CSV
                              </a>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )
        )}
      </main>

      {exportingQuiz && (
        <ExportExamModal quiz={exportingQuiz} onClose={() => setExportingQuiz(null)} />
      )}
    </AppShell>
  );
}
