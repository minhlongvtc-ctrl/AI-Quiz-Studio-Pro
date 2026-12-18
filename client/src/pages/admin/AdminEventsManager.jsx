import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Code2,
  Download,
  Edit3,
  Eye,
  Gift,
  LayoutTemplate,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { EventPopupSurface } from '../../components/EventPopupModal';
import { api } from '../../lib/api';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Chuyển ISO timestamp sang chuỗi YYYY-MM-DDTHH:mm theo đúng giờ Việt Nam (UTC+7)
 */
function isoToVnDatetimeLocal(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const vnDate = new Date(d.getTime() + VN_OFFSET_MS);
  return vnDate.toISOString().slice(0, 16);
}

/**
 * Chuyển giá trị từ ô datetime-local (hiểu là giờ Việt Nam UTC+7) sang ISO UTC chuẩn
 */
function vnDatetimeLocalToIso(localStr) {
  const clean = String(localStr || '').trim();
  if (!clean) return null;
  const withZone = clean.length === 16 ? `${clean}:00+07:00` : `${clean}+07:00`;
  const d = new Date(withZone);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function sanitizeDraftHtmlClient(rawHtml) {
  let html = String(rawHtml || '');
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<(script|iframe|object|embed|form|meta|base|link)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  html = html.replace(/<\/?(script|iframe|object|embed|form|meta|base|link)\b[^>]*\/?>/gi, '');
  html = html.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '');
  html = html.replace(/(javascript|vbscript):/gi, 'blocked:');
  return html;
}

function sanitizeDraftCssClient(rawCss) {
  return String(rawCss || '')
    .replace(/<\/?(?:style|script)[^>]*>/gi, '')
    .replace(/@import\b[^;{}]*(?:;|$)/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, 'none');
}

const SAMPLE_CUSTOM_HTML = `<div class="promo-shell">
  <div class="promo-badge">Ưu đãi Giáo viên mới</div>
  <h2 class="promo-title">Tặng ngay 50.000đ vào Ví & 3 lượt tạo đề AI</h2>
  <p class="promo-desc">
    Đăng ký bằng email thật và kích hoạt OTP trong 1 phút để trải nghiệm trọn bộ xuất Word OMML & phòng thi Live QR.
  </p>
  <div class="promo-actions">
    <button type="button" class="promo-btn-primary" data-event-action="register">
      Đăng ký nhận 50.000đ →
    </button>
    <button type="button" class="promo-btn-ghost" data-event-action="close">
      Để sau
    </button>
  </div>
</div>`;

const SAMPLE_CUSTOM_CSS = `.promo-shell {
  padding: 40px 36px;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: linear-gradient(125deg, #fffbf3 0%, #fef3c7 52%, #dcfce7 100%);
}
.promo-badge {
  display: inline-block;
  align-self: flex-start;
  padding: 5px 12px;
  border-radius: 999px;
  background: #0f2440;
  color: #fde68a;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 14px;
}
.promo-title {
  margin: 0 0 12px;
  font-size: 28px;
  line-height: 1.25;
  color: #0f2440;
}
.promo-desc {
  margin: 0 0 24px;
  max-width: 540px;
  font-size: 15px;
  line-height: 1.6;
  color: #334155;
}
.promo-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}
.promo-btn-primary {
  padding: 12px 22px;
  border-radius: 12px;
  border: 0;
  background: #0d9488;
  color: #ffffff;
  font-size: 14.5px;
  font-weight: 600;
}
.promo-btn-ghost {
  padding: 12px 18px;
  border-radius: 12px;
  border: 1px solid rgba(15, 36, 64, 0.2);
  background: rgba(255, 255, 255, 0.8);
  color: #0f2440;
  font-size: 14px;
  font-weight: 500;
}`;

