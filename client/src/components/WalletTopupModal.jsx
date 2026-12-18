import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Wallet,
  QrCode,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertCircle,
  History
} from 'lucide-react';
import { api } from '../lib/api';

const QUICK_AMOUNTS = [
  { label: '20.000đ', value: 20000, sub: '4 bộ đề' },
  { label: '50.000đ', value: 50000, sub: '10 bộ đề' },
  { label: '100.000đ', value: 100000, sub: '20 bộ đề' }
];

const LEDGER_LABELS = {
  sepay_topup: { label: 'Nạp ví SePay', cls: 'bg-emerald-100 text-emerald-800' },
  event_bonus: { label: 'Thưởng sự kiện', cls: 'bg-teal-100 text-[#0F766E]' },
  exam_charge: { label: 'Tạo bộ đề', cls: 'bg-sky-100 text-sky-800' },
  ai_refund: { label: 'Hoàn tiền tự động', cls: 'bg-amber-100 text-amber-800' },
  admin_credit: { label: 'Admin cộng bù', cls: 'bg-indigo-100 text-indigo-800' },
  admin_debit: { label: 'Admin điều chỉnh', cls: 'bg-rose-100 text-rose-800' }
};

export default function WalletTopupModal({
  open,
  onClose,
  suggestedAmount = 0,
  shortfallInfo = null,
  onPaidSuccess
}) {
  const [tab, setTab] = useState('topup'); // 'topup' | 'history'
  const [walletBalance, setWalletBalance] = useState(0);
  const [ledger, setLedger] = useState([]);
  const [selectedAmount, setSelectedAmount] = useState(20000);
  const [order, setOrder] = useState(null);
  const [creating, setCreating] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [error, setError] = useState('');
  const [slowNotice, setSlowNotice] = useState(false);

  const loadBillingMe = async () => {
    try {
      const res = await api.get('/api/billing/me');
      if (res?.ok) {
        setWalletBalance(Number(res.walletBalance) || 0);
        setLedger(res.recentLedger || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) {
      setOrder(null);
      setError('');
      setSlowNotice(false);
      return;
    }
    loadBillingMe();
    const initialAmt = Math.max(5000, Math.round(Number(suggestedAmount || shortfallInfo?.shortfall || 20000)));
    setSelectedAmount(initialAmt);
    setTab('topup');
  }, [open, suggestedAmount, shortfallInfo?.shortfall]);

  // Polling trạng thái đơn QR mỗi 3 giây khi đang chờ SePay Webhook
  useEffect(() => {
    if (!open || !order || !['pending'].includes(order.status)) return undefined;

    let elapsed = 0;
    const timer = setInterval(async () => {
      elapsed += 3;
      if (elapsed >= 60) setSlowNotice(true);
      try {
        const res = await api.get(`/api/billing/orders/${order.id}`);
        if (res?.ok && res.order) {
          setOrder(res.order);
          setWalletBalance(Number(res.walletBalance) || 0);
          if (['paid', 'overpaid', 'manual_approved'].includes(res.order.status)) {
            clearInterval(timer);
            loadBillingMe();
            onPaidSuccess?.(Number(res.walletBalance) || 0, res.order);
          } else if (res.order.status === 'underpaid') {
            loadBillingMe();
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [open, order?.id, order?.status]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCreateOrder = async (amountOverride) => {
    const amt = Math.max(5000, Math.round(Number(amountOverride || selectedAmount) || 0));
    setCreating(true);
    setError('');
    setSlowNotice(false);
    try {
      const res = await api.post('/api/billing/orders', {
        amountVnd: amt,
        purpose: shortfallInfo ? 'exam_pack' : 'topup',
        metadata: shortfallInfo
          ? shortfallInfo.pageCount
            ? { pageCount: shortfallInfo.pageCount }
            : { examCount: shortfallInfo.examCount }
          : {}
      });
      setOrder(res.order);
      setWalletBalance(Number(res.walletBalance) || 0);
    } catch (err) {
      setError(err.message || 'Không thể tạo mã VietQR.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = (field, text) => {
    navigator.clipboard?.writeText(String(text || ''));
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const isPaid = order && ['paid', 'overpaid', 'manual_approved'].includes(order.status);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0F2429] to-[#008080] text-white flex items-center justify-center shadow-xs">
              <Wallet className="w-5 h-5 text-[#FDE047]" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base leading-tight">Ví tài khoản &amp; Thanh toán VietQR</h3>
              <p className="text-xs text-slate-500">
                Số dư hiện tại:{' '}
                <strong className="text-emerald-700">{walletBalance.toLocaleString('vi-VN')}đ</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ví"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-6 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('topup')}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              tab === 'topup' ? 'bg-[#0F2429] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Nạp Ví / Quét QR
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('history');
              loadBillingMe();
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              tab === 'history' ? 'bg-[#0F2429] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Lịch sử ví ({ledger.length})
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {tab === 'topup' && !order && (
            <div className="space-y-4">
              {shortfallInfo && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                  <div className="font-extrabold">
                    {shortfallInfo.label
                      ? `${shortfallInfo.label} cần ${Number(shortfallInfo.requiredAmount || 0).toLocaleString('vi-VN')}đ`
                      : shortfallInfo.pageCount
                        ? `Xử lý ${shortfallInfo.pageCount} trang ảnh cần ${Number(shortfallInfo.requiredAmount || 0).toLocaleString('vi-VN')}đ`
                        : `Tạo bộ ${shortfallInfo.examCount} đề cần ${Number(shortfallInfo.requiredAmount || 0).toLocaleString('vi-VN')}đ`}
                  </div>
                  <div>
                    Số dư hiện tại: <strong>{walletBalance.toLocaleString('vi-VN')}đ</strong> — cần nạp thêm tối thiểu{' '}
                    <strong className="text-amber-800">{Number(shortfallInfo.shortfall || 0).toLocaleString('vi-VN')}đ</strong>.
                    (Nếu AI lỗi sẽ tự hoàn 100% về ví!)
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Chọn mức nạp nhanh (5.000đ / bộ đề hoặc 1–5 trang ảnh)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_AMOUNTS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setSelectedAmount(item.value)}
                      className={`p-3 rounded-2xl border-2 text-center transition cursor-pointer ${
                        selectedAmount === item.value
                          ? 'border-[#008080] bg-sky-50 text-[#0F2429]'
                          : 'border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <div className="font-black text-sm">{item.label}</div>
                      <div className="text-[11px] text-slate-500">{item.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Hoặc nhập số tiền tùy chọn (tối thiểu 5.000đ)
                </label>
                <input
                  type="number"
                  min={5000}
                  step={5000}
                  value={selectedAmount}
                  onChange={(e) => setSelectedAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-black text-slate-900 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <button
                type="button"
                disabled={creating || selectedAmount < 5000}
                onClick={() => handleCreateOrder(selectedAmount)}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <QrCode className="w-4 h-4 text-[#FDE047]" />
                {creating
                  ? 'Đang tạo mã VietQR...'
                  : `Tạo mã VietQR thanh toán ${Number(selectedAmount || 0).toLocaleString('vi-VN')}đ`}
              </button>

              <p className="text-[11px] text-slate-500 text-center">
                Quét QR bằng mọi app Ngân hàng / MoMo / ZaloPay • Tự động cộng ví sau 5–10 giây qua SePay (0đ phí chuyển khoản).
              </p>
            </div>
          )}

          {tab === 'topup' && order && (
            <div className="space-y-4 text-center">
              {isPaid ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <div className="text-lg font-black text-emerald-900">Thanh toán thành công!</div>
                  <p className="text-xs text-emerald-800">
                    Đã cộng <strong>{order.receivedAmount.toLocaleString('vi-VN')}đ</strong> vào ví. Số dư mới:{' '}
                    <strong>{walletBalance.toLocaleString('vi-VN')}đ</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-2 px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Tiếp tục sử dụng
                  </button>
                </div>
              ) : (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold">
                    <Clock className="w-3.5 h-3.5 animate-pulse" />
                    {order.status === 'underpaid'
                      ? `Đã nhận ${order.receivedAmount.toLocaleString('vi-VN')}đ (thiếu ${(order.expectedAmount - order.receivedAmount).toLocaleString('vi-VN')}đ)`
                      : 'Đang chờ quét mã chuyển khoản (tự kiểm tra mỗi 3 giây)...'}
                  </div>

                  <div className="p-3 bg-white rounded-2xl border-2 border-slate-200 inline-block shadow-xs">
                    <img
                      src={order.qrUrl}
                      alt="Mã VietQR thanh toán"
                      className="w-56 h-56 object-contain mx-auto"
                    />
                  </div>

                  <div className="text-left bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Ngân hàng:</span>
                      <span className="font-black text-slate-900">
                        {order.bankInfo?.bankId} — {order.bankInfo?.accountName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Số tài khoản:</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('acc', order.bankInfo?.accountNo)}
                        className="inline-flex items-center gap-1 font-black text-slate-900 hover:text-[#008080] cursor-pointer"
                      >
                        {order.bankInfo?.accountNo}
                        {copiedField === 'acc' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Số tiền:</span>
                      <span className="font-black text-rose-600 text-sm">
                        {order.expectedAmount.toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
                      <span className="text-slate-500">Nội dung CK (bắt buộc):</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('code', order.orderCode)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-black cursor-pointer"
                      >
                        {order.orderCode}
                        {copiedField === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {slowNotice && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                      Ngân hàng có thể cập nhật chậm 1–2 phút. Bạn có thể đóng cửa sổ này — số dư sẽ tự cộng vào ví ngay khi tiền về.
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setOrder(null)}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Đổi số tiền
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.get(`/api/billing/orders/${order.id}`).catch(() => null);
                        if (res?.ok && res.order) {
                          setOrder(res.order);
                          setWalletBalance(Number(res.walletBalance) || 0);
                          if (['paid', 'overpaid', 'manual_approved'].includes(res.order.status)) {
                            onPaidSuccess?.(Number(res.walletBalance) || 0, res.order);
                          }
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-extrabold hover:bg-sky-100 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Kiểm tra ngay
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {ledger.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">Chưa có giao dịch ví nào.</p>
              ) : (
                ledger.map((it) => {
                  const meta = LEDGER_LABELS[it.type] || { label: it.type, cls: 'bg-slate-100 text-slate-700' };
                  const isPlus = Number(it.amount_vnd) >= 0;
                  return (
                    <div
                      key={it.id}
                      className="p-3 rounded-2xl border border-slate-200 bg-slate-50/60 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <div className="font-semibold text-slate-800">{it.note}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(it.created_at).toLocaleString('vi-VN')} • Số dư sau:{' '}
                          {Number(it.balance_after).toLocaleString('vi-VN')}đ
                        </div>
                      </div>
                      <div className={`font-black shrink-0 ${isPlus ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {isPlus ? '+' : ''}
                        {Number(it.amount_vnd).toLocaleString('vi-VN')}đ
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
