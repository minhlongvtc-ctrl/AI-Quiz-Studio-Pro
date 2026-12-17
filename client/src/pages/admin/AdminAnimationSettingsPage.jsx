import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Gauge,
  Moon,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Type,
  AlertCircle
} from 'lucide-react';
import AiStatusPill, { PRESET_PALETTES } from '../../components/AiStatusPill';
import {
  DEFAULT_ANIMATION_CONFIG,
  useAnimationConfig
} from '../../context/AnimationConfigContext';
import { api } from '../../lib/api';

const CONTEXT_FIELDS = [
  { key: 'exam_matrix', label: 'Tạo ma trận đề thi', desc: 'Tiểu học / THCS / THPT / Phân tích tài liệu' },
  { key: 'exam_generate', label: 'Biên soạn câu hỏi AI', desc: 'Sinh đề mới, viết lại câu hỏi, số hóa ảnh đề thi' },
  { key: 'math_format', label: 'Chuẩn hóa công thức toán', desc: 'KaTeX, Word OMML, đối chiếu đáp án & đồ thị' },
  { key: 'docx_export', label: 'Xuất file Word (.docx)', desc: 'Xuất đề thi Word / PDF / nén gói .zip mã đề' },
  { key: 'save_changes', label: 'Lưu thay đổi chung', desc: 'Lưu cấu hình, lưu đề vào App (24h)' },
  { key: 'qr_arena_sync', label: 'Đồng bộ Live QR Arena', desc: 'Phòng chờ & bảng xếp hạng thi trực tuyến' },
  { key: 'default', label: 'Tác vụ tải chung khác', desc: 'Màn hình chờ mặc định trên toàn ứng dụng' }
];

const CUSTOM_COLOR_FIELDS = [
  { key: 'deep', label: 'deep — Màu nền lõi sâu' },
  { key: 'mid', label: 'mid — Màu chủ đạo & ánh sáng tỏa pill' },
  { key: 'bright', label: 'bright — Màu sóng lỏng sáng' },
  { key: 'highlight', label: 'highlight — Màu phản quang đỉnh' }
];