const EMPTY_FORM = {
  id: '',
  name: '',
  slug: '',
  description: '',
  isEnabled: false,
  scheduleMode: 'manual',
  startAtLocal: '',
  endAtLocal: '',
  priority: 10,
  rewardVnd: 50000,
  ledgerNote: 'Tặng chương trình testing app',
  maxClaims: '50',
  maxClaimsPerIp: 3,
  applyToDirectSignup: true,
  showFrequency: 'once_per_day',
  popupMode: 'template',
  popupConfig: {
    badgeText: 'Chương trình Trải nghiệm',
    headline: 'Nhận ngay 50.000đ Ví & 3 lượt tạo đề AI miễn phí',
    description:
      'Đăng ký bằng email thật và kích hoạt trong 1 phút để hệ thống tự động cộng 50.000đ vào ví cùng 3 lượt tạo đề trải nghiệm.',
    ctaLabel: 'Đăng ký nhận 50.000đ',
    ctaColor: '#0D9488',
    trustItemsText: 'Cộng ví tự động, 3 cấp TH–THCS–THPT, Xuất Word chuẩn',
    illustrationPreset: 'wallet_gift_3d',
    imageUrl: ''
  },
  customHtml: '',
  customCss: ''
};

const STATUS_BADGES = {
  live: { label: 'Đang chạy (Live)', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  scheduled: { label: 'Đã lên lịch', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  ended: { label: 'Đã kết thúc / Đủ suất', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  disabled: { label: 'Đang tắt', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
};

const CLAIM_STATUS_META = {
  credited: { label: 'Đã cộng ví', cls: 'bg-emerald-100 text-emerald-800' },
  pending_verification: { label: 'Chờ xác thực email', cls: 'bg-amber-100 text-amber-800' },
  expired_quota: { label: 'Hết suất khi chờ', cls: 'bg-slate-200 text-slate-700' },
  rejected: { label: 'Từ chối', cls: 'bg-rose-100 text-rose-700' }
};

function mapEventToForm(ev) {
  const cfg = ev.popupConfig || {};
  return {
    id: ev.id,
    name: ev.name || '',
    slug: ev.slug || '',
    description: ev.description || '',
    isEnabled: Boolean(ev.isEnabled),
    scheduleMode: ev.scheduleMode || 'manual',
    startAtLocal: isoToVnDatetimeLocal(ev.startAt),
    endAtLocal: isoToVnDatetimeLocal(ev.endAt),
    priority: Number(ev.priority) ?? 10,
    rewardVnd: Number(ev.rewardVnd) ?? 50000,
    ledgerNote: ev.ledgerNote || 'Tặng chương trình testing app',
    maxClaims: ev.maxClaims === null || ev.maxClaims === undefined ? '' : String(ev.maxClaims),
    maxClaimsPerIp: Number(ev.maxClaimsPerIp) || 3,
    applyToDirectSignup: ev.applyToDirectSignup !== false,
    showFrequency: ev.showFrequency || 'once_per_day',
    popupMode: ev.popupMode === 'custom_code' ? 'custom_code' : 'template',
    popupConfig: {
      badgeText: cfg.badgeText ?? 'Chương trình Trải nghiệm',
      headline: cfg.headline ?? '',
      description: cfg.description ?? '',
      ctaLabel: cfg.ctaLabel ?? 'Đăng ký nhận ưu đãi',
      ctaColor: cfg.ctaColor || '#0D9488',
      trustItemsText: Array.isArray(cfg.trustItems)
        ? cfg.trustItems.join(', ')
        : 'Cộng ví tự động, 3 cấp TH–THCS–THPT, Xuất Word chuẩn',
      illustrationPreset: cfg.illustrationPreset || 'wallet_gift_3d',
      imageUrl: cfg.imageUrl || ''
    },
    customHtml: ev.customHtml || '',
    customCss: ev.customCss || ''
  };
}

export default function AdminEventsManager({ onLedgerChanged }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Trình soạn thảo Tạo / Sửa
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState('settings'); // 'settings' | 'design'
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewEvent, setPreviewEvent] = useState(null);

  // Bảng đối soát danh sách nhận thưởng
  const [selectedClaimsEvent, setSelectedClaimsEvent] = useState(null);
  const [claimsData, setClaimsData] = useState({ claims: [], pagination: { page: 1, limit: 30, total: 0 } });
  const [claimsStatus, setClaimsStatus] = useState('all');
  const [claimsQuery, setClaimsQuery] = useState('');
  const [claimsLoading, setClaimsLoading] = useState(false);

  const loadEvents = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/admin/events');
      if (res?.ok) {
        const list = res.events || [];
        setEvents(list);
        if (!selectedClaimsEvent && list.length > 0) {
          setSelectedClaimsEvent(list[0]);
        }
      }
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách sự kiện.');
    } finally {
      setLoading(false);
    }
  };

  const loadClaims = async (eventId, { status = claimsStatus, q = claimsQuery, page = 1 } = {}) => {
    if (!eventId) return;
    setClaimsLoading(true);
    try {
      const params = new URLSearchParams({
        status,
        q,
        page: String(page),
        limit: '30'
      });
      const res = await api.get(`/api/admin/events/${encodeURIComponent(eventId)}/claims?${params.toString()}`);
      if (res?.ok) {
        setClaimsData({
          claims: res.claims || [],
          pagination: res.pagination || { page: 1, limit: 30, total: 0 }
        });
      }
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách người nhận thưởng.');
    } finally {
      setClaimsLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (selectedClaimsEvent?.id) {
      loadClaims(selectedClaimsEvent.id, { status: claimsStatus, q: claimsQuery, page: 1 });
    }
  }, [selectedClaimsEvent?.id, claimsStatus]);

  const kpis = useMemo(() => {
    return events.reduce(
      (acc, ev) => {
        if (ev.effectiveStatus === 'live') acc.liveCount += 1;
        acc.claimedTotal += Number(ev.claimedCount) || 0;
        acc.pendingTotal += Number(ev.pendingCount) || 0;
        acc.rewardVndTotal += Number(ev.totalRewardVnd) || 0;
        return acc;
      },
      { liveCount: 0, claimedTotal: 0, pendingTotal: 0, rewardVndTotal: 0 }
    );
  }, [events]);

  const draftPreviewObject = useMemo(() => {
    const trustItems = String(form.popupConfig.trustItemsText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    return {
      id: form.id || 'preview_draft',
      slug: form.slug || 'preview-draft',
      name: form.name || 'Xem trước Sự kiện',
      rewardVnd: Number(form.rewardVnd) || 0,
      popupMode: form.popupMode,
      popupConfig: {
        ...form.popupConfig,
        trustItems
      },
      sanitizedCustomHtml: sanitizeDraftHtmlClient(form.customHtml),
      sanitizedCustomCss: sanitizeDraftCssClient(form.customCss),
      version: 1
    };
  }, [form]);

  const openCreateEditor = () => {
    setForm(EMPTY_FORM);
    setEditorTab('settings');
    setEditorOpen(true);
    setError('');
    setNotice('');
  };

  const openEditEditor = (ev) => {
    setForm(mapEventToForm(ev));
    setEditorTab('settings');
    setEditorOpen(true);
    setError('');
    setNotice('');
  };

  const handleToggleEvent = async (ev) => {
    setError('');
    setNotice('');
    try {
      const res = await api.patch(`/api/admin/events/${ev.id}/toggle`, {
        isEnabled: !ev.isEnabled
      });
      if (res?.ok) {
        setNotice(
          `${res.event.isEnabled ? 'Đã bật' : 'Đã tắt'} sự kiện "${res.event.name}" (đã đồng bộ SSE tức thì).`
        );
        await loadEvents();
      }
    } catch (err) {
      setError(err.message || 'Không thể bật/tắt sự kiện.');
    }
  };

  const handleDeleteEvent = async (ev) => {
    const msg =
      ev.claimedCount > 0
        ? `Sự kiện "${ev.name}" đã có người nhận thưởng nên sẽ chuyển sang trạng thái Tắt (Lưu trữ) để giữ lịch sử sổ cái. Tiếp tục?`
        : `Xác nhận xóa vĩnh viễn sự kiện "${ev.name}"?`;
    if (!window.confirm(msg)) return;

    setError('');
    setNotice('');
    try {
      const res = await api.del(`/api/admin/events/${ev.id}`);
      if (res?.ok) {
        setNotice(res.message || 'Đã xử lý sự kiện.');
        if (selectedClaimsEvent?.id === ev.id && res.deleted) {
          setSelectedClaimsEvent(null);
        }
        await loadEvents();
      }
    } catch (err) {
      setError(err.message || 'Không thể xóa sự kiện.');
    }
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const trustItems = String(form.popupConfig.trustItemsText || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim().toLowerCase(),
        description: form.description.trim(),
        isEnabled: Boolean(form.isEnabled),
        scheduleMode: form.scheduleMode,
        startAt: form.scheduleMode === 'scheduled' ? vnDatetimeLocalToIso(form.startAtLocal) : null,
        endAt: form.scheduleMode === 'scheduled' ? vnDatetimeLocalToIso(form.endAtLocal) : null,
        priority: Number(form.priority) || 10,
        rewardVnd: Math.max(0, Math.round(Number(form.rewardVnd) || 0)),
        ledgerNote: form.ledgerNote.trim() || 'Tặng chương trình testing app',
        maxClaims: form.maxClaims === '' ? null : Number(form.maxClaims),
        maxClaimsPerIp: Math.max(1, Number(form.maxClaimsPerIp) || 3),
        applyToDirectSignup: Boolean(form.applyToDirectSignup),
        showFrequency: form.showFrequency,
        popupMode: form.popupMode,
        popupConfig: {
          badgeText: form.popupConfig.badgeText,
          headline: form.popupConfig.headline,
          description: form.popupConfig.description,
          ctaLabel: form.popupConfig.ctaLabel,
          ctaColor: form.popupConfig.ctaColor,
          trustItems,
          illustrationPreset: form.popupConfig.illustrationPreset,
          imageUrl: form.popupConfig.imageUrl
        },
        customHtml: form.customHtml,
        customCss: form.customCss
      };

      const res = form.id
        ? await api.put(`/api/admin/events/${form.id}`, payload)
        : await api.post('/api/admin/events', payload);

      if (res?.ok) {
        setNotice(
          form.id
            ? `Đã lưu & phát đồng bộ SSE sự kiện "${res.event.name}".`
            : `Đã tạo sự kiện mới "${res.event.name}" thành công.`
        );
        setEditorOpen(false);
        await loadEvents();
        onLedgerChanged?.();
      }
    } catch (err) {
      setError(err.message || 'Không thể lưu cấu hình sự kiện.');
    } finally {
      setSaving(false);
    }
  };

  const csvExportHref = useMemo(() => {
    if (!selectedClaimsEvent?.id) return '#';
    const params = new URLSearchParams({
      status: claimsStatus,
      q: claimsQuery,
      format: 'csv'
    });
    return `/api/admin/events/${encodeURIComponent(selectedClaimsEvent.id)}/claims?${params.toString()}`;
  }, [selectedClaimsEvent?.id, claimsStatus, claimsQuery]);

  return (
    <div className="space-y-5">
      {/* KPI Tổng quan Sự kiện */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Sự kiện đang chạy (Live)</div>
          <div className="tabular-num mt-1 font-heading text-2xl font-semibold text-emerald-700">
            {kpis.liveCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Tổng cấu hình: <span className="tabular-num">{events.length}</span> sự kiện
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Tài khoản đã nhận thưởng</div>
          <div className="tabular-num mt-1 font-heading text-2xl font-semibold text-[#0F2440]">
            {kpis.claimedTotal.toLocaleString('vi-VN')}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Đã xác thực email thật 100%</div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Đang chờ kích hoạt email</div>
          <div className="tabular-num mt-1 font-heading text-2xl font-semibold text-amber-600">
            {kpis.pendingTotal.toLocaleString('vi-VN')}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Chưa cộng tiền khi chưa xác thực</div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Tổng tiền ví đã tặng</div>
          <div className="tabular-num mt-1 font-heading text-2xl font-semibold text-[#0D9488]">
            {kpis.rewardVndTotal.toLocaleString('vi-VN')}đ
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Ghi sổ cái wallet_ledger tự động</div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Danh sách Sự kiện & Nút Tạo mới */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold text-slate-900">
              Danh sách Sự kiện &amp; Popup Khuyến mãi
            </h2>
            <p className="text-xs text-slate-500">
              Khi nhiều sự kiện cùng đang chạy, sự kiện có độ ưu tiên (Priority) lớn hơn sẽ được hiển thị trên Popup &amp; Trang chủ.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadEvents}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={openCreateEditor}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0F766E]"
            >
              <Plus className="h-4 w-4" />
              Tạo sự kiện mới
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-slate-600">
                <th className="p-2.5 font-medium">Sự kiện / Slug</th>
                <th className="p-2.5 font-medium">Trạng thái thực tế</th>
                <th className="p-2.5 font-medium">Lịch chạy (UTC+7)</th>
                <th className="p-2.5 text-right font-medium">Thưởng ví</th>
                <th className="p-2.5 text-center font-medium">Đã nhận / Suất</th>
                <th className="p-2.5 text-center font-medium">Popup</th>
                <th className="p-2.5 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => {
                const st = STATUS_BADGES[ev.effectiveStatus] || STATUS_BADGES.disabled;
                return (
                  <tr key={ev.id} className="hover:bg-slate-50/80">
                    <td className="p-2.5">
                      <div className="font-semibold text-slate-900">{ev.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Slug: <code className="rounded bg-slate-100 px-1 py-0.5">{ev.slug}</code> • Ưu tiên:{' '}
                        <span className="tabular-num font-medium">{ev.priority}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Sổ cái: &ldquo;{ev.ledgerNote}&rdquo;
                      </div>
                    </td>

                    <td className="p-2.5 whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>

                    <td className="p-2.5 text-[11px] text-slate-600">
                      {ev.scheduleMode === 'manual' ? (
                        <span>Thủ công (Bật/Tắt tay)</span>
                      ) : (
                        <div className="tabular-num space-y-0.5">
                          <div>Từ: {ev.startAt ? new Date(ev.startAt).toLocaleString('vi-VN') : 'Ngay lập tức'}</div>
                          <div>Đến: {ev.endAt ? new Date(ev.endAt).toLocaleString('vi-VN') : 'Không giới hạn'}</div>
                        </div>
                      )}
                    </td>

                    <td className="tabular-num p-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap">
                      +{ev.rewardVnd.toLocaleString('vi-VN')}đ
                    </td>

                    <td className="tabular-num p-2.5 text-center whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{ev.claimedCount}</span>
                      <span className="text-slate-400">
                        {' '}
                        / {ev.maxClaims === null ? '∞' : ev.maxClaims}
                      </span>
                      {ev.pendingCount > 0 && (
                        <div className="text-[10.5px] text-amber-600">+{ev.pendingCount} chờ email</div>
                      )}
                    </td>

                    <td className="p-2.5 text-center whitespace-nowrap">
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700">
                        {ev.popupMode === 'custom_code' ? 'Custom HTML' : 'Mẫu 2 cột'}
                      </span>
                    </td>

                    <td className="p-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleEvent(ev)}
                          title={ev.isEnabled ? 'Tắt sự kiện ngay' : 'Bật sự kiện ngay'}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                            ev.isEnabled
                              ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {ev.isEnabled ? 'Tắt' : 'Bật'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setPreviewEvent({
                              ...ev,
                              sanitizedCustomHtml: sanitizeDraftHtmlClient(ev.customHtml),
                              sanitizedCustomCss: sanitizeDraftCssClient(ev.customCss)
                            })
                          }
                          title="Xem trước Popup"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Xem thử
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditEditor(ev)}
                          title="Chỉnh sửa sự kiện"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Sửa
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedClaimsEvent(ev)}
                          title="Xem danh sách nhận thưởng"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-medium text-[#0F766E] hover:bg-teal-100"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Đối soát
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev)}
                          title="Xóa hoặc lưu trữ"
                          className="inline-flex cursor-pointer items-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!loading && events.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    Chưa có sự kiện nào. Nhấn &ldquo;Tạo sự kiện mới&rdquo; để bắt đầu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Trình Tạo / Sửa Sự kiện + Live Preview */}
      {editorOpen && (
        <form
          onSubmit={handleSaveEvent}
          className="rounded-3xl border border-teal-200 bg-white p-6 shadow-md space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-heading text-base font-semibold text-slate-900">
                {form.id ? `Chỉnh sửa sự kiện: ${form.name}` : 'Tạo sự kiện khuyến mãi mới'}
              </h3>
              <p className="text-xs text-slate-500">
                Mọi thay đổi sau khi lưu sẽ phát qua SSE ngay lập tức tới các trình duyệt đang mở.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setEditorTab('settings')}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    editorTab === 'settings' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  1. Thông số &amp; Lịch chạy
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('design')}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    editorTab === 'design' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  2. Thiết kế Popup &amp; Xem trước
                </button>
              </div>

              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {editorTab === 'settings' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-1 md:col-span-6">
                <label className="form-label block">Tên sự kiện *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="VD: Chương trình Trải nghiệm & Testing App"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1 md:col-span-4">
                <label className="form-label block">Mã định danh (Slug) *</label>
                <input
                  type="text"
                  required
                  value={form.slug}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-')
                    }))
                  }
                  placeholder="VD: testing-app-welcome-50k"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="form-label block">Độ ưu tiên</label>
                <input
                  type="number"
                  value={form.priority}
                  onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                  className="tabular-num w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1 md:col-span-4">
                <label className="form-label block">Thưởng ví khi kích hoạt (VNĐ) *</label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  required
                  value={form.rewardVnd}
                  onChange={(e) => setForm((p) => ({ ...p, rewardVnd: e.target.value }))}
                  className="tabular-num w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium"
                />
              </div>

              <div className="space-y-1 md:col-span-8">
                <label className="form-label block">Nội dung ghi sổ cái ví (wallet_ledger) *</label>
                <input
                  type="text"
                  required
                  value={form.ledgerNote}
                  onChange={(e) => setForm((p) => ({ ...p, ledgerNote: e.target.value }))}
                  placeholder="Tặng chương trình testing app"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1 md:col-span-4">
                <label className="form-label block">Tổng số suất tối đa (trống = ∞)</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxClaims}
                  onChange={(e) => setForm((p) => ({ ...p, maxClaims: e.target.value }))}
                  placeholder="Để trống nếu không giới hạn"
                  className="tabular-num w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1 md:col-span-4">
                <label className="form-label block">Giới hạn tài khoản / 1 IP</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={form.maxClaimsPerIp}
                  onChange={(e) => setForm((p) => ({ ...p, maxClaimsPerIp: e.target.value }))}
                  className="tabular-num w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1 md:col-span-4">
                <label className="form-label block">Tần suất hiện Popup</label>
                <select
                  value={form.showFrequency}
                  onChange={(e) => setForm((p) => ({ ...p, showFrequency: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                >
                  <option value="once_per_day">Mỗi ngày 1 lần sau khi đóng</option>
                  <option value="once_per_session">Mỗi phiên trình duyệt 1 lần</option>
                  <option value="until_registered">Luôn hiện tới khi đăng ký</option>
                </select>
              </div>

              {/* Chế độ bật tắt & Lịch chạy */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 md:col-span-12">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={form.isEnabled}
                      onChange={(e) => setForm((p) => ({ ...p, isEnabled: e.target.checked }))}
                      className="h-4 w-4 accent-[#0D9488]"
                    />
                    <span>Kích hoạt sự kiện này (is_enabled)</span>
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.applyToDirectSignup}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, applyToDirectSignup: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#0D9488]"
                    />
                    <span>Áp dụng cả khi khách bấm Đăng ký trực tiếp (không qua Popup)</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="form-label flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
                      Chế độ vận hành
                    </label>
                    <select
                      value={form.scheduleMode}
                      onChange={(e) => setForm((p) => ({ ...p, scheduleMode: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="manual">Thủ công (Bật / Tắt trực tiếp)</option>
                      <option value="scheduled">Tự động theo lịch (Giờ VN UTC+7)</option>
                    </select>
                  </div>

                  {form.scheduleMode === 'scheduled' && (
                    <>
                      <div className="space-y-1">
                        <label className="form-label block">Bắt đầu lúc (UTC+7)</label>
                        <input
                          type="datetime-local"
                          value={form.startAtLocal}
                          onChange={(e) => setForm((p) => ({ ...p, startAtLocal: e.target.value }))}
                          className="tabular-num w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="form-label block">Kết thúc lúc (UTC+7)</label>
                        <input
                          type="datetime-local"
                          value={form.endAtLocal}
                          onChange={(e) => setForm((p) => ({ ...p, endAtLocal: e.target.value }))}
                          className="tabular-num w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Chọn chế độ Template 2 cột vs Custom Code Sandbox */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, popupMode: 'template' }))}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                      form.popupMode === 'template'
                        ? 'bg-[#0F2440] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    Mẫu 2 cột chuẩn (Visual Builder)
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, popupMode: 'custom_code' }))}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                      form.popupMode === 'custom_code'
                        ? 'bg-[#0F2440] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    Chèn mã HTML/CSS tùy biến (Sandboxed)
                  </button>
                </div>

                {form.popupMode === 'custom_code' && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        customHtml: p.customHtml || SAMPLE_CUSTOM_HTML,
                        customCss: p.customCss || SAMPLE_CUSTOM_CSS
                      }))
                    }
                    className="cursor-pointer rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-[#0F766E] hover:bg-teal-100"
                  >
                    Chèn mẫu HTML/CSS khởi tạo
                  </button>
                )}
              </div>

              {form.popupMode === 'template' ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                  <div className="space-y-1 md:col-span-4">
                    <label className="form-label block">Nhãn Badge góc trên</label>
                    <input
                      type="text"
                      value={form.popupConfig.badgeText}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, badgeText: e.target.value }
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-8">
                    <label className="form-label block">Tiêu đề chính (2–3 dòng)</label>
                    <input
                      type="text"
                      value={form.popupConfig.headline}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, headline: e.target.value }
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-12">
                    <label className="form-label block">Mô tả ngắn (2 dòng)</label>
                    <textarea
                      rows={2}
                      value={form.popupConfig.description}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, description: e.target.value }
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-5">
                    <label className="form-label block">Chữ trên nút CTA</label>
                    <input
                      type="text"
                      value={form.popupConfig.ctaLabel}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, ctaLabel: e.target.value }
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-3">
                    <label className="form-label block">Màu nút CTA</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form.popupConfig.ctaColor}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            popupConfig: { ...p.popupConfig, ctaColor: e.target.value }
                          }))
                        }
                        className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                      />
                      <select
                        value={form.popupConfig.ctaColor}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            popupConfig: { ...p.popupConfig, ctaColor: e.target.value }
                          }))
                        }
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="#0D9488">Xanh ngọc (#0D9488)</option>
                        <option value="#7C3AED">Tím Indigo (#7C3AED)</option>
                        <option value="#2563EB">Xanh dương (#2563EB)</option>
                        <option value="#0F2440">Xanh Navy (#0F2440)</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1 md:col-span-4">
                    <label className="form-label block">Minh họa cột phải</label>
                    <select
                      value={form.popupConfig.illustrationPreset}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, illustrationPreset: e.target.value }
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="wallet_gift_3d">Thẻ Ví +50.000đ &amp; Đề A4</option>
                      <option value="exam_studio_pack">Bộ Studio 3 Cấp học</option>
                      <option value="live_qr_trophy">Phòng thi Live QR</option>
                    </select>
                  </div>

                  <div className="space-y-1 md:col-span-6">
                    <label className="form-label block">3 mục tin cậy chân cột trái (ngăn cách dấu phẩy)</label>
                    <input
                      type="text"
                      value={form.popupConfig.trustItemsText}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, trustItemsText: e.target.value }
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-1 md:col-span-6">
                    <label className="form-label block">URL ảnh minh họa riêng (tùy chọn: https:// hoặc /api/media/...)</label>
                    <input
                      type="text"
                      value={form.popupConfig.imageUrl}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          popupConfig: { ...p.popupConfig, imageUrl: e.target.value }
                        }))
                      }
                      placeholder="Để trống để dùng minh họa Vector dựng sẵn"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950">
                    <strong>Hướng dẫn gắn nút nhận thưởng trong HTML tùy biến:</strong> Chỉ cần thêm thuộc tính{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-semibold">data-event-action=&quot;register&quot;</code>{' '}
                    vào nút Đăng ký và{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-semibold">data-event-action=&quot;close&quot;</code>{' '}
                    vào nút Đóng. Hệ thống tự động làm sạch mọi thẻ <code>&lt;script&gt;</code> / thuộc tính <code>on*</code> và cô lập hiển thị trong Sandboxed Iframe chống XSS 100%.
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1">
                      <label className="form-label block">Mã HTML tùy biến</label>
                      <textarea
                        rows={10}
                        value={form.customHtml}
                        onChange={(e) => setForm((p) => ({ ...p, customHtml: e.target.value }))}
                        placeholder='<div class="box"><button data-event-action="register">Đăng ký nhận thưởng</button></div>'
                        className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="form-label block">Mã CSS tùy biến</label>
                      <textarea
                        rows={10}
                        value={form.customCss}
                        onChange={(e) => setForm((p) => ({ ...p, customCss: e.target.value }))}
                        placeholder=".box { padding: 32px; background: #fffbf3; }"
                        className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Khung Live Preview ngay trong trình soạn thảo */}
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Xem trước trực tiếp (Live Preview)
                </div>
                <div className="flex justify-center rounded-3xl border border-dashed border-slate-300 bg-slate-900/10 p-4 sm:p-6">
                  <EventPopupSurface
                    event={draftPreviewObject}
                    onRegister={() =>
                      window.alert(
                        'Thử nghiệm nút CTA OK: Khi ở trang khách, nút này sẽ đóng Popup và mở ngay Form Đăng ký gắn mã sự kiện!'
                      )
                    }
                    onClose={() => window.alert('Thử nghiệm nút Đóng Popup OK!')}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setPreviewEvent(draftPreviewObject)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-4 w-4" />
              Mở Popup toàn màn hình
            </button>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0D9488] px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#0F766E] disabled:opacity-60"
            >
              <Gift className="h-4 w-4" />
              {saving ? 'Đang lưu...' : 'Lưu & Phát đồng bộ SSE'}
            </button>
          </div>
        </form>
      )}

      {/* Bảng Đối soát Danh sách Người dùng Nhận thưởng (event_claims) */}
      {selectedClaimsEvent && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-heading text-base font-semibold text-slate-900">
                  Danh sách Đăng ký &amp; Nhận thưởng:
                </h3>
                <select
                  value={selectedClaimsEvent.id}
                  onChange={(e) => {
                    const found = events.find((x) => x.id === e.target.value);
                    if (found) setSelectedClaimsEvent(found);
                  }}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0F2440]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.claimedCount} đã cộng)
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Theo dõi chi tiết trạng thái xác thực email, IP đăng ký và mã bút toán sổ cái ví.
              </p>
            </div>

            <a
              href={csvExportHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất .CSV đối soát
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'credited', label: 'Đã cộng ví' },
                { id: 'pending_verification', label: 'Chờ xác thực email' },
                { id: 'expired_quota', label: 'Hết suất' },
                { id: 'rejected', label: 'Từ chối' }
              ].map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setClaimsStatus(flt.id)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium ${
                    claimsStatus === flt.id
                      ? 'bg-[#0F2440] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadClaims(selectedClaimsEvent.id, { status: claimsStatus, q: claimsQuery, page: 1 });
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={claimsQuery}
                  onChange={(e) => setClaimsQuery(e.target.value)}
                  placeholder="Tìm theo email, họ tên, IP..."
                  className="rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
              >
                Lọc
              </button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-left text-slate-600">
                  <th className="p-2.5 font-medium">Thời gian ĐK</th>
                  <th className="p-2.5 font-medium">Người dùng / Email</th>
                  <th className="p-2.5 font-medium">Xác thực Email</th>
                  <th className="p-2.5 font-medium">Trạng thái thưởng</th>
                  <th className="p-2.5 text-right font-medium">Số tiền cộng</th>
                  <th className="p-2.5 font-medium">IP Đăng ký</th>
                  <th className="p-2.5 font-medium">Ghi chú / Mã sổ cái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claimsData.claims.map((c) => {
                  const st = CLAIM_STATUS_META[c.status] || {
                    label: c.status,
                    cls: 'bg-slate-100 text-slate-700'
                  };
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="tabular-num p-2.5 text-slate-500 whitespace-nowrap">
                        {new Date(c.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="p-2.5">
                        <div className="font-semibold text-slate-900">{c.userName || '—'}</div>
                        <div className="text-[11px] text-slate-500">{c.userEmail || c.emailNormalized}</div>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        {c.emailVerified ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            Đã kích hoạt
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                            Chưa kích hoạt
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="tabular-num p-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {c.status === 'credited' && c.rewardVnd > 0
                          ? `+${c.rewardVnd.toLocaleString('vi-VN')}đ`
                          : '0đ'}
                      </td>
                      <td className="tabular-num p-2.5 text-slate-600 whitespace-nowrap">
                        {c.signupIp || '—'}
                      </td>
                      <td className="p-2.5 text-slate-500">
                        {c.rejectReason ? (
                          <span className="text-rose-600">{c.rejectReason}</span>
                        ) : c.ledgerId ? (
                          <span>
                            Sổ cái: <code className="rounded bg-slate-100 px-1">{c.ledgerId}</code>
                          </span>
                        ) : (
                          'Đang chờ người dùng kích hoạt email'
                        )}
                      </td>
                    </tr>
                  );
                })}

                {!claimsLoading && claimsData.claims.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                      Chưa có lượt đăng ký nào khớp bộ lọc của sự kiện này.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Xem trước Popup Toàn màn hình trong Admin */}
      {previewEvent && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewEvent(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <EventPopupSurface
            event={previewEvent}
            onRegister={() => setPreviewEvent(null)}
            onClose={() => setPreviewEvent(null)}
          />
        </div>
      )}
    </div>
  );
}
