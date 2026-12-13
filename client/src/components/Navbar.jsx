import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, LayoutDashboard, LogOut, Zap, FileUp, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navClass = (path) =>
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold transition ${
      location.pathname === path || (path !== '/dashboard' && location.pathname.startsWith(path + '/'))
        ? 'bg-[#1C79C0] text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0E2841] to-[#1C79C0] text-white flex items-center justify-center shadow">
              <Zap className="w-5 h-5 text-[#EF8823]" />
            </div>
            <div>
              <div className="font-black text-slate-900 text-base leading-tight tracking-tight">
                AI Quiz <span className="text-[#1C79C0]">Studio</span>
              </div>
              <div className="text-[11px] text-slate-500 font-medium">
                AI Exam Proposal &amp; Live Arena
              </div>
            </div>
          </Link>

          <nav className="hidden sm:flex items-center gap-1.5">
            <Link to="/dashboard" className={navClass('/dashboard')}>
              <LayoutDashboard className="w-4 h-4" />
              Thư viện &amp; Phòng thi
            </Link>
            <Link to="/studio" className={navClass('/studio')}>
              <Sparkles className="w-4 h-4" />
              AI Tạo Bộ Đề
            </Link>
            <Link to="/primary-studio" className={navClass('/primary-studio')}>
              <GraduationCap className="w-4 h-4" />
              Đề Tiểu học (L1–5)
            </Link>
            <Link to="/import" className={navClass('/import')}>
              <FileUp className="w-4 h-4" />
              Nhập Bộ Đề
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <div className="hidden md:block text-right">
              <div className="text-sm font-bold text-slate-800 leading-tight">{user.fullName}</div>
              <div className="text-[11px] text-slate-500">{user.email}</div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      <div className="sm:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2">
        <Link to="/dashboard" className={navClass('/dashboard') + ' flex-1 justify-center'}>
          <LayoutDashboard className="w-4 h-4" />
          Thư viện
        </Link>
        <Link to="/studio" className={navClass('/studio') + ' flex-1 justify-center'}>
          <Sparkles className="w-4 h-4" />
          AI Tạo Đề
        </Link>
        <Link to="/primary-studio" className={navClass('/primary-studio') + ' flex-1 justify-center'}>
          <GraduationCap className="w-4 h-4" />
          Tiểu học
        </Link>
        <Link to="/import" className={navClass('/import') + ' flex-1 justify-center'}>
          <FileUp className="w-4 h-4" />
          Nhập Đề
        </Link>
      </div>
    </header>
  );
}
