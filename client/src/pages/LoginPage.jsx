import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, FileSpreadsheet, Clock, QrCode, ArrowRight, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [joinCode, setJoinCode] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(fullName, email, password);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Có lỗi xảy ra.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    navigate(`/play/${code}`);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Hero */}
      <div className="order-2 lg:order-1 lg:col-span-7 bg-gradient-to-br from-[#091C2E] via-[#0E2841] to-[#1C79C0] text-white px-6 py-7 sm:p-12 lg:p-16 flex flex-col justify-between gap-8 lg:gap-0">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="AI Quiz Studio Pro"
            className="w-12 h-12 rounded-2xl shadow-lg object-contain ring-1 ring-white/20"
          />
          <div>
            <div className="text-xl font-black tracking-tight">AI Quiz Studio Pro</div>
            <div className="text-xs text-blue-200">Powered by Smart AI &amp; Live Sync Engine</div>
          </div>
        </div>

        <div className="my-2 lg:my-10 space-y-4 lg:space-y-6 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            Từ Slide / PDF / Word / Excel → Bộ đề thi trực tuyến trong 1 phút
          </div>
          <h1 className="text-3xl sm:text-5xl font-black leading-tight tracking-tight">
            Tạo bộ đề thông minh theo <span className="text-[#EF8823]">mục tiêu</span> của bạn.
          </h1>
          <p className="text-blue-100/90 text-sm sm:text-base leading-relaxed lg:max-w-xl">
            Tải lên tài liệu bài giảng, slide thuyết trình hoặc bảng dữ liệu. AI sẽ tóm tắt Markdown tiết kiệm token, đề xuất nhiều phương án bộ đề theo từng mục tiêu khác nhau và tự động tính thời lượng phù hợp cho từng câu hỏi.
          </p>

          <div className="hidden sm:grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="bg-white/10 border border-white/15 rounded-2xl p-4 space-y-1.5">
              <FileSpreadsheet className="w-5 h-5 text-[#EF8823]" />
              <div className="font-bold text-sm">Đa định dạng</div>
              <div className="text-xs text-blue-200">PPTX, PDF, DOCX, XLSX tự nén Markdown</div>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-2xl p-4 space-y-1.5">
              <Clock className="w-5 h-5 text-emerald-400" />
              <div className="font-bold text-sm">Thời lượng từng câu</div>
              <div className="text-xs text-blue-200">AI gợi ý 15s–45s theo độ khó câu hỏi</div>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-2xl p-4 space-y-1.5">
              <QrCode className="w-5 h-5 text-sky-300" />
              <div className="font-bold text-sm">Thi Live qua QR</div>
              <div className="text-xs text-blue-200">Đồng bộ hội trường, BXH trực tiếp &amp; CSV</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-blue-200/70">
          Dành cho giảng viên, ban tổ chức sự kiện &amp; doanh nghiệp đào tạo.
        </div>
      </div>

      {/* Right Auth + Quick Join */}
      <div className="order-1 lg:order-2 lg:col-span-5 p-4 sm:p-12 flex flex-col justify-center min-h-[min(100vh,720px)] lg:min-h-0">
        <div className="max-w-md w-full mx-auto space-y-6">
          <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xl shadow-slate-200/70 border border-slate-200 space-y-5 sm:space-y-6">
            <div className="flex rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 py-2.5 rounded-xl text-sm font-extrabold transition cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex-1 py-2.5 rounded-xl text-sm font-extrabold transition cursor-pointer ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Tạo tài khoản
              </button>
            </div>

            <div>
              <h2 className="text-2xl font-black text-slate-900">
                {mode === 'login' ? 'Chào mừng trở lại' : 'Bắt đầu với AI Quiz Studio Pro'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Đăng nhập để quản lý tài liệu, tạo bộ đề AI và mở phòng thi.'
                  : 'Tài khoản mới được tặng sẵn 1 bộ đề mẫu để trải nghiệm ngay.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Họ và tên</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="VD: Nguyễn Minh Tuấn"
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1C79C0]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ban@example.com"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1C79C0]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ít nhất 6 ký tự"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1C79C0]"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-xl bg-[#1C79C0] hover:bg-[#15629d] text-white font-extrabold text-sm shadow-md transition disabled:opacity-60 cursor-pointer"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : mode === 'login'
                    ? 'Đăng nhập vào Studio'
                    : 'Đăng ký & Vào Studio'}
              </button>
            </form>
          </div>

          {/* Quick Player Join */}
          <form
            onSubmit={handleJoinRoom}
            className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3"
          >
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Bạn là thí sinh / sinh viên?
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Nhập mã phòng (VD: K7M9P2)"
                maxLength={10}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#EF8823]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EF8823] hover:bg-orange-600 text-white font-extrabold text-sm cursor-pointer shrink-0"
              >
                Vào thi
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
