import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Atom,
  Award,
  BookOpen,
  ChevronDown,
  FileUp,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  UserCircle,
  UserPlus,
  Wallet,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import WalletTopupModal from './WalletTopupModal';

const SCHOOL_STUDIOS = [
  {
    path: '/primary-studio',
    label: 'Tiểu học (L1–5)',
    desc: 'Toán & Tiếng Việt · TT 27',
    icon: GraduationCap,
    color: 'text-[#008080] bg-[#E6F4F3]'
  },
  {
    path: '/secondary-studio',
    label: 'THCS (L6–9)',
    desc: '8+ môn · CV 7991 & Ôn vào 10',
    icon: Atom,
    color: 'text-[#0F766E] bg-[#F0F9F8]'
  },
  {
    path: '/highschool-studio',
    label: 'THPT (L10–12)',
    desc: '12 nhóm môn · CV 7991 & QĐ 764',
    icon: Award,
    color: 'text-[#115E59] bg-[#E6F4F3]'
  }
];

const mainAuthNavigation = [
  { path: '/', label: 'Trang chủ', icon: Home },
  { path: '/dashboard', label: 'Thư viện', icon: LayoutDashboard },
  { path: '/studio', label: 'AI Tạo đề', icon: Sparkles }
];

function isActive(location, path) {
  if (path === '/') {
    return location.pathname === '/' || location.pathname === '/home';
  }
  return (
    location.pathname === path ||
    (path !== '/dashboard' && location.pathname.startsWith(`${path}/`))
  );
}

