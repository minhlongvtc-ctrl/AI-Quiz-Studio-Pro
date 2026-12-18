const { Resvg } = require('@resvg/resvg-js');
const {
  renderMathGraphSvg,
  renderVariationTableSvg,
  renderStatChartSvg
} = require('./mathGraphPlotter');

/**
 * Deterministic Server-Side Vector Diagram Engine cho Cấp THCS (Lớp 6–9)
 * - Sinh SVG sạch 100% từ diagramSpec JSON (không bao giờ nhận SVG thô từ AI)
 * - Không chứa <script>, <foreignObject>, on*, hay external URL (chống XSS tuyệt đối)
 * - Xuất PNG 300 DPI qua @resvg/resvg-js để nhúng chuẩn in ấn vào .docx
 */

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * 1. Hệ trục tọa độ Oxy & Đồ thị hàm số bậc nhất y = ax + b hoặc parabol y = ax^2
 */
function renderCoordGraph(params = {}) {
  const kind = params.kind === 'parabola' || params.kind === 'quadratic' ? 'quadratic' : 'line';
  return renderMathGraphSvg({
    ...params,
    kind,
    showGrid: params.showGrid !== false
  });
}

/**
 * 2. Hình học phẳng 2D (Tam giác có đường cao / Đường tròn tâm O bán kính R)
 */