export default function AdminAnimationSettingsPage() {
  const { config, applyLocalConfig } = useAnimationConfig();
  const [draftConfig, setDraftConfig] = useState(() => ({
    ...DEFAULT_ANIMATION_CONFIG,
    ...config,
    customColors: { ...DEFAULT_ANIMATION_CONFIG.customColors, ...(config.customColors || {}) },
    contextLabels: { ...DEFAULT_ANIMATION_CONFIG.contextLabels, ...(config.contextLabels || {}) }
  }));
  const [previewContextKey, setPreviewContextKey] = useState('save_changes');
  const [previewStageDark, setPreviewStageDark] = useState(config.surface === 'dark');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const [backendOutdated, setBackendOutdated] = useState(false);

  // Kiểm tra API backend đang chạy & đồng bộ cấu hình mới nhất ngay khi mở tab
  useEffect(() => {
    let active = true;
    api
      .get('/api/settings/animation')
      .then((data) => {
        if (!active || !data) return;
        setBackendOutdated(false);
        setDraftConfig({
          ...DEFAULT_ANIMATION_CONFIG,
          ...data,
          customColors: { ...DEFAULT_ANIMATION_CONFIG.customColors, ...(data.customColors || {}) },
          contextLabels: { ...DEFAULT_ANIMATION_CONFIG.contextLabels, ...(data.contextLabels || {}) }
        });
        setPreviewStageDark(data.surface === 'dark');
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

  // Đồng bộ nếu server có phiên bản mới qua SSE
  useEffect(() => {
    setDraftConfig({
      ...DEFAULT_ANIMATION_CONFIG,
      ...config,
      customColors: { ...DEFAULT_ANIMATION_CONFIG.customColors, ...(config.customColors || {}) },
      contextLabels: { ...DEFAULT_ANIMATION_CONFIG.contextLabels, ...(config.contextLabels || {}) }
    });
    setPreviewStageDark(config.surface === 'dark');
  }, [config.version]);

  const updateField = (field, value) => {
    setDraftConfig((prev) => ({ ...prev, [field]: value }));
  };

  const updateCustomColor = (key, hexVal) => {
    setDraftConfig((prev) => ({
      ...prev,
      colorMode: 'custom',
      customColors: {
        ...prev.customColors,
        [key]: hexVal
      }
    }));
  };

  const updateContextLabel = (key, textVal) => {
    setDraftConfig((prev) => ({
      ...prev,
      contextLabels: {
        ...prev.contextLabels,
        [key]: textVal
      }
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setToast('');
    try {
      const res = await api.put('/api/admin/settings/animation', draftConfig);
      if (res?.config) {
        applyLocalConfig(res.config);
        setDraftConfig(res.config);
      }
      setToast('Đã áp dụng hiệu ứng mới lên toàn hệ thống');
      setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setError(err.message || 'Không thể lưu cấu hình hiệu ứng.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Khôi phục toàn bộ cấu hình hiệu ứng về mặc định (Cobalt Blue — Applying changes...)?')) {
      return;
    }
    setResetting(true);
    setError('');
    setToast('');
    try {
      const res = await api.post('/api/admin/settings/animation/reset', {});
      if (res?.config) {
        applyLocalConfig(res.config);
        setDraftConfig(res.config);
        setPreviewStageDark(res.config.surface === 'dark');
      }
      setToast('Đã khôi phục mặc định Cobalt Blue và đồng bộ tức thì lên toàn hệ thống');
      setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setError(err.message || 'Không thể khôi phục cấu hình mặc định.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Toast */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            GPU WebGL 3D Liquid Orb • Đồng bộ Real-Time SSE (v{config.version || 1})
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900">
            Quản trị Hiệu ứng &amp; Trạng thái AI toàn hệ thống
          </h2>
          <p className="text-xs text-slate-500">
            Chỉnh màu sắc, nội dung chữ theo từng tác vụ, tốc độ và hiệu năng GPU — bấm <strong>Lưu &amp; Áp dụng ngay</strong> để đồng bộ tức thì (&lt;100ms) lên mọi tab đang mở mà không cần F5.
          </p>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving || resetting}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            {resetting ? 'Đang khôi phục...' : 'Khôi phục mặc định'}
          </button>
          <button
            type="button"
            disabled={saving || resetting}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-[#FDE047]" />
            {saving ? 'Đang lưu & đồng bộ...' : 'Lưu & Áp dụng ngay'}
          </button>
        </div>
      </div>

      {backendOutdated && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs sm:text-sm font-bold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Máy chủ backend đang chạy phiên bản cũ (chưa nạp API <code>/api/settings/animation</code>). Hãy khởi động lại server (<code>Ctrl+C</code> rồi chạy lại <code>npm start</code> hoặc <code>npm run dev:server</code>) để bấm Lưu thành công.
          </span>
        </div>
      )}

      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* BLOCK 1: KHUNG LIVE PREVIEW THỜI GIAN THỰC */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#008080]" />
            <h3 className="text-sm font-black text-slate-900">1. Khung Live Preview thời gian thực</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={previewContextKey}
              onChange={(e) => setPreviewContextKey(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              {CONTEXT_FIELDS.map((f) => (
                <option key={f.key} value={f.key}>
                  Ngữ cảnh: {f.label} ({f.key})
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => {
                  setPreviewStageDark(false);
                  updateField('surface', 'light');
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  !previewStageDark ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                Nền Sáng
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewStageDark(true);
                  updateField('surface', 'dark');
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  previewStageDark ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-sky-400" />
                Nền Tối
              </button>
            </div>
          </div>
        </div>

        <div
          className={`min-h-[170px] rounded-2xl border flex flex-col items-center justify-center p-6 gap-3 transition-colors ${
            previewStageDark
              ? 'bg-slate-950 border-slate-800'
              : 'bg-gradient-to-br from-slate-50 via-sky-50/40 to-white border-slate-200'
          }`}
        >
          {draftConfig.enabled ? (
            <AiStatusPill overrideConfig={draftConfig} contextKey={previewContextKey} />
          ) : (
            <div className="text-xs font-bold text-slate-400">
              Hiệu ứng đang bị tắt (Enabled = Off). Bật lại ở mục Hiệu năng bên dưới để hiển thị.
            </div>
          )}
          <div className={`text-[11px] font-medium ${previewStageDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Engine: <strong>{draftConfig.engine === 'css' ? 'Pure CSS GPU' : 'WebGL GPU Shader'}</strong> · Tốc độ:{' '}
            <strong>{Number(draftConfig.speed).toFixed(1)}x</strong> · Kích thước:{' '}
            <strong>{String(draftConfig.size).toUpperCase()}</strong>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* BLOCK 2: CẤU HÌNH MÀU SẮC */}
        <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#008080]" />
              <h3 className="text-sm font-black text-slate-900">2. Cấu hình Màu sắc quả cầu</h3>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => updateField('colorMode', 'preset')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  draftConfig.colorMode === 'preset' ? 'bg-[#0F2429] text-white' : 'text-slate-600'
                }`}
              >
                Bảng màu chuẩn
              </button>
              <button
                type="button"
                onClick={() => updateField('colorMode', 'custom')}
                className={`px-3 py-1 rounded-lg cursor-pointer ${
                  draftConfig.colorMode === 'custom' ? 'bg-[#0F2429] text-white' : 'text-slate-600'
                }`}
              >
                Màu tùy chỉnh (Hex)
              </button>
            </div>
          </div>

          {draftConfig.colorMode === 'preset' ? (
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(PRESET_PALETTES).map(([key, pal]) => {
                const selected = draftConfig.theme === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      updateField('colorMode', 'preset');
                      updateField('theme', key);
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 transition cursor-pointer ${
                      selected
                        ? 'border-[#008080] bg-sky-50/50 ring-2 ring-[#008080]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className="w-9 h-9 rounded-full shrink-0 shadow-sm"
                      style={{
                        background: `radial-gradient(circle at 32% 30%, ${pal.css3}, ${pal.css2} 45%, ${pal.css1} 72%, ${pal.css0} 100%)`
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 capitalize">{pal.label}</div>
                      <div className="text-[11px] font-mono text-slate-500">{pal.css2}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {CUSTOM_COLOR_FIELDS.map(({ key, label }) => {
                const val = draftConfig.customColors?.[key] || DEFAULT_ANIMATION_CONFIG.customColors[key];
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <div className="text-xs font-bold text-slate-700">{label}</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : '#0f66eb'}
                        onChange={(e) => updateCustomColor(key, e.target.value)}
                        className="w-9 h-8 rounded-lg border border-slate-300 bg-white cursor-pointer"
                      />
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => updateCustomColor(key, e.target.value)}
                        maxLength={7}
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold uppercase"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* BLOCK 4: HIỆU NĂNG & KIỂU DÁNG */}
        <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#008080]" />
            <h3 className="text-sm font-black text-slate-900">3. Hiệu năng &amp; Kiểu dáng hiển thị</h3>
          </div>

          <div className="space-y-3.5 text-xs">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div>
                <div className="font-extrabold text-slate-800">Kích hoạt hiệu ứng toàn hệ thống</div>
                <div className="text-[11px] text-slate-500">Hiển thị thanh Liquid Orb trên mọi tác vụ đang xử lý</div>
              </div>
              <input
                type="checkbox"
                checked={draftConfig.enabled !== false}
                onChange={(e) => updateField('enabled', e.target.checked)}
                className="w-5 h-5 accent-[#008080] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chế độ render (Engine)</label>
                <select
                  value={draftConfig.engine}
                  onChange={(e) => updateField('engine', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
                >
                  <option value="webgl">WebGL GPU Shader (3D mượt nhất)</option>
                  <option value="css">Pure CSS GPU (Siêu nhẹ)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kích thước thanh Pill</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {['sm', 'md', 'lg'].map((szKey) => (
                    <button
                      key={szKey}
                      type="button"
                      onClick={() => updateField('size', szKey)}
                      className={`py-2 rounded-xl font-extrabold uppercase border transition cursor-pointer ${
                        draftConfig.size === szKey
                          ? 'bg-[#0F2429] text-white border-[#0F2429]'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {szKey}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <div className="flex items-center justify-between font-bold text-slate-700">
                <span>Tốc độ chuyển động chất lỏng</span>
                <span className="font-mono font-black text-[#008080]">{Number(draftConfig.speed).toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={draftConfig.speed}
                onChange={(e) => updateField('speed', Number(e.target.value))}
                className="w-full accent-[#008080] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                <span>0.4x (Chậm dịu)</span>
                <span>1.0x (Chuẩn)</span>
                <span>2.2x (Năng động)</span>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div>
                <div className="font-extrabold text-slate-800">Hiệu ứng ánh sáng lướt chữ (Text Shimmer)</div>
                <div className="text-[11px] text-slate-500">Tạo dải sáng nhẹ chạy ngang dòng thông báo trạng thái</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draftConfig.shimmer)}
                onChange={(e) => updateField('shimmer', e.target.checked)}
                className="w-5 h-5 accent-[#008080] cursor-pointer"
              />
            </div>
          </div>
        </section>
      </div>

      {/* BLOCK 3: QUẢN LÝ CHỮ HIỂN THỊ (LABEL MAPPING) */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 text-[#008080]" />
          <h3 className="text-sm font-black text-slate-900">4. Quản lý Chữ hiển thị (Label Mapping)</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-7">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Chữ mặc định toàn hệ thống (<code>defaultText</code>)
            </label>
            <input
              type="text"
              maxLength={80}
              value={draftConfig.defaultText || ''}
              onChange={(e) => updateField('defaultText', e.target.value)}
              placeholder="VD: Applying changes..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:border-[#008080]"
            />
          </div>

          <label className="md:col-span-5 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 cursor-pointer">
            <div className="text-xs">
              <div className="font-extrabold text-amber-950">Ghi đè toàn bộ chữ bằng chữ mặc định</div>
              <div className="text-[11px] text-amber-800">Dùng 1 thông điệp thống nhất cho tất cả tác vụ</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(draftConfig.overrideAllTexts)}
              onChange={(e) => updateField('overrideAllTexts', e.target.checked)}
              className="w-5 h-5 accent-amber-600 shrink-0"
            />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-left">
                <th className="p-2.5 rounded-l-xl">Mã ngữ cảnh</th>
                <th className="p-2.5">Tác vụ áp dụng</th>
                <th className="p-2.5">Nội dung hiển thị (tối đa 80 ký tự)</th>
                <th className="p-2.5 text-center rounded-r-xl">Xem thử</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CONTEXT_FIELDS.map(({ key, label, desc }) => (
                <tr key={key} className="hover:bg-slate-50/70">
                  <td className="p-2.5 font-mono font-bold text-[#008080] whitespace-nowrap">{key}</td>
                  <td className="p-2.5">
                    <div className="font-bold text-slate-800">{label}</div>
                    <div className="text-[11px] text-slate-400">{desc}</div>
                  </td>
                  <td className="p-2.5 min-w-[260px]">
                    <input
                      type="text"
                      maxLength={80}
                      disabled={Boolean(draftConfig.overrideAllTexts)}
                      value={draftConfig.contextLabels?.[key] || ''}
                      onChange={(e) => updateContextLabel(key, e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-[#008080]"
                    />
                  </td>
                  <td className="p-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => setPreviewContextKey(key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        previewContextKey === key
                          ? 'bg-[#008080] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Preview
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
