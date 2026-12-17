import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Hash,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Type
} from 'lucide-react';
import {
  DEFAULT_TYPOGRAPHY,
  FONT_OPTIONS,
  TYPOGRAPHY_PRESETS,
  resolveFontStack,
  useTypographyConfig
} from '../../context/TypographyConfigContext';
import { api } from '../../lib/api';

const HEADING_WEIGHT_OPTIONS = [
  { value: 500, label: '500 — Medium', hint: 'Nhẹ nhàng, tối giản' },
  { value: 600, label: '600 — SemiBold', hint: 'Khuyên dùng (chuẩn SaaS)' },
  { value: 700, label: '700 — Bold', hint: 'Nổi bật hơn trên màn chiếu' }
];

function detectMatchingPreset(cfg) {
  const found = TYPOGRAPHY_PRESETS.find(
    (p) => p.bodyFont === cfg.bodyFont && p.headingFont === cfg.headingFont
  );
  return found ? found.id : 'custom';
}

export default function AdminTypographySettings() {
  const { typography, applyLocalTypography } = useTypographyConfig();
  const [draftConfig, setDraftConfig] = useState(() => ({
    ...DEFAULT_TYPOGRAPHY,
    ...typography
  }));
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [backendOutdated, setBackendOutdated] = useState(false);

  // Kiểm tra endpoint backend & đồng bộ bản mới nhất khi mở tab
  useEffect(() => {
    let active = true;
    api
      .get('/api/settings/typography')
      .then((data) => {
        if (!active || !data) return;
        setBackendOutdated(false);
        setDraftConfig({ ...DEFAULT_TYPOGRAPHY, ...data });
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 404) {
          setBackendOutdated(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Đồng bộ nếu server phát phiên bản mới qua SSE
  useEffect(() => {
    setDraftConfig({ ...DEFAULT_TYPOGRAPHY, ...typography });
  }, [typography.version]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 4500);
  };

  const applyPreset = (preset) => {
    setDraftConfig((prev) => ({
      ...prev,
      activePreset: preset.id,
      bodyFont: preset.bodyFont,
      headingFont: preset.headingFont,
      baseFontSize: preset.baseFontSize,
      headingWeight: preset.headingWeight,
      useTabularNums: preset.useTabularNums
    }));
  };

  const updateFontField = (field, value) => {
    setDraftConfig((prev) => {
      const next = { ...prev, [field]: value };
      next.activePreset = detectMatchingPreset(next);
      return next;
    });
  };

  const updateField = (field, value) => {
    setDraftConfig((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setToast('');
    try {
      const res = await api.put('/api/admin/settings/typography', draftConfig);
      if (res?.ok && res?.config) {
        setBackendOutdated(false);
        applyLocalTypography(res.config);
        setDraftConfig({ ...DEFAULT_TYPOGRAPHY, ...res.config });
        showToast(
          `Đã lưu & áp dụng cấu hình font chữ toàn hệ thống (v${res.config.version}). Mọi tab đang mở đã tự đồng bộ!`
        );
      } else {
        setError(res?.error || 'Không thể lưu cấu hình font chữ.');
      }
    } catch (err) {
      if (err?.status === 404) {
        setBackendOutdated(true);
      }
      setError(err?.message || 'Lỗi máy chủ khi lưu cấu hình font chữ.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setError('');
    setToast('');
    try {
      const res = await api.post('/api/admin/settings/typography/reset', {});
      if (res?.ok && res?.config) {
        setBackendOutdated(false);
        applyLocalTypography(res.config);
        setDraftConfig({ ...DEFAULT_TYPOGRAPHY, ...res.config });
        showToast(
          `Đã khôi phục mặc định (IBM Plex Sans — v${res.config.version}) và phát đồng bộ toàn hệ thống.`
        );
      } else {
        setError(res?.error || 'Không thể khôi phục font mặc định.');
      }
    } catch (err) {
      if (err?.status === 404) {
        setBackendOutdated(true);
      }
      setError(err?.message || 'Lỗi máy chủ khi khôi phục font mặc định.');
    } finally {
      setResetting(false);
    }
  };

  const previewBodyFont = resolveFontStack(draftConfig.bodyFont);
  const previewHeadingFont = resolveFontStack(draftConfig.headingFont);
  const previewBaseSize = `${Number(draftConfig.baseFontSize) || 14.5}px`;
  const previewHeadingWeight = Number(draftConfig.headingWeight) || 600;
  const previewTabularStyle = {
    fontVariantNumeric: draftConfig.useTabularNums ? 'tabular-nums' : 'normal'
  };

  const hasUnsavedChanges =
    draftConfig.bodyFont !== typography.bodyFont ||
    draftConfig.headingFont !== typography.headingFont ||
    Number(draftConfig.baseFontSize) !== Number(typography.baseFontSize) ||
    Number(draftConfig.headingWeight) !== Number(typography.headingWeight) ||
    Boolean(draftConfig.useTabularNums) !== Boolean(typography.useTabularNums) ||
    draftConfig.activePreset !== typography.activePreset;

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[11px] font-medium text-[#008080]">
            <Type className="w-3.5 h-3.5" strokeWidth={1.75} />
            Self-Hosted Fonts • Đồng bộ Real-Time SSE (v{typography.version || 1})
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900">
            Quản trị Giao diện &amp; Font chữ toàn hệ thống
          </h2>
          <p className="text-xs sm:text-sm font-normal text-slate-600">
            Chuyển đổi trực tiếp giữa <strong>IBM Plex Sans</strong> (mặc định) và{' '}
            <strong>Be Vietnam Pro</strong> (font phụ) được đóng gói sẵn trong ứng dụng (0% phụ thuộc Google Fonts CDN).
            Áp dụng tức thì (&lt;100ms) lên mọi tab và giữ nguyên tuyệt đối font đề thi Times New Roman &amp; công thức KaTeX.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className={`w-4 h-4 ${resetting ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            Khôi phục mặc định (IBM Plex Sans)
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || resetting}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs sm:text-sm font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" strokeWidth={1.75} />
            {saving ? 'Đang lưu...' : 'Lưu & Áp dụng toàn App'}
          </button>
        </div>
      </div>

      {backendOutdated && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">
              Máy chủ Backend đang chạy phiên bản cũ (chưa nạp API Typography)
            </div>
            <p className="font-normal text-amber-900">
              Vui lòng khởi động lại tiến trình Node.js Backend (nhấn{' '}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-semibold">Ctrl+C</code> rồi chạy lại{' '}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-semibold">npm start</code> hoặc{' '}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-semibold">npm run dev:server</code>) để bật API{' '}
              <code>/api/admin/settings/typography</code>.
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm font-medium text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Grid: Controls (Left 7 cols) + Live Preview (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Quick Presets */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-[#008080]" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Chọn nhanh Bộ Font (Quick Presets — 1 click)
                </h3>
              </div>
              {hasUnsavedChanges && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                  Chưa lưu thay đổi
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {TYPOGRAPHY_PRESETS.map((preset) => {
                const isSelected = draftConfig.activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`text-left p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'border-[#008080] bg-teal-50/50 ring-2 ring-[#008080]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-sm font-semibold text-slate-900"
                        style={{ fontFamily: resolveFontStack(preset.headingFont) }}
                      >
                        {preset.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                          isSelected
                            ? 'bg-[#008080] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {preset.tag}
                      </span>
                    </div>
                    <p
                      className="text-xs font-normal text-slate-600 leading-relaxed"
                      style={{ fontFamily: resolveFontStack(preset.bodyFont) }}
                    >
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Independent Typography Controls */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#008080]" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-slate-900">
                2. Tùy chỉnh độc lập Font chính, Tiêu đề &amp; Tỉ lệ chữ
              </h3>
            </div>

            {/* Body & Heading Font Dropdowns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[13.5px] font-medium text-slate-700">
                  Font nội dung &amp; Biểu mẫu (bodyFont)
                </label>
                <select
                  value={draftConfig.bodyFont}
                  onChange={(e) => updateFontField('bodyFont', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                >
                  {FONT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.badge}
                    </option>
                  ))}
                </select>
                <p className="text-[11.5px] text-slate-500">
                  Áp dụng cho văn bản giao diện, nhãn form, bảng dữ liệu và nút bấm.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13.5px] font-medium text-slate-700">
                  Font tiêu đề trang &amp; mục (headingFont)
                </label>
                <select
                  value={draftConfig.headingFont}
                  onChange={(e) => updateFontField('headingFont', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]"
                >
                  {FONT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.badge}
                    </option>
                  ))}
                </select>
                <p className="text-[11.5px] text-slate-500">
                  Áp dụng cho tiêu đề H1, H2, H3 và tiêu đề từng thẻ chức năng.
                </p>
              </div>
            </div>

            {/* Base Font Size Slider */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[13.5px] font-medium text-slate-700">
                  Cỡ chữ cơ sở toàn App (baseFontSize)
                </label>
                <span className="tabular-num px-2.5 py-0.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-800">
                  {Number(draftConfig.baseFontSize).toFixed(1)}px
                </span>
              </div>
              <input
                type="range"
                min={13.5}
                max={16}
                step={0.5}
                value={draftConfig.baseFontSize}
                onChange={(e) => updateField('baseFontSize', Number(e.target.value))}
                className="w-full accent-[#008080] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 tabular-num">
                <span>13.5px (Gọn)</span>
                <span>14.5px (Chuẩn mặc định)</span>
                <span>16.0px (Lớn, dễ đọc)</span>
              </div>
            </div>

            {/* Heading Weight Selector */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block text-[13.5px] font-medium text-slate-700">
                Độ đậm tiêu đề (headingWeight)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {HEADING_WEIGHT_OPTIONS.map((opt) => {
                  const selected = Number(draftConfig.headingWeight) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('headingWeight', opt.value)}
                      className={`text-left px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
                        selected
                          ? 'border-[#008080] bg-teal-50/60 ring-2 ring-[#008080]/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div
                        className="text-xs text-slate-900"
                        style={{ fontWeight: opt.value }}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tabular Nums Toggle */}
            <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
              <div className="space-y-0.5">
                <div className="text-[13.5px] font-medium text-slate-800 flex items-center gap-1.5">
                  <Hash className="w-4 h-4 text-[#008080]" strokeWidth={1.75} />
                  Bật số thẳng hàng (Tabular Numerals)
                </div>
                <p className="text-xs text-slate-500">
                  Giữ các con số (số dư ví, mã đề 101 → 104, bảng điểm) đều cột mà không cần dùng font monospace.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(draftConfig.useTabularNums)}
                onClick={() => updateField('useTabularNums', !draftConfig.useTabularNums)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  draftConfig.useTabularNums ? 'bg-[#008080]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                    draftConfig.useTabularNums ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Realistic Live Preview */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#008080]" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-slate-900">
                  Xem trước trực tiếp (Live Preview)
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Áp dụng bản nháp
              </span>
            </div>

            {/* UI Sample Container using draftConfig inline */}
            <div
              className="rounded-2xl border border-slate-200 bg-[#F8FBFB] p-4 space-y-4"
              style={{
                fontFamily: previewBodyFont,
                fontSize: previewBaseSize,
                lineHeight: 1.6,
                color: '#334155'
              }}
            >
              {/* Mock Header + Balance */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                <span
                  className="text-sm text-slate-900"
                  style={{ fontFamily: previewHeadingFont, fontWeight: previewHeadingWeight }}
                >
                  AI Quiz <span className="text-[#008080]">Studio Pro</span>
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#064E4E]"
                  style={previewTabularStyle}
                >
                  5.025.500đ
                </span>
              </div>

              {/* Vietnamese Diacritic Title */}
              <div className="space-y-1">
                <div
                  className="text-slate-900 tracking-[-0.02em] leading-[1.3]"
                  style={{
                    fontFamily: previewHeadingFont,
                    fontWeight: previewHeadingWeight,
                    fontSize: '1.22em'
                  }}
                >
                  Nhập &amp; Xáo Bộ Đề Có Sẵn — Lớp 12
                </div>
                <p className="text-slate-600 text-[0.88em] font-normal">
                  Kiểm tra dấu thanh tiếng Việt (ễ, ự, ử, ỗ, ặ, ỉ) trên hệ thống chữ tự host, sắc nét ở mọi độ phân giải.
                </p>
              </div>

              {/* Mock Form Fields */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="text-[12.5px] font-medium text-slate-700">
                    Số lượng mã đề
                  </div>
                  <div
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#008080]"
                    style={previewTabularStyle}
                  >
                    4 mã đề
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[12.5px] font-medium text-slate-700">
                    Dải mã đề xuất
                  </div>
                  <div
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
                    style={previewTabularStyle}
                  >
                    101 → 104
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[12.5px] font-medium text-slate-700">
                  Bảng đáp án đề gốc
                </div>
                <div
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
                  style={previewTabularStyle}
                >
                  1A, 2C, 3B, 4D, 5A, 6B, 7D, 8C, 9B, 10A
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-[#008080]" strokeWidth={1.75} />
                  Giữ đúng mẫu đề gốc
                </span>
                <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-[#008080] text-white text-xs font-semibold">
                  Xáo 4 mã đề &amp; Tải .zip
                </span>
              </div>
            </div>

            {/* Exam Paper Immunity Demonstration */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <FileText className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
                  Vùng bảo vệ đề thi (.exam-paper)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10.5px] font-medium text-emerald-700">
                  Miễn nhiễm đổi font UI
                </span>
              </div>
              <div className="exam-paper rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[13.5px] leading-relaxed text-black">
                <p className="font-bold">SỞ GIÁO DỤC VÀ ĐÀO TẠO — ĐỀ THI THỬ TỐT NGHIỆP THPT</p>
                <p className="mt-1">
                  <strong>Câu 1.</strong> Cho hàm số y = f(x) liên tục trên ℝ. Vùng đề thi và công thức toán KaTeX luôn cố định chuẩn <em>Times New Roman</em> dù Admin đổi font giao diện.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
