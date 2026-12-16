/**
 * Client-side Deterministic Mathematical SVG Graph Plotter (đồng bộ 100% với server/secondary/mathGraphPlotter.js)
 * Dùng để render đồ thị hàm số siêu mịn (480 bước lấy mẫu) chuẩn SGK đen-trắng trên Web UI.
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

function formatTickNum(v) {
  if (!Number.isFinite(v)) return '';
  const rounded = Math.round(v * 100) / 100;
  if (Math.abs(rounded) < 1e-9) return '0';
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) {
    return String(Math.round(rounded)).replace('-', '−');
  }
  return String(rounded).replace('.', ',').replace('-', '−');
}

function buildEvaluator(spec) {
  const kind = String(spec.kind || 'cubic').toLowerCase();
  const a = num(spec.a, 1);
  const b = num(spec.b, 0);
  const c = num(spec.c, kind === 'cubic' ? -3 : kind === 'rational_1_1' ? 1 : 0);
  const d = num(spec.d, kind === 'cubic' ? 1 : kind === 'rational_1_1' ? -1 : 0);
  const m = num(spec.m, 1);
  const n = num(spec.n, -1);

  const asymptotes = { vertical: [], horizontal: [], oblique: [] };
  const autoPoints = [];

  let fn;
  if (kind === 'line') {
    fn = (x) => a * x + b;
    if (Math.abs(b) > 1e-6) autoPoints.push({ x: 0, y: b, dashed: false });
    if (Math.abs(a) > 1e-6 && Math.abs(b) > 1e-6) autoPoints.push({ x: -b / a, y: 0, dashed: false });
  } else if (kind === 'quadratic' || kind === 'parabola') {
    const ca = Math.abs(a) < 1e-9 ? 1 : a;
    fn = (x) => ca * x * x + b * x + c;
    const vx = -b / (2 * ca);
    const vy = fn(vx);
    autoPoints.push({ x: vx, y: vy, dashed: Math.abs(vx) > 1e-6 && Math.abs(vy) > 1e-6 });
    if (Math.abs(c) > 1e-6 && Math.abs(vx) > 1e-6) autoPoints.push({ x: 0, y: c, dashed: false });
  } else if (kind === 'quartic') {
    const ca = Math.abs(a) < 1e-9 ? 1 : a;
    fn = (x) => ca * x * x * x * x + b * x * x + c;
    autoPoints.push({ x: 0, y: c, dashed: false });
    const inner = -b / (2 * ca);
    if (inner > 1e-6) {
      const r = Math.sqrt(inner);
      autoPoints.push({ x: -r, y: fn(-r), dashed: true });
      autoPoints.push({ x: r, y: fn(r), dashed: true });
    }
  } else if (kind === 'rational_1_1') {
    const cc = Math.abs(c) < 1e-9 ? 1 : c;
    asymptotes.vertical.push(-d / cc);
    asymptotes.horizontal.push(a / cc);
    fn = (x) => {
      const denom = cc * x + d;
      return Math.abs(denom) < 1e-6 ? NaN : (a * x + b) / denom;
    };
    if (Math.abs(d) > 1e-6) {
      const y0 = b / d;
      if (Number.isFinite(y0) && Math.abs(y0) > 1e-6) autoPoints.push({ x: 0, y: y0, dashed: false });
    }
  } else if (kind === 'rational_2_1') {
    const cm = Math.abs(m) < 1e-9 ? 1 : m;
    asymptotes.vertical.push(-n / cm);
    const p = a / cm;
    const q = (b - p * n) / cm;
    const r = c - q * n;
    asymptotes.oblique.push({ slope: p, intercept: q });
    fn = (x) => {
      const denom = cm * x + n;
      return Math.abs(denom) < 1e-6 ? NaN : (a * x * x + b * x + c) / denom;
    };
    if (Math.abs(p) > 1e-9 && (r * cm) / p > 1e-6) {
      const delta = Math.sqrt((r * cm) / p);
      const x1 = (-n - delta) / cm;
      const x2 = (-n + delta) / cm;
      autoPoints.push({ x: x1, y: fn(x1), dashed: true });
      autoPoints.push({ x: x2, y: fn(x2), dashed: true });
    }
  } else {
    const ca = Math.abs(a) < 1e-9 ? 1 : a;
    fn = (x) => ca * x * x * x + b * x * x + c * x + d;
    const disc = 4 * b * b - 12 * ca * c;
    if (disc > 1e-6) {
      const sq = Math.sqrt(disc);
      const x1 = (-2 * b - sq) / (6 * ca);
      const x2 = (-2 * b + sq) / (6 * ca);
      autoPoints.push({ x: x1, y: fn(x1), dashed: Math.abs(x1) > 1e-6 && Math.abs(fn(x1)) > 1e-6 });
      autoPoints.push({ x: x2, y: fn(x2), dashed: Math.abs(x2) > 1e-6 && Math.abs(fn(x2)) > 1e-6 });
    }
    if (Math.abs(d) > 1e-6) autoPoints.push({ x: 0, y: d, dashed: false });
  }

  return { kind, fn, asymptotes, autoPoints };
}

function computeViewport(spec, asymptotes, points) {
  let xMin = spec.xMin !== undefined ? num(spec.xMin, -3.2) : null;
  let xMax = spec.xMax !== undefined ? num(spec.xMax, 3.2) : null;
  let yMin = spec.yMin !== undefined ? num(spec.yMin, -2.5) : null;
  let yMax = spec.yMax !== undefined ? num(spec.yMax, 4.2) : null;

  if (xMin === null || xMax === null || yMin === null || yMax === null) {
    const xs = [0, ...asymptotes.vertical, ...points.map((p) => p.x)].filter(Number.isFinite);
    const ys = [0, ...asymptotes.horizontal, ...points.map((p) => p.y)].filter(Number.isFinite);
    const minX = Math.min(...xs, -1.5);
    const maxX = Math.max(...xs, 1.5);
    const minY = Math.min(...ys, -1.2);
    const maxY = Math.max(...ys, 2.0);
    const padX = Math.max(1.2, (maxX - minX) * 0.45);
    const padY = Math.max(1.0, (maxY - minY) * 0.3);
    if (xMin === null) xMin = Math.max(-8, Math.floor((minX - padX) * 2) / 2);
    if (xMax === null) xMax = Math.min(8, Math.ceil((maxX + padX) * 2) / 2);
    if (yMin === null) yMin = Math.max(-10, Math.floor((minY - padY) * 2) / 2);
    if (yMax === null) yMax = Math.min(10, Math.ceil((maxY + padY) * 2) / 2);
  }
  if (xMax <= xMin + 1) { xMin = -3; xMax = 3; }
  if (yMax <= yMin + 1) { yMin = -2.5; yMax = 4; }
  return { xMin, xMax, yMin, yMax };
}

function sampleCurvePaths(fn, { xMin, xMax, yMin, yMax }, verticalAsymptotes, toX, toY) {
  const STEPS = 480;
  const dx = (xMax - xMin) / STEPS;
  const ySpan = yMax - yMin;
  const segments = [];
  let current = [];
  const flush = () => {
    if (current.length >= 2) segments.push(current);
    current = [];
  };

  let prevX = null;
  let prevY = null;
  for (let i = 0; i <= STEPS; i++) {
    const x = xMin + i * dx;
    if (prevX !== null && verticalAsymptotes.some((va) => (prevX - va) * (x - va) <= 0)) {
      flush();
      prevX = null;
      prevY = null;
    }
    const y = fn(x);
    if (!Number.isFinite(y)) {
      flush();
      prevX = null;
      prevY = null;
      continue;
    }
    const inBounds = y >= yMin && y <= yMax;
    const prevInBounds = prevY !== null && prevY >= yMin && prevY <= yMax;
    if (prevY !== null && Math.abs(y - prevY) > ySpan * 1.4) {
      flush();
    } else if (inBounds) {
      if (!prevInBounds && prevX !== null && prevY !== null) {
        const edgeY = prevY > yMax ? yMax : yMin;
        const t = (edgeY - prevY) / (y - prevY);
        if (t >= 0 && t <= 1) current.push([toX(prevX + t * (x - prevX)), toY(edgeY)]);
      }
      current.push([toX(x), toY(y)]);
    } else if (prevInBounds && prevX !== null && prevY !== null) {
      const edgeY = y > yMax ? yMax : yMin;
      const t = (edgeY - prevY) / (y - prevY);
      if (t >= 0 && t <= 1) current.push([toX(prevX + t * (x - prevX)), toY(edgeY)]);
      flush();
    }
    prevX = x;
    prevY = y;
  }
  flush();

  return segments.map((pts) =>
    pts.map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`).join(' ')
  );
}

export function renderMathGraphSvg(spec = {}) {
  const w = num(spec.width, 320);
  const h = num(spec.height, 260);
  const padL = 22;
  const padR = 26;
  const padT = 24;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const { fn, asymptotes, autoPoints } = buildEvaluator(spec);
  const customPts = Array.isArray(spec.annotations)
    ? spec.annotations
        .filter((pt) => pt && Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y)))
        .map((pt) => ({
          x: Number(pt.x),
          y: Number(pt.y),
          dashed: pt.dashed !== false,
          labelX: pt.labelX,
          labelY: pt.labelY
        }))
    : [];
  const points = customPts.length > 0 ? customPts : autoPoints;
  const vp = computeViewport(spec, asymptotes, points);
  const toX = (x) => padL + ((x - vp.xMin) / (vp.xMax - vp.xMin)) * plotW;
  const toY = (y) => padT + ((vp.yMax - y) / (vp.yMax - vp.yMin)) * plotH;

  const ox = toX(0);
  const oy = toY(0);
  const oxInView = ox >= padL && ox <= w - padR;
  const oyInView = oy >= padT && oy <= h - padB;
  const clipId = `gclip_ui_${Math.abs(Math.round((vp.xMin * 31 + vp.yMax * 17 + w) * 100))}`;

  const paths = sampleCurvePaths(fn, vp, asymptotes.vertical, toX, toY);
  const elements = [];

  if (spec.showGrid) {
    for (let gx = Math.ceil(vp.xMin); gx <= Math.floor(vp.xMax); gx++) {
      const px = toX(gx);
      elements.push(`<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${h - padB}" stroke="#e2e8f0" stroke-width="0.7"/>`);
    }
    for (let gy = Math.ceil(vp.yMin); gy <= Math.floor(vp.yMax); gy++) {
      const py = toY(gy);
      elements.push(`<line x1="${padL}" y1="${py.toFixed(1)}" x2="${w - padR}" y2="${py.toFixed(1)}" stroke="#e2e8f0" stroke-width="0.7"/>`);
    }
  }

  asymptotes.vertical.forEach((vx) => {
    if (vx > vp.xMin && vx < vp.xMax) {
      const px = toX(vx);
      elements.push(`<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${h - padB}" stroke="#334155" stroke-width="1.2" stroke-dasharray="5 4"/>`);
    }
  });
  asymptotes.horizontal.forEach((hy) => {
    if (hy > vp.yMin && hy < vp.yMax) {
      const py = toY(hy);
      elements.push(`<line x1="${padL}" y1="${py.toFixed(1)}" x2="${w - padR}" y2="${py.toFixed(1)}" stroke="#334155" stroke-width="1.2" stroke-dasharray="5 4"/>`);
    }
  });
  asymptotes.oblique.forEach(({ slope, intercept }) => {
    elements.push(
      `<line x1="${toX(vp.xMin).toFixed(1)}" y1="${toY(slope * vp.xMin + intercept).toFixed(1)}" x2="${toX(vp.xMax).toFixed(1)}" y2="${toY(slope * vp.xMax + intercept).toFixed(1)}" stroke="#334155" stroke-width="1.2" stroke-dasharray="5 4" clip-path="url(#${clipId})"/>`
    );
  });

  if (oyInView) {
    elements.push(`<line x1="${padL - 4}" y1="${oy.toFixed(1)}" x2="${w - padR + 10}" y2="${oy.toFixed(1)}" stroke="#000000" stroke-width="1.35" marker-end="url(#axisArrowUi)"/>`);
    elements.push(`<text x="${(w - padR + 8).toFixed(1)}" y="${(oy + 16).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">x</text>`);
  }
  if (oxInView) {
    elements.push(`<line x1="${ox.toFixed(1)}" y1="${h - padB + 4}" x2="${ox.toFixed(1)}" y2="${padT - 10}" stroke="#000000" stroke-width="1.35" marker-end="url(#axisArrowUi)"/>`);
    elements.push(`<text x="${(ox - 12).toFixed(1)}" y="${(padT - 4).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">y</text>`);
  }
  if (oxInView && oyInView) {
    elements.push(`<text x="${(ox - 10).toFixed(1)}" y="${(oy + 15).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#000000">O</text>`);
  }

  const placedX = new Set();
  const placedY = new Set();
  const addTickX = (xVal, customLabel, preferAbove = false) => {
    if (!oyInView || Math.abs(xVal) < 1e-6 || xVal <= vp.xMin + 0.1 || xVal >= vp.xMax - 0.1) return;
    const key = formatTickNum(xVal);
    if (placedX.has(key)) return;
    placedX.add(key);
    elements.push(`<text x="${toX(xVal).toFixed(1)}" y="${(preferAbove ? oy - 7 : oy + 15).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" fill="#000000">${esc(customLabel || key)}</text>`);
  };
  const addTickY = (yVal, customLabel, preferRight = false) => {
    if (!oxInView || Math.abs(yVal) < 1e-6 || yVal <= vp.yMin + 0.1 || yVal >= vp.yMax - 0.1) return;
    const key = formatTickNum(yVal);
    if (placedY.has(key)) return;
    placedY.add(key);
    elements.push(`<text x="${(preferRight ? ox + 10 : ox - 10).toFixed(1)}" y="${(toY(yVal) + 4).toFixed(1)}" text-anchor="${preferRight ? 'start' : 'end'}" font-family="Times New Roman, serif" font-size="13" fill="#000000">${esc(customLabel || key)}</text>`);
  };

  asymptotes.vertical.forEach((vx) => addTickX(vx, null, false));
  asymptotes.horizontal.forEach((hy) => addTickY(hy, null, false));
  points.forEach((pt) => {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
    if (pt.x < vp.xMin || pt.x > vp.xMax || pt.y < vp.yMin || pt.y > vp.yMax) return;
    const px = toX(pt.x);
    const py = toY(pt.y);
    if (pt.dashed && oxInView && oyInView) {
      if (Math.abs(pt.y) > 1e-6) {
        elements.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${oy.toFixed(1)}" stroke="#111827" stroke-width="1.15" stroke-dasharray="4 3"/>`);
      }
      if (Math.abs(pt.x) > 1e-6) {
        elements.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${ox.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#111827" stroke-width="1.15" stroke-dasharray="4 3"/>`);
      }
    }
    addTickX(pt.x, pt.labelX, pt.y < 0);
    addTickY(pt.y, pt.labelY, pt.x <= 0);
  });

  const curveMarkup = paths
    .map((dStr) => `<path d="${dStr}" fill="none" stroke="#000000" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#${clipId})"/>`)
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" class="mx-auto h-auto max-w-[320px] w-full bg-white">
    <defs>
      <marker id="axisArrowUi" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
        <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#000000"/>
      </marker>
      <clipPath id="${clipId}">
        <rect x="${padL - 2}" y="${padT - 2}" width="${plotW + 4}" height="${plotH + 4}"/>
      </clipPath>
    </defs>
    <rect width="${w}" height="${h}" fill="#ffffff"/>
    ${elements.join('\n')}
    ${curveMarkup}
  </svg>`;
}
