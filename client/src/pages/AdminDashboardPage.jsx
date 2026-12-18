import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Receipt,
  AlertTriangle,
  BookOpenText,
  TrendingUp,
  Wallet,
  Search,
  RefreshCw,
  Download,
  Lock,
  Unlock,
  CheckCircle2,
  PlusCircle,
  X,
  FlaskConical,
  Cpu,
  Sparkles,
  Type,
  Gift
} from 'lucide-react';
import Navbar from '../components/Navbar';
import AdminSecurityGate from '../components/AdminSecurityGate';
import AdminTokenAnalyticsTab from '../components/admin/AdminTokenAnalyticsTab';
import AdminAnimationSettingsPage from './admin/AdminAnimationSettingsPage';
import AdminTypographySettings from './admin/AdminTypographySettings';
import AdminEventsManager from './admin/AdminEventsManager';
import { api } from '../lib/api';

const TABS = [
  { id: 'overview', label: '1. Tổng quan', icon: TrendingUp },
  { id: 'users', label: '2. Người dùng & Ví', icon: Users },
  { id: 'orders', label: '3. Đơn thanh toán', icon: Receipt },
  { id: 'unmatched', label: '4. Giao dịch lạc mã', icon: AlertTriangle },
  { id: 'ledger', label: '5. Sổ cái & Kiểm toán', icon: BookOpenText },
  { id: 'events', label: '6. Sự kiện & Popup', icon: Gift },
  { id: 'tokens', label: '7. AI Token & Chi phí', icon: Cpu },
  { id: 'animation', label: '8. Hiệu ứng & Trạng thái AI', icon: Sparkles },
  { id: 'typography', label: '9. Giao diện & Font chữ', icon: Type }
];

const LEDGER_TYPE_LABELS = {
  all: 'Tất cả bút toán',
  sepay_topup: 'Nạp ví SePay',
  event_bonus: 'Thưởng sự kiện',
  exam_charge: 'Trừ phí tạo đề',
  ai_refund: 'Hoàn tiền tự động',
  admin_credit: 'Admin cộng bù',
  admin_debit: 'Admin điều chỉnh'
};

const ORDER_STATUS_BADGE = {
  pending: 'bg-amber-100 text-amber-800',
  paid: 'bg-emerald-100 text-emerald-800',
  overpaid: 'bg-sky-100 text-sky-800',
  underpaid: 'bg-rose-100 text-rose-800',
  expired: 'bg-slate-200 text-slate-600',
  manual_approved: 'bg-indigo-100 text-indigo-800'
};

