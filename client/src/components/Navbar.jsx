import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FileUp,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Wallet,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import WalletTopupModal from './WalletTopupModal';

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
  const [walletBalance, setWalletBalance] = useState(user?.walletBalance ?? 0);
  const [showWalletModal, setShowWalletModal] = useState(false);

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
    if (typeof user?.walletBalance === 'number') {
      setWalletBalance(user.walletBalance);
    }
    refreshWallet();
  }, [user?.id]);

  useEffect(() => {
    const handler = () => refreshWallet();
    window.addEventListener('wallet:updated', handler);
    return () => window.removeEventListener('wallet:updated', handler);
  }, [user?.id]);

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
          <img
            src="/logo.png"
            alt="AI Quiz Studio Pro"
            className="h-9 w-9 shrink-0 rounded-xl shadow-sm object-contain transition-transform group-hover:scale-105"
          />
          <span className="min-w-0">
            <span className="block truncate text-base font-black leading-tight tracking-tight text-slate-900">
              AI Quiz <span className="text-[#1C79C0]">Studio Pro</span>
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">AI Exam Proposal &amp; Live Arena</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng chính">
          {navigation.map(({ path, label, mobileLabel, icon: Icon }) => (
            <Link key={path} to={path} className={linkClass(path)} aria-current={isActive(location, path) ? 'page' : undefined}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">{label}</span>
              <span className="xl:hidden">{mobileLabel}</span>
            </Link>
          ))}
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className={linkClass('/admin')}
              aria-current={isActive(location, '/admin') ? 'page' : undefined}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Quản trị
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {user && (
            <button
              type="button"
              onClick={() => setShowWalletModal(true)}
              title="Mở Ví & Nạp tiền qua VietQR / SePay"
              className="ui-motion inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 text-xs font-black text-amber-900 hover:border-amber-300 hover:bg-amber-100 cursor-pointer"
            >
              <Wallet className="h-4 w-4 text-amber-600" />
              <span>{Number(walletBalance || 0).toLocaleString('vi-VN')}đ</span>
            </button>
          )}
          {user && (
            <div className="hidden text-right xl:block">
              <div className="text-sm font-bold leading-tight text-slate-800">{user.fullName}</div>
              <div className="text-[11px] text-slate-500">{user.email}</div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="ui-motion hidden md:inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            aria-label="Đăng xuất"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((value) => !value)}
            className="ui-motion inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden cursor-pointer"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-navigation" className="ui-enter border-t border-slate-100 bg-white px-[var(--space-page-x)] py-3 md:hidden">
          {user && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-100">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-800">{user.fullName}</div>
                <div className="truncate text-[11px] text-slate-500">{user.email}</div>
              </div>
            </div>
          )}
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
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className={linkClass('/admin', true)}
                aria-current={isActive(location, '/admin') ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <ShieldCheck className="h-4 w-4" />
                Quản trị Admin
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="ui-motion inline-flex w-full items-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50 cursor-pointer sm:col-span-2 border-t border-slate-100 mt-1 pt-3"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất tài khoản
            </button>
          </nav>
        </div>
      )}

      <WalletTopupModal
        open={showWalletModal}
        onClose={() => setShowWalletModal(false)}
        onPaidSuccess={() => {
          refreshWallet();
        }}
      />
    </header>
  );
}
