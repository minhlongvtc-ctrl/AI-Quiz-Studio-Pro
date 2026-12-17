import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  renderMathGraphSvg,
  renderVariationTableSvg,
  renderStatChartSvg,
  resolveGeometricSpec
} from '../lib/mathGraphPlotter';
import { api } from '../lib/api';
import AiStatusPill from './AiStatusPill';

const GRAPH_KINDS = [
  { value: 'cubic', label: 'Hàm bậc 3 (ax³ + bx² + cx + d)' },
  { value: 'quartic', label: 'Hàm bậc 4 trùng phương (ax⁴ + bx² + c)' },
  { value: 'quadratic', label: 'Parabol / Bậc 2 (ax² + bx + c)' },
  { value: 'rational_1_1', label: 'Phân thức bậc 1/1 ((ax+b)/(cx+d))' },
  { value: 'rational_2_1', label: 'Phân thức bậc 2/1 ((ax²+bx+c)/(mx+n))' },
  { value: 'spline', label: 'Đường cong tự do mượt qua điểm (f\'(x), hàm bất kỳ)' },
  { value: 'exp', label: 'Hàm mũ (aˣ)' },
  { value: 'log', label: 'Hàm logarit (logₐ x)' },
  { value: 'trig', label: 'Hàm lượng giác (sin / cos / tan)' },
  { value: 'line', label: 'Đường thẳng (ax + b)' }
];

const DEFAULT_GRAPH_SPEC = {
  kind: 'cubic',
  extrema: [
    { x: -1, y: 3, type: 'max' },
    { x: 1, y: -1, type: 'min' }
  ],
  throughPoints: [{ x: 0, y: 1 }],
  annotations: [
    { x: -1, y: 3, dashed: true, labelX: '-1', labelY: '3' },
    { x: 0, y: 1, dashed: false, labelX: '', labelY: '1' },
    { x: 1, y: -1, dashed: true, labelX: '1', labelY: '-1' }
  ],
  xMin: -2.6,
  xMax: 2.6,
  yMin: -1.8,
  yMax: 3.8,
  showGrid: false,
  absMode: 'none'
};

const DEFAULT_BBT_SPEC = {
  mode: 'full',
  xLabel: 'x',
  derivativeLabel: "f'(x)",
  functionLabel: 'f(x)',
  xValues: ['−∞', '−1', '1', '+∞'],
  marksAtX: ['', '0', '0', ''],
  signs: ['+', '−', '+'],
  values: [
    { label: '−∞', pos: 'bottom' },
    { label: '3', pos: 'top' },
    { label: '−1', pos: 'bottom' },
    { label: '+∞', pos: 'top' }
  ],
  shadedIntervals: []
};

const DEFAULT_STAT_SPEC = {
  chartType: 'bar',
  data: [
    { label: 'A', value: 25 },
    { label: 'B', value: 40 },
    { label: 'C', value: 30 },
    { label: 'D', value: 50 }
  ]
};

function parseNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeBbtState(raw) {
  const src = raw && typeof raw === 'object' ? raw : DEFAULT_BBT_SPEC;
  const xValues = Array.isArray(src.xValues) && src.xValues.length >= 2 ? [...src.xValues] : [...DEFAULT_BBT_SPEC.xValues];
  const n = xValues.length;
  const marksAtX = Array.from({ length: n }, (_, i) =>
    Array.isArray(src.marksAtX) && src.marksAtX[i] !== undefined ? String(src.marksAtX[i]) : i === 0 || i === n - 1 ? '' : '0'
  );
  const signs = Array.from({ length: n - 1 }, (_, i) =>
    Array.isArray(src.signs) && src.signs[i] !== undefined ? String(src.signs[i]) : i % 2 === 0 ? '+' : '−'
  );
  const values = Array.from({ length: n }, (_, i) => {
    const v = Array.isArray(src.values) ? src.values[i] : '';
    if (marksAtX[i] === '||') {
      if (v && typeof v === 'object') {
        return {
          left: String(v.left ?? ''),
          right: String(v.right ?? ''),
          leftPos: v.leftPos || 'top',
          rightPos: v.rightPos || 'bottom'
        };
      }
      return { left: '+∞', right: '−∞', leftPos: 'top', rightPos: 'bottom' };
    }
    if (v && typeof v === 'object') {
      return { label: String(v.label ?? v.value ?? ''), pos: v.pos || 'auto' };
    }
    return { label: String(v ?? ''), pos: 'auto' };
  });

  return {
    mode: src.mode === 'sign_only' ? 'sign_only' : 'full',
    xLabel: src.xLabel || 'x',
    derivativeLabel: src.derivativeLabel || "f'(x)",
    functionLabel: src.functionLabel || 'f(x)',
    xValues,
    marksAtX,
    signs,
    values,
    shadedIntervals: Array.isArray(src.shadedIntervals) ? src.shadedIntervals.map(Number) : []
  };
}