export default function AdminDashboardPage() {
  const [securityStatus, setSecurityStatus] = useState(null);
  const [checkingSecurity, setCheckingSecurity] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [orders, setOrders] = useState([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [unmatched, setUnmatched] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('all');
  const [auditLogs, setAuditLogs] = useState([]);
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [walletHolds, setWalletHolds] = useState([]);
  const [recoveringHolds, setRecoveringHolds] = useState(false);

  // User Detail Drawer
  const [drawerUser, setDrawerUser] = useState(null);
  const [drawerTab, setDrawerTab] = useState('wallet');
  const [drawerTokenHistory, setDrawerTokenHistory] = useState(null);
  const [drawerTokenLoading, setDrawerTokenLoading] = useState(false);
  const [adjustDelta, setAdjustDelta] = useState('10000');
  const [adjustReason, setAdjustReason] = useState('');

  // Assign unmatched state
  const [assignTargetMap, setAssignTargetMap] = useState({});

  // Dev SePay Simulator
  const [simAmount, setSimAmount] = useState('25000');
  const [simContent, setSimContent] = useState('');

  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadOverview = async () => {
    const res = await api.get('/api/admin/overview');
    if (res?.ok) setOverview(res);
  };

  const loadUsers = async (q = userSearch) => {
    const res = await api.get(`/api/admin/users?q=${encodeURIComponent(q)}`);
    if (res?.ok) setUsers(res.users || []);
  };

  const loadOrders = async (st = orderStatusFilter) => {
    const res = await api.get(`/api/admin/orders?status=${encodeURIComponent(st)}`);
    if (res?.ok) setOrders(res.orders || []);
  };

  const loadUnmatched = async () => {
    const [uRes, whRes] = await Promise.all([
      api.get('/api/admin/unmatched'),
      api.get('/api/admin/webhook-logs?limit=60')
    ]);
    if (uRes?.ok) setUnmatched(uRes.unmatched || []);
    if (whRes?.ok) setWebhookLogs(whRes.logs || []);
  };

  const loadLedgerAndAudit = async (t = ledgerTypeFilter) => {
    const [lRes, aRes, hRes] = await Promise.all([
      api.get(`/api/admin/ledger?type=${encodeURIComponent(t)}`),
      api.get('/api/admin/audit-logs'),
      api.get('/api/admin/wallet-holds?limit=80')
    ]);
    if (lRes?.ok) setLedger(lRes.ledger || []);
    if (aRes?.ok) setAuditLogs(aRes.logs || []);
    if (hRes?.ok) setWalletHolds(hRes.holds || []);
  };

  const handleRecoverWalletHolds = async () => {
    setRecoveringHolds(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/api/admin/wallet-holds/recover', {});
      if (res?.ok) {
        setNotice(
          res.releasedCount > 0
            ? `Đã tự động hoàn ${res.releasedCount} lệnh treo (${(res.refundedVndTotal || 0).toLocaleString('vi-VN')}đ, ${res.restoredTrialsCount || 0} lượt miễn phí).`
            : 'Không có lệnh tạm giữ quá hạn nào bị treo.'
        );
        await refreshAll();
      }
    } catch (err) {
      setError(err.message || 'Không thể quét hoàn các lệnh tạm giữ.');
    } finally {
      setRecoveringHolds(false);
    }
  };

  const refreshAll = async () => {
    setLoading(true);
    setError('');
    try {
      await Promise.all([
        loadOverview(),
        loadUsers(),
        loadOrders(),
        loadUnmatched(),
        loadLedgerAndAudit()
      ]);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu quản trị.');
    } finally {
      setLoading(false);
    }
  };

  const checkSecurityAndLoad = async () => {
    setCheckingSecurity(true);
    setError('');
    try {
      const sec = await api.get('/api/admin/security/status');
      setSecurityStatus(sec);
      if (sec?.totpEnabled && sec?.mfaVerified) {
        await refreshAll();
      }
    } catch (err) {
      setError(err.message || 'Không thể kiểm tra trạng thái bảo mật Admin.');
    } finally {
      setCheckingSecurity(false);
    }
  };

  const handleLockAdminSession = async () => {
    try {
      await api.post('/api/admin/security/lock-session', {});
      setSecurityStatus((prev) => (prev ? { ...prev, mfaVerified: false, mfaExpiresAt: null } : prev));
      setOverview(null);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    checkSecurityAndLoad();
  }, []);

  const loadUserTokenHistory = async (userId, page = 1) => {
    setDrawerTokenLoading(true);
    try {
      const res = await api.get(`/api/admin/users/${userId}/token-history?page=${page}&limit=25`);
      if (res?.ok) setDrawerTokenHistory(res);
    } catch (err) {
      setError(err.message || 'Không thể tải lịch sử AI Token của người dùng.');
    } finally {
      setDrawerTokenLoading(false);
    }
  };

  const openUserDrawer = async (userId, initialTab = 'wallet') => {
    try {
      setDrawerTab(initialTab);
      setDrawerTokenHistory(null);
      const res = await api.get(`/api/admin/users/${userId}`);
      if (res?.ok) {
        setDrawerUser(res);
        setAdjustDelta('10000');
        setAdjustReason('');
        loadUserTokenHistory(userId, 1);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAdjustWallet = async (e) => {
    e.preventDefault();
    if (!drawerUser?.user) return;
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/api/admin/users/${drawerUser.user.id}/adjust-wallet`, {
        deltaVnd: Number(adjustDelta),
        reason: adjustReason
      });
      setNotice(
        `Đã điều chỉnh ví ${drawerUser.user.email}: số dư mới ${Number(res.balanceAfter).toLocaleString('vi-VN')}đ.`
      );
      await openUserDrawer(drawerUser.user.id);
      await Promise.all([loadUsers(), loadOverview(), loadLedgerAndAudit()]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleLock = async (u) => {
    const reason = window.prompt(
      u.isLocked ? `Lý do mở khóa tài khoản ${u.email}:` : `Lý do khóa tài khoản ${u.email}:`,
      u.isLocked ? 'Mở khóa sau khi đối soát' : 'Tạm khóa để kiểm tra giao dịch'
    );
    if (reason === null) return;
    try {
      await api.post(`/api/admin/users/${u.id}/lock`, { isLocked: !u.isLocked, reason });
      setNotice(`${!u.isLocked ? 'Đã khóa' : 'Đã mở khóa'} tài khoản ${u.email}.`);
      await Promise.all([loadUsers(), loadOverview(), loadLedgerAndAudit()]);
      if (drawerUser?.user?.id === u.id) await openUserDrawer(u.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleApproveOrder = async (ord) => {
    const defaultAmt = Math.max(0, ord.expectedAmount - ord.receivedAmount) || ord.expectedAmount;
    const reason = window.prompt(`Xác nhận duyệt tay đơn ${ord.orderCode} (+${defaultAmt.toLocaleString('vi-VN')}đ). Nhập lý do:`, 'Đã đối soát sao kê ngân hàng');
    if (reason === null) return;
    try {
      await api.post(`/api/admin/orders/${ord.id}/approve`, { amountVnd: defaultAmt, reason });
      setNotice(`Đã duyệt đơn ${ord.orderCode} thành công!`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAssignUnmatched = async (row) => {
    const targetUserId = assignTargetMap[row.id];
    if (!targetUserId) {
      setError('Vui lòng chọn tài khoản người dùng ở danh sách trước khi bấm Gán.');
      return;
    }
    try {
      await api.post(`/api/admin/unmatched/${row.id}/assign`, {
        userId: targetUserId,
        reason: `Gán giao dịch lạc mã ${row.sepayTxId} (${row.transferContent})`
      });
      setNotice(`Đã cộng ${row.amountVnd.toLocaleString('vi-VN')}đ từ giao dịch lạc mã vào ví người dùng!`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDevSimulate = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api.post('/api/admin/dev-simulate-sepay', {
        amount: Number(simAmount),
        content: simContent || 'KHACH QUEN MA DON'
      });
      setNotice(`Giả lập SePay OK: ${JSON.stringify(res.result)}`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const kpi = overview?.kpi;

  if (checkingSecurity) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="max-w-md mx-auto py-20 text-center text-sm font-bold text-slate-500">
          Đang kiểm tra trạng thái bảo mật 2FA Quản trị...
        </div>
      </div>
    );
  }

  if (!securityStatus?.totpEnabled || !securityStatus?.mfaVerified) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="px-4 py-6">
          <AdminSecurityGate
            status={securityStatus}
            onUnlocked={() => {
              checkSecurityAndLoad();
            }}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-8 pb-10 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0F2429] text-white text-xs font-medium mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FDE047]" strokeWidth={1.75} />
              Admin Control Center • 2FA Đã Xác Thực (Phiên 30 phút)
            </div>
            <h1 className="page-title text-slate-900">Quản Trị Người Dùng, Số Dư Ví &amp; Đối Soát</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLockAdminSession}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
            >
              <Lock className="w-4 h-4" strokeWidth={1.75} />
              Khóa phiên ngay
            </button>
            <button
              type="button"
              onClick={refreshAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-xs cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              {loading ? 'Đang làm mới...' : 'Làm mới dữ liệu'}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {notice}
          </div>
        )}

        {/* Admin Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto sm:flex-wrap bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
          {TABS.map(({ id, label, icon: Icon }) => {
            const badge =
              id === 'unmatched' && kpi?.unmatchedCount > 0
                ? kpi.unmatchedCount
                : id === 'orders' && kpi?.underpaidOrders > 0
                  ? kpi.underpaidOrders
                  : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                  activeTab === id
                    ? 'bg-[#0F2429] text-white font-semibold shadow-xs'
                    : 'text-slate-600 font-medium hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                {label}
                {badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-semibold tabular-num">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && kpi && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
                <div className="text-xs font-bold text-slate-500">Doanh thu SePay hôm nay</div>
                <div className="text-2xl font-black text-emerald-700 mt-1">
                  {kpi.revToday.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Tháng này: {kpi.revMonth.toLocaleString('vi-VN')}đ • Tổng: {kpi.revTotal.toLocaleString('vi-VN')}đ
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
                <div className="text-xs font-bold text-slate-500">Tổng số dư ví khách đang giữ</div>
                <div className="text-2xl font-black text-[#0F2429] mt-1">
                  {kpi.totalWalletLiability.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Đã chi tạo đề: {kpi.totalSpent.toLocaleString('vi-VN')}đ • Hoàn lỗi AI: {kpi.totalRefunded.toLocaleString('vi-VN')}đ
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
                <div className="text-xs font-bold text-slate-500">Tổng người dùng &amp; Bộ đề</div>
                <div className="text-2xl font-black text-[#008080] mt-1">{kpi.totalUsers} tài khoản</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Đề Tiểu học: {kpi.totalPrimarySets} • Quiz Studio: {kpi.totalQuizSets} • Khóa: {kpi.lockedUsers}
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
                <div className="text-xs font-bold text-amber-900">Cảnh báo cần tra soát</div>
                <div className="text-2xl font-black text-rose-600 mt-1">
                  {kpi.unmatchedCount + kpi.underpaidOrders} mục
                </div>
                <div className="text-[11px] text-amber-800 mt-1">
                  Lạc mã: {kpi.unmatchedCount} • Thiếu tiền: {kpi.underpaidOrders} • Chờ QR: {kpi.pendingOrders}
                </div>
              </div>
            </div>

            {/* AI Token KPI Row in Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-3xl border border-sky-200 bg-sky-50/30 p-5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-sky-900">
                  <span>AI Token sử dụng hôm nay</span>
                  <Cpu className="w-4 h-4 text-[#008080]" />
                </div>
                <div className="text-2xl font-black text-[#0F2429] mt-1">
                  {Number(kpi.tokensToday || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {Number(kpi.aiCallsToday || 0).toLocaleString('vi-VN')} lượt gọi AI hôm nay
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-indigo-200 bg-indigo-50/30 p-5 shadow-xs">
                <div className="text-xs font-bold text-indigo-900">AI Token tháng này</div>
                <div className="text-2xl font-black text-indigo-700 mt-1">
                  {Number(kpi.tokensMonth || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[11px] text-indigo-800/80 mt-1">
                  {Number(kpi.aiCallsMonth || 0).toLocaleString('vi-VN')} lượt gọi • Toàn thời gian:{' '}
                  {Number(kpi.tokensAllTime || 0).toLocaleString('vi-VN')}
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-500">Chi phí API dự phóng tháng này</div>
                  <div className="text-2xl font-black text-emerald-700 mt-1">
                    {Number(kpi.projectedCostMonthVnd || 0).toLocaleString('vi-VN')}đ
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    ~${Number(kpi.projectedCostMonthUsd || 0).toFixed(4)} USD (Thực chi:{' '}
                    {Number(kpi.actualCostMonthVnd || 0).toLocaleString('vi-VN')}đ)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('tokens')}
                  className="mt-2 self-start text-xs font-extrabold text-[#008080] hover:underline cursor-pointer"
                >
                  Xem biểu đồ AI Token &amp; tối ưu Agent →
                </button>
              </div>
            </div>

            {/* Dev SePay Simulator (only visible in development mode) */}
            {overview?.isDev && (
              <form
                onSubmit={handleDevSimulate}
                className="bg-white rounded-3xl border-2 border-dashed border-indigo-200 p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-black uppercase text-indigo-800">
                  <FlaskConical className="w-4 h-4" />
                  Bộ giả lập SePay Webhook (Chế độ Development — test đủ tiền / thiếu tiền / lạc mã)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="number"
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                    placeholder="Số tiền (VNĐ)"
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                  <input
                    type="text"
                    value={simContent}
                    onChange={(e) => setSimContent(e.target.value)}
                    placeholder="Nội dung CK (VD: AIQUIZXXXXXX hoặc sai mã)"
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Bắn Webhook SePay giả lập
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 2: USERS & WALLET */}
        {activeTab === 'users' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    loadUsers(e.target.value);
                  }}
                  placeholder="Tìm theo email, họ tên hoặc ID..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#008080]"
                />
              </div>
              <span className="text-xs font-bold text-slate-500">Hiển thị {users.length} tài khoản</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-left">
                    <th className="p-3 rounded-tl-xl">Người dùng</th>
                    <th className="p-3 text-right">Số dư ví</th>
                    <th className="p-3 text-right">Tổng nạp</th>
                    <th className="p-3 text-right">Đã chi</th>
                    <th className="p-3 text-center">Bộ đề</th>
                    <th className="p-3 text-right">Tổng Token AI</th>
                    <th className="p-3 text-center">Trạng thái</th>
                    <th className="p-3 rounded-tr-xl text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <div className="font-bold text-slate-900">
                          {u.fullName}{' '}
                          {u.role === 'admin' && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-[#0F2429] text-[#FDE047] text-[10px]">
                              ADMIN
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500">{u.email}</div>
                      </td>
                      <td className="p-3 text-right font-black text-emerald-700">
                        {u.walletBalance.toLocaleString('vi-VN')}đ
                      </td>
                      <td className="p-3 text-right text-slate-700">{u.totalTopup.toLocaleString('vi-VN')}đ</td>
                      <td className="p-3 text-right text-slate-700">{u.totalSpent.toLocaleString('vi-VN')}đ</td>
                      <td className="p-3 text-center text-slate-600">
                        {u.primaryCount + (u.secondaryCount || 0) + (u.highschoolCount || 0) + u.quizCount}
                      </td>
                      <td className="p-3 text-right">
                        <div className="font-black text-indigo-700">
                          {Number(u.totalTokens || 0).toLocaleString('vi-VN')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {Number(u.aiCallsCount || 0)} lượt AI
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${
                            u.isLocked ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {u.isLocked ? 'Đang khóa' : 'Hoạt động'}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openUserDrawer(u.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 font-bold cursor-pointer"
                        >
                          Chi tiết &amp; Ví
                        </button>
                        {u.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleToggleLock(u)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-slate-600 hover:text-rose-600 cursor-pointer align-middle"
                            title={u.isLocked ? 'Mở khóa' : 'Khóa tài khoản'}
                          >
                            {u.isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PAYMENT ORDERS */}
        {activeTab === 'orders' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {['all', 'pending', 'paid', 'underpaid', 'overpaid', 'manual_approved', 'expired'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setOrderStatusFilter(st);
                    loadOrders(st);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    orderStatusFilter === st
                      ? 'bg-[#008080] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st === 'all' ? 'Tất cả' : st}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 text-left">
                    <th className="p-3">Mã đơn</th>
                    <th className="p-3">Người dùng</th>
                    <th className="p-3 text-right">Cần trả</th>
                    <th className="p-3 text-right">Thực nhận</th>
                    <th className="p-3 text-center">Trạng thái</th>
                    <th className="p-3">Mã GD SePay</th>
                    <th className="p-3 text-right">Xử lý</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50">
                      <td className="p-3 font-black text-slate-900">
                        {ord.orderCode}
                        <div className="text-[10px] font-normal text-slate-400">
                          {new Date(ord.createdAt).toLocaleString('vi-VN')}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold">{ord.userName}</div>
                        <div className="text-slate-500">{ord.userEmail}</div>
                      </td>
                      <td className="p-3 text-right font-bold">{ord.expectedAmount.toLocaleString('vi-VN')}đ</td>
                      <td className="p-3 text-right font-black text-emerald-700">
                        {ord.receivedAmount.toLocaleString('vi-VN')}đ
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold ${
                            ORDER_STATUS_BADGE[ord.status] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-600">{ord.sepayTxId || '—'}</td>
                      <td className="p-3 text-right">
                        {['pending', 'underpaid', 'expired'].includes(ord.status) && (
                          <button
                            type="button"
                            onClick={() => handleApproveOrder(ord)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-800 hover:text-white font-bold transition cursor-pointer"
                          >
                            Duyệt tay
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        Chưa có đơn thanh toán nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: UNMATCHED WEBHOOKS */}
        {activeTab === 'unmatched' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="text-xs text-slate-600">
              Danh sách các khoản tiền SePay báo về nhưng khách <strong>quên hoặc gõ sai mã đơn AIQUIZ...</strong>. Chọn đúng tài khoản khách rồi bấm <strong>Gán &amp; Cộng ví</strong>.
            </div>
            {unmatched.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Tuyệt vời! Hiện không có giao dịch lạc mã nào.
              </div>
            ) : (
              <div className="space-y-2.5">
                {unmatched.map((row) => (
                  <div
                    key={row.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-black text-emerald-700 text-sm">
                        +{row.amountVnd.toLocaleString('vi-VN')}đ{' '}
                        <span className="text-xs font-mono text-slate-500">({row.sepayTxId})</span>
                      </div>
                      <div className="font-semibold text-slate-800">Nội dung gốc: &quot;{row.transferContent}&quot;</div>
                      <div className="text-[11px] text-slate-400">
                        {row.gateway} • {new Date(row.createdAt).toLocaleString('vi-VN')}
                      </div>
                    </div>

                    {row.status === 'unassigned' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={assignTargetMap[row.id] || ''}
                          onChange={(e) =>
                            setAssignTargetMap((prev) => ({ ...prev, [row.id]: e.target.value }))
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                        >
                          <option value="">-- Chọn tài khoản khách --</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.email} ({u.fullName})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAssignUnmatched(row)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                        >
                          Gán &amp; Cộng ví
                        </button>
                      </div>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        Đã gán cho {row.assignedEmail}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Nhật ký gọi Webhook SePay để chẩn đoán tức thì (200 / 401 / 500) */}
            <div className="pt-4 mt-4 border-t border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Nhật ký gọi Webhook SePay ({webhookLogs.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Ghi nhận mọi request tới <code>/api/billing/sepay-webhook</code> (kể cả lỗi 401 sai API Key hoặc lạc mã) để soi nguyên nhân không tự cộng ví.
                  </p>
                </div>
              </div>
              {webhookLogs.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Chưa có request nào gọi vào endpoint <code>/api/billing/sepay-webhook</code>. Nếu đã chuyển khoản mà bảng này vẫn trống, hãy kiểm tra lại URL Webhook trên my.sepay.vn.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 text-left">
                        <th className="p-2">Thời gian</th>
                        <th className="p-2">HTTP</th>
                        <th className="p-2">Kết quả</th>
                        <th className="p-2">Mã đơn</th>
                        <th className="p-2 text-right">Số tiền</th>
                        <th className="p-2">Nội dung / Lý do lỗi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {webhookLogs.map((w) => (
                        <tr key={w.id} className="hover:bg-slate-50">
                          <td className="p-2 text-slate-500 whitespace-nowrap">
                            {new Date(w.createdAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full font-black text-[11px] ${
                                w.httpStatus === 200
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : w.httpStatus === 401
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {w.httpStatus}
                            </span>
                          </td>
                          <td className="p-2 font-mono text-[11px] text-slate-700">
                            {w.outcome || (w.matched ? 'matched' : 'unmatched')}
                            {w.authScheme ? ` (${w.authScheme})` : ''}
                          </td>
                          <td className="p-2 font-mono font-bold text-slate-800">{w.orderCode || '—'}</td>
                          <td className="p-2 text-right font-bold text-emerald-700 whitespace-nowrap">
                            {w.amountVnd > 0 ? `+${w.amountVnd.toLocaleString('vi-VN')}đ` : '—'}
                          </td>
                          <td className="p-2 text-slate-600">
                            {w.errorMessage ? (
                              <span className="text-rose-600 font-semibold">{w.errorMessage}</span>
                            ) : (
                              w.transferContent || '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: GLOBAL LEDGER & AUDIT LOGS */}
        {activeTab === 'ledger' && (
          <div className="space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {['all', 'sepay_topup', 'event_bonus', 'exam_charge', 'ai_refund', 'admin_credit', 'admin_debit'].map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => {
                        setLedgerTypeFilter(tp);
                        loadLedgerAndAudit(tp);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        ledgerTypeFilter === tp ? 'bg-[#0F2429] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {LEDGER_TYPE_LABELS[tp] || tp}
                    </button>
                  ))}
                </div>
                <a
                  href={`/api/admin/ledger?type=${encodeURIComponent(ledgerTypeFilter)}&format=csv`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Xuất CSV đối soát
                </a>
              </div>

              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 text-left">
                      <th className="p-2.5">Thời gian</th>
                      <th className="p-2.5">Người dùng</th>
                      <th className="p-2.5">Loại</th>
                      <th className="p-2.5 text-right">Biến động</th>
                      <th className="p-2.5 text-right">Số dư sau</th>
                      <th className="p-2.5">Diễn giải</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="p-2.5 text-slate-500 whitespace-nowrap">
                          {new Date(l.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="p-2.5 font-semibold">{l.userEmail}</td>
                        <td className="p-2.5 text-[11px]">
                          {l.type === 'event_bonus' ? (
                            <span className="inline-flex items-center rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                              Thưởng sự kiện
                            </span>
                          ) : (
                            <span className="font-medium text-slate-700">
                              {LEDGER_TYPE_LABELS[l.type] || l.type}
                            </span>
                          )}
                        </td>
                        <td
                          className={`p-2.5 text-right font-black ${
                            l.amountVnd >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {l.amountVnd >= 0 ? '+' : ''}
                          {l.amountVnd.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="p-2.5 text-right font-bold">{l.balanceAfter.toLocaleString('vi-VN')}đ</td>
                        <td className="p-2.5 text-slate-600">{l.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Wallet Holds — Theo dõi Tạm giữ, Chốt & Hoàn tự động (Free Trial ≠ Hoàn tiền) */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Lệnh Tạm giữ &amp; Hoàn tự động (Wallet Holds — {walletHolds.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Mọi tác vụ AI đều tạm giữ trước và chỉ chốt khi trả đề hợp lệ. Lượt miễn phí lỗi chỉ hoàn lượt (0đ), tiền ví lỗi tự động hoàn 100% (kể cả khi server restart sau 5 phút).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={recoveringHolds}
                  onClick={handleRecoverWalletHolds}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                >
                  {recoveringHolds ? 'Đang quét...' : 'Quét hoàn lệnh treo ngay'}
                </button>
              </div>
              {walletHolds.length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có lệnh tạm giữ nào được ghi nhận.</p>
              ) : (
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 text-left">
                        <th className="p-2">Thời gian</th>
                        <th className="p-2">Người dùng</th>
                        <th className="p-2">Loại nguồn</th>
                        <th className="p-2">Trạng thái</th>
                        <th className="p-2 text-right">Tạm giữ</th>
                        <th className="p-2 text-right">Đã chốt</th>
                        <th className="p-2 text-right">Đã tự hoàn</th>
                        <th className="p-2">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {walletHolds.map((h) => (
                        <tr key={h.id} className="hover:bg-slate-50">
                          <td className="p-2 text-slate-500 whitespace-nowrap">
                            {new Date(h.createdAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="p-2 font-semibold">{h.userEmail}</td>
                          <td className="p-2 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                h.holdKind === 'free_trial'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {h.holdKind === 'free_trial' ? 'Lượt miễn phí (0đ)' : 'Tiền ví'}
                            </span>
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                h.status === 'settled'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : h.status === 'held'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {h.status === 'settled'
                                ? 'Đã chốt'
                                : h.status === 'held'
                                  ? 'Đang xử lý'
                                  : h.status === 'expired_released'
                                    ? 'Quá hạn → Tự hoàn'
                                    : 'Lỗi → Đã tự hoàn'}
                            </span>
                          </td>
                          <td className="p-2 text-right font-semibold whitespace-nowrap">
                            {h.heldAmountVnd.toLocaleString('vi-VN')}đ
                          </td>
                          <td className="p-2 text-right font-bold text-slate-800 whitespace-nowrap">
                            {h.settledAmountVnd.toLocaleString('vi-VN')}đ
                          </td>
                          <td className="p-2 text-right font-black text-amber-700 whitespace-nowrap">
                            {h.refundedAmountVnd > 0 ? `+${h.refundedAmountVnd.toLocaleString('vi-VN')}đ` : '0đ'}
                          </td>
                          <td className="p-2 text-slate-600">{h.note || h.referenceType}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Admin Audit Logs */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-slate-900">Nhật ký Kiểm toán Admin (Audit Logs)</h3>
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">Chưa có thao tác điều chỉnh nào từ Admin.</p>
                ) : (
                  auditLogs.map((a) => (
                    <div key={a.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-black text-[#0F2429]">{a.action}</span> • Admin:{' '}
                        <strong>{a.adminEmail}</strong> • Lý do: <em>{a.reason}</em>
                      </div>
                      <span className="text-slate-400">{new Date(a.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: QUẢN TRỊ SỰ KIỆN & POPUP */}
        {activeTab === 'events' && (
          <AdminEventsManager
            onLedgerChanged={() => {
              loadLedgerAndAudit();
              loadOverview();
            }}
          />
        )}

        {/* TAB 7: AI TOKEN & COST ANALYTICS */}
        {activeTab === 'tokens' && (
          <AdminTokenAnalyticsTab
            onInspectUserTokens={(uid) => openUserDrawer(uid, 'tokens')}
          />
        )}

        {/* TAB 7: HIỆU ỨNG & TRẠNG THÁI AI */}
        {activeTab === 'animation' && <AdminAnimationSettingsPage />}

        {/* TAB 8: GIAO DIỆN & FONT CHỮ */}
        {activeTab === 'typography' && <AdminTypographySettings />}
      </main>

      {/* USER DETAIL DRAWER */}
      {drawerUser?.user && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-lg text-slate-900">{drawerUser.user.fullName}</h3>
                <p className="text-xs text-slate-500">{drawerUser.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerUser(null)}
                className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer 2-tab switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => setDrawerTab('wallet')}
                className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  drawerTab === 'wallet'
                    ? 'bg-[#0F2429] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                Ví &amp; Giao dịch
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('tokens')}
                className={`py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  drawerTab === 'tokens'
                    ? 'bg-indigo-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                Lịch sử AI Token
                {drawerTokenHistory?.summary?.totalCalls > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px]">
                    {drawerTokenHistory.summary.totalCalls}
                  </span>
                )}
              </button>
            </div>

            {drawerTab === 'wallet' ? (
              <>
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div className="text-xs font-bold text-emerald-900 flex items-center gap-2">
                    <Wallet className="w-4 h-4" />
                    Số dư ví hiện tại
                  </div>
                  <div className="text-xl font-black text-emerald-700">
                    {drawerUser.user.walletBalance.toLocaleString('vi-VN')}đ
                  </div>
                </div>

                {/* Form điều chỉnh số dư */}
                <form onSubmit={handleAdjustWallet} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-[#008080]" />
                    Điều chỉnh số dư ví (nhập số dương để cộng, số âm để trừ)
                  </div>
                  <input
                    type="number"
                    value={adjustDelta}
                    onChange={(e) => setAdjustDelta(e.target.value)}
                    placeholder="VD: 20000 hoặc -5000"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  />
                  <input
                    type="text"
                    required
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Bắt buộc nhập lý do (VD: Hoàn bù sự cố chuyển khoản)..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#0F2429] hover:bg-[#008080] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Xác nhận điều chỉnh &amp; Ghi Audit Log
                  </button>
                </form>

                {/* Lịch sử sổ cái của user */}
                <div className="space-y-2">
                  <div className="text-xs font-black uppercase text-slate-500">
                    Lịch sử biến động ví ({drawerUser.ledger?.length || 0})
                  </div>
                  {(drawerUser.ledger || []).map((l) => (
                    <div key={l.id} className="p-3 rounded-xl border border-slate-200 text-xs flex justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-800">{l.note}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(l.created_at).toLocaleString('vi-VN')} • Sau GD:{' '}
                          {Number(l.balance_after).toLocaleString('vi-VN')}đ
                        </div>
                      </div>
                      <div className={`font-black shrink-0 ${l.amount_vnd >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {l.amount_vnd >= 0 ? '+' : ''}
                        {Number(l.amount_vnd).toLocaleString('vi-VN')}đ
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {drawerTokenLoading && !drawerTokenHistory ? (
                  <div className="py-10 text-center text-xs text-slate-400">Đang tải lịch sử AI Token...</div>
                ) : (
                  <>
                    {/* User Token Summary */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200">
                        <div className="text-[11px] font-bold text-indigo-800">Tổng Token đã dùng</div>
                        <div className="text-xl font-black text-indigo-900 mt-0.5">
                          {Number(drawerTokenHistory?.summary?.totalTokens || 0).toLocaleString('vi-VN')}
                        </div>
                        <div className="text-[10px] text-indigo-700/80 mt-0.5">
                          In: {Number(drawerTokenHistory?.summary?.inputTokens || 0).toLocaleString('vi-VN')} • Out:{' '}
                          {Number(drawerTokenHistory?.summary?.outputTokens || 0).toLocaleString('vi-VN')}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200">
                        <div className="text-[11px] font-bold text-sky-900">Chi phí API dự phóng</div>
                        <div className="text-xl font-black text-[#0F2429] mt-0.5">
                          {Number(drawerTokenHistory?.summary?.projectedCostVnd || 0).toLocaleString('vi-VN')}đ
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {Number(drawerTokenHistory?.summary?.totalCalls || 0)} lượt gọi • ~$
                          {Number(drawerTokenHistory?.summary?.projectedCostUsd || 0).toFixed(4)}
                        </div>
                      </div>
                    </div>

                    {/* Export CSV for this user */}
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-black uppercase text-slate-500">
                        Lịch sử gọi AI ({drawerTokenHistory?.pagination?.total || 0} lượt)
                      </div>
                      <a
                        href={`/api/admin/token-analytics/export.csv?granularity=year&userId=${encodeURIComponent(drawerUser.user.id)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold"
                      >
                        <Download className="w-3 h-3" />
                        Xuất CSV User
                      </a>
                    </div>

                    {/* Call-by-call history */}
                    {(drawerTokenHistory?.items || []).length === 0 ? (
                      <div className="p-6 rounded-2xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                        Tài khoản này chưa phát sinh lượt gọi AI nào.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {drawerTokenHistory.items.map((item) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-2xl border border-slate-200 text-xs space-y-1 bg-slate-50/50"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-slate-900">{item.agentLabel}</span>
                              <span className="font-black text-indigo-700">
                                {item.totalTokens.toLocaleString('vi-VN')} tok
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                              <span>
                                <strong className="font-mono text-slate-700">{item.model}</strong> • In:{' '}
                                {item.inputTokens.toLocaleString('vi-VN')} / Out:{' '}
                                {item.outputTokens.toLocaleString('vi-VN')}
                                {item.latencyMs > 0 && ` • ${(item.latencyMs / 1000).toFixed(1)}s`}
                              </span>
                              <span className="font-bold text-emerald-700">
                                ~{item.projectedCostVnd.toLocaleString('vi-VN')}đ
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span>{new Date(item.createdAt).toLocaleString('vi-VN')}</span>
                              <span
                                className={`font-bold ${
                                  item.status === 'error' ? 'text-rose-600' : 'text-emerald-600'
                                }`}
                              >
                                {item.status === 'error' ? `Lỗi: ${item.errorMessage}` : 'Thành công'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Simple pagination */}
                    {(drawerTokenHistory?.pagination?.total || 0) >
                      (drawerTokenHistory?.pagination?.limit || 25) && (
                      <div className="flex items-center justify-between pt-2">
                        <button
                          type="button"
                          disabled={drawerTokenHistory.pagination.page <= 1}
                          onClick={() =>
                            loadUserTokenHistory(drawerUser.user.id, drawerTokenHistory.pagination.page - 1)
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          ← Trang trước
                        </button>
                        <span className="text-xs font-bold text-slate-500">
                          Trang {drawerTokenHistory.pagination.page} /{' '}
                          {Math.ceil(
                            drawerTokenHistory.pagination.total / drawerTokenHistory.pagination.limit
                          )}
                        </span>
                        <button
                          type="button"
                          disabled={
                            drawerTokenHistory.pagination.page * drawerTokenHistory.pagination.limit >=
                            drawerTokenHistory.pagination.total
                          }
                          onClick={() =>
                            loadUserTokenHistory(drawerUser.user.id, drawerTokenHistory.pagination.page + 1)
                          }
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Trang sau →
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
