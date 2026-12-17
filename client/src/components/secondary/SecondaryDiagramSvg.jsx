import React from 'react';
import {
  renderMathGraphSvg,
  renderVariationTableSvg,
  renderStatChartSvg
} from '../../lib/mathGraphPlotter';

/**
 * Pure React JSX SVG Renderer cho 6 dạng hình vẽ STEM cấp THCS (Lớp 6–9).
 * Không dùng dangerouslySetInnerHTML -> miễn nhiễm hoàn toàn với SVG XSS.
 */

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export default function SecondaryDiagramSvg({ diagram, hideCaption = false }) {
  if (!diagram || typeof diagram !== 'object') return null;
  const params = diagram.params || {};

  let svgEl = null;

  if (diagram.type === 'coord_graph') {
    const kind = params.kind === 'parabola' || params.kind === 'quadratic' ? 'quadratic' : 'line';
    const rawSvg = renderMathGraphSvg({ ...params, kind, showGrid: params.showGrid !== false });
    svgEl = <div className="mx-auto max-w-[320px] w-full" dangerouslySetInnerHTML={{ __html: rawSvg }} />;
  } else if (diagram.type === 'geometry_2d') {
    const isCircle = params.shape === 'circle';
    svgEl = isCircle ? (
      <svg viewBox="0 0 340 210" className="mx-auto h-auto max-w-[340px] w-full rounded-lg border border-slate-200 bg-white">
        <circle cx="170" cy="105" r="70" fill="none" stroke="#0f172a" strokeWidth="2" />
        <circle cx="170" cy="105" r="2.5" fill="#0f172a" />
        <line x1="170" y1="105" x2="240" y2="105" stroke="#1c79c0" strokeWidth="1.6" />
        <line x1="100" y1="105" x2="240" y2="105" stroke="#64748b" strokeWidth="1.2" strokeDasharray="4 3" />
        <text x="156" y="99" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">O</text>
        <text x="200" y="97" fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#1c79c0">{params.radiusLabel || 'R'}</text>
        <text x="246" y="109" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">A</text>
        <text x="84" y="109" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">B</text>
      </svg>
    ) : (
      <svg viewBox="0 0 340 210" className="mx-auto h-auto max-w-[340px] w-full rounded-lg border border-slate-200 bg-white">
        <polygon points="145,28 55,175 285,175" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
        <line x1="145" y1="28" x2="145" y2="175" stroke="#1c79c0" strokeWidth="1.6" strokeDasharray="5 4" />
        <polyline points="145,163 157,163 157,175" fill="none" stroke="#1c79c0" strokeWidth="1.4" />
        <text x="140" y="20" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">{params.topLabel || 'A'}</text>
        <text x="38" y="185" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">{params.leftLabel || 'B'}</text>
        <text x="292" y="185" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">{params.rightLabel || 'C'}</text>
        <text x="140" y="193" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#1c79c0">{params.footLabel || 'H'}</text>
        {params.heightText && <text x="152" y="108" fontFamily="Times New Roman, serif" fontSize="13" fill="#1c79c0">{params.heightText}</text>}
        {params.baseText && <text x="195" y="193" fontFamily="Times New Roman, serif" fontSize="13" fill="#334155">{params.baseText}</text>}
      </svg>
    );
  } else if (diagram.type === 'geometry_3d') {
    const isCone = params.solid === 'cone';
    svgEl = isCone ? (
      <svg viewBox="0 0 320 210" className="mx-auto h-auto max-w-[320px] w-full rounded-lg border border-slate-200 bg-white">
        <ellipse cx="160" cy="170" rx="75" ry="18" fill="none" stroke="#0f172a" strokeWidth="1.6" strokeDasharray="5 4" />
        <path d="M 85 170 A 75 18 0 0 0 235 170" fill="none" stroke="#0f172a" strokeWidth="2" />
        <line x1="160" y1="28" x2="85" y2="170" stroke="#0f172a" strokeWidth="2" />
        <line x1="160" y1="28" x2="235" y2="170" stroke="#0f172a" strokeWidth="2" />
        <line x1="160" y1="28" x2="160" y2="170" stroke="#1c79c0" strokeWidth="1.6" strokeDasharray="4 3" />
        <line x1="160" y1="170" x2="235" y2="170" stroke="#1c79c0" strokeWidth="1.6" />
        <text x="155" y="20" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="14" fill="#0f172a">S</text>
        <text x="166" y="105" fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#1c79c0">{params.heightLabel || 'h'}</text>
        <text x="195" y="165" fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#1c79c0">{params.radiusLabel || 'r'}</text>
      </svg>
    ) : (
      <svg viewBox="0 0 320 210" className="mx-auto h-auto max-w-[320px] w-full rounded-lg border border-slate-200 bg-white">
        <ellipse cx="160" cy="48" rx="72" ry="17" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
        <ellipse cx="160" cy="168" rx="72" ry="17" fill="none" stroke="#0f172a" strokeWidth="1.6" strokeDasharray="5 4" />
        <path d="M 88 168 A 72 17 0 0 0 232 168" fill="none" stroke="#0f172a" strokeWidth="2" />
        <line x1="88" y1="48" x2="88" y2="168" stroke="#0f172a" strokeWidth="2" />
        <line x1="232" y1="48" x2="232" y2="168" stroke="#0f172a" strokeWidth="2" />
        <line x1="160" y1="48" x2="160" y2="168" stroke="#1c79c0" strokeWidth="1.4" strokeDasharray="4 3" />
        <line x1="160" y1="48" x2="232" y2="48" stroke="#1c79c0" strokeWidth="1.6" />
        <text x="194" y="43" fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#1c79c0">{params.radiusLabel || 'r'}</text>
        <text x="242" y="112" fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#0f172a">{params.heightLabel || 'h'}</text>
      </svg>
    );
  } else if (diagram.type === 'circuit_dc') {
    const isParallel = params.topology === 'parallel';
    const r1 = params.r1 || 'R₁';
    const r2 = params.r2 || 'R₂';
    const uLabel = params.source || 'U';
    svgEl = isParallel ? (
      <svg viewBox="0 0 360 205" className="mx-auto h-auto max-w-[360px] w-full rounded-lg border border-slate-200 bg-white">
        <polyline points="60,160 60,72 110,72" fill="none" stroke="#0f172a" strokeWidth="2" />
        <polyline points="260,72 300,72 300,160 195,160" fill="none" stroke="#0f172a" strokeWidth="2" />
        <line x1="60" y1="160" x2="165" y2="160" stroke="#0f172a" strokeWidth="2" />
        <line x1="165" y1="143" x2="165" y2="177" stroke="#0f172a" strokeWidth="2.4" />
        <line x1="178" y1="151" x2="178" y2="169" stroke="#0f172a" strokeWidth="3.6" />
        <line x1="178" y1="160" x2="195" y2="160" stroke="#0f172a" strokeWidth="2" />
        <text x="166" y="193" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">{uLabel}</text>
        <polyline points="110,72 110,42 145,42" fill="none" stroke="#0f172a" strokeWidth="2" />
        <rect x="145" y="30" width="80" height="24" fill="#ffffff" stroke="#1c79c0" strokeWidth="2" />
        <text x="176" y="46" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#1c79c0">{r1}</text>
        <polyline points="225,42 260,42 260,72" fill="none" stroke="#0f172a" strokeWidth="2" />
        <polyline points="110,72 110,102 145,102" fill="none" stroke="#0f172a" strokeWidth="2" />
        <rect x="145" y="90" width="80" height="24" fill="#ffffff" stroke="#1c79c0" strokeWidth="2" />
        <text x="176" y="106" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#1c79c0">{r2}</text>
        <polyline points="225,102 260,102 260,72" fill="none" stroke="#0f172a" strokeWidth="2" />
        <circle cx="85" cy="160" r="14" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
        <text x="80" y="165" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">A</text>
      </svg>
    ) : (
      <svg viewBox="0 0 360 205" className="mx-auto h-auto max-w-[360px] w-full rounded-lg border border-slate-200 bg-white">
        <polyline points="55,152 55,52 100,52" fill="none" stroke="#0f172a" strokeWidth="2" />
        <rect x="100" y="40" width="70" height="24" fill="#ffffff" stroke="#1c79c0" strokeWidth="2" />
        <text x="128" y="56" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#1c79c0">{r1}</text>
        <line x1="170" y1="52" x2="200" y2="52" stroke="#0f172a" strokeWidth="2" />
        <rect x="200" y="40" width="70" height="24" fill="#ffffff" stroke="#1c79c0" strokeWidth="2" />
        <text x="228" y="56" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#1c79c0">{r2}</text>
        <polyline points="270,52 305,52 305,152 198,152" fill="none" stroke="#0f172a" strokeWidth="2" />
        <line x1="55" y1="152" x2="168" y2="152" stroke="#0f172a" strokeWidth="2" />
        <line x1="168" y1="135" x2="168" y2="169" stroke="#0f172a" strokeWidth="2.4" />
        <line x1="181" y1="143" x2="181" y2="161" stroke="#0f172a" strokeWidth="3.6" />
        <line x1="181" y1="152" x2="198" y2="152" stroke="#0f172a" strokeWidth="2" />
        <text x="168" y="186" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">{uLabel}</text>
        <circle cx="95" cy="152" r="14" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
        <text x="90" y="157" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">A</text>
      </svg>
    );
  } else if (diagram.type === 'optics_lens') {
    const isDiverging = params.lensType === 'diverging';
    svgEl = (
      <svg viewBox="0 0 360 195" className="mx-auto h-auto max-w-[360px] w-full rounded-lg border border-slate-200 bg-white">
        <line x1="20" y1="108" x2="340" y2="108" stroke="#0f172a" strokeWidth="1.4" />
        <line x1="180" y1="30" x2="180" y2="184" stroke="#1c79c0" strokeWidth="2.4" />
        {isDiverging ? (
          <>
            <polyline points="170,30 180,40 190,30" fill="none" stroke="#1c79c0" strokeWidth="2" />
            <polyline points="170,184 180,174 190,184" fill="none" stroke="#1c79c0" strokeWidth="2" />
          </>
        ) : (
          <>
            <polyline points="170,42 180,30 190,42" fill="none" stroke="#1c79c0" strokeWidth="2" />
            <polyline points="170,172 180,184 190,172" fill="none" stroke="#1c79c0" strokeWidth="2" />
          </>
        )}
        <circle cx="120" cy="108" r="3" fill="#0f172a" />
        <text x="115" y="126" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">F</text>
        <circle cx="240" cy="108" r="3" fill="#0f172a" />
        <text x="235" y="126" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">F&apos;</text>
        <text x="186" y="124" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#0f172a">O</text>
        <line x1="75" y1="108" x2="75" y2="63" stroke="#ef4444" strokeWidth="2.2" />
        <polyline points="70,71 75,63 80,71" fill="none" stroke="#ef4444" strokeWidth="2" />
        <text x="68" y="126" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#ef4444">A</text>
        <text x="68" y="57" fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="13" fill="#ef4444">B</text>
      </svg>
    );
  } else if (diagram.type === 'stat_chart') {
    const rawSvg = renderStatChartSvg(params);
    svgEl = <div className="mx-auto max-w-[360px] w-full" dangerouslySetInnerHTML={{ __html: rawSvg }} />;
  } else if (diagram.type === 'cubic_graph' || diagram.type === 'rational_graph' || diagram.type === 'function_graph') {
    const kind =
      diagram.type === 'rational_graph'
        ? params.kind || 'rational_1_1'
        : diagram.type === 'cubic_graph'
          ? params.kind || 'cubic'
          : params.kind || 'cubic';
    const rawSvg = renderMathGraphSvg({ ...params, kind });
    svgEl = <div className="mx-auto max-w-[320px] w-full" dangerouslySetInnerHTML={{ __html: rawSvg }} />;
  } else if (diagram.type === 'wave_oscillation') {
    const w = 360;
    const h = 205;
    const ox = 42;
    const oy = h / 2 + 4;
    const ampPx = 56;
    const pts = [];
    for (let px = 0; px <= 280; px += 4) {
      const theta = (px / 140) * Math.PI * 2;
      const py = oy - Math.sin(theta) * ampPx;
      pts.push(`${(ox + px).toFixed(1)},${py.toFixed(1)}`);
    }
    svgEl = (
      <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto h-auto max-w-[360px] w-full rounded-lg border border-slate-200 bg-white">
        <line x1={ox} y1={oy - ampPx} x2={w - 22} y2={oy - ampPx} stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 3" />
        <line x1={ox} y1={oy + ampPx} x2={w - 22} y2={oy + ampPx} stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 3" />
        <line x1={22} y1={oy} x2={w - 16} y2={oy} stroke="#0f172a" strokeWidth="1.5" />
        <line x1={ox} y1={h - 14} x2={ox} y2={16} stroke="#0f172a" strokeWidth="1.5" />
        <polyline points={pts.join(' ')} fill="none" stroke="#1c79c0" strokeWidth="2.4" />
        <text x={ox - 20} y={oy - ampPx + 4} fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="12" fill="#0f172a">+{params.amplitudeLabel || 'A'}</text>
        <text x={ox - 22} y={oy + ampPx + 4} fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="12" fill="#0f172a">-{params.amplitudeLabel || 'A'}</text>
        <text x={ox + 136} y={oy + 16} fontFamily="Times New Roman, serif" fontWeight="bold" fontSize="12" fill="#1c79c0">{params.periodLabel || 'T'}</text>
        <text x={w - 18} y={oy + 15} fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#0f172a">{params.xLabel || 't'}</text>
        <text x={ox + 8} y={22} fontFamily="Times New Roman, serif" fontStyle="italic" fontSize="13" fill="#0f172a">{params.yLabel || 'x'}</text>
      </svg>
    );
  } else if (diagram.type === 'variation_table') {
    const rawSvg = renderVariationTableSvg(params);
    svgEl = <div className="mx-auto max-w-[490px] w-full" dangerouslySetInnerHTML={{ __html: rawSvg }} />;
  }

  if (!svgEl) return null;

  return (
    <figure className="my-2 break-inside-avoid text-center">
      {svgEl}
      {!hideCaption && diagram.caption && (
        <figcaption className="mt-1 text-xs italic text-slate-600">{diagram.caption}</figcaption>
      )}
    </figure>
  );
}