export default function DiagramSpecEditorModal({
  open,
  figure,
  questionStem = '',
  onClose,
  onSave
}) {
  const initialKind =
    figure?.figureKind ||
    (figure?.isVariationTable || figure?.variationTable
      ? 'variation_table'
      : figure?.statChart
        ? 'stat_chart'
        : figure?.graphSpec
          ? 'function_graph'
          : 'function_graph');

  const [figureKind, setFigureKind] = useState(initialKind);
  const [renderMode, setRenderMode] = useState(figure?.renderMode === 'crop' ? 'crop' : 'svg');
  const [graphSpec, setGraphSpec] = useState(() =>
    figure?.graphSpec ? JSON.parse(JSON.stringify(figure.graphSpec)) : JSON.parse(JSON.stringify(DEFAULT_GRAPH_SPEC))
  );
  const [bbtSpec, setBbtSpec] = useState(() => normalizeBbtState(figure?.variationTable));
  const [statSpec, setStatSpec] = useState(() =>
    figure?.statChart ? JSON.parse(JSON.stringify(figure.statChart)) : JSON.parse(JSON.stringify(DEFAULT_STAT_SPEC))
  );
  const [customSvg, setCustomSvg] = useState(figure?.svg || '');
  const [showAdvancedCoeffs, setShowAdvancedCoeffs] = useState(false);

  const [aiHint, setAiHint] = useState('');
  const [redetecting, setRedetecting] = useState(false);
  const [redetectError, setRedetectError] = useState('');
  const [redetectNote, setRedetectNote] = useState(figure?.verificationNote || '');

  useEffect(() => {
    if (!open || !figure) return;
    const k =
      figure.figureKind ||
      (figure.isVariationTable || figure.variationTable
        ? 'variation_table'
        : figure.statChart
          ? 'stat_chart'
          : figure.graphSpec
            ? 'function_graph'
            : 'function_graph');
    setFigureKind(k);
    setRenderMode(figure.renderMode === 'crop' ? 'crop' : 'svg');
    setGraphSpec(
      figure.graphSpec ? JSON.parse(JSON.stringify(figure.graphSpec)) : JSON.parse(JSON.stringify(DEFAULT_GRAPH_SPEC))
    );
    setBbtSpec(normalizeBbtState(figure.variationTable));
    setStatSpec(
      figure.statChart ? JSON.parse(JSON.stringify(figure.statChart)) : JSON.parse(JSON.stringify(DEFAULT_STAT_SPEC))
    );
    setCustomSvg(figure.svg || '');
    setAiHint('');
    setRedetectError('');
    setRedetectNote(figure.verificationNote || '');
  }, [open, figure]);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const resolvedGraphPreview = useMemo(() => {
    try {
      return resolveGeometricSpec(graphSpec);
    } catch {
      return graphSpec;
    }
  }, [graphSpec]);

  const liveSvgForExport = useMemo(() => {
    try {
      if (figureKind === 'variation_table') {
        return renderVariationTableSvg(bbtSpec, { rawDimensions: true, idPrefix: 'bbt_ed' });
      }
      if (figureKind === 'stat_chart') {
        return renderStatChartSvg(statSpec, { rawDimensions: true });
      }
      if (figureKind === 'function_graph') {
        return renderMathGraphSvg(graphSpec, { rawDimensions: true, idPrefix: 'g_ed' });
      }
      return customSvg || '';
    } catch {
      return customSvg || '';
    }
  }, [figureKind, graphSpec, bbtSpec, statSpec, customSvg]);

  if (!open || !figure) return null;

  const originalCrop = figure.originalCropDataUri || figure.croppedImageDataUri || '';

  const handleAiRedetect = async () => {
    if (!originalCrop) {
      setRedetectError('Hình này chưa có ảnh cắt gốc để AI đọc lại.');
      return;
    }
    setRedetecting(true);
    setRedetectError('');
    try {
      const res = await api.post('/api/image-exams/redetect-figure', {
        originalCropDataUri: originalCrop,
        figureKindHint: figureKind,
        questionStem,
        userHint: aiHint.trim()
      });
      const nextFig = res?.figure;
      if (nextFig) {
        const nk = nextFig.figureKind || figureKind;
        setFigureKind(nk);
        if (nextFig.graphSpec) setGraphSpec(nextFig.graphSpec);
        if (nextFig.variationTable) setBbtSpec(normalizeBbtState(nextFig.variationTable));
        if (nextFig.statChart) setStatSpec(nextFig.statChart);
        if (nextFig.svg) setCustomSvg(nextFig.svg);
        setRenderMode(nextFig.renderMode || 'svg');
        setRedetectNote(nextFig.verificationNote || 'AI đã đọc cận cảnh và dựng lại hình mới');
      }
    } catch (err) {
      setRedetectError(err.message || 'Không thể chạy AI vẽ lại hình lúc này.');
    } finally {
      setRedetecting(false);
    }
  };

  // Helpers chỉnh sửa mảng điểm trong graphSpec
  const updateGraphPointList = (field, idx, patch) => {
    setGraphSpec((prev) => {
      const arr = Array.isArray(prev[field]) ? [...prev[field]] : [];
      arr[idx] = { ...(arr[idx] || {}), ...patch };
      return { ...prev, [field]: arr };
    });
  };

  const addGraphPoint = (field, defaultObj) => {
    setGraphSpec((prev) => ({
      ...prev,
      [field]: [...(Array.isArray(prev[field]) ? prev[field] : []), defaultObj]
    }));
  };

  const removeGraphPoint = (field, idx) => {
    setGraphSpec((prev) => ({
      ...prev,
      [field]: (Array.isArray(prev[field]) ? prev[field] : []).filter((_, i) => i !== idx)
    }));
  };

  const syncAnnotationsFromGeometry = () => {
    const srcPts = [
      ...(Array.isArray(graphSpec.extrema) ? graphSpec.extrema : []),
      ...(Array.isArray(graphSpec.throughPoints) ? graphSpec.throughPoints : []),
      ...(Array.isArray(graphSpec.controlPoints) ? graphSpec.controlPoints : [])
    ];
    const dedup = [];
    srcPts.forEach((p) => {
      const x = parseNum(p?.x, NaN);
      const y = parseNum(p?.y, NaN);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (dedup.some((d) => Math.abs(d.x - x) < 1e-4 && Math.abs(d.y - y) < 1e-4)) return;
      const isAxis = Math.abs(x) < 1e-5 || Math.abs(y) < 1e-5;
      dedup.push({
        x,
        y,
        dashed: !isAxis,
        labelX: Math.abs(x) < 1e-5 ? '' : String(x),
        labelY: Math.abs(y) < 1e-5 ? '' : String(y)
      });
    });
    setGraphSpec((prev) => ({ ...prev, annotations: dedup }));
  };

  // Helpers chỉnh sửa Bảng biến thiên
  const updateBbtColumn = (idx, field, val) => {
    setBbtSpec((prev) => {
      const next = { ...prev };
      if (field === 'xValues') {
        const arr = [...prev.xValues];
        arr[idx] = val;
        next.xValues = arr;
      } else if (field === 'marksAtX') {
        const arr = [...prev.marksAtX];
        arr[idx] = val;
        next.marksAtX = arr;
        const vals = [...prev.values];
        if (val === '||' && (!vals[idx] || vals[idx].left === undefined)) {
          vals[idx] = { left: '+∞', right: '−∞', leftPos: 'top', rightPos: 'bottom' };
        } else if (val !== '||' && vals[idx]?.left !== undefined) {
          vals[idx] = { label: vals[idx].left || '0', pos: 'auto' };
        }
        next.values = vals;
      } else if (field === 'valueObj') {
        const vals = [...prev.values];
        vals[idx] = { ...(vals[idx] || {}), ...val };
        next.values = vals;
      }
      return next;
    });
  };

  const updateBbtSign = (idx, val) => {
    setBbtSpec((prev) => {
      const signs = [...prev.signs];
      signs[idx] = val;
      const shaded = new Set(prev.shadedIntervals || []);
      if (val === 'shaded') {
        signs[idx] = '';
        shaded.add(idx);
      } else {
        shaded.delete(idx);
      }
      return { ...prev, signs, shadedIntervals: Array.from(shaded) };
    });
  };

  const addBbtColumn = () => {
    setBbtSpec((prev) => {
      const insertAt = Math.max(1, prev.xValues.length - 1);
      const xValues = [...prev.xValues];
      xValues.splice(insertAt, 0, '0');
      const marksAtX = [...prev.marksAtX];
      marksAtX.splice(insertAt, 0, '0');
      const signs = [...prev.signs];
      signs.splice(insertAt, 0, '+');
      const values = [...prev.values];
      values.splice(insertAt, 0, { label: '0', pos: 'auto' });
      return { ...prev, xValues, marksAtX, signs, values };
    });
  };

  const removeBbtColumn = (idx) => {
    setBbtSpec((prev) => {
      if (prev.xValues.length <= 2) return prev;
      const xValues = prev.xValues.filter((_, i) => i !== idx);
      const marksAtX = prev.marksAtX.filter((_, i) => i !== idx);
      const values = prev.values.filter((_, i) => i !== idx);
      const signRemoveIdx = Math.min(idx, prev.signs.length - 1);
      const signs = prev.signs.filter((_, i) => i !== signRemoveIdx);
      return { ...prev, xValues, marksAtX, signs, values, shadedIntervals: [] };
    });
  };

  const handleSaveChanges = () => {
    const updated = {
      ...figure,
      figureKind,
      renderMode,
      isVariationTable: figureKind === 'variation_table',
      graphSpec: figureKind === 'function_graph' ? graphSpec : figure.graphSpec || null,
      variationTable: figureKind === 'variation_table' ? bbtSpec : figure.variationTable || null,
      statChart: figureKind === 'stat_chart' ? statSpec : figure.statChart || null,
      svg: renderMode === 'svg' ? liveSvgForExport : figure.svg || liveSvgForExport,
      originalCropDataUri: originalCrop,
      croppedImageDataUri: renderMode === 'crop' ? originalCrop : '',
      verifiedByVision: true,
      verificationNote:
        renderMode === 'crop'
          ? 'Đang dùng ảnh cắt gốc (giáo viên chọn)'
          : 'Đã xác nhận / chỉnh sửa vector chuẩn SGK'
    };
    onSave?.(updated);
    onClose?.();
  };

  const kind = String(graphSpec.kind || 'cubic');
  const showAsymptoteControls = ['rational_1_1', 'rational_2_1', 'exp', 'log'].includes(kind);

  return createPortal(
    <div
      className="fixed inset-0 z-[105] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[93vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0F2429] to-[#008080] text-white flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                Đối chiếu &amp; Chỉnh sửa Đồ thị / Bảng biến thiên
              </h3>
              <p className="text-[11px] text-slate-500">
                So sánh trực tiếp với ảnh gốc phóng to — mọi thay đổi cập nhật tức thời lên Web &amp; file .docx
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-200/80 p-0.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setRenderMode('svg')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  renderMode === 'svg' ? 'bg-white text-[#008080] shadow-xs' : 'text-slate-600'
                }`}
              >
                Vector SVG tự vẽ
              </button>
              {originalCrop && (
                <button
                  type="button"
                  onClick={() => setRenderMode('crop')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    renderMode === 'crop' ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Dùng ảnh cắt gốc
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Side-by-side Comparison Panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left: Original Zoomed Crop */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                  Ảnh gốc phóng to từ đề thi
                </span>
                <span className="text-[10px] text-slate-400 font-semibold">Đối chiếu chuẩn</span>
              </div>
              <div className="flex-1 min-h-[210px] rounded-xl bg-white border border-slate-200 flex items-center justify-center p-2 overflow-hidden">
                {originalCrop ? (
                  <img
                    src={originalCrop}
                    alt="Ảnh gốc phóng to"
                    className="max-h-[240px] max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-400">Không có ảnh gốc kèm theo hình này</span>
                )}
              </div>
            </div>

            {/* Right: Live Redrawn SVG Preview */}
            <div className="rounded-2xl border border-teal-200 bg-teal-50/30 p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-teal-800 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#008080]" />
                  {renderMode === 'crop' ? 'Đang chọn xuất Ảnh gốc' : 'Hình Vector SVG cập nhật tức thời'}
                </span>
                {redetectNote && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                    {redetectNote}
                  </span>
                )}
              </div>
              <div className="flex-1 min-h-[210px] rounded-xl bg-white border border-teal-200/80 flex items-center justify-center p-2 overflow-hidden">
                {renderMode === 'crop' && originalCrop ? (
                  <img
                    src={originalCrop}
                    alt="Xem trước ảnh cắt gốc"
                    className="max-h-[240px] max-w-full object-contain"
                  />
                ) : liveSvgForExport ? (
                  <div
                    className="w-full max-w-[440px] flex items-center justify-center [&>svg]:max-h-[240px] [&>svg]:w-auto [&>svg]:max-w-full"
                    dangerouslySetInnerHTML={{ __html: liveSvgForExport }}
                  />
                ) : (
                  <span className="text-xs text-slate-400">Chưa có hình vector</span>
                )}
              </div>
            </div>
          </div>

          {/* Quick AI Re-detect with Hint */}
          {originalCrop && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-3.5 space-y-2">
              {redetecting ? (
                <div className="flex justify-center py-1">
                  <AiStatusPill
                    contextKey="math_format"
                    size="sm"
                    text="AI đang đọc cận cảnh & vẽ lại đồ thị..."
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={aiHint}
                    onChange={(e) => setAiHint(e.target.value)}
                    placeholder="Ghi chú nhanh cho AI vẽ lại (VD: cực đại (-1; 3), cực tiểu (1; -1), cắt Oy tại (0; 1)...)"
                    className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="button"
                    disabled={redetecting}
                    onClick={handleAiRedetect}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    AI đọc &amp; vẽ lại (Miễn phí)
                  </button>
                </div>
              )}
              {redetectError && <div className="text-xs font-semibold text-rose-600">{redetectError}</div>}
            </div>
          )}

          {/* Switch Figure Type (only when in SVG mode) */}
          {renderMode === 'svg' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <span className="text-xs font-extrabold text-slate-600 mr-1">Loại hình vector:</span>
                {[
                  { id: 'function_graph', label: 'Đồ thị hàm số' },
                  { id: 'variation_table', label: 'Bảng biến thiên / Xét dấu' },
                  { id: 'stat_chart', label: 'Biểu đồ thống kê' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFigureKind(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                      figureKind === t.id
                        ? 'bg-[#0F2429] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* ==================== FORM 1: ĐỒ THỊ HÀM SỐ ==================== */}
              {figureKind === 'function_graph' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <label className="block font-bold text-slate-600 mb-1">Dạng hàm số</label>
                      <select
                        value={kind}
                        onChange={(e) => setGraphSpec((p) => ({ ...p, kind: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800"
                      >
                        {GRAPH_KINDS.map((g) => (
                          <option key={g.value} value={g.value}>
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-bold text-slate-600 mb-1">Trị tuyệt đối</label>
                      <select
                        value={graphSpec.absMode || 'none'}
                        onChange={(e) => setGraphSpec((p) => ({ ...p, absMode: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                      >
                        <option value="none">Không</option>
                        <option value="outer">|f(x)| (lật lên Ox)</option>
                        <option value="inner">f(|x|) (đối xứng Oy)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3 flex items-end pb-1.5">
                      <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(graphSpec.showGrid)}
                          onChange={(e) => setGraphSpec((p) => ({ ...p, showGrid: e.target.checked }))}
                          className="rounded accent-[#008080]"
                        />
                        Hiện lưới ô vuông
                      </label>
                    </div>
                  </div>

                  {/* Khung nhìn tọa độ */}
                  <div className="grid grid-cols-4 gap-2.5 bg-slate-50 rounded-2xl p-3 border border-slate-200">
                    {[
                      { key: 'xMin', label: 'xMin' },
                      { key: 'xMax', label: 'xMax' },
                      { key: 'yMin', label: 'yMin' },
                      { key: 'yMax', label: 'yMax' }
                    ].map(({ key, label }) => (
                      <div key={key}>
                        <label className="block text-[11px] font-bold text-slate-500 mb-0.5">{label}</label>
                        <input
                          type="number"
                          step="0.5"
                          value={graphSpec[key] ?? ''}
                          onChange={(e) =>
                            setGraphSpec((p) => ({
                              ...p,
                              [key]: e.target.value === '' ? undefined : Number(e.target.value)
                            }))
                          }
                          placeholder="Tự động"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Tiệm cận cho phân thức / mũ / logarit */}
                  {showAsymptoteControls && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-amber-50/60 rounded-2xl p-3 border border-amber-200">
                      <div>
                        <label className="block text-[11px] font-bold text-amber-900 mb-0.5">TCĐ (x =)</label>
                        <input
                          type="number"
                          step="0.5"
                          value={graphSpec.verticalAsymptote ?? ''}
                          onChange={(e) =>
                            setGraphSpec((p) => ({
                              ...p,
                              verticalAsymptote: e.target.value === '' ? null : Number(e.target.value)
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-amber-900 mb-0.5">TCN (y =)</label>
                        <input
                          type="number"
                          step="0.5"
                          value={graphSpec.horizontalAsymptote ?? ''}
                          onChange={(e) =>
                            setGraphSpec((p) => ({
                              ...p,
                              horizontalAsymptote: e.target.value === '' ? null : Number(e.target.value)
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono"
                        />
                      </div>
                      {kind === 'rational_2_1' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-bold text-amber-900 mb-0.5">TCX hệ số góc (p)</label>
                            <input
                              type="number"
                              step="0.5"
                              value={graphSpec.obliqueAsymptote?.slope ?? ''}
                              onChange={(e) =>
                                setGraphSpec((p) => ({
                                  ...p,
                                  obliqueAsymptote: {
                                    ...(p.obliqueAsymptote || {}),
                                    slope: e.target.value === '' ? 1 : Number(e.target.value)
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-amber-900 mb-0.5">TCX tung độ gốc (q)</label>
                            <input
                              type="number"
                              step="0.5"
                              value={graphSpec.obliqueAsymptote?.intercept ?? ''}
                              onChange={(e) =>
                                setGraphSpec((p) => ({
                                  ...p,
                                  obliqueAsymptote: {
                                    ...(p.obliqueAsymptote || {}),
                                    intercept: e.target.value === '' ? 0 : Number(e.target.value)
                                  }
                                }))
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Điểm cực trị / Điểm điều khiển spline */}
                  {kind === 'spline' || kind === 'freeform' ? (
                    <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-800">
                          Điểm điều khiển đường cong mượt (nhập theo x tăng dần)
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={graphSpec.leftEnd || 'auto'}
                            onChange={(e) => setGraphSpec((p) => ({ ...p, leftEnd: e.target.value }))}
                            className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px]"
                            title="Chiều nhánh trái"
                          >
                            <option value="auto">Trái: Tự động</option>
                            <option value="up">Trái: Đi lên (+∞)</option>
                            <option value="down">Trái: Đi xuống (−∞)</option>
                            <option value="flat">Trái: Thẳng</option>
                          </select>
                          <select
                            value={graphSpec.rightEnd || 'auto'}
                            onChange={(e) => setGraphSpec((p) => ({ ...p, rightEnd: e.target.value }))}
                            className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px]"
                            title="Chiều nhánh phải"
                          >
                            <option value="auto">Phải: Tự động</option>
                            <option value="up">Phải: Đi lên (+∞)</option>
                            <option value="down">Phải: Đi xuống (−∞)</option>
                            <option value="flat">Phải: Thẳng</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => addGraphPoint('controlPoints', { x: 0, y: 0, type: 'point' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008080] text-white font-bold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Thêm điểm
                          </button>
                        </div>
                      </div>
                      {(graphSpec.controlPoints || []).map((pt, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="number"
                            step="0.25"
                            value={pt.x}
                            onChange={(e) => updateGraphPointList('controlPoints', idx, { x: Number(e.target.value) })}
                            className="col-span-3 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                            placeholder="x"
                          />
                          <input
                            type="number"
                            step="0.25"
                            value={pt.y}
                            onChange={(e) => updateGraphPointList('controlPoints', idx, { y: Number(e.target.value) })}
                            className="col-span-3 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                            placeholder="y"
                          />
                          <select
                            value={pt.type || 'point'}
                            onChange={(e) => updateGraphPointList('controlPoints', idx, { type: e.target.value })}
                            className="col-span-4 px-2 py-1 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="point">Điểm đi qua</option>
                            <option value="max">Cực đại (y'=0)</option>
                            <option value="min">Cực tiểu (y'=0)</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => removeGraphPoint('controlPoints', idx)}
                            className="col-span-2 p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 flex justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Extrema */}
                      <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-slate-800">Điểm cực trị / Đỉnh (tự giải hệ số)</span>
                          <button
                            type="button"
                            onClick={() => addGraphPoint('extrema', { x: 0, y: 0, type: 'max' })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Thêm
                          </button>
                        </div>
                        {(graphSpec.extrema || []).length === 0 && (
                          <div className="text-[11px] text-slate-400">Chưa có điểm cực trị — thêm hoặc chỉnh hệ số bên dưới.</div>
                        )}
                        {(graphSpec.extrema || []).map((pt, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              type="number"
                              step="0.25"
                              value={pt.x}
                              onChange={(e) => updateGraphPointList('extrema', idx, { x: Number(e.target.value) })}
                              className="col-span-4 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                              placeholder="x"
                            />
                            <input
                              type="number"
                              step="0.25"
                              value={pt.y}
                              onChange={(e) => updateGraphPointList('extrema', idx, { y: Number(e.target.value) })}
                              className="col-span-4 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                              placeholder="y"
                            />
                            <select
                              value={pt.type || 'max'}
                              onChange={(e) => updateGraphPointList('extrema', idx, { type: e.target.value })}
                              className="col-span-3 px-1.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px]"
                            >
                              <option value="max">CĐ</option>
                              <option value="min">CT</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => removeGraphPoint('extrema', idx)}
                              className="col-span-1 p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Through Points */}
                      <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-slate-800">Điểm đi qua (giao Oy, Ox...)</span>
                          <button
                            type="button"
                            onClick={() => addGraphPoint('throughPoints', { x: 0, y: 1 })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Thêm
                          </button>
                        </div>
                        {(graphSpec.throughPoints || []).length === 0 && (
                          <div className="text-[11px] text-slate-400">VD: (0; 1) là giao điểm với trục tung Oy.</div>
                        )}
                        {(graphSpec.throughPoints || []).map((pt, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              type="number"
                              step="0.25"
                              value={pt.x}
                              onChange={(e) => updateGraphPointList('throughPoints', idx, { x: Number(e.target.value) })}
                              className="col-span-5 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                              placeholder="x"
                            />
                            <input
                              type="number"
                              step="0.25"
                              value={pt.y}
                              onChange={(e) => updateGraphPointList('throughPoints', idx, { y: Number(e.target.value) })}
                              className="col-span-5 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                              placeholder="y"
                            />
                            <button
                              type="button"
                              onClick={() => removeGraphPoint('throughPoints', idx)}
                              className="col-span-2 p-1 text-rose-500 hover:bg-rose-50 rounded flex justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Nhãn trục & Đường gióng nét đứt */}
                  <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-800">
                        Mốc số hiển thị trên trục &amp; Đường gióng nét đứt
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={syncAnnotationsFromGeometry}
                          className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 font-bold hover:bg-teal-100 cursor-pointer"
                        >
                          Đồng bộ từ cực trị/điểm
                        </button>
                        <button
                          type="button"
                          onClick={() => addGraphPoint('annotations', { x: 1, y: 1, dashed: true, labelX: '1', labelY: '1' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008080] text-white font-bold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Thêm mốc
                        </button>
                      </div>
                    </div>
                    {(graphSpec.annotations || []).map((pt, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="number"
                          step="0.25"
                          value={pt.x}
                          onChange={(e) => updateGraphPointList('annotations', idx, { x: Number(e.target.value) })}
                          className="col-span-2 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                          placeholder="x"
                          title="Hoành độ x"
                        />
                        <input
                          type="number"
                          step="0.25"
                          value={pt.y}
                          onChange={(e) => updateGraphPointList('annotations', idx, { y: Number(e.target.value) })}
                          className="col-span-2 px-2 py-1 rounded-lg border border-slate-300 font-mono"
                          placeholder="y"
                          title="Tung độ y"
                        />
                        <input
                          type="text"
                          value={pt.labelX ?? ''}
                          onChange={(e) => updateGraphPointList('annotations', idx, { labelX: e.target.value })}
                          className="col-span-2 px-2 py-1 rounded-lg border border-slate-300"
                          placeholder="Nhãn x"
                        />
                        <input
                          type="text"
                          value={pt.labelY ?? ''}
                          onChange={(e) => updateGraphPointList('annotations', idx, { labelY: e.target.value })}
                          className="col-span-2 px-2 py-1 rounded-lg border border-slate-300"
                          placeholder="Nhãn y"
                        />
                        <label className="col-span-2 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={pt.dashed !== false}
                            onChange={(e) => updateGraphPointList('annotations', idx, { dashed: e.target.checked })}
                            className="accent-[#008080]"
                          />
                          Nét đứt
                        </label>
                        <button
                          type="button"
                          onClick={() => removeGraphPoint('annotations', idx)}
                          className="col-span-2 p-1 text-rose-500 hover:bg-rose-50 rounded flex justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Nâng cao: Hệ số đại số đã giải */}
                  <div className="rounded-2xl border border-slate-200 p-3 bg-slate-50/70">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedCoeffs((v) => !v)}
                      className="text-[11px] font-extrabold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {showAdvancedCoeffs ? '▾ Ẩn hệ số đại số nâng cao' : '▸ Xem / sửa hệ số đại số (a, b, c, d, m, n)'}{' '}
                      {resolvedGraphPreview?._solvedBy && (
                        <span className="ml-2 text-emerald-700 font-semibold">
                          (Tự giải: a={Number(resolvedGraphPreview.a ?? 0).toFixed(2)}, b={Number(resolvedGraphPreview.b ?? 0).toFixed(2)}, c={Number(resolvedGraphPreview.c ?? 0).toFixed(2)}, d={Number(resolvedGraphPreview.d ?? 0).toFixed(2)})
                        </span>
                      )}
                    </button>
                    {showAdvancedCoeffs && (
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-2.5">
                        {['a', 'b', 'c', 'd', 'm', 'n'].map((k) => (
                          <div key={k}>
                            <label className="block text-[10px] font-bold text-slate-500">{k}</label>
                            <input
                              type="number"
                              step="0.25"
                              value={graphSpec[k] ?? ''}
                              onChange={(e) =>
                                setGraphSpec((p) => ({
                                  ...p,
                                  extrema: [],
                                  throughPoints: [],
                                  [k]: e.target.value === '' ? undefined : Number(e.target.value)
                                }))
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== FORM 2: BẢNG BIẾN THIÊN ==================== */}
              {figureKind === 'variation_table' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Chế độ bảng</label>
                      <select
                        value={bbtSpec.mode}
                        onChange={(e) => setBbtSpec((p) => ({ ...p, mode: e.target.value }))}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                      >
                        <option value="full">3 hàng (Bảng biến thiên)</option>
                        <option value="sign_only">2 hàng (Bảng xét dấu)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Nhãn hàng 1</label>
                      <input
                        type="text"
                        value={bbtSpec.xLabel}
                        onChange={(e) => setBbtSpec((p) => ({ ...p, xLabel: e.target.value }))}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Nhãn hàng 2</label>
                      <input
                        type="text"
                        value={bbtSpec.derivativeLabel}
                        onChange={(e) => setBbtSpec((p) => ({ ...p, derivativeLabel: e.target.value }))}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Nhãn hàng 3</label>
                      <input
                        type="text"
                        value={bbtSpec.functionLabel}
                        onChange={(e) => setBbtSpec((p) => ({ ...p, functionLabel: e.target.value }))}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  {/* Mốc x & Giá trị từng cột */}
                  <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-800">Các cột mốc x, ký hiệu hàng 2 và giá trị f(x)</span>
                      <button
                        type="button"
                        onClick={addBbtColumn}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008080] text-white font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Thêm cột mốc
                      </button>
                    </div>

                    <div className="space-y-2">
                      {bbtSpec.xValues.map((xv, i) => {
                        const isUndef = bbtSpec.marksAtX[i] === '||';
                        const valObj = bbtSpec.values[i] || {};
                        return (
                          <div key={i} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                            <div className="grid grid-cols-12 gap-2 items-center">
                              <div className="col-span-3">
                                <label className="block text-[10px] font-bold text-slate-500">Mốc x[{i + 1}]</label>
                                <input
                                  type="text"
                                  value={xv}
                                  onChange={(e) => updateBbtColumn(i, 'xValues', e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                                />
                              </div>
                              <div className="col-span-3">
                                <label className="block text-[10px] font-bold text-slate-500">Hàng {bbtSpec.derivativeLabel}</label>
                                <select
                                  value={bbtSpec.marksAtX[i]}
                                  onChange={(e) => updateBbtColumn(i, 'marksAtX', e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white"
                                >
                                  <option value="">(Trống)</option>
                                  <option value="0">0</option>
                                  <option value="||">|| (Không XĐ)</option>
                                  <option value="|">| (Vạch đơn)</option>
                                </select>
                              </div>
                              {bbtSpec.mode !== 'sign_only' && !isUndef && (
                                <>
                                  <div className="col-span-3">
                                    <label className="block text-[10px] font-bold text-slate-500">Giá trị {bbtSpec.functionLabel}</label>
                                    <input
                                      type="text"
                                      value={valObj.label ?? ''}
                                      onChange={(e) => updateBbtColumn(i, 'valueObj', { label: e.target.value })}
                                      className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                                    />
                                  </div>
                                  <div className="col-span-2">
                                    <label className="block text-[10px] font-bold text-slate-500">Mức cao</label>
                                    <select
                                      value={valObj.pos || 'auto'}
                                      onChange={(e) => updateBbtColumn(i, 'valueObj', { pos: e.target.value })}
                                      className="w-full px-1.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px]"
                                    >
                                      <option value="auto">Tự động</option>
                                      <option value="top">Trên</option>
                                      <option value="mid">Giữa</option>
                                      <option value="bottom">Dưới</option>
                                    </select>
                                  </div>
                                </>
                              )}
                              {bbtSpec.mode !== 'sign_only' && isUndef && (
                                <div className="col-span-5 grid grid-cols-2 gap-1.5">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500">Trái ||</label>
                                    <input
                                      type="text"
                                      value={valObj.left ?? ''}
                                      onChange={(e) => updateBbtColumn(i, 'valueObj', { left: e.target.value })}
                                      className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-500">Phải ||</label>
                                    <input
                                      type="text"
                                      value={valObj.right ?? ''}
                                      onChange={(e) => updateBbtColumn(i, 'valueObj', { right: e.target.value })}
                                      className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                                    />
                                  </div>
                                </div>
                              )}
                              <div className="col-span-1 flex justify-end pt-3">
                                <button
                                  type="button"
                                  disabled={bbtSpec.xValues.length <= 2}
                                  onClick={() => removeBbtColumn(i)}
                                  className="p-1 text-rose-500 hover:bg-rose-50 rounded disabled:opacity-30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Dấu trên khoảng giữa cột i và i+1 */}
                            {i < bbtSpec.signs.length && (
                              <div className="flex items-center gap-2 pt-1 border-t border-slate-200/70">
                                <span className="text-[11px] text-slate-500 font-semibold">
                                  Dấu khoảng ({xv} ; {bbtSpec.xValues[i + 1]}):
                                </span>
                                <select
                                  value={
                                    (bbtSpec.shadedIntervals || []).includes(i)
                                      ? 'shaded'
                                      : bbtSpec.signs[i] || ''
                                  }
                                  onChange={(e) => updateBbtSign(i, e.target.value)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold"
                                >
                                  <option value="+">+ (Đồng biến ↗)</option>
                                  <option value="−">− (Nghịch biến ↘)</option>
                                  <option value="shaded">Gạch chéo (Ngoài TXĐ)</option>
                                  <option value="">(Trống)</option>
                                </select>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== FORM 3: BIỂU ĐỒ THỐNG KÊ ==================== */}
              {figureKind === 'stat_chart' && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={statSpec.chartType || 'bar'}
                      onChange={(e) => setStatSpec((p) => ({ ...p, chartType: e.target.value }))}
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      <option value="bar">Biểu đồ cột</option>
                      <option value="line">Biểu đồ đường gấp khúc</option>
                      <option value="pie">Biểu đồ quạt tròn</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setStatSpec((p) => ({
                          ...p,
                          data: [...(p.data || []), { label: `Mục ${(p.data?.length || 0) + 1}`, value: 20 }]
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008080] text-white font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Thêm dữ liệu
                    </button>
                  </div>
                  {(statSpec.data || []).map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) =>
                          setStatSpec((p) => {
                            const next = [...(p.data || [])];
                            next[idx] = { ...next[idx], label: e.target.value };
                            return { ...p, data: next };
                          })
                        }
                        className="col-span-6 px-2.5 py-1.5 rounded-lg border border-slate-300"
                        placeholder="Nhãn"
                      />
                      <input
                        type="number"
                        step="any"
                        value={item.value}
                        onChange={(e) =>
                          setStatSpec((p) => {
                            const next = [...(p.data || [])];
                            next[idx] = { ...next[idx], value: Number(e.target.value) };
                            return { ...p, data: next };
                          })
                        }
                        className="col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                        placeholder="Giá trị"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setStatSpec((p) => ({ ...p, data: (p.data || []).filter((_, i) => i !== idx) }))
                        }
                        className="col-span-2 p-1.5 text-rose-500 hover:bg-rose-50 rounded flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSaveChanges}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            <Check className="w-4 h-4" />
            Áp dụng vào đề thi
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