function renderGeometry2d(params = {}) {
  const w = 340;
  const h = 220;
  const shape = params.shape || 'triangle_altitude';

  if (shape === 'circle') {
    const r = 72;
    const cx = 170;
    const cy = 112;
    const rLabel = esc(params.radiusLabel || 'R');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#0f172a" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="2.5" fill="#0f172a"/>
      <line x1="${cx}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="#1c79c0" stroke-width="1.6"/>
      <line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="#64748b" stroke-width="1.2" stroke-dasharray="4 3"/>
      <text x="${cx - 14}" y="${cy - 6}" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">O</text>
      <text x="${cx + r / 2 - 4}" y="${cy - 8}" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#1c79c0">${rLabel}</text>
      <text x="${cx + r + 8}" y="${cy + 4}" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">A</text>
      <text x="${cx - r - 18}" y="${cy + 4}" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">B</text>
    </svg>`;
  }

  // Mặc định: Tam giác ABC có đường cao AH vuông góc BC
  const lblA = esc(params.topLabel || 'A');
  const lblB = esc(params.leftLabel || 'B');
  const lblC = esc(params.rightLabel || 'C');
  const lblH = esc(params.footLabel || 'H');
  const baseText = esc(params.baseText || '');
  const heightText = esc(params.heightText || '');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
    <polygon points="145,32 55,180 285,180" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    <line x1="145" y1="32" x2="145" y2="180" stroke="#1c79c0" stroke-width="1.6" stroke-dasharray="5 4"/>
    <polyline points="145,168 157,168 157,180" fill="none" stroke="#1c79c0" stroke-width="1.4"/>
    <text x="140" y="24" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">${lblA}</text>
    <text x="38" y="190" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">${lblB}</text>
    <text x="292" y="190" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">${lblC}</text>
    <text x="140" y="198" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#1c79c0">${lblH}</text>
    ${heightText ? `<text x="152" y="112" font-family="Times New Roman, serif" font-size="13" fill="#1c79c0">${heightText}</text>` : ''}
    ${baseText ? `<text x="195" y="198" font-family="Times New Roman, serif" font-size="13" fill="#334155">${baseText}</text>` : ''}
  </svg>`;
}

/**
 * 3. Hình khối 3D (Hình trụ / Hình nón / Hình chóp tứ giác đều có nét khuất)
 */
function renderGeometry3d(params = {}) {
  const w = 320;
  const h = 220;
  const solid = params.solid || 'cylinder';
  const hLabel = esc(params.heightLabel || 'h');
  const rLabel = esc(params.radiusLabel || 'r');

  if (solid === 'cone') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
      <ellipse cx="160" cy="175" rx="75" ry="20" fill="none" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="5 4"/>
      <path d="M 85 175 A 75 20 0 0 0 235 175" fill="none" stroke="#0f172a" stroke-width="2"/>
      <line x1="160" y1="30" x2="85" y2="175" stroke="#0f172a" stroke-width="2"/>
      <line x1="160" y1="30" x2="235" y2="175" stroke="#0f172a" stroke-width="2"/>
      <line x1="160" y1="30" x2="160" y2="175" stroke="#1c79c0" stroke-width="1.6" stroke-dasharray="4 3"/>
      <line x1="160" y1="175" x2="235" y2="175" stroke="#1c79c0" stroke-width="1.6"/>
      <text x="155" y="22" font-family="Times New Roman, serif" font-weight="bold" font-size="14" fill="#0f172a">S</text>
      <text x="166" y="110" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#1c79c0">${hLabel}</text>
      <text x="195" y="170" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#1c79c0">${rLabel}</text>
    </svg>`;
  }

  // Mặc định: Hình trụ đứng
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
    <ellipse cx="160" cy="52" rx="72" ry="18" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    <ellipse cx="160" cy="172" rx="72" ry="18" fill="none" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="5 4"/>
    <path d="M 88 172 A 72 18 0 0 0 232 172" fill="none" stroke="#0f172a" stroke-width="2"/>
    <line x1="88" y1="52" x2="88" y2="172" stroke="#0f172a" stroke-width="2"/>
    <line x1="232" y1="52" x2="232" y2="172" stroke="#0f172a" stroke-width="2"/>
    <line x1="160" y1="52" x2="160" y2="172" stroke="#1c79c0" stroke-width="1.4" stroke-dasharray="4 3"/>
    <line x1="160" y1="52" x2="232" y2="52" stroke="#1c79c0" stroke-width="1.6"/>
    <text x="194" y="47" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#1c79c0">${rLabel}</text>
    <text x="242" y="116" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#0f172a">${hLabel}</text>
  </svg>`;
}

/**
 * 4. Sơ đồ mạch điện Vật lí (Nguồn điện, khóa K, R1, R2 nối tiếp hoặc song song, Ampe kế)
 */
function renderCircuitDc(params = {}) {
  const w = 360;
  const h = 210;
  const topology = params.topology === 'parallel' ? 'parallel' : 'series';
  const r1 = esc(params.r1 || 'R₁');
  const r2 = esc(params.r2 || 'R₂');
  const uLabel = esc(params.source || 'U');

  if (topology === 'parallel') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
      <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
      <!-- Dây mạch ngoài -->
      <polyline points="60,165 60,75 110,75" fill="none" stroke="#0f172a" stroke-width="2"/>
      <polyline points="260,75 300,75 300,165 195,165" fill="none" stroke="#0f172a" stroke-width="2"/>
      <line x1="60" y1="165" x2="165" y2="165" stroke="#0f172a" stroke-width="2"/>
      <!-- Nguồn điện -->
      <line x1="165" y1="148" x2="165" y2="182" stroke="#0f172a" stroke-width="2.4"/>
      <line x1="178" y1="156" x2="178" y2="174" stroke="#0f172a" stroke-width="3.6"/>
      <line x1="178" y1="165" x2="195" y2="165" stroke="#0f172a" stroke-width="2"/>
      <text x="166" y="198" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">${uLabel}</text>
      <!-- Nhánh R1 trên -->
      <polyline points="110,75 110,45 145,45" fill="none" stroke="#0f172a" stroke-width="2"/>
      <rect x="145" y="33" width="80" height="24" fill="#ffffff" stroke="#1c79c0" stroke-width="2"/>
      <text x="176" y="49" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#1c79c0">${r1}</text>
      <polyline points="225,45 260,45 260,75" fill="none" stroke="#0f172a" stroke-width="2"/>
      <!-- Nhánh R2 dưới -->
      <polyline points="110,75 110,105 145,105" fill="none" stroke="#0f172a" stroke-width="2"/>
      <rect x="145" y="93" width="80" height="24" fill="#ffffff" stroke="#1c79c0" stroke-width="2"/>
      <text x="176" y="109" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#1c79c0">${r2}</text>
      <polyline points="225,105 260,105 260,75" fill="none" stroke="#0f172a" stroke-width="2"/>
      <!-- Ampe kế -->
      <circle cx="85" cy="165" r="14" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
      <text x="80" y="170" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">A</text>
    </svg>`;
  }

  // Nối tiếp R1 nt R2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
    <polyline points="55,155 55,55 100,55" fill="none" stroke="#0f172a" stroke-width="2"/>
    <rect x="100" y="43" width="70" height="24" fill="#ffffff" stroke="#1c79c0" stroke-width="2"/>
    <text x="128" y="59" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#1c79c0">${r1}</text>
    <line x1="170" y1="55" x2="200" y2="55" stroke="#0f172a" stroke-width="2"/>
    <rect x="200" y="43" width="70" height="24" fill="#ffffff" stroke="#1c79c0" stroke-width="2"/>
    <text x="228" y="59" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#1c79c0">${r2}</text>
    <polyline points="270,55 305,55 305,155 198,155" fill="none" stroke="#0f172a" stroke-width="2"/>
    <line x1="55" y1="155" x2="168" y2="155" stroke="#0f172a" stroke-width="2"/>
    <!-- Nguồn điện -->
    <line x1="168" y1="138" x2="168" y2="172" stroke="#0f172a" stroke-width="2.4"/>
    <line x1="181" y1="146" x2="181" y2="164" stroke="#0f172a" stroke-width="3.6"/>
    <line x1="181" y1="155" x2="198" y2="155" stroke="#0f172a" stroke-width="2"/>
    <text x="168" y="190" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">${uLabel}</text>
    <!-- Ampe kế -->
    <circle cx="95" cy="155" r="14" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
    <text x="90" y="160" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">A</text>
  </svg>`;
}

/**
 * 5. Quang học: Thấu kính hội tụ / phân kì + trục chính + tiêu điểm F, F' + vật sáng AB
 */
function renderOpticsLens(params = {}) {
  const w = 360;
  const h = 200;
  const isDiverging = params.lensType === 'diverging';
  const cx = 180;
  const cy = 110;
  const f = 60;

  const lensEnds = isDiverging
    ? `<polyline points="${cx - 10},32 ${cx},42 ${cx + 10},32" fill="none" stroke="#1c79c0" stroke-width="2"/>
       <polyline points="${cx - 10},188 ${cx},178 ${cx + 10},188" fill="none" stroke="#1c79c0" stroke-width="2"/>`
    : `<polyline points="${cx - 10},44 ${cx},32 ${cx + 10},44" fill="none" stroke="#1c79c0" stroke-width="2"/>
       <polyline points="${cx - 10},176 ${cx},188 ${cx + 10},176" fill="none" stroke="#1c79c0" stroke-width="2"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
    <!-- Trục chính -->
    <line x1="20" y1="${cy}" x2="${w - 20}" y2="${cy}" stroke="#0f172a" stroke-width="1.4"/>
    <!-- Thấu kính -->
    <line x1="${cx}" y1="32" x2="${cx}" y2="188" stroke="#1c79c0" stroke-width="2.4"/>
    ${lensEnds}
    <!-- Tiêu điểm F và F' -->
    <circle cx="${cx - f}" cy="${cy}" r="3" fill="#0f172a"/>
    <text x="${cx - f - 5}" y="${cy + 18}" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">F</text>
    <circle cx="${cx + f}" cy="${cy}" r="3" fill="#0f172a"/>
    <text x="${cx + f - 5}" y="${cy + 18}" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">F'</text>
    <text x="${cx + 6}" y="${cy + 16}" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#0f172a">O</text>
    <!-- Vật sáng AB -->
    <line x1="75" y1="${cy}" x2="75" y2="${cy - 45}" stroke="#ef4444" stroke-width="2.2"/>
    <polyline points="70,${cy - 37} 75,${cy - 45} 80,${cy - 37}" fill="none" stroke="#ef4444" stroke-width="2"/>
    <text x="68" y="${cy + 18}" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#ef4444">A</text>
    <text x="68" y="${cy - 50}" font-family="Times New Roman, serif" font-weight="bold" font-size="13" fill="#ef4444">B</text>
  </svg>`;
}

/**
 * 6. Biểu đồ thống kê (Toán 6–9 & THPT & Địa lí — chuẩn đen-trắng sắc nét)
 */
function renderStatChart(params = {}) {
  return renderStatChartSvg(params);
}

/**
 * 7. Đồ thị hàm bậc 3 (Giải tích 12): y = a*x^3 + b*x^2 + c*x + d
 */
function renderCubicGraph(params = {}) {
  return renderMathGraphSvg({
    ...params,
    kind: params.kind || 'cubic'
  });
}

/**
 * 8. Đồ thị dao động điều hòa / sóng cơ hình sin (Vật lí 11–12)
 */
function renderWaveOscillation(params = {}) {
  const w = 360;
  const h = 210;
  const ox = 42;
  const oy = h / 2 + 4;
  const ampPx = 56;
  const ampLabel = esc(params.amplitudeLabel || 'A');
  const periodLabel = esc(params.periodLabel || 'T');
  const xLabel = esc(params.xLabel || 't');
  const yLabel = esc(params.yLabel || 'x');

  const pts = [];
  for (let px = 0; px <= 280; px += 4) {
    const theta = (px / 140) * Math.PI * 2;
    const py = oy - Math.sin(theta) * ampPx;
    pts.push(`${(ox + px).toFixed(1)},${py.toFixed(1)}`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="#ffffff" rx="8"/>
    <defs>
      <marker id="arrowW" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a"/>
      </marker>
    </defs>
    <line x1="${ox}" y1="${oy - ampPx}" x2="${w - 22}" y2="${oy - ampPx}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="4 3"/>
    <line x1="${ox}" y1="${oy + ampPx}" x2="${w - 22}" y2="${oy + ampPx}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="4 3"/>
    <line x1="22" y1="${oy}" x2="${w - 16}" y2="${oy}" stroke="#0f172a" stroke-width="1.5" marker-end="url(#arrowW)"/>
    <line x1="${ox}" y1="${h - 14}" x2="${ox}" y2="16" stroke="#0f172a" stroke-width="1.5" marker-end="url(#arrowW)"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="#1c79c0" stroke-width="2.4"/>
    <text x="${ox - 20}" y="${oy - ampPx + 4}" font-family="Times New Roman, serif" font-weight="bold" font-size="12" fill="#0f172a">+${ampLabel}</text>
    <text x="${ox - 22}" y="${oy + ampPx + 4}" font-family="Times New Roman, serif" font-weight="bold" font-size="12" fill="#0f172a">-${ampLabel}</text>
    <text x="${ox + 136}" y="${oy + 16}" font-family="Times New Roman, serif" font-weight="bold" font-size="12" fill="#1c79c0">${periodLabel}</text>
    <text x="${w - 18}" y="${oy + 15}" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#0f172a">${xLabel}</text>
    <text x="${ox + 8}" y="22" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#0f172a">${yLabel}</text>
  </svg>`;
}

/**
 * 9. Bảng Biến Thiên (BBT) & Bảng Xét Dấu chuẩn SGK Toán Việt Nam (Mục 5.3 TieuChuanDeThiTHPT.md)
 */
function renderVariationTable(params = {}) {
  return renderVariationTableSvg(params);
}

function renderDiagramSvg(diagramSpec) {
  if (!diagramSpec || typeof diagramSpec !== 'object') return null;
  const params = diagramSpec.params || {};
  switch (diagramSpec.type) {
    case 'coord_graph':
      return renderCoordGraph(params);
    case 'geometry_2d':
      return renderGeometry2d(params);
    case 'geometry_3d':
      return renderGeometry3d(params);
    case 'circuit_dc':
      return renderCircuitDc(params);
    case 'optics_lens':
      return renderOpticsLens(params);
    case 'stat_chart':
      return renderStatChart(params);
    case 'cubic_graph':
      return renderCubicGraph(params);
    case 'rational_graph':
      return renderMathGraphSvg({ ...params, kind: params.kind || 'rational_1_1' });
    case 'function_graph':
      return renderMathGraphSvg(params);
    case 'wave_oscillation':
      return renderWaveOscillation(params);
    case 'variation_table':
      return renderVariationTable(params);
    default:
      return null;
  }
}

/**
 * Chuyển SVG sang PNG độ phân giải in ấn (300 DPI tương đương scale 2.5x) bằng @resvg/resvg-js
 */
function renderDiagramPngBuffer(diagramSpec) {
  const svg = renderDiagramSvg(diagramSpec);
  if (!svg) return null;
  const isBbt = diagramSpec?.type === 'variation_table';
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: isBbt ? 3 : 2.5 },
    background: '#ffffff',
    font: {
      loadSystemFonts: true,
      defaultFontFamily: 'Times New Roman'
    }
  });
  const pngData = resvg.render();
  return {
    buffer: pngData.asPng(),
    widthPx: isBbt ? 460 : 210,
    heightPx: isBbt ? 165 : 145
  };
}

module.exports = {
  renderDiagramSvg,
  renderDiagramPngBuffer
};
