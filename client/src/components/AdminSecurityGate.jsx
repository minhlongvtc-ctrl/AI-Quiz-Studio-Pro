import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Smartphone,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Lock
} from 'lucide-react';
import { api } from '../lib/api';

export default function AdminSecurityGate({ status, onUnlocked }) {
  const [setupData, setSetupData] = useState(null);
  const [loadingSetup, setLoadingSetup] = useState(false);
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const isSetupMode = !status?.totpEnabled;

  useEffect(() => {
    if (isSetupMode && !setupData && !recoveryCodes) {
      setLoadingSetup(true);
      setError('');
      api
        .post('/api/admin/security/2fa/setup', {})
        .then((res) => {
          if (res?.ok) setSetupData(res);
        })
        .catch((err) => setError(err.message || 'Không thể tạo mã QR 2FA.'))
        .finally(() => setLoadingSetup(false));
    }
  }, [isSetupMode]);

  const handleCopy = async (text, setter) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadRecoveryCodes = () => {
    if (!recoveryCodes) return;
    const content = [
      'AI QUIZ STUDIO - MÃ KHÔI PHỤC 2FA QUẢN TRỊ VIÊN (DÙNG 1 LẦN)',
      `Tài khoản: ${status?.email || ''}`,
      `Ngày tạo: ${new Date().toLocaleString('vi-VN')}`,
      '--------------------------------------------------',
      ...recoveryCodes.map((c, idx) => `${idx + 1}. ${c}`),
      '--------------------------------------------------',
      'Hãy cất giữ tệp này ở nơi an toàn (offline / trình quản lý mật khẩu).'
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AIQuiz_Admin_2FA_Recovery_Codes.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleEnable = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/api/admin/security/2fa/enable', { code });
      if (res?.ok) {
        setRecoveryCodes(res.recoveryCodes || []);
      }
    } catch (err) {
      setError(err.message || 'Mã 6 số không đúng.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/api/admin/security/2fa/verify', {
        code,
        useRecoveryCode: useRecovery
      });
      if (res?.ok) {
        onUnlocked(res.mfaExpiresAt);
      }
    } catch (err) {
      setError(err.message || 'Xác thực 2FA thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  // Màn hình hiển thị 8 mã khôi phục sau khi vừa kích hoạt 2FA thành công
  if (recoveryCodes) {
    return (
      <div className="max-w-xl mx-auto my-8 bg-white rounded-3xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">Đã kích hoạt bảo mật 2FA thành công!</h2>
            <p className="text-xs text-slate-500">
              Lưu lại 8 mã khôi phục bên dưới (mỗi mã chỉ dùng 1 lần nếu mất điện thoại). Hệ thống chỉ hiển thị duy nhất lần này.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 p-4 rounded-2xl bg-slate-900 text-amber-300 font-mono text-sm font-bold tracking-wider">
          {recoveryCodes.map((c, idx) => (
            <div key={idx} className="px-3 py-1.5 rounded-lg bg-slate-800/80 text-center">
              {c}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleCopy(recoveryCodes.join('\n'), setCopiedRecovery)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
          >
            {copiedRecovery ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copiedRecovery ? 'Đã chép 8 mã' : 'Sao chép tất cả'}
          </button>
          <button
            type="button"
            onClick={handleDownloadRecoveryCodes}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Tải file .txt
          </button>
        </div>

        <button
          type="button"
          onClick={() => onUnlocked()}
          className="w-full py-3 rounded-2xl bg-[#0F2429] hover:bg-[#008080] text-white font-black text-sm shadow-sm transition cursor-pointer"
        >
          Tôi đã lưu mã khôi phục — Vào Trang Quản Trị
        </button>
      </div>
    );
  }

  // Màn hình Thiết lập 2FA lần đầu
  if (isSetupMode) {
    return (
      <div className="max-w-xl mx-auto my-8 bg-white rounded-3xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#0F2429] text-[#FDE047] flex items-center justify-center shrink-0">
            <Smartphone className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[11px] font-black uppercase tracking-wider text-amber-600">
              Bảo mật bắt buộc cho Quản trị viên
            </div>
            <h2 className="text-lg font-black text-slate-900">Thiết lập Xác thực 2 lớp (2FA TOTP)</h2>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-900 leading-relaxed">
          Mở ứng dụng <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong> hoặc <strong>Authy</strong> trên điện thoại, quét mã QR bên dưới rồi nhập mã 6 số để khóa bảo vệ trang Quản trị ví &amp; doanh thu.
        </div>

        {loadingSetup ? (
          <div className="py-12 text-center text-sm font-bold text-slate-500">Đang khởi tạo khóa mã hóa AES-256...</div>
        ) : setupData ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50">
              <img
                src={setupData.qrDataUrl}
                alt="QR 2FA Admin"
                className="w-52 h-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
              />
              <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Hoặc nhập khóa thủ công</div>
                  <div className="font-mono text-xs font-black text-slate-800 truncate">{setupData.manualSecret}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(setupData.manualSecret, setCopiedKey)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey ? 'Đã chép' : 'Chép'}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <form onSubmit={handleEnable} className="space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  Nhập mã 6 số hiển thị trên ứng dụng Authenticator:
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center font-mono text-2xl font-black tracking-[0.4em] text-slate-900 focus:outline-none focus:border-[#008080]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="w-full py-3 rounded-2xl bg-[#0F2429] hover:bg-[#008080] text-white font-black text-sm shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Đang kích hoạt 2FA...' : 'Xác nhận & Kích hoạt 2FA'}
              </button>
            </form>
          </div>
        ) : (
          error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
              {error}
            </div>
          )
        )}
      </div>
    );
  }

  // Màn hình Xác thực 2FA để mở khóa phiên Admin 30 phút
  return (
    <div className="max-w-md mx-auto my-12 bg-white rounded-3xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0F2429] text-[#FDE047] flex items-center justify-center shadow-sm">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-black text-slate-900">Xác Thực 2 Lớp Quản Trị</h2>
        <p className="text-xs text-slate-500">
          Tài khoản <strong>{status?.email}</strong> • Phiên Admin có hiệu lực 30 phút và tự khóa khi hết giờ.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label className="block text-xs font-black text-slate-700 mb-1.5">
            {useRecovery ? 'Nhập mã khôi phục dự phòng (XXXX-XXXX):' : 'Nhập mã 6 số từ Google Authenticator / Authy:'}
          </label>
          <input
            type="text"
            inputMode={useRecovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            autoFocus
            required
            value={code}
            onChange={(e) =>
              setCode(
                useRecovery
                  ? e.target.value.toUpperCase().slice(0, 12)
                  : e.target.value.replace(/\D/g, '').slice(0, 6)
              )
            }
            placeholder={useRecovery ? 'ABCD-1234' : '000000'}
            className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-center font-mono text-2xl font-black tracking-[0.35em] text-slate-900 focus:outline-none focus:border-[#008080]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || (!useRecovery && code.length !== 6) || (useRecovery && code.length < 8)}
          className="w-full py-3 rounded-2xl bg-[#0F2429] hover:bg-[#008080] text-white font-black text-sm shadow-sm transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          <KeyRound className="w-4 h-4" />
          {submitting ? 'Đang xác thực...' : 'Mở khóa Trang Quản Trị'}
        </button>
      </form>

      <div className="text-center pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            setUseRecovery((v) => !v);
            setCode('');
            setError('');
          }}
          className="text-xs font-bold text-[#008080] hover:underline cursor-pointer"
        >
          {useRecovery ? '← Quay lại nhập mã 6 số trên ứng dụng' : 'Mất điện thoại? Dùng mã khôi phục dự phòng'}
        </button>
      </div>
    </div>
  );
}
