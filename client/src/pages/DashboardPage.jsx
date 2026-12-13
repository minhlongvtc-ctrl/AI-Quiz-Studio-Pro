import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  GraduationCap
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ExportExamModal from '../components/ExportExamModal';
import { api, formatDuration, GOAL_META } from '../lib/api';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('quizzes'); // 'quizzes' | 'rooms'
  const [quizzes, setQuizzes] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openingQuizId, setOpeningQuizId] = useState(null);
  const [exportingQuiz, setExportingQuiz] = useState(null);
  const [error, setError] = useState('');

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
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8 flex-1">
        {/* Hero Banner */}
        <section className="rounded-3xl bg-gradient-to-r from-[#0E2841] via-[#12385c] to-[#1C79C0] text-white p-6 sm:p-8 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              AI Quiz Studio
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Tải Slide, PDF, Word hoặc Excel → Tạo bộ đề theo mục tiêu
            </h1>
            <p className="text-sm text-blue-100/90">
              AI tự tóm tắt tài liệu sang Markdown tiết kiệm token, gợi ý nhiều gói bộ đề kèm số câu &amp; thời lượng riêng từng câu hỏi để bạn chọn và mở phòng thi QR ngay lập tức.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/primary-studio"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm shadow-md transition"
            >
              <GraduationCap className="w-5 h-5" />
              Soạn đề Tiểu học (L1–5)
            </Link>
            <Link
              to="/import"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-extrabold text-sm transition"
            >
              <FileUp className="w-5 h-5" />
              Tải bộ đề có sẵn
            </Link>
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#EF8823] hover:bg-orange-600 text-white font-extrabold text-sm shadow-lg transition"
            >
              <Plus className="w-5 h-5" />
              Tạo bộ đề mới với AI
            </Link>
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('quizzes')}
              className={`px-4 py-2 rounded-xl text-sm font-extrabold transition cursor-pointer ${
                tab === 'quizzes'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Thư viện Bộ đề ({quizzes.length})
            </button>
            <button
              onClick={() => setTab('rooms')}
              className={`px-4 py-2 rounded-xl text-sm font-extrabold transition cursor-pointer ${
                tab === 'rooms'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Phòng thi đã mở ({rooms.length})
            </button>
          </div>
        </div>

        {/* Tab 1: Quiz Library */}
        {tab === 'quizzes' && (
          loading ? (
            <div className="text-center py-16 text-sm text-slate-500">Đang tải thư viện bộ đề...</div>
          ) : quizzes.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-4">
              <Sparkles className="w-10 h-10 text-[#1C79C0] mx-auto" />
              <h2 className="text-lg font-extrabold text-slate-800">Chưa có bộ đề nào</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Hãy tải lên slide hoặc tài liệu của bạn để AI đề xuất và tạo bộ đề hoàn chỉnh đầu tiên.
              </p>
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1C79C0] text-white font-bold text-sm"
              >
                Vào AI Quiz Studio
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {quizzes.map((quiz) => {
                const goal = GOAL_META[quiz.goalType] || GOAL_META.minigame;
                return (
                  <div
                    key={quiz.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-4"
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
                          <HelpCircle className="w-3.5 h-3.5 text-[#1C79C0]" />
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
                        className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 text-[#1C79C0] hover:bg-blue-50 hover:border-blue-200 transition cursor-pointer"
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
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center text-sm text-slate-500">
              Bạn chưa mở phòng thi nào. Hãy chọn một bộ đề ở tab Thư viện và bấm <strong>"Mở phòng thi"</strong>.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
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
                        <td className="py-3 px-4 font-mono font-black text-[#1C79C0]">
                          {r.roomCode}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800">{r.title}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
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
                        <td className="py-3 px-4 text-xs font-semibold text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            {r.completedCount}/{r.participantCount} nộp bài
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {new Date(r.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              to={`/host/${r.roomCode}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0E2841] text-white text-xs font-bold hover:bg-[#1C79C0]"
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
          )
        )}
      </main>

      {exportingQuiz && (
        <ExportExamModal quiz={exportingQuiz} onClose={() => setExportingQuiz(null)} />
      )}
    </div>
  );
}