export default function Navbar() {
  const { user, logout, openAuthModal } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [schoolMenuOpen, setSchoolMenuOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState(user?.walletBalance ?? 0);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const dropdownRef = useRef(null);

  const isSchoolStudioActive = SCHOOL_STUDIOS.some((s) => isActive(location, s.path));

  const refreshWallet = async () => {
    if (!user) return;
    try {
      const data = await api.get('/api/billing/me');
      if (typeof data?.walletBalance === 'number') {
        setWalletBalance(data.walletBalance);
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    if (!user) return;
    if (typeof user?.walletBalance === 'number') {
      setWalletBalance(user.walletBalance);
    }
    refreshWallet();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return undefined;
    const handler = () => refreshWallet();
    window.addEventListener('wallet:updated', handler);
    return () => window.removeEventListener('wallet:updated', handler);
  }, [user?.id]);

  useEffect(() => {
    if (!schoolMenuOpen) return undefined;
    const onClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setSchoolMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSchoolMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [schoolMenuOpen]);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/');
  };

  const linkClass = (path, mobile = false) => {
    const active = isActive(location, path);
    return [
      'ui-motion inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px]',
      mobile ? 'w-full px-3.5 py-3 text-sm' : 'px-3 py-2 text-[13px]',
      active
        ? 'bg-[#008080] text-white font-semibold shadow-xs'
        : 'text-[#475E64] font-medium hover:bg-[#F0F9F8] hover:text-[#0F2429]'
    ].join(' ');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#DCE7E7] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-[var(--content-max)] items-center justify-between gap-3 px-[var(--space-page-x)]">
        {/* Brand */}
        <Link
          to="/"
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          onClick={() => setMobileOpen(false)}
        >
          <img
            src="/logo.png"
            alt="AI Quiz Studio Pro"
            className="h-9 w-9 shrink-0 rounded-[10px] object-contain ring-1 ring-[#DCE7E7] transition-transform group-hover:scale-105"
          />
          <span className="leading-tight">
            <span className="block font-heading text-[15px] font-semibold tracking-tight text-[#0F2429]">
              AI Quiz <span className="text-[#008080]">Studio Pro</span>
            </span>
            <span className="hidden text-[11px] font-normal text-[#647A80] 2xl:block">
              AI Exam Proposal &amp; Live Arena
            </span>
          </span>
        </Link>

        {/* Desktop Nav */}
        {user ? (
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Điều hướng chính">
            {mainAuthNavigation.map(({ path, label, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className={linkClass(path)}
                aria-current={isActive(location, path) ? 'page' : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{label}</span>
              </Link>
            ))}

            {/* Dropdown Soạn đề 3 cấp học */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={schoolMenuOpen}
                onClick={() => setSchoolMenuOpen((v) => !v)}
                className={`ui-motion inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 py-2 text-[13px] ${
                  isSchoolStudioActive || schoolMenuOpen
                    ? 'bg-[#008080] text-white font-semibold shadow-xs'
                    : 'text-[#475E64] font-medium hover:bg-[#F0F9F8] hover:text-[#0F2429]'
                }`}
              >
                <BookOpen className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Soạn đề</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${schoolMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {schoolMenuOpen && (
                <div
                  role="menu"
                  className="panel-spring-enter absolute left-0 top-full mt-2 w-72 rounded-2xl border border-[#DCE7E7] bg-white p-2 shadow-[var(--shadow-panel)]"
                >
                  {SCHOOL_STUDIOS.map(({ path, label, desc, icon: Icon, color }) => {
                    const active = isActive(location, path);
                    return (
                      <Link
                        key={path}
                        to={path}
                        role="menuitem"
                        onClick={() => setSchoolMenuOpen(false)}
                        className={`flex items-center gap-3 rounded-xl p-2.5 transition ${
                          active ? 'bg-[#F0F9F8] ring-1 ring-[#008080]/25' : 'hover:bg-[#F4F8F8]'
                        }`}
                      >
                        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${color}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-[#0F2429]">{label}</span>
                          <span className="block truncate text-[11px] text-[#647A80]">{desc}</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              to="/import"
              className={linkClass('/import')}
              aria-current={isActive(location, '/import') ? 'page' : undefined}
            >
              <FileUp className="h-4 w-4 shrink-0" />
              <span>Nhập đề</span>
            </Link>

            {user.role === 'admin' && (
              <Link
                to="/admin"
                className={linkClass('/admin')}
                aria-current={isActive(location, '/admin') ? 'page' : undefined}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Quản trị</span>
              </Link>
            )}
          </nav>
        ) : (
          <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng khách">
            <a
              href="#features"
              className="ui-motion whitespace-nowrap rounded-[10px] px-3.5 py-2 text-sm font-semibold text-[#475E64] hover:bg-[#F0F9F8] hover:text-[#0F2429]"
            >
              Tính năng
            </a>
            <a
              href="#use-cases"
              className="ui-motion whitespace-nowrap rounded-[10px] px-3.5 py-2 text-sm font-semibold text-[#475E64] hover:bg-[#F0F9F8] hover:text-[#0F2429]"
            >
              Ứng dụng
            </a>
            <a
              href="#workflow"
              className="ui-motion whitespace-nowrap rounded-[10px] px-3.5 py-2 text-sm font-semibold text-[#475E64] hover:bg-[#F0F9F8] hover:text-[#0F2429]"
            >
              Cách hoạt động
            </a>
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => setShowWalletModal(true)}
                title="Mở Ví & Nạp tiền qua VietQR / SePay"
                className="balance-badge tabular-num ui-motion inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#C6E2E0] bg-[#F0F9F8] px-3 text-xs font-semibold text-[#064E4E] hover:border-[#008080]/45 hover:bg-[#E6F4F3]"
              >
                <Wallet className="h-4 w-4 shrink-0 text-[#008080]" strokeWidth={1.75} />
                <span>{Number(walletBalance || 0).toLocaleString('vi-VN')}đ</span>
              </button>

              <Link
                to="/account?tab=library"
                className={`ui-motion hidden min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 text-xs lg:inline-flex ${
                  isActive(location, '/account')
                    ? 'border-[#008080] bg-[#008080] text-white font-semibold shadow-xs'
                    : 'border-[#DCE7E7] bg-white text-[#0F2429] font-medium hover:border-[#008080]/45 hover:bg-[#F0F9F8]'
                }`}
                aria-current={isActive(location, '/account') ? 'page' : undefined}
                title="Tài khoản & Thư viện của tôi (file .docx 24h)"
              >
                <UserCircle className="h-4 w-4 shrink-0" />
                <span>Tài khoản</span>
              </Link>

              <div className="hidden text-right 2xl:block">
                <div className="max-w-[140px] truncate text-xs font-bold leading-tight text-[#0F2429]">
                  {user.fullName}
                </div>
                <div className="max-w-[140px] truncate text-[11px] text-[#647A80]">
                  {user.email}
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="ui-motion hidden min-h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE7E7] px-3 text-xs font-semibold text-[#475E64] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 lg:inline-flex"
                aria-label="Đăng xuất"
                title="Đăng xuất"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">Đăng xuất</span>
              </button>
            </>
          ) : (
            <div className="hidden items-center gap-2.5 sm:flex">
              <button
                type="button"
                onClick={() => openAuthModal('login', '/dashboard')}
                className="ui-motion inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE7E7] bg-white px-4 text-sm font-semibold text-[#0F2429] hover:border-[#008080]/40 hover:bg-[#F0F9F8]"
              >
                <LogIn className="h-4 w-4 shrink-0 text-[#475E64]" />
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register', '/dashboard')}
                className="ui-motion inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-gradient-to-r from-[#008080] to-[#0D9488] px-4 text-sm font-bold text-white shadow-xs hover:from-[#006666] hover:to-[#0F766E]"
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                Đăng ký miễn phí
              </button>
            </div>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            className={`ui-motion inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 ${
              user ? 'lg:hidden' : 'sm:hidden'
            }`}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          id="mobile-navigation"
          className={`ui-enter border-t border-slate-100 bg-white px-[var(--space-page-x)] py-3 ${
            user ? 'lg:hidden' : 'sm:hidden'
          }`}
        >
          {user ? (
            <>
              <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-slate-800">{user.fullName}</div>
                  <div className="truncate text-[11px] text-slate-500">{user.email}</div>
                </div>
              </div>
              <nav
                className="mx-auto grid max-w-[var(--content-max)] gap-1 sm:grid-cols-2"
                aria-label="Điều hướng mobile"
              >
                {mainAuthNavigation.map(({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    className={linkClass(path, true)}
                    aria-current={isActive(location, path) ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {label}
                  </Link>
                ))}
                {SCHOOL_STUDIOS.map(({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    className={linkClass(path, true)}
                    aria-current={isActive(location, path) ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    Soạn đề {label}
                  </Link>
                ))}
                <Link
                  to="/import"
                  className={linkClass('/import', true)}
                  aria-current={isActive(location, '/import') ? 'page' : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  <FileUp className="h-4 w-4 shrink-0" />
                  Nhập Bộ đề
                </Link>
                <Link
                  to="/account?tab=library"
                  className={linkClass('/account', true)}
                  aria-current={isActive(location, '/account') ? 'page' : undefined}
                  onClick={() => setMobileOpen(false)}
                >
                  <UserCircle className="h-4 w-4 shrink-0" />
                  Tài khoản &amp; Thư viện 24h
                </Link>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    className={linkClass('/admin', true)}
                    aria-current={isActive(location, '/admin') ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    Quản trị Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="ui-motion mt-1 inline-flex w-full cursor-pointer items-center gap-2 rounded-xl border-t border-slate-100 px-3.5 py-3 pt-3 text-sm font-bold text-rose-600 hover:bg-rose-50 sm:col-span-2"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  Đăng xuất tài khoản
                </button>
              </nav>
            </>
          ) : (
            <nav className="flex flex-col gap-2" aria-label="Điều hướng khách mobile">
              <a
                href="#features"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                Tính năng nổi bật
              </a>
              <a
                href="#use-cases"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                Ứng dụng theo vai trò
              </a>
              <a
                href="#workflow"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                Quy trình 3 bước
              </a>
              <div className="mt-1 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('login', '/dashboard');
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700"
                >
                  <LogIn className="h-4 w-4" />
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal('register', '/dashboard');
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#008080] to-[#0D9488] px-3 text-sm font-bold text-white"
                >
                  <UserPlus className="h-4 w-4" />
                  Đăng ký
                </button>
              </div>
            </nav>
          )}
        </div>
      )}

      {user && (
        <WalletTopupModal
          open={showWalletModal}
          onClose={() => setShowWalletModal(false)}
          onPaidSuccess={() => {
            refreshWallet();
          }}
        />
      )}
    </header>
  );
}
