import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FileUp,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Sparkles,
  X,
  Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navigation = [
  { path: '/dashboard', label: 'Thư viện & Phòng thi', mobileLabel: 'Thư viện', icon: LayoutDashboard },
  { path: '/studio', label: 'AI Tạo Bộ đề', mobileLabel: 'AI Tạo đề', icon: Sparkles },
  { path: '/primary-studio', label: 'Đề Tiểu học (L1–5)', mobileLabel: 'Tiểu học', icon: GraduationCap },
  { path: '/import', label: 'Nhập Bộ đề', mobileLabel: 'Nhập đề', icon: FileUp }
];

function isActive(location, path) {
  return location.pathname === path || (path !== '/dashboard' && location.pathname.startsWith(`${path}/`));
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const linkClass = (path, mobile = false) => {
    const active = isActive(location, path);
    return [
      'ui-motion inline-flex items-center gap-2 rounded-xl font-bold',
      mobile ? 'w-full px-3.5 py-3 text-sm' : 'px-3 py-2 text-sm',
      active
        ? 'bg-[#1C79C0] text-white shadow-sm'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    ].join(' ');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[var(--content-max)] items-center justify-between gap-4 px-[var(--space-page-x)]">
        <Link to="/dashboard" className="group flex min-w-0 items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0E2841] to-[#1C79C0] text-white shadow-sm">
            <Zap className="h-5 w-5 text-[#EF8823]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-black leading-tight tracking-tight text-slate-900">
              AI Quiz <span className="text-[#1C79C0]">Studio</span>
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">AI Exam Proposal &amp; Live Arena</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Điều hướng chính">
          {navigation.map(({ path, label, icon: Icon }) => (
            <Link key={path} to={path} className={linkClass(path)} aria-current={isActive(location, path) ? 'page' : undefined}>
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {user && (
            <div className="hidden text-right xl:block">
              <div className="text-sm font-bold leading-tight text-slate-800">{user.fullName}</div>
              <div className="text-[11px] text-slate-500">{user.email}</div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="ui-motion inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            aria-label="Đăng xuất"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            className="ui-motion inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-navigation" className="ui-enter border-t border-slate-100 bg-white px-[var(--space-page-x)] py-3 lg:hidden">
          <nav className="mx-auto grid max-w-[var(--content-max)] gap-1 sm:grid-cols-2" aria-label="Điều hướng mobile">
            {navigation.map(({ path, mobileLabel, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className={linkClass(path, true)}
                aria-current={isActive(location, path) ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <Icon className="h-4 w-4" />
                {mobileLabel}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
