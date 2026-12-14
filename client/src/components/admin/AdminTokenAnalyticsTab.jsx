import React, { useEffect, useState, useCallback } from 'react';
import {
  Cpu,
  Download,
  RefreshCw,
  DollarSign,
  Activity,
  TrendingUp,
  Users,
  Sliders,
  CheckCircle2,
  Clock,
  Layers,
  Eye
} from 'lucide-react';
import { api } from '../../lib/api';

const GRANULARITY_OPTIONS = [
  { id: 'hour', label: 'Theo giờ (24h)' },
  { id: 'day', label: 'Theo ngày (30N)' },
  { id: 'week', label: 'Theo tuần (12T)' },
  { id: 'month', label: 'Theo tháng (12Th)' },
  { id: 'year', label: 'Theo năm' }
];

function fmtNum(n) {
  return Number(n || 0).toLocaleString('vi-VN');
}

function fmtCompact(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function fmtUsd(n) {
  const num = Number(n || 0);
  if (num === 0) return '$0.00';
  if (num < 0.01) return `$${num.toFixed(4)}`;
  return `$${num.toFixed(3)}`;
}

export default function AdminTokenAnalyticsTab({ onInspectUserTokens }) {
  const [granularity, setGranularity] = useState('day');
  const [costMode, setCostMode] = useState('projected'); // 'projected' | 'actual'
  const [agentFilter, setAgentFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');

  const [data, setData] = useState(null);
  const [pricing, setPricing] = useState({ exchangeRateVnd: 25500, models: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [showPricing, setShowPricing] = useState(false);
  const [rateDraft, setRateDraft] = useState('25500');
  const [savingModel, setSavingModel] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        granularity,
        costMode,
        ...(agentFilter !== 'all' ? { agent: agentFilter } : {}),
        ...(modelFilter !== 'all' ? { model: modelFilter } : {})
      });
      const [aRes, pRes] = await Promise.all([
        api.get(`/api/admin/token-analytics?${qs.toString()}`),
        api.get('/api/admin/token-pricing')
      ]);
      if (aRes?.ok) setData(aRes);
      if (pRes?.ok) {
        setPricing({ exchangeRateVnd: pRes.exchangeRateVnd, models: pRes.models || [] });
        setRateDraft(String(pRes.exchangeRateVnd || 25500));
      }
    } catch (err) {
      setError(err.message || 'Không thể tải thống kê AI Token.');
    } finally {
      setLoading(false);
    }
  }, [granularity, costMode, agentFilter, modelFilter]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleSaveRate = async () => {
    setError('');
    setNotice('');
    try {
      const res = await api.put('/api/admin/token-pricing', {
        exchangeRateVnd: Number(rateDraft)
      });
      if (res?.ok) {
        setPricing({ exchangeRateVnd: res.exchangeRateVnd, models: res.models || [] });
        setNotice(`Đã cập nhật tỷ giá: 1 USD = ${fmtNum(res.exchangeRateVnd)}đ`);
        loadAnalytics();
      }
    } catch (err) {
      setError(err.message || 'Không thể lưu tỷ giá.');
    }
  };

  const handleUpdatePricingModel = async (m, patch) => {
    setSavingModel(m.modelKey);
    setError('');
    setNotice('');
    try {
      const next = { ...m, ...patch };
      const res = await api.put('/api/admin/token-pricing', { model: next });
      if (res?.ok) {
        setPricing({ exchangeRateVnd: res.exchangeRateVnd, models: res.models || [] });
        setNotice(`Đã cập nhật cấu hình giá cho model ${m.modelKey}.`);
        loadAnalytics();
      }
    } catch (err) {
      setError(err.message || 'Không thể lưu bảng giá.');
    } finally {
      setSavingModel('');
    }
  };

  const summary = data?.summary;
  const series = data?.series || [];
  const maxBucketTokens = Math.max(1, ...series.map((b) => b.totalTokens));
  const hoveredBucket = hoveredIdx !== null ? series[hoveredIdx] : null;

  const csvQs = new URLSearchParams({
    granularity,
    ...(agentFilter !== 'all' ? { agent: agentFilter } : {}),
    ...(modelFilter !== 'all' ? { model: modelFilter } : {})
  });

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Granularity Switcher */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-2xl">
          {GRANULARITY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setGranularity(opt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                granularity === opt.id
                  ? 'bg-[#0F2429] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Right filters & Cost Mode */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Cost mode switcher */}
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl text-[11px] font-extrabold">
            <button
              type="button"
              onClick={() => setCostMode('projected')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                costMode === 'projected'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Tính chi phí dự phóng theo giá niêm yết của Google/OpenAI kể cả khi đang dùng gói Free"
            >
              Dự phóng giá niêm yết
            </button>
            <button
              type="button"
              onClick={() => setCostMode('actual')}
              className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                costMode === 'actual'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Chỉ tính tiền cho các model đã tắt cờ Miễn phí trong Bảng giá"
            >
              Thực chi hiện tại
            </button>
          </div>

          {/* Agent Filter */}
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080]"
          >
            <option value="all">Tất cả AI Agent</option>
            {(data?.availableAgents || []).map((a) => (
              <option key={a.key} value={a.key}>
                {a.label}
              </option>
            ))}
          </select>

          {/* Model Filter */}
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080]"
          >
            <option value="all">Tất cả Model</option>
            {(pricing.models || []).map((m) => (
              <option key={m.modelKey} value={m.modelKey}>
                {m.displayName}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowPricing((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
              showPricing
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Bảng giá Model
          </button>

          <a
            href={`/api/admin/token-analytics/export.csv?${csvQs.toString()}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất CSV
          </a>

          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Làm mới"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {notice}
        </div>
      )}

      {/* Editable Model Pricing Panel */}
      {showPricing && (
        <div className="bg-white rounded-3xl border border-amber-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-amber-600" />
                Cấu Hình Đơn Giá API Model &amp; Tỷ Giá Quy Đổi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Bật <strong>Miễn phí</strong> cho các model đang dùng Free Tier; khi chuyển sang gói trả phí chỉ cần tắt cờ này để tính Thực chi tự động.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600">1 USD =</span>
              <input
                type="number"
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                className="w-28 px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-black text-right"
              />
              <span className="text-xs font-bold text-slate-600">VNĐ</span>
              <button
                type="button"
                onClick={handleSaveRate}
                className="px-3 py-1.5 rounded-xl bg-[#0F2429] hover:bg-[#008080] text-white text-xs font-extrabold cursor-pointer"
              >
                Lưu tỷ giá
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-left">
                  <th className="p-2.5 rounded-tl-xl">Model</th>
                  <th className="p-2.5">Provider</th>
                  <th className="p-2.5 text-right">Input ($ / 1M)</th>
                  <th className="p-2.5 text-right">Output ($ / 1M)</th>
                  <th className="p-2.5 text-center rounded-tr-xl">Gói hiện tại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pricing.models.map((m) => (
                  <tr key={m.modelKey} className="hover:bg-slate-50">
                    <td className="p-2.5">
                      <div className="font-bold text-slate-900">{m.displayName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{m.modelKey}</div>
                    </td>
                    <td className="p-2.5 uppercase font-bold text-slate-600">{m.provider}</td>
                    <td className="p-2.5 text-right">
                      <input
                        type="number"
                        step="0.01"
                        defaultValue={m.inputUsdPer1M}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== m.inputUsdPer1M) {
                            handleUpdatePricingModel(m, { inputUsdPer1M: v });
                          }
                        }}
                        className="w-20 px-2 py-1 rounded-lg border border-slate-200 text-right font-mono font-bold"
                      />
                    </td>
                    <td className="p-2.5 text-right">
                      <input
                        type="number"
                        step="0.01"
                        defaultValue={m.outputUsdPer1M}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== m.outputUsdPer1M) {
                            handleUpdatePricingModel(m, { outputUsdPer1M: v });
                          }
                        }}
                        className="w-20 px-2 py-1 rounded-lg border border-slate-200 text-right font-mono font-bold"
                      />
                    </td>
                    <td className="p-2.5 text-center">
                      <button
                        type="button"
                        disabled={savingModel === m.modelKey}
                        onClick={() => handleUpdatePricingModel(m, { isFreeTier: !m.isFreeTier })}
                        className={`px-3 py-1 rounded-full text-[11px] font-extrabold cursor-pointer transition ${
                          m.isFreeTier
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                        }`}
                      >
                        {m.isFreeTier ? 'Miễn phí (0đ)' : 'Trả phí (API)'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Tổng Token kỳ chọn</span>
              <Cpu className="w-4 h-4 text-[#008080]" />
            </div>
            <div className="text-2xl font-black text-[#0F2429] mt-1">
              {fmtNum(summary.totalTokens)}
            </div>
            <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold">
              <span className="text-sky-700">Input: {fmtCompact(summary.inputTokens)}</span>
              <span className="text-slate-300">•</span>
              <span className="text-indigo-700">Output: {fmtCompact(summary.outputTokens)}</span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Lượt gọi AI &amp; Độ trễ</span>
              <Activity className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1">
              {fmtNum(summary.totalCalls)} lượt
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              TB: <strong>{fmtNum(summary.avgTokensPerCall)}</strong> tok/lượt • Thành công:{' '}
              <strong className="text-emerald-700">{summary.successRatePct}%</strong>
              {summary.avgLatencyMs > 0 && ` • ${(summary.avgLatencyMs / 1000).toFixed(1)}s`}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-indigo-200 bg-indigo-50/30 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
              <span>
                {costMode === 'projected' ? 'Chi phí API dự phóng' : 'Chi phí API thực chi'}
              </span>
              <DollarSign className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-indigo-700 mt-1">
              {fmtNum(summary.activeCostVnd)}đ
            </div>
            <div className="mt-2 text-[11px] text-indigo-800/80">
              {fmtUsd(summary.activeCostUsd)} USD (tỷ giá {fmtNum(data.exchangeRateVnd)}đ)
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-emerald-200 bg-emerald-50/30 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
              <span>Biên lợi nhuận gộp (dự phóng)</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              {summary.grossMarginPct !== null ? `${summary.grossMarginPct}%` : '—'}
            </div>
            <div className="mt-2 text-[11px] text-emerald-900/80">
              Doanh thu ví: <strong>{fmtNum(summary.netRevenueVnd)}đ</strong> • API dự phóng:{' '}
              <strong>{fmtNum(summary.projectedCostVnd)}đ</strong>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Stacked Bar Chart */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Biểu đồ tiêu thụ Token theo thời gian (Múi giờ Việt Nam UTC+7)
            </h3>
            <p className="text-xs text-slate-500">
              Di chuột vào từng cột để xem chi tiết Input/Output token, số lượt gọi AI và chi phí tương ứng.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-xs bg-sky-500 inline-block" /> Input Token
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" /> Output Token
            </span>
          </div>
        </div>

        {/* Hover detail strip */}
        <div className="min-h-10 px-4 py-2 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          {hoveredBucket ? (
            <>
              <span className="font-black text-[#0F2429]">{hoveredBucket.fullLabel}</span>
              <div className="flex flex-wrap items-center gap-3 text-slate-700">
                <span>
                  Tổng: <strong className="text-[#0F2429]">{fmtNum(hoveredBucket.totalTokens)}</strong>
                </span>
                <span className="text-sky-700">Input: {fmtNum(hoveredBucket.inputTokens)}</span>
                <span className="text-indigo-700">Output: {fmtNum(hoveredBucket.outputTokens)}</span>
                <span>Lượt gọi: <strong>{hoveredBucket.calls}</strong></span>
                <span className="text-emerald-700 font-bold">
                  Chi phí: {fmtNum(hoveredBucket.costVnd)}đ ({fmtUsd(hoveredBucket.costUsd)})
                </span>
              </div>
            </>
          ) : (
            <span className="text-slate-400">
              Đưa chuột lên bất kỳ cột nào bên dưới để xem chi tiết từng mốc thời gian.
            </span>
          )}
        </div>

        {/* Chart Area */}
        <div className="w-full overflow-x-auto pb-2">
          <div className="min-w-[640px] h-56 flex items-end gap-1.5 pt-4 px-2 border-b border-slate-200">
            {series.map((b, idx) => {
              const totalH = b.totalTokens > 0 ? Math.max(4, Math.round((b.totalTokens / maxBucketTokens) * 180)) : 2;
              const outRatio = b.totalTokens > 0 ? b.outputTokens / b.totalTokens : 0;
              const outH = b.totalTokens > 0 ? Math.round(totalH * outRatio) : 0;
              const inH = Math.max(0, totalH - outH);
              const isHovered = hoveredIdx === idx;
              const showLabel =
                series.length <= 14 || idx % (series.length > 24 ? 3 : 2) === 0 || idx === series.length - 1;

              return (
                <div
                  key={b.key}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex-1 flex flex-col items-center justify-end gap-1 group cursor-pointer"
                >
                  <div
                    className={`w-full max-w-[34px] rounded-t-lg overflow-hidden flex flex-col justify-end transition-transform ${
                      isHovered ? 'scale-x-110 ring-2 ring-amber-400' : ''
                    }`}
                    style={{ height: `${totalH}px` }}
                  >
                    {b.totalTokens > 0 ? (
                      <>
                        <div className="w-full bg-indigo-600" style={{ height: `${outH}px` }} />
                        <div className="w-full bg-sky-500" style={{ height: `${inH}px` }} />
                      </>
                    ) : (
                      <div className="w-full h-full bg-slate-100" />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-bold whitespace-nowrap ${
                      isHovered ? 'text-[#0F2429]' : 'text-slate-400'
                    }`}
                  >
                    {showLabel ? b.label : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2-Column Analytical Breakdown: By AI Agent & By Model */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* AI Agent Efficiency Table (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#008080]" />
              Hiệu suất &amp; Mức ngốn Token theo từng AI Agent
            </h3>
            <p className="text-xs text-slate-500">
              Sắp xếp theo tổng token tiêu thụ để dễ phát hiện Agent cần rút gọn prompt hoặc tối ưu schema.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-left">
                  <th className="p-2.5 rounded-tl-xl">AI Agent / Tính năng</th>
                  <th className="p-2.5 text-right">Lượt</th>
                  <th className="p-2.5 text-right">Tổng Token</th>
                  <th className="p-2.5 text-right">TB / lượt</th>
                  <th className="p-2.5 text-right">Độ trễ</th>
                  <th className="p-2.5 text-right rounded-tr-xl">Chi phí</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.byAgent || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      Chưa có dữ liệu gọi AI trong khoảng thời gian này.
                    </td>
                  </tr>
                ) : (
                  (data?.byAgent || []).map((a) => (
                    <tr key={a.agent} className="hover:bg-slate-50">
                      <td className="p-2.5">
                        <div className="font-bold text-slate-900">{a.label}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-2">
                          <span>{a.group}</span>
                          <span>• {a.sharePct}% tổng</span>
                          {a.errorCalls > 0 && (
                            <span className="text-rose-600 font-bold">Lỗi {a.errorRatePct}%</span>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5 text-right font-semibold text-slate-700">{fmtNum(a.calls)}</td>
                      <td className="p-2.5 text-right font-black text-[#0F2429]">{fmtNum(a.totalTokens)}</td>
                      <td className="p-2.5 text-right font-semibold text-sky-700">
                        {fmtNum(a.avgTokensPerCall)}
                      </td>
                      <td className="p-2.5 text-right text-slate-500">
                        {a.avgLatencyMs > 0 ? `${(a.avgLatencyMs / 1000).toFixed(1)}s` : '—'}
                      </td>
                      <td className="p-2.5 text-right font-bold text-indigo-700">
                        {fmtNum(a.costVnd)}đ
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* By AI Model Table (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-600" />
              Phân bổ theo AI Model
            </h3>
            <p className="text-xs text-slate-500">
              Theo dõi tỷ trọng sử dụng giữa Gemini và OpenAI fallback.
            </p>
          </div>
          <div className="space-y-2.5">
            {(data?.byModel || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Chưa có dữ liệu Model.</p>
            ) : (
              (data?.byModel || []).map((m) => (
                <div key={m.model} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-black text-xs text-slate-900">{m.model}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">
                        {m.provider} • {fmtNum(m.calls)} lượt
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        m.isFreeTier
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {m.isFreeTier ? 'Free Tier' : 'Trả phí'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 rounded-full"
                      style={{ width: `${Math.max(2, m.sharePct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-[#0F2429]">
                      {fmtNum(m.totalTokens)} tok ({m.sharePct}%)
                    </span>
                    <span className="text-indigo-700">
                      {fmtNum(m.costVnd)}đ ({fmtUsd(m.costUsd)})
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Top Users Token Leaderboard */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#EF8823]" />
              Xếp hạng Tài khoản tiêu thụ Token (Top Active Users)
            </h3>
            <p className="text-xs text-slate-500">
              Bấm <strong>Xem lịch sử</strong> để mở chi tiết từng lần gọi AI của tài khoản đó.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500">
            {(data?.topUsers || []).length} tài khoản có phát sinh AI
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-left">
                <th className="p-3 rounded-tl-xl">#</th>
                <th className="p-3">Người dùng</th>
                <th className="p-3 text-right">Lượt AI</th>
                <th className="p-3 text-right">Input / Output</th>
                <th className="p-3 text-right">Tổng Token</th>
                <th className="p-3 text-right">Chi phí</th>
                <th className="p-3">Gần nhất</th>
                <th className="p-3 rounded-tr-xl text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.topUsers || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-400">
                    Chưa có tài khoản nào phát sinh token trong khoảng thời gian này.
                  </td>
                </tr>
              ) : (
                (data?.topUsers || []).map((u, i) => (
                  <tr key={u.userId || i} className="hover:bg-slate-50">
                    <td className="p-3 font-black text-slate-400">{i + 1}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{u.fullName}</div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="p-3 text-right font-bold text-slate-700">{fmtNum(u.calls)}</td>
                    <td className="p-3 text-right text-slate-500 whitespace-nowrap">
                      <span className="text-sky-700">{fmtCompact(u.inputTokens)}</span> /{' '}
                      <span className="text-indigo-700">{fmtCompact(u.outputTokens)}</span>
                    </td>
                    <td className="p-3 text-right font-black text-[#0F2429]">
                      {fmtNum(u.totalTokens)}{' '}
                      <span className="text-[10px] font-semibold text-slate-400">({u.sharePct}%)</span>
                    </td>
                    <td className="p-3 text-right font-bold text-indigo-700">
                      {fmtNum(u.costVnd)}đ
                    </td>
                    <td className="p-3 text-slate-500 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleString('vi-VN') : '—'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {u.userId && (
                        <button
                          type="button"
                          onClick={() => onInspectUserTokens?.(u.userId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Xem lịch sử
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
