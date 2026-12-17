import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Download,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCircle,
  Wallet
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import WalletTopupModal from '../components/WalletTopupModal';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatFileSize } from '../lib/uploadLimits';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function formatCountdown(ms) {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((v) => String(v).padStart(2, '0')).join(':');
}

function getCountdownVisualState(remainingMs) {
  if (remainingMs > 12 * HOUR_MS) {
    return {
      label: 'An toàn',
      barClass: 'bg-gradient-to-r from-emerald-500 to-teal-500',
      trackClass: 'bg-emerald-100/80',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      textClass: 'text-emerald-700'
    };
  }
  if (remainingMs > 4 * HOUR_MS) {
    return {
      label: 'Sắp hết hạn',
      barClass: 'bg-gradient-to-r from-amber-500 to-orange-500',
      trackClass: 'bg-amber-100/80',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      textClass: 'text-amber-700'
    };
  }
  return {
    label: 'Sắp tự động xóa',
    barClass: 'bg-gradient-to-r from-rose-500 to-red-600 animate-pulse',
    trackClass: 'bg-rose-100/80',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    textClass: 'text-rose-700'
  };
}

export default function AccountPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'profile' ? 'profile' : 'library';

  const [files, setFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [downloadingId, setDownloadingId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [error, setError] = useState('');

  const [billingInfo, setBillingInfo] = useState({
    walletBalance: user?.walletBalance ?? 0,
    freeTrials: { used: 0, limit: 3, remaining: 3 }
  });
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  const switchTab = (nextTab) => {
    setSearchParams(nextTab === 'profile' ? { tab: 'profile' } : { tab: 'library' }, { replace: true });
  };

  const loadSavedFiles = useCallback(async () => {
    setLoadingFiles(true);
    setError('');
    try {
      const data = await api.get('/api/image-exams/saved-files');
      if (data?.serverNow) {
        const parsedServerNow = Date.parse(data.serverNow);
        if (!Number.isNaN(parsedServerNow)) {
          setClockOffsetMs(parsedServerNow - Date.now());
        }
      }
      setFiles(Array.isArray(data?.files) ? data.files : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách file trong Thư viện của tôi.');
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  const loadBilling = useCallback(async () => {
    try {
      const data = await api.get('/api/billing/me');
      if (data?.ok) {
        setBillingInfo({
          walletBalance: Number(data.walletBalance) || 0,
          freeTrials: data.freeTrials || { used: 0, limit: 3, remaining: 0 }
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadSavedFiles();
    loadBilling();
    const onWalletUpdated = () => loadBilling();
    window.addEventListener('wallet:updated', onWalletUpdated);
    return () => window.removeEventListener('wallet:updated', onWalletUpdated);
  }, [loadSavedFiles, loadBilling]);

  // Cập nhật đồng hồ đếm ngược thời gian thực mỗi 1 giây
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const syncedNowMs = nowMs + clockOffsetMs;

  const activeFiles = files
    .map((file) => {
      const expiresMs = Date.parse(file.expiresAt) || 0;
      const totalMs = Number(file.totalLifetimeMs) || DAY_MS;
      const remainingMs = Math.max(0, expiresMs - syncedNowMs);
      const percent = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
      return {
        ...file,
        remainingMs,
        percent
      };
    })
    .filter((f) => f.remainingMs > 0);

  const handleDownloadFile = async (file) => {
    setDownloadingId(file.id);
    setError('');
    try {
      const res = await fetch(`/api/image-exams/saved-files/${encodeURIComponent(file.id)}/download`, {
        method: 'GET',
        credentials: 'include'
      });
      if (!res.ok) {
        const ct = res.headers.get('content-type') || '';
        const errData = ct.includes('application/json') ? await res.json().catch(() => null) : null;
        if (res.status === 404) {
          setFiles((prev) => prev.filter((item) => item.id !== file.id));
        }
        throw new Error(errData?.error || 'File đã hết hạn lưu trữ 24 giờ hoặc không còn tồn tại.');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.fileName || 'De_Thi_So_Hoa.docx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Không thể tải file .docx lúc này.');
    } finally {
      setDownloadingId('');
    }
  };

  const handleDeleteFile = async (file) => {
    if (!window.confirm(`Xóa file "${file.title}" khỏi Thư viện của tôi ngay bây giờ?`)) {
      return;
    }
    setDeletingId(file.id);
    setError('');
    try {
      await api.del(`/api/image-exams/saved-files/${encodeURIComponent(file.id)}`);
      setFiles((prev) => prev.filter((item) => item.id !== file.id));
    } catch (err) {
      setError(err.message || 'Không thể xóa file này.');
    } finally {
      setDeletingId('');
    }
  };

  return (
    <AppShell className="flex flex-col">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-[var(--space-page-x)] py-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
              <UserCircle className="w-8 h-8 text-[#008080]" />
              Tài khoản
            </h1>
            <p className="text-sm text-slate-500">
              Quản lý file <code>.docx</code> đã lưu tạm (24 giờ) trong <strong>Thư viện của tôi</strong> và theo dõi số dư ví AI Quiz Studio Pro.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-[#FDE047]" />
            Ví: {Number(billingInfo.walletBalance || 0).toLocaleString('vi-VN')}đ · Nạp tiền
          </button>
        </div>

        {/* Account Tabs */}
        <div className="grid grid-cols-2 gap-2.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => switchTab('library')}
            className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'library'
                ? 'bg-gradient-to-r from-[#0F2429] to-[#008080] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            Thư viện của tôi
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === 'library' ? 'bg-white/20 text-[#FDE047]' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {activeFiles.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('profile')}
            className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[#0F2429] text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wallet className="w-4 h-4" />
            Thông tin &amp; Ví
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* TAB 1: THƯ VIỆN CỦA TÔI (24H TEMP DOCX STORAGE) */}
        {activeTab === 'library' && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-950">
              <div className="flex items-start gap-2.5 max-w-2xl">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">
                    Lưu trữ tạm tối đa 24 giờ kể từ lúc bấm &ldquo;Lưu vào App&rdquo;
                  </div>
                  <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                    Mỗi file Word <code>.docx</code> giữ nguyên bố cục sẽ tự động xóa vĩnh viễn khi đồng hồ đếm ngược về <code>00:00:00</code>. Thanh tiến trình tự đổi màu theo thời gian còn lại: <span className="font-bold text-emerald-700">Xanh (&gt;12 giờ)</span> → <span className="font-bold text-amber-700">Cam (4–12 giờ)</span> → <span className="font-bold text-rose-700">Đỏ (&lt;4 giờ)</span>.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={loadSavedFiles}
                disabled={loadingFiles}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-extrabold hover:bg-amber-100/60 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            </div>

            {loadingFiles ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-[#008080] mx-auto" />
                <div className="text-sm font-bold text-slate-600">Đang tải Thư viện của tôi...</div>
              </div>
            ) : activeFiles.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#F0F9F8] text-[#008080] flex items-center justify-center mx-auto">
                  <FolderOpen className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-black text-slate-900">
                    Chưa có file .docx nào đang lưu trong 24 giờ qua
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                    Khi bạn số hóa đề thi từ ảnh chụp và bấm <strong>&ldquo;Lưu vào App&rdquo;</strong>, file Word <code>.docx</code> sẽ xuất hiện tại đây để bạn tải về bất cứ lúc nào trong 24 giờ.
                  </p>
                </div>
                <Link
                  to="/import?tab=image_exam"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs sm:text-sm font-extrabold shadow-sm"
                >
                  <ImageIcon className="w-4 h-4 text-[#EF8823]" />
                  Đi tới Số hóa đề thi từ ảnh
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {activeFiles.map((file) => {
                  const visual = getCountdownVisualState(file.remainingMs);
                  const isDownloading = downloadingId === file.id;
                  const isDeleting = deletingId === file.id;

                  return (
                    <article
                      key={file.id}
                      className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs hover:shadow-sm transition space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0F2429] to-[#008080] text-white flex items-center justify-center shrink-0 shadow-xs">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-base font-black text-slate-900 break-words">
                              {file.title}
                            </h3>
                            <div className="text-xs font-mono text-slate-500 truncate">
                              {file.fileName}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-bold">
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {file.questionCount} câu hỏi
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {file.pageCount} trang ảnh
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {formatFileSize(file.fileSize)}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full ${
                                  file.includeAnswers
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {file.includeAnswers ? 'Kèm đáp án & lời giải' : 'Chỉ đề thi'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isDownloading || isDeleting}
                            onClick={() => handleDownloadFile(file)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-60"
                          >
                            {isDownloading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                            Tải .docx
                          </button>

                          <button
                            type="button"
                            disabled={isDeleting || isDownloading}
                            onClick={() => handleDeleteFile(file)}
                            title="Xóa file này ngay"
                            className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {isDeleting ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                            Xóa
                          </button>
                        </div>
                      </div>

                      {/* Real-time Countdown Progress Bar */}
                      <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${visual.badgeClass}`}
                            >
                              <Clock className="w-3 h-3" />
                              {visual.label}
                            </span>
                            <span className={`font-black font-mono text-sm ${visual.textClass}`}>
                              Còn {formatCountdown(file.remainingMs)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Lưu lúc {new Date(file.createdAt).toLocaleString('vi-VN')} · Tự xóa lúc{' '}
                            <strong className="text-slate-700">
                              {new Date(file.expiresAt).toLocaleString('vi-VN')}
                            </strong>
                          </div>
                        </div>

                        <div
                          className={`w-full h-2.5 rounded-full overflow-hidden ${visual.trackClass}`}
                          role="progressbar"
                          aria-valuenow={Math.round(file.percent)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Thời gian còn lại của ${file.title}`}
                        >
                          <div
                            className={`h-full rounded-full transition-[width] duration-700 ease-linear ${visual.barClass}`}
                            style={{ width: `${file.percent.toFixed(2)}%` }}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: THÔNG TIN TÀI KHOẢN & VÍ */}
        {activeTab === 'profile' && (
          <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#E6F4F3] text-[#008080] flex items-center justify-center">
                  <UserCircle className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-black text-slate-900 truncate">{user?.fullName}</h2>
                  <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-500 font-semibold">Vai trò tài khoản</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 font-extrabold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {user?.role === 'admin' ? 'Quản trị viên' : 'Giáo viên / Thành viên'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-500 font-semibold">File .docx đang lưu tạm (24h)</span>
                  <span className="font-black text-slate-900">{activeFiles.length} file</span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-slate-500 font-semibold">Lượt dùng thử miễn phí còn lại</span>
                  <span className="font-black text-emerald-700">
                    {billingInfo.freeTrials?.remaining ?? 0} / {billingInfo.freeTrials?.limit ?? 3} lượt
                  </span>
                </div>
              </div>
            </div>

            <div className="md:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0F2429] to-[#008080] text-white flex items-center justify-center">
                    <Wallet className="w-5 h-5 text-[#FDE047]" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-500">Số dư ví hiện tại</div>
                    <div className="text-xl font-black text-emerald-700">
                      {Number(billingInfo.walletBalance || 0).toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWalletModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold cursor-pointer"
                >
                  Nạp VietQR / Lịch sử
                </button>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs text-slate-700">
                <div className="font-black text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#EF8823]" />
                  Biểu phí chuẩn áp dụng trên hệ thống
                </div>
                <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>
                    <strong>Soạn đề mới (Tiểu học / THCS / THPT):</strong> 5.000đ / đề (áp dụng 3 lượt miễn phí đầu tiên cho đơn 1 đề).
                  </li>
                  <li>
                    <strong>Số hóa đề thi từ ảnh &amp; OCR ảnh sang Markdown:</strong> <strong>5.000đ</strong> cho gói 1–5 trang (áp dụng lượt miễn phí nếu còn), từ trang thứ 6 trở đi <strong>+1.000đ / trang</strong> (tối đa 100 trang).
                  </li>
                  <li>
                    <strong>Đối chiếu file đáp án &amp; lưu file 24h:</strong> Miễn phí (0đ).
                  </li>
                  <li>
                    <strong>Cam kết an toàn ví:</strong> Tự động hoàn 100% tiền (hoặc khôi phục lượt miễn phí) nếu AI gặp sự cố xử lý.
                  </li>
                </ul>
              </div>
            </div>
          </section>
        )}
      </main>

      <WalletTopupModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        onPaidSuccess={() => {
          window.dispatchEvent(new Event('wallet:updated'));
          loadBilling();
          setWalletModalOpen(false);
        }}
      />
    </AppShell>
  );
}
