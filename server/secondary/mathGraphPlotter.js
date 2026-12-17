/**
 * Deterministic Mathematical SVG Graph & Variation Table Plotter (Chuẩn SGK Toán Việt Nam — CTGDPT 2018)
 * - Giải ngược hệ số đại số chính xác từ đặc trưng hình học quan sát được (cực trị, đỉnh, tiệm cận, điểm đi qua)
 *   thay vì tin vào AI tự nhẩm hệ số (a, b, c, d).
 * - Hỗ trợ toàn diện:
 *   + cubic, quadratic/parabola, quartic, rational_1_1, rational_2_1, line
 *   + exp (hàm mũ), log (hàm logarit), trig (sin/cos/tan)
 *   + absMode ('outer' = |f(x)|, 'inner' = f(|x|))
 *   + spline / freeform (Fritsch–Carlson monotone cubic Hermite qua chính xác mọi điểm cực trị & điểm có nhãn)
 *   + extraCurves (nhiều đường trên cùng hệ trục: y = m, tiếp tuyến, g(x)...)
 *   + shadedRegions (tô gạch chéo đen-trắng miền diện tích tích phân)
 * - Bộ chống đè nhãn tọa độ theo Bounding-Box (không đè lên đường gióng, trục hay nhau).
 * - Bảng Biến Thiên (renderVariationTableSvg) chuẩn SGK đen-trắng (hỗ trợ 2 hàng xét dấu / 3 hàng BBT,
 *   vạch đôi ||, miền gạch chéo ngoài tập xác định, phân số, mũi tên căn chuẩn không cắt chữ).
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

function finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Chuẩn hóa chuỗi nhãn toán học sang Unicode gọn đẹp cho SVG Times New Roman
 */
function formatMathLabel(raw) {
  if (raw === null || raw === undefined) return '';
  let s = String(raw).trim();
  if (!s) return '';
  s = s
    .replace(/^\$+|\$+$/g, '')
    .replace(/\\dfrac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√$1')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\infty/g, '∞')
    .replace(/\+inf(inity)?/gi, '+∞')
    .replace(/-inf(inity)?/gi, '−∞')
    .replace(/\\left|\\right/g, '')
    .replace(/^-/, '−')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

function formatTickNum(v) {
  if (!Number.isFinite(v)) return '';
  const rounded = Math.round(v * 100) / 100;
  if (Math.abs(rounded) < 1e-9) return '0';
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) {
    return String(Math.round(rounded)).replace('-', '−');
  }
  // Nhận diện các phân số đơn giản quen thuộc (1/2, 1/3, 2/3, 1/4, 3/4, 3/2, 5/2...)
  const sign = rounded < 0 ? '−' : '';
  const abs = Math.abs(rounded);
  for (const denom of [2, 3, 4]) {
    const numer = Math.round(abs * denom);
    if (Math.abs(abs - numer / denom) < 1e-2 && numer % denom !== 0) {
      return `${sign}${numer}/${denom}`;
    }
  }
  return String(rounded).replace('.', ',').replace('-', '−');
}

/**
 * Giải hệ phương trình tuyến tính n×n (khử Gauss có chọn trụ)
 */
function solveLinearSystem(matrix, rhs) {
  const n = rhs.length;
  const A = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > maxAbs) {
        maxAbs = Math.abs(A[r][col]);
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    for (let c = col; c <= n; c++) A[col][c] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c <= n; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }
  return A.map((row) => row[n]);
}

function normalizePointsList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((p) => {
      if (!p || typeof p !== 'object') return null;
      const x = finiteOrNull(p.x);
      const y = finiteOrNull(p.y);
      if (x === null || y === null) return null;
      return {
        x,
        y,
        type: p.type ? String(p.type).toLowerCase() : 'point',
        dashed: p.dashed,
        dashedX: p.dashedX,
        dashedY: p.dashedY,
        labelX: p.labelX !== undefined ? String(p.labelX) : undefined,
        labelY: p.labelY !== undefined ? String(p.labelY) : undefined,
        pointLabel: p.pointLabel ? String(p.pointLabel) : undefined,
        dot: p.dot ? String(p.dot) : undefined
      };
    })
    .filter(Boolean);
}

/**
 * Xây dựng hàm nội suy Fritsch–Carlson monotone cubic Hermite (trơn C^1, bảo toàn tuyệt đối cực trị)
 */
function buildMonotoneSplineFn(rawControlPoints, { leftEnd = 'auto', rightEnd = 'auto' } = {}) {
  // Sắp xếp theo x tăng dần & gộp các điểm trùng x
  const sorted = [...rawControlPoints]
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.x - b.x);

  const pts = [];
  for (const p of sorted) {
    if (pts.length > 0 && Math.abs(p.x - pts[pts.length - 1].x) < 1e-4) {
      // Ưu tiên điểm có đánh dấu max/min
      if (p.type === 'max' || p.type === 'min') {
        pts[pts.length - 1] = p;
      }
    } else {
      pts.push(p);
    }
  }

  if (pts.length === 0) return () => NaN;
  if (pts.length === 1) return () => pts[0].y;

  const n = pts.length;
  const h = [];
  const delta = [];
  for (let i = 0; i < n - 1; i++) {
    h[i] = pts[i + 1].x - pts[i].x;
    delta[i] = (pts[i + 1].y - pts[i].y) / h[i];
  }

  // Tính tiếp tuyến m[i] theo Fritsch–Carlson
  const m = new Array(n).fill(0);
  m[0] = delta[0];
  m[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  // Ép đạo hàm bằng 0 tại các điểm được đánh dấu cực đại / cực tiểu
  for (let i = 0; i < n; i++) {
    if (pts[i].type === 'max' || pts[i].type === 'min') {
      m[i] = 0;
    }
  }

  // Tinh chỉnh điều kiện đơn điệu Fritsch–Carlson trên từng đoạn để tuyệt đối không vồng quá cực trị
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(delta[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = m[i] / delta[i];
      const beta = m[i + 1] / delta[i];
      const r2 = alpha * alpha + beta * beta;
      if (r2 > 9) {
        const tau = 3 / Math.sqrt(r2);
        m[i] = tau * alpha * delta[i];
        m[i + 1] = tau * beta * delta[i];
      }
    }
  }

  // Suy luận chiều mở rộng tự nhiên ở 2 biên trái & phải
  const inferLeftCurvature = () => {
    if (leftEnd === 'up') return 1;
    if (leftEnd === 'down') return -1;
    if (leftEnd === 'flat') return 0;
    if (pts[0].type === 'max') return -1;
    if (pts[0].type === 'min') return 1;
    return 0;
  };
  const inferRightCurvature = () => {
    if (rightEnd === 'up') return 1;
    if (rightEnd === 'down') return -1;
    if (rightEnd === 'flat') return 0;
    if (pts[n - 1].type === 'max') return -1;
    if (pts[n - 1].type === 'min') return 1;
    return 0;
  };

  const leftCurv = inferLeftCurvature();
  const rightCurv = inferRightCurvature();
  const typicalSlope = Math.max(
    0.8,
    ...delta.map((d) => Math.abs(d)).filter(Number.isFinite)
  );

  return (x) => {
    if (x < pts[0].x) {
      const dx = x - pts[0].x; // âm
      if (leftCurv !== 0) {
        const k = Math.min(2.5, Math.max(0.7, typicalSlope * 0.65));
        return pts[0].y + m[0] * dx + leftCurv * k * dx * dx;
      }
      return pts[0].y + m[0] * dx;
    }
    if (x > pts[n - 1].x) {
      const dx = x - pts[n - 1].x; // dương
      if (rightCurv !== 0) {
        const k = Math.min(2.5, Math.max(0.7, typicalSlope * 0.65));
        return pts[n - 1].y + m[n - 1] * dx + rightCurv * k * dx * dx;
      }
      return pts[n - 1].y + m[n - 1] * dx;
    }

    // Tìm đoạn chứa x
    let lo = 0;
    let hi = n - 2;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (x > pts[mid + 1].x) lo = mid + 1;
      else hi = mid;
    }
    const i = lo;
    const t = (x - pts[i].x) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * pts[i].y + h10 * h[i] * m[i] + h01 * pts[i + 1].y + h11 * h[i] * m[i + 1];
  };
}

/**
 * Giải ngược hệ số toán học từ đặc trưng hình học (extrema, vertex, asymptotes, throughPoints)
 * giúp loại bỏ hoàn toàn sai số do AI tự nhẩm hệ số (a, b, c, d).
 */
function resolveGeometricSpec(rawSpec = {}) {
  const spec = { ...rawSpec };
  const kind = String(spec.kind || 'cubic').toLowerCase();
  const extrema = normalizePointsList(spec.extrema);
  const throughPoints = normalizePointsList(spec.throughPoints);
  const controlPoints = normalizePointsList(spec.controlPoints);

  if (kind === 'cubic') {
    if (extrema.length >= 2) {
      const e1 = extrema[0];
      const e2 = extrema[1];
      if (Math.abs(e1.x - e2.x) > 1e-4) {
        const s = e1.x + e2.x;
        const p = e1.x * e2.x;
        const g = (x) => x * x * x - 1.5 * s * x * x + 3 * p * x;
        const dg = g(e1.x) - g(e2.x);
        if (Math.abs(dg) > 1e-8) {
          const a = (e1.y - e2.y) / dg;
          const b = -1.5 * a * s;
          const c = 3 * a * p;
          const d = e1.y - a * g(e1.x);

          // Kiểm tra độ khớp với các throughPoints có nhãn (VD: giao Oy (0, 1))
          const evalCubic = (x) => a * x * x * x + b * x * x + c * x + d;
          const maxErr = throughPoints.reduce(
            (mx, pt) => Math.max(mx, Math.abs(evalCubic(pt.x) - pt.y)),
            0
          );

          // Nếu đa thức bậc 3 thuần khớp sát mọi điểm có nhãn -> dùng bậc 3 chính xác
          // Nếu ảnh là đường cong bất đối xứng không thể khớp bậc 3 thuần -> chuyển sang monotone spline qua chính xác tất cả các điểm!
          if (throughPoints.length === 0 || maxErr <= 0.45) {
            spec.a = a;
            spec.b = b;
            spec.c = c;
            spec.d = d;
            spec._solvedBy = 'cubic_extrema';
          } else {
            const merged = [
              ...extrema.map((e, i) => ({
                ...e,
                type:
                  e.type === 'max' || e.type === 'min'
                    ? e.type
                    : i === 0
                      ? e1.y > e2.y
                        ? 'max'
                        : 'min'
                      : e2.y > e1.y
                        ? 'max'
                        : 'min'
              })),
              ...throughPoints
            ];
            spec.kind = 'spline';
            spec.controlPoints = merged;
            spec._solvedBy = 'cubic_fallback_spline';
          }
        }
      }
    } else if (throughPoints.length >= 4) {
      const pts4 = throughPoints.slice(0, 4);
      const M = pts4.map((pt) => [pt.x ** 3, pt.x ** 2, pt.x, 1]);
      const rhs = pts4.map((pt) => pt.y);
      const sol = solveLinearSystem(M, rhs);
      if (sol && Math.abs(sol[0]) > 1e-6) {
        [spec.a, spec.b, spec.c, spec.d] = sol;
        spec._solvedBy = 'cubic_4pts';
      }
    }
  } else if (kind === 'quadratic' || kind === 'parabola') {
    const vertex =
      (spec.vertex && finiteOrNull(spec.vertex.x) !== null && finiteOrNull(spec.vertex.y) !== null
        ? { x: Number(spec.vertex.x), y: Number(spec.vertex.y) }
        : null) || (extrema.length >= 1 ? extrema[0] : null);
    if (vertex) {
      const other = throughPoints.find((pt) => Math.abs(pt.x - vertex.x) > 1e-4);
      if (other) {
        const dx = other.x - vertex.x;
        const a = (other.y - vertex.y) / (dx * dx);
        spec.a = a;
        spec.b = -2 * a * vertex.x;
        spec.c = a * vertex.x * vertex.x + vertex.y;
        spec._solvedBy = 'quadratic_vertex_pt';
      } else if (finiteOrNull(spec.a) !== null) {
        const a = Number(spec.a);
        spec.b = -2 * a * vertex.x;
        spec.c = a * vertex.x * vertex.x + vertex.y;
        spec._solvedBy = 'quadratic_vertex_a';
      }
    } else if (throughPoints.length >= 3) {
      const pts3 = throughPoints.slice(0, 3);
      const M = pts3.map((pt) => [pt.x * pt.x, pt.x, 1]);
      const rhs = pts3.map((pt) => pt.y);
      const sol = solveLinearSystem(M, rhs);
      if (sol) {
        [spec.a, spec.b, spec.c] = sol;
        spec._solvedBy = 'quadratic_3pts';
      }
    }
  } else if (kind === 'quartic') {
    // Hàm trùng phương y = a*x^4 + b*x^2 + c
    const centerPt =
      extrema.find((e) => Math.abs(e.x) < 1e-4) ||
      throughPoints.find((p) => Math.abs(p.x) < 1e-4);
    const sideExtrema = extrema.filter((e) => Math.abs(e.x) > 1e-4);
    if (centerPt && sideExtrema.length >= 1) {
      const cVal = centerPt.y;
      const r =
        sideExtrema.reduce((acc, e) => acc + Math.abs(e.x), 0) / sideExtrema.length;
      const ySide =
        sideExtrema.reduce((acc, e) => acc + e.y, 0) / sideExtrema.length;
      const r4 = r ** 4;
      if (r4 > 1e-8) {
        const a = (cVal - ySide) / r4;
        const b = -2 * a * r * r;
        spec.a = a;
        spec.b = b;
        spec.c = cVal;
        spec._solvedBy = 'quartic_extrema';
      }
    }
  } else if (kind === 'rational_1_1') {
    const va = finiteOrNull(spec.verticalAsymptote);
    const ha = finiteOrNull(spec.horizontalAsymptote);
    if (va !== null && ha !== null) {
      const validPts = throughPoints.filter(
        (pt) => Math.abs(pt.x - va) > 1e-4 && Math.abs(pt.y - ha) > 1e-4
      );
      let k = null;
      if (validPts.length > 0) {
        k =
          validPts.reduce((acc, pt) => acc + (pt.y - ha) * (pt.x - va), 0) /
          validPts.length;
      } else if (spec.monotonicity === 'increasing') {
        k = -1;
      } else if (spec.monotonicity === 'decreasing') {
        k = 1;
      }
      if (k !== null && Math.abs(k) > 1e-6) {
        // y = ha + k / (x - va) = (ha*x + (k - ha*va)) / (x - va)
        spec.a = ha;
        spec.b = k - ha * va;
        spec.c = 1;
        spec.d = -va;
        spec._solvedBy = 'rational_1_1_asymptotes';
      }
    }
  } else if (kind === 'rational_2_1') {
    const va = finiteOrNull(spec.verticalAsymptote);
    const ob = spec.obliqueAsymptote;
    const p = ob ? finiteOrNull(ob.slope) : null;
    const q = ob ? finiteOrNull(ob.intercept) : null;
    if (va !== null && p !== null && q !== null) {
      let k = null;
      const validEx = extrema.find((e) => Math.abs(e.x - va) > 1e-4);
      const validPts = throughPoints.filter((pt) => Math.abs(pt.x - va) > 1e-4);
      if (validPts.length > 0) {
        k =
          validPts.reduce(
            (acc, pt) => acc + (pt.y - (p * pt.x + q)) * (pt.x - va),
            0
          ) / validPts.length;
      } else if (validEx) {
        const dx = validEx.x - va;
        // Từ cực trị f'(xe)=0 => k = p * dx^2; đối chiếu với ye nếu có
        const kFromY = (validEx.y - (p * validEx.x + q)) * dx;
        k = Math.abs(kFromY) > 1e-6 ? kFromY : p * dx * dx;
      }
      if (k !== null && Math.abs(k) > 1e-6) {
        // y = px + q + k/(x - va) = (p*x^2 + (q - p*va)*x + (k - q*va)) / (x - va)
        spec.a = p;
        spec.b = q - p * va;
        spec.c = k - q * va;
        spec.m = 1;
        spec.n = -va;
        spec._solvedBy = 'rational_2_1_asymptotes';
      }
    }
  } else if (kind === 'line') {
    if (throughPoints.length >= 2) {
      const p1 = throughPoints[0];
      const p2 = throughPoints[1];
      if (Math.abs(p2.x - p1.x) > 1e-6) {
        const a = (p2.y - p1.y) / (p2.x - p1.x);
        spec.a = a;
        spec.b = p1.y - a * p1.x;
        spec._solvedBy = 'line_2pts';
      }
    }
  } else if (kind === 'exp') {
    // y = scale * base^(kx * x) + yShift
    const yShift = finiteOrNull(spec.horizontalAsymptote) ?? finiteOrNull(spec.yShift) ?? 0;
    if (finiteOrNull(spec.base) === null && throughPoints.length >= 2) {
      const p0 = throughPoints.find((pt) => Math.abs(pt.x) < 1e-4);
      const p1 = throughPoints.find((pt) => Math.abs(pt.x) > 1e-4);
      if (p0 && p1 && (p0.y - yShift) * (p1.y - yShift) > 0) {
        const scale = p0.y - yShift;
        const ratio = (p1.y - yShift) / scale;
        const base = Math.pow(ratio, 1 / p1.x);
        if (Number.isFinite(base) && base > 0 && Math.abs(base - 1) > 1e-4) {
          spec.base = base;
          spec.scale = scale;
          spec.yShift = yShift;
          spec.kx = 1;
          spec._solvedBy = 'exp_2pts';
        }
      }
    }
  } else if (kind === 'log') {
    // y = scale * log_base(kx*(x - xShift)) + yShift
    const xShift = finiteOrNull(spec.verticalAsymptote) ?? finiteOrNull(spec.xShift) ?? 0;
    if (finiteOrNull(spec.base) === null && throughPoints.length >= 1) {
      const pt = throughPoints.find((p) => p.x - xShift > 1e-4 && Math.abs(p.x - xShift - 1) > 1e-4 && Math.abs(p.y) > 1e-4);
      if (pt) {
        const base = Math.pow(pt.x - xShift, 1 / pt.y);
        if (Number.isFinite(base) && base > 0 && Math.abs(base - 1) > 1e-4) {
          spec.base = base;
          spec.xShift = xShift;
          spec.scale = 1;
          spec.kx = 1;
          spec.yShift = 0;
          spec._solvedBy = 'log_pt';
        }
      }
    }
  } else if (kind === 'spline' || kind === 'freeform') {
    if (controlPoints.length === 0 && (extrema.length > 0 || throughPoints.length > 0)) {
      spec.controlPoints = [...extrema, ...throughPoints];
    }
  }

  return spec;
}

function buildEvaluator(rawSpec = {}) {
  const spec = resolveGeometricSpec(rawSpec);
  const kind = String(spec.kind || 'cubic').toLowerCase();
  const a = num(spec.a, 1);
  const b = num(spec.b, 0);
  const c = num(spec.c, kind === 'cubic' ? -3 : kind === 'rational_1_1' ? 1 : 0);
  const d = num(spec.d, kind === 'cubic' ? 1 : kind === 'rational_1_1' ? -1 : 0);
  const m = num(spec.m, 1);
  const n = num(spec.n, -1);

  const asymptotes = { vertical: [], horizontal: [], oblique: [] };
  const autoPoints = []; // { x, y, dashed }

  let baseFn;
  if (kind === 'line') {
    baseFn = (x) => a * x + b;
    if (Math.abs(b) > 1e-6) autoPoints.push({ x: 0, y: b, dashed: false });
    if (Math.abs(a) > 1e-6 && Math.abs(b) > 1e-6) autoPoints.push({ x: -b / a, y: 0, dashed: false });
  } else if (kind === 'quadratic' || kind === 'parabola') {
    const ca = Math.abs(a) < 1e-9 ? 1 : a;
    baseFn = (x) => ca * x * x + b * x + c;
    const vx = -b / (2 * ca);
    const vy = baseFn(vx);
    autoPoints.push({ x: vx, y: vy, dashed: Math.abs(vx) > 1e-6 && Math.abs(vy) > 1e-6 });
    if (Math.abs(c) > 1e-6 && Math.abs(vx) > 1e-6) autoPoints.push({ x: 0, y: c, dashed: false });
  } else if (kind === 'quartic') {
    const ca = Math.abs(a) < 1e-9 ? 1 : a;
    baseFn = (x) => ca * x * x * x * x + b * x * x + c;
    autoPoints.push({ x: 0, y: c, dashed: false });
    const inner = -b / (2 * ca);
    if (inner > 1e-6) {
      const r = Math.sqrt(inner);
      autoPoints.push({ x: -r, y: baseFn(-r), dashed: true });
      autoPoints.push({ x: r, y: baseFn(r), dashed: true });
    }
  } else if (kind === 'rational_1_1') {
    const cc = Math.abs(c) < 1e-9 ? 1 : c;
    const xAsym = -d / cc;
    const yAsym = a / cc;
    asymptotes.vertical.push(xAsym);
    asymptotes.horizontal.push(yAsym);
    baseFn = (x) => {
      const denom = cc * x + d;
      if (Math.abs(denom) < 1e-6) return NaN;
      return (a * x + b) / denom;
    };
    if (Math.abs(d) > 1e-6) {
      const y0 = b / d;
      if (Number.isFinite(y0) && Math.abs(y0) > 1e-6) autoPoints.push({ x: 0, y: y0, dashed: false });
    }
    if (Math.abs(a) > 1e-6) {
      const x0 = -b / a;
      if (Number.isFinite(x0) && Math.abs(x0) > 1e-6 && Math.abs(x0 - xAsym) > 1e-4) {
        autoPoints.push({ x: x0, y: 0, dashed: false });
      }
    }
  } else if (kind === 'rational_2_1') {
    const cm = Math.abs(m) < 1e-9 ? 1 : m;
    const xAsym = -n / cm;
    asymptotes.vertical.push(xAsym);
    const p = a / cm;
    const q = (b - p * n) / cm;
    const r = c - q * n;
    asymptotes.oblique.push({ slope: p, intercept: q });
    baseFn = (x) => {
      const denom = cm * x + n;
      if (Math.abs(denom) < 1e-6) return NaN;
      return (a * x * x + b * x + c) / denom;
    };
    if (Math.abs(p) > 1e-9 && (r * cm) / p > 1e-6) {
      const delta = Math.sqrt((r * cm) / p);
      const x1 = (-n - delta) / cm;
      const x2 = (-n + delta) / cm;
      autoPoints.push({ x: x1, y: baseFn(x1), dashed: true });
      autoPoints.push({ x: x2, y: baseFn(x2), dashed: true });
    }
  } else if (kind === 'exp') {
    const base = num(spec.base, 2);
    const safeBase = base > 0 && Math.abs(base - 1) > 1e-6 ? base : 2;
    const scale = num(spec.scale, 1);
    const kx = num(spec.kx, 1);
    const xShift = num(spec.xShift, 0);
    const yShift = num(spec.yShift, 0);
    if (Math.abs(yShift) > 1e-6) asymptotes.horizontal.push(yShift);
    baseFn = (x) => scale * Math.pow(safeBase, kx * (x - xShift)) + yShift;
    autoPoints.push({ x: xShift, y: scale + yShift, dashed: Math.abs(xShift) > 1e-6 });
  } else if (kind === 'log') {
    const base = num(spec.base, 2);
    const safeBase = base > 0 && Math.abs(base - 1) > 1e-6 ? base : 2;
    const scale = num(spec.scale, 1);
    const kx = num(spec.kx, 1) || 1;
    const xShift = num(spec.xShift, 0);
    const yShift = num(spec.yShift, 0);
    if (Math.abs(xShift) > 1e-6) asymptotes.vertical.push(xShift);
    const lnBase = Math.log(safeBase);
    baseFn = (x) => {
      const arg = kx * (x - xShift);
      if (arg <= 1e-6) return NaN;
      return scale * (Math.log(arg) / lnBase) + yShift;
    };
    autoPoints.push({ x: xShift + 1 / kx, y: yShift, dashed: Math.abs(yShift) > 1e-6 });
  } else if (kind === 'trig') {
    const trigFn = String(spec.trigFn || 'sin').toLowerCase();
    const amp = num(spec.amplitude ?? spec.a, 1);
    const omega = num(spec.omega ?? spec.b, 1) || 1;
    const phase = num(spec.phase ?? spec.c, 0);
    const yShift = num(spec.yShift ?? spec.d, 0);
    baseFn = (x) => {
      const arg = omega * x + phase;
      if (trigFn === 'cos') return amp * Math.cos(arg) + yShift;
      if (trigFn === 'tan') {
        const cv = Math.cos(arg);
        if (Math.abs(cv) < 1e-3) return NaN;
        return amp * Math.tan(arg) + yShift;
      }
      return amp * Math.sin(arg) + yShift;
    };
  } else if (kind === 'spline' || kind === 'freeform') {
    const cPts = normalizePointsList(spec.controlPoints);
    baseFn = buildMonotoneSplineFn(cPts, {
      leftEnd: spec.leftEnd || 'auto',
      rightEnd: spec.rightEnd || 'auto'
    });
    cPts.forEach((pt) => {
      autoPoints.push({
        x: pt.x,
        y: pt.y,
        dashed: pt.dashed !== undefined ? pt.dashed : Math.abs(pt.x) > 1e-6 && Math.abs(pt.y) > 1e-6,
        labelX: pt.labelX,
        labelY: pt.labelY,
        pointLabel: pt.pointLabel,
        dot: pt.dot
      });
    });
  } else {
    // cubic: y = ax^3 + bx^2 + cx + d
    const ca = Math.abs(a) < 1e-9 ? 1 : a;
    baseFn = (x) => ca * x * x * x + b * x * x + c * x + d;
    const disc = 4 * b * b - 12 * ca * c;
    if (disc > 1e-6) {
      const sq = Math.sqrt(disc);
      const x1 = (-2 * b - sq) / (6 * ca);
      const x2 = (-2 * b + sq) / (6 * ca);
      autoPoints.push({ x: x1, y: baseFn(x1), dashed: Math.abs(x1) > 1e-6 && Math.abs(baseFn(x1)) > 1e-6 });
      autoPoints.push({ x: x2, y: baseFn(x2), dashed: Math.abs(x2) > 1e-6 && Math.abs(baseFn(x2)) > 1e-6 });
    }
    if (Math.abs(d) > 1e-6) {
      autoPoints.push({ x: 0, y: d, dashed: false });
    }
  }

  // Bổ sung tiệm cận người dùng/AI khai báo thêm (nếu chưa có)
  if (Array.isArray(spec.extraAsymptotes?.vertical)) {
    spec.extraAsymptotes.vertical.forEach((v) => {
      const nVal = finiteOrNull(v);
      if (nVal !== null && !asymptotes.vertical.some((e) => Math.abs(e - nVal) < 1e-4)) {
        asymptotes.vertical.push(nVal);
      }
    });
  }
  if (Array.isArray(spec.extraAsymptotes?.horizontal)) {
    spec.extraAsymptotes.horizontal.forEach((v) => {
      const nVal = finiteOrNull(v);
      if (nVal !== null && !asymptotes.horizontal.some((e) => Math.abs(e - nVal) < 1e-4)) {
        asymptotes.horizontal.push(nVal);
      }
    });
  }

  // Hỗ trợ hàm chứa trị tuyệt đối |f(x)| hoặc f(|x|)
  const absMode = String(spec.absMode || 'none').toLowerCase();
  let fn = baseFn;
  if (absMode === 'outer') {
    fn = (x) => {
      const y = baseFn(x);
      return Number.isFinite(y) ? Math.abs(y) : NaN;
    };
  } else if (absMode === 'inner') {
    fn = (x) => baseFn(Math.abs(x));
  }

  return { kind, fn, asymptotes, autoPoints, resolvedSpec: spec };
}

function computeViewport(spec, asymptotes, points) {
  let xMin = finiteOrNull(spec.xMin);
  let xMax = finiteOrNull(spec.xMax);
  let yMin = finiteOrNull(spec.yMin);
  let yMax = finiteOrNull(spec.yMax);

  if (xMin === null || xMax === null || yMin === null || yMax === null) {
    const xs = [0, ...asymptotes.vertical, ...points.map((p) => p.x)].filter(Number.isFinite);
    const ys = [0, ...asymptotes.horizontal, ...points.map((p) => p.y)].filter(Number.isFinite);
    const minX = Math.min(...xs, -1.5);
    const maxX = Math.max(...xs, 1.5);
    const minY = Math.min(...ys, -1.2);
    const maxY = Math.max(...ys, 2.0);
    const padX = Math.max(1.2, (maxX - minX) * 0.42);
    const padY = Math.max(1.0, (maxY - minY) * 0.32);
    if (xMin === null) xMin = Math.max(-10, Math.floor((minX - padX) * 2) / 2);
    if (xMax === null) xMax = Math.min(10, Math.ceil((maxX + padX) * 2) / 2);
    if (yMin === null) yMin = Math.max(-12, Math.floor((minY - padY) * 2) / 2);
    if (yMax === null) yMax = Math.min(12, Math.ceil((maxY + padY) * 2) / 2);
  }

  if (xMax <= xMin + 0.8) {
    xMin = -3;
    xMax = 3;
  }
  if (yMax <= yMin + 0.8) {
    yMin = -2.5;
    yMax = 4;
  }

  return { xMin, xMax, yMin, yMax };
}

/**
 * Lấy mẫu mật độ siêu mịn (540 bước) + nội suy cắt biên chính xác, tự tách nhánh tại tiệm cận đứng
 */
function sampleCurvePaths(fn, { xMin, xMax, yMin, yMax }, verticalAsymptotes, toX, toY) {
  const STEPS = 540;
  const dx = (xMax - xMin) / STEPS;
  const ySpan = yMax - yMin;
  const segments = [];
  const sampledPx = []; // dùng cho bộ chống đè nhãn
  let current = [];

  const flush = () => {
    if (current.length >= 2) segments.push(current);
    current = [];
  };

  let prevX = null;
  let prevY = null;

  for (let i = 0; i <= STEPS; i++) {
    const x = xMin + i * dx;
    const crossedAsym =
      prevX !== null && verticalAsymptotes.some((va) => (prevX - va) * (x - va) <= 0);
    if (crossedAsym) {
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
        if (t >= 0 && t <= 1) {
          const edgeX = prevX + t * (x - prevX);
          current.push([toX(edgeX), toY(edgeY)]);
        }
      }
      const px = toX(x);
      const py = toY(y);
      current.push([px, py]);
      if (i % 6 === 0) sampledPx.push([px, py]);
    } else if (prevInBounds && prevX !== null && prevY !== null) {
      const edgeY = y > yMax ? yMax : yMin;
      const t = (edgeY - prevY) / (y - prevY);
      if (t >= 0 && t <= 1) {
        const edgeX = prevX + t * (x - prevX);
        current.push([toX(edgeX), toY(edgeY)]);
      }
      flush();
    }

    prevX = x;
    prevY = y;
  }
  flush();

  const paths = segments.map((pts) =>
    pts
      .map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`)
      .join(' ')
  );
  return { paths, sampledPx };
}

/**
 * Kiểm tra va chạm hộp chữ nhật (AABB) + đoạn thẳng để đặt nhãn không bao giờ đè lên nhau hoặc đè đường gióng
 */
function boxesOverlap(a, b, margin = 2) {
  return !(
    a.x + a.w + margin <= b.x ||
    b.x + b.w + margin <= a.x ||
    a.y + a.h + margin <= b.y ||
    b.y + b.h + margin <= a.y
  );
}

function segmentHitsBox(seg, box) {
  const minX = Math.min(seg.x1, seg.x2);
  const maxX = Math.max(seg.x1, seg.x2);
  const minY = Math.min(seg.y1, seg.y2);
  const maxY = Math.max(seg.y1, seg.y2);
  // Kiểm tra nhanh cho đoạn ngang hoặc dọc (đường gióng, trục, tiệm cận)
  if (Math.abs(seg.x1 - seg.x2) < 1) {
    return seg.x1 >= box.x - 1 && seg.x1 <= box.x + box.w + 1 && maxY >= box.y && minY <= box.y + box.h;
  }
  if (Math.abs(seg.y1 - seg.y2) < 1) {
    return seg.y1 >= box.y - 1 && seg.y1 <= box.y + box.h + 1 && maxX >= box.x && minX <= box.x + box.w;
  }
  return maxX >= box.x && minX <= box.x + box.w && maxY >= box.y && minY <= box.y + box.h;
}

/**
 * Dựng SVG đồ thị hàm số chuẩn SGK Việt Nam (mượt tuyệt đối, đen-trắng in ấn sắc nét, chống đè nhãn)
 */
function renderMathGraphSvg(spec = {}, options = {}) {
  const w = num(spec.width, 320);
  const h = num(spec.height, 260);
  const padL = 24;
  const padR = 26;
  const padT = 24;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const primary = buildEvaluator(spec);
  const extraEvaluators = Array.isArray(spec.extraCurves)
    ? spec.extraCurves.filter((ec) => ec && typeof ec === 'object').map((ec) => ({
        spec: ec,
        eval: buildEvaluator(ec)
      }))
    : [];

  // Gộp điểm tự động với annotations (nếu AI chỉ định annotations rõ ràng thì ưu tiên annotations)
  const customPts = normalizePointsList(spec.annotations).map((pt) => ({
    ...pt,
    dashed: pt.dashed !== undefined ? Boolean(pt.dashed) : Math.abs(pt.x) > 1e-6 && Math.abs(pt.y) > 1e-6
  }));

  // Nếu có extrema / throughPoints mà annotations trống -> dựng điểm nhãn tự động từ chúng
  const geomFallbackPts = [
    ...normalizePointsList(spec.extrema).map((pt) => ({
      ...pt,
      dashed: pt.dashed !== undefined ? Boolean(pt.dashed) : Math.abs(pt.x) > 1e-6 && Math.abs(pt.y) > 1e-6
    })),
    ...normalizePointsList(spec.throughPoints).map((pt) => ({
      ...pt,
      dashed: pt.dashed !== undefined ? Boolean(pt.dashed) : Math.abs(pt.x) > 1e-6 && Math.abs(pt.y) > 1e-6
    }))
  ];

  const points =
    customPts.length > 0
      ? customPts
      : geomFallbackPts.length > 0
        ? geomFallbackPts
        : primary.autoPoints;

  const allAsymptotes = {
    vertical: [
      ...primary.asymptotes.vertical,
      ...extraEvaluators.flatMap((e) => e.eval.asymptotes.vertical)
    ],
    horizontal: [
      ...primary.asymptotes.horizontal,
      ...extraEvaluators.flatMap((e) => e.eval.asymptotes.horizontal)
    ],
    oblique: [
      ...primary.asymptotes.oblique,
      ...extraEvaluators.flatMap((e) => e.eval.asymptotes.oblique)
    ]
  };

  const vp = computeViewport(spec, allAsymptotes, points);
  const toX = (x) => padL + ((x - vp.xMin) / (vp.xMax - vp.xMin)) * plotW;
  const toY = (y) => padT + ((vp.yMax - y) / (vp.yMax - vp.yMin)) * plotH;

  const ox = toX(0);
  const oy = toY(0);
  const oxInView = ox >= padL && ox <= w - padR;
  const oyInView = oy >= padT && oy <= h - padB;
  const uidPrefix = options.idPrefix || 'g';
  const uidHash = Math.abs(
    Math.round((vp.xMin * 31 + vp.yMax * 17 + w * 7 + points.length * 13 + (spec.a || 1) * 19) * 100)
  );
  const clipId = `${uidPrefix}clip_${uidHash}`;
  const arrowId = `${uidPrefix}arrow_${uidHash}`;
  const hatchId = `${uidPrefix}hatch_${uidHash}`;

  const primarySample = sampleCurvePaths(primary.fn, vp, primary.asymptotes.vertical, toX, toY);
  const extraSamples = extraEvaluators.map((ex) => ({
    spec: ex.spec,
    sample: sampleCurvePaths(ex.eval.fn, vp, ex.eval.asymptotes.vertical, toX, toY),
    fn: ex.eval.fn
  }));

  const allCurvePx = [
    ...primarySample.sampledPx,
    ...extraSamples.flatMap((s) => s.sample.sampledPx)
  ];

  const elements = [];
  const placedBoxes = [];
  const obstacleSegments = [];

  // 1. Lưới ô vuông nhẹ (chỉ bật khi đề gốc có lưới)
  if (spec.showGrid) {
    for (let gx = Math.ceil(vp.xMin); gx <= Math.floor(vp.xMax); gx++) {
      const px = toX(gx);
      elements.push(`<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="0.7"/>`);
    }
    for (let gy = Math.ceil(vp.yMin); gy <= Math.floor(vp.yMax); gy++) {
      const py = toY(gy);
      elements.push(`<line x1="${padL}" y1="${py.toFixed(1)}" x2="${w - padR}" y2="${py.toFixed(1)}" stroke="#cbd5e1" stroke-width="0.7"/>`);
    }
  }

  // 2. Miền diện tích tích phân tô gạch sọc đen-trắng (nếu có shadedRegions)
  const shadedRegions = Array.isArray(spec.shadedRegions) ? spec.shadedRegions : [];
  const allCurveFns = [primary.fn, ...extraSamples.map((e) => e.fn)];
  shadedRegions.forEach((reg) => {
    const x1 = finiteOrNull(reg?.xFrom);
    const x2 = finiteOrNull(reg?.xTo);
    if (x1 === null || x2 === null || x2 <= x1) return;
    const upperFn = allCurveFns[Number(reg.upperCurveIndex) || 0] || primary.fn;
    const lowerIdx = reg.lowerCurveIndex !== undefined && reg.lowerCurveIndex !== null ? Number(reg.lowerCurveIndex) : null;
    const yBase = num(reg.yBase, 0);
    const lowerFn = lowerIdx !== null && allCurveFns[lowerIdx] ? allCurveFns[lowerIdx] : () => yBase;

    const steps = 80;
    const topPts = [];
    const botPts = [];
    for (let i = 0; i <= steps; i++) {
      const x = x1 + ((x2 - x1) * i) / steps;
      const yu = upperFn(x);
      const yl = lowerFn(x);
      if (Number.isFinite(yu) && Number.isFinite(yl)) {
        topPts.push([toX(x), toY(Math.max(vp.yMin, Math.min(vp.yMax, yu)))]);
        botPts.push([toX(x), toY(Math.max(vp.yMin, Math.min(vp.yMax, yl)))]);
      }
    }
    if (topPts.length >= 2) {
      const polyPts = [...topPts, ...botPts.reverse()]
        .map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`)
        .join(' ');
      elements.push(
        `<path d="${polyPts} Z" fill="url(#${hatchId})" stroke="none" clip-path="url(#${clipId})"/>`
      );
    }
  });

  // 3. Đường tiệm cận (nét đứt chuẩn SGK)
  allAsymptotes.vertical.forEach((vx) => {
    if (vx > vp.xMin && vx < vp.xMax) {
      const px = toX(vx);
      elements.push(`<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${h - padB}" stroke="#334155" stroke-width="1.15" stroke-dasharray="5 4"/>`);
      obstacleSegments.push({ x1: px, y1: padT, x2: px, y2: h - padB });
    }
  });
  allAsymptotes.horizontal.forEach((hy) => {
    if (hy > vp.yMin && hy < vp.yMax) {
      const py = toY(hy);
      elements.push(`<line x1="${padL}" y1="${py.toFixed(1)}" x2="${w - padR}" y2="${py.toFixed(1)}" stroke="#334155" stroke-width="1.15" stroke-dasharray="5 4"/>`);
      obstacleSegments.push({ x1: padL, y1: py, x2: w - padR, y2: py });
    }
  });
  allAsymptotes.oblique.forEach(({ slope, intercept }) => {
    const x1 = vp.xMin;
    const y1 = slope * x1 + intercept;
    const x2 = vp.xMax;
    const y2 = slope * x2 + intercept;
    elements.push(
      `<line x1="${toX(x1).toFixed(1)}" y1="${toY(y1).toFixed(1)}" x2="${toX(x2).toFixed(1)}" y2="${toY(y2).toFixed(1)}" stroke="#334155" stroke-width="1.15" stroke-dasharray="5 4" clip-path="url(#${clipId})"/>`
    );
  });

  // 4. Hệ trục tọa độ Ox, Oy
  if (oyInView) {
    elements.push(
      `<line x1="${padL - 4}" y1="${oy.toFixed(1)}" x2="${w - padR + 10}" y2="${oy.toFixed(1)}" stroke="#000000" stroke-width="1.35" marker-end="url(#${arrowId})"/>`
    );
    const xAxisLblX = w - padR + 8;
    const xAxisLblY = oy + 16;
    elements.push(
      `<text x="${xAxisLblX.toFixed(1)}" y="${xAxisLblY.toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">${esc(spec.xAxisLabel || 'x')}</text>`
    );
    placedBoxes.push({ x: xAxisLblX - 7, y: xAxisLblY - 12, w: 14, h: 14 });
    obstacleSegments.push({ x1: padL - 4, y1: oy, x2: w - padR + 10, y2: oy });
  }
  if (oxInView) {
    elements.push(
      `<line x1="${ox.toFixed(1)}" y1="${h - padB + 4}" x2="${ox.toFixed(1)}" y2="${padT - 10}" stroke="#000000" stroke-width="1.35" marker-end="url(#${arrowId})"/>`
    );
    const yAxisLblX = ox - 12;
    const yAxisLblY = padT - 4;
    elements.push(
      `<text x="${yAxisLblX.toFixed(1)}" y="${yAxisLblY.toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">${esc(spec.yAxisLabel || 'y')}</text>`
    );
    placedBoxes.push({ x: yAxisLblX - 7, y: yAxisLblY - 12, w: 14, h: 14 });
    obstacleSegments.push({ x1: ox, y1: padT - 10, x2: ox, y2: h - padB + 4 });
  }

  // 5. Đường gióng nét đứt & thu thập trước obstacleSegments để nhãn tự né đường gióng!
  const dashedProjectionPts = [];
  points.forEach((pt) => {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
    if (pt.x < vp.xMin - 0.05 || pt.x > vp.xMax + 0.05 || pt.y < vp.yMin - 0.05 || pt.y > vp.yMax + 0.05) return;
    const px = toX(pt.x);
    const py = toY(pt.y);
    const drawDashedX = pt.dashedX !== undefined ? Boolean(pt.dashedX) : Boolean(pt.dashed);
    const drawDashedY = pt.dashedY !== undefined ? Boolean(pt.dashedY) : Boolean(pt.dashed);

    if (oxInView && oyInView) {
      if (drawDashedX && Math.abs(pt.y) > 1e-6 && Math.abs(pt.x) > 1e-6) {
        elements.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${oy.toFixed(1)}" stroke="#111827" stroke-width="1.1" stroke-dasharray="4 3"/>`);
        obstacleSegments.push({ x1: px, y1: py, x2: px, y2: oy });
      }
      if (drawDashedY && Math.abs(pt.x) > 1e-6 && Math.abs(pt.y) > 1e-6) {
        elements.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${ox.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#111827" stroke-width="1.1" stroke-dasharray="4 3"/>`);
        obstacleSegments.push({ x1: px, y1: py, x2: ox, y2: py });
      }
    }
    dashedProjectionPts.push({ ...pt, px, py });
  });

  // Helper chấm điểm va chạm cho một ứng viên đặt nhãn
  const scoreBox = (box, basePenalty = 0) => {
    let score = basePenalty;
    if (box.x < 2 || box.x + box.w > w - 2 || box.y < 2 || box.y + box.h > h - 2) {
      score += 500;
    }
    for (const pb of placedBoxes) {
      if (boxesOverlap(box, pb, 2)) score += 200;
    }
    for (const seg of obstacleSegments) {
      if (segmentHitsBox(seg, box)) score += 45;
    }
    for (const [cx, cy] of allCurvePx) {
      if (cx >= box.x - 2 && cx <= box.x + box.w + 2 && cy >= box.y - 2 && cy <= box.y + box.h + 2) {
        score += 18;
      }
    }
    return score;
  };

  const placeSmartLabel = (text, candidates, { fontSize = 13, italic = false } = {}) => {
    const clean = formatMathLabel(text);
    if (!clean) return;
    const estW = Math.max(10, clean.length * (fontSize * 0.56) + 3);
    const estH = fontSize;

    let best = null;
    let bestScore = Infinity;
    for (const cand of candidates) {
      const anchor = cand.anchor || 'middle';
      const bx = anchor === 'start' ? cand.x : anchor === 'end' ? cand.x - estW : cand.x - estW / 2;
      const by = cand.y - estH + 2;
      const box = { x: bx, y: by, w: estW, h: estH };
      const sc = scoreBox(box, cand.penalty || 0);
      if (sc < bestScore) {
        bestScore = sc;
        best = { ...cand, anchor, box };
      }
    }

    if (best) {
      placedBoxes.push(best.box);
      const italicAttr = italic ? ' font-style="italic"' : '';
      elements.push(
        `<text x="${best.x.toFixed(1)}" y="${best.y.toFixed(1)}" text-anchor="${best.anchor}" font-family="Times New Roman, serif"${italicAttr} font-size="${fontSize}" fill="#000000">${esc(clean)}</text>`
      );
    }
  };

  // Đặt gốc O thông minh (ưu tiên góc dưới-trái, tự tránh nếu đường cong/đường gióng đè qua)
  if (oxInView && oyInView) {
    placeSmartLabel(
      'O',
      [
        { x: ox - 10, y: oy + 14, anchor: 'middle', penalty: 0 },
        { x: ox + 10, y: oy + 14, anchor: 'middle', penalty: 4 },
        { x: ox - 10, y: oy - 6, anchor: 'middle', penalty: 6 },
        { x: ox + 10, y: oy - 6, anchor: 'middle', penalty: 10 }
      ],
      { fontSize: 13, italic: true }
    );
  }

  // Đặt nhãn trên trục Ox & Oy chống trùng lặp + chống đè
  const placedXKeys = new Set();
  const placedYKeys = new Set();

  const addTickX = (xVal, customLabel, preferAbove = false, drawSmallTick = false) => {
    if (!oyInView || Math.abs(xVal) < 1e-6 || xVal <= vp.xMin + 0.08 || xVal >= vp.xMax - 0.08) return;
    const key = formatTickNum(xVal);
    if (placedXKeys.has(key)) return;
    placedXKeys.add(key);
    const px = toX(xVal);
    if (drawSmallTick) {
      elements.push(`<line x1="${px.toFixed(1)}" y1="${(oy - 2.5).toFixed(1)}" x2="${px.toFixed(1)}" y2="${(oy + 2.5).toFixed(1)}" stroke="#000000" stroke-width="1.1"/>`);
    }
    const labelText = customLabel !== undefined && customLabel !== '' ? customLabel : key;
    const primaryY = preferAbove ? oy - 7 : oy + 15;
    const altY = preferAbove ? oy + 15 : oy - 7;
    placeSmartLabel(labelText, [
      { x: px, y: primaryY, anchor: 'middle', penalty: 0 },
      { x: px, y: altY, anchor: 'middle', penalty: 5 },
      { x: px - 10, y: primaryY, anchor: 'middle', penalty: 12 },
      { x: px + 10, y: primaryY, anchor: 'middle', penalty: 12 }
    ]);
  };

  const addTickY = (yVal, customLabel, preferRight = false, drawSmallTick = false) => {
    if (!oxInView || Math.abs(yVal) < 1e-6 || yVal <= vp.yMin + 0.08 || yVal >= vp.yMax - 0.08) return;
    const key = formatTickNum(yVal);
    if (placedYKeys.has(key)) return;
    placedYKeys.add(key);
    const py = toY(yVal);
    if (drawSmallTick) {
      elements.push(`<line x1="${(ox - 2.5).toFixed(1)}" y1="${py.toFixed(1)}" x2="${(ox + 2.5).toFixed(1)}" y2="${py.toFixed(1)}" stroke="#000000" stroke-width="1.1"/>`);
    }
    const labelText = customLabel !== undefined && customLabel !== '' ? customLabel : key;
    const primaryCand = preferRight
      ? { x: ox + 8, y: py + 4, anchor: 'start', penalty: 0 }
      : { x: ox - 8, y: py + 4, anchor: 'end', penalty: 0 };
    const altCand = preferRight
      ? { x: ox - 8, y: py + 4, anchor: 'end', penalty: 5 }
      : { x: ox + 8, y: py + 4, anchor: 'start', penalty: 5 };
    placeSmartLabel(labelText, [
      primaryCand,
      altCand,
      { ...primaryCand, y: py - 5, penalty: 12 },
      { ...primaryCand, y: py + 13, penalty: 12 }
    ]);
  };

  // Đánh dấu tiệm cận đứng / ngang trên trục
  allAsymptotes.vertical.forEach((vx) => addTickX(vx, undefined, false, false));
  allAsymptotes.horizontal.forEach((hy) => addTickY(hy, undefined, false, false));

  // Đánh dấu các mốc x/y của điểm nổi bật + chấm điểm (solid / hollow) + nhãn điểm A, M...
  dashedProjectionPts.forEach((pt) => {
    const onXAxis = Math.abs(pt.y) <= 1e-5;
    const onYAxis = Math.abs(pt.x) <= 1e-5;

    if (!onYAxis && pt.labelX !== null) {
      addTickX(pt.x, pt.labelX, pt.y < 0, onXAxis);
    }
    if (!onXAxis && pt.labelY !== null) {
      addTickY(pt.y, pt.labelY, pt.x <= 0, onYAxis);
    }

    if (pt.dot === 'solid') {
      elements.push(`<circle cx="${pt.px.toFixed(1)}" cy="${pt.py.toFixed(1)}" r="2.8" fill="#000000"/>`);
    } else if (pt.dot === 'hollow') {
      elements.push(`<circle cx="${pt.px.toFixed(1)}" cy="${pt.py.toFixed(1)}" r="3.0" fill="#ffffff" stroke="#000000" stroke-width="1.4"/>`);
    }

    if (pt.pointLabel) {
      placeSmartLabel(
        pt.pointLabel,
        [
          { x: pt.px + 8, y: pt.py - 6, anchor: 'start', penalty: 0 },
          { x: pt.px - 8, y: pt.py - 6, anchor: 'end', penalty: 3 },
          { x: pt.px + 8, y: pt.py + 14, anchor: 'start', penalty: 6 },
          { x: pt.px - 8, y: pt.py + 14, anchor: 'end', penalty: 8 }
        ],
        { fontSize: 13, italic: true }
      );
    }
  });

  // 6. Đường cong chính + các đường cong phụ (clip trong vùng vẽ)
  const curveMarkup = [
    ...primarySample.paths.map(
      (dStr) =>
        `<path d="${dStr}" fill="none" stroke="#000000" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#${clipId})"/>`
    ),
    ...extraSamples.flatMap((ex) => {
      const dashAttr = ex.spec.dashed ? ' stroke-dasharray="5 3.5"' : '';
      const sw = num(ex.spec.strokeWidth, 1.55);
      return ex.sample.paths.map(
        (dStr) =>
          `<path d="${dStr}" fill="none" stroke="#111827" stroke-width="${sw}"${dashAttr} stroke-linecap="round" stroke-linejoin="round" clip-path="url(#${clipId})"/>`
      );
    })
  ].join('\n    ');

  const formulaLabelMarkup =
    spec.showFormulaLabel && spec.label
      ? `<text x="${padL + 4}" y="${padT + 12}" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#000000">${esc(formatMathLabel(spec.label))}</text>`
      : '';

  const classAttr = options.svgClass ? ` class="${esc(options.svgClass)}"` : ` width="${w}" height="${h}"`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${classAttr}>
    <defs>
      <marker id="${arrowId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
        <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#000000"/>
      </marker>
      <clipPath id="${clipId}">
        <rect x="${padL - 2}" y="${padT - 2}" width="${plotW + 4}" height="${plotH + 4}"/>
      </clipPath>
      <pattern id="${hatchId}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="#334155" stroke-width="1.2" opacity="0.55"/>
      </pattern>
    </defs>
    <rect width="${w}" height="${h}" fill="#ffffff"/>
    ${elements.join('\n    ')}
    ${curveMarkup}
    ${formulaLabelMarkup}
  </svg>`;
}

/**
 * Bảng Biến Thiên (BBT) & Bảng Xét Dấu chuẩn SGK Toán Việt Nam (Mục 5.3 TieuChuanDeThiTHPT.md)
 * - Hỗ trợ cả 3 hàng (x, f'(x), f(x)) và 2 hàng xét dấu (mode: 'sign_only')
 * - Vạch đôi (||) tại điểm không xác định, miền gạch chéo ngoài tập xác định, mũi tên né chữ tự động
 */
function renderVariationTableSvg(params = {}, options = {}) {
  const xValues =
    Array.isArray(params.xValues) && params.xValues.length >= 2
      ? params.xValues.map(formatMathLabel)
      : ['−∞', '−1', '1', '+∞'];
  const n = xValues.length;
  const signOnly = params.mode === 'sign_only' || Number(params.rowCount) === 2;

  const signs =
    Array.isArray(params.signs) && params.signs.length === n - 1
      ? params.signs.map((s) => {
          const t = String(s ?? '').trim();
          if (!t || t === 'none' || t === 'undef') return '';
          if (t === '-' || t === '−') return '−';
          if (t === '+') return '+';
          return t;
        })
      : Array.from({ length: n - 1 }, (_, i) => (i % 2 === 0 ? '+' : '−'));

  const marksAtX =
    Array.isArray(params.marksAtX) && params.marksAtX.length === n
      ? params.marksAtX.map((m) => String(m ?? '').trim())
      : xValues.map((_, i) => (i === 0 || i === n - 1 ? '' : '0'));

  const shadedIntervals = new Set(
    Array.isArray(params.shadedIntervals) ? params.shadedIntervals.map(Number) : []
  );

  const xLabel = formatMathLabel(params.xLabel || 'x');
  const dLabel = formatMathLabel(params.derivativeLabel || "f'(x)");
  const fLabel = formatMathLabel(params.functionLabel || 'f(x)');

  const colStep = Math.max(96, Math.min(132, Math.round(420 / Math.max(2, n - 1))));
  const labelW = 68;
  const padX = 32;
  const w = Math.max(460, labelW + padX * 2 + (n - 1) * colStep);
  const r1 = 36;
  const r2 = 72;
  const h = signOnly ? r2 : 176;
  const usableW = w - labelW - padX * 2;
  const stepX = usableW / Math.max(1, n - 1);
  const xPos = (i) => Math.round(labelW + padX + i * stepX);

  const yTop = r2 + 25;
  const yBot = h - 18;
  const yMid = Math.round((yTop + yBot) / 2);

  const rawVals = Array.isArray(params.values) && params.values.length === n ? params.values : [];
  const nodeLayout = xValues.map((_, i) => {
    const isUndef = marksAtX[i] === '||';
    const v = rawVals[i];
    if (isUndef) {
      // Trường hợp f(x) vẫn xác định tại điểm đạo hàm không xác định (VD: |x|)
      if (typeof v === 'object' && v && v.continuousValue !== undefined && v.continuousValue !== '') {
        const txt = formatMathLabel(v.continuousValue);
        const posY = v.pos === 'top' ? yTop : v.pos === 'bottom' ? yBot : yMid;
        return { isUndef: false, row2DoubleOnly: true, txt, y: posY };
      }
      const prevS = i > 0 ? signs[i - 1] : '';
      const nextS = i < n - 1 ? signs[i] : '';
      const leftTxt =
        typeof v === 'object' && v && v.left !== undefined
          ? formatMathLabel(v.left)
          : prevS === '+'
            ? '+∞'
            : prevS === '−'
              ? '−∞'
              : '';
      const rightTxt =
        typeof v === 'object' && v && v.right !== undefined
          ? formatMathLabel(v.right)
          : nextS === '+'
            ? '−∞'
            : nextS === '−'
              ? '+∞'
              : '';
      const leftY =
        typeof v === 'object' && v?.leftPos === 'bottom'
          ? yBot
          : typeof v === 'object' && v?.leftPos === 'top'
            ? yTop
            : typeof v === 'object' && v?.leftPos === 'mid'
              ? yMid
              : leftTxt.includes('+∞')
                ? yTop
                : leftTxt.includes('−∞')
                  ? yBot
                  : prevS === '+'
                    ? yTop
                    : yBot;
      const rightY =
        typeof v === 'object' && v?.rightPos === 'bottom'
          ? yBot
          : typeof v === 'object' && v?.rightPos === 'top'
            ? yTop
            : typeof v === 'object' && v?.rightPos === 'mid'
              ? yMid
              : rightTxt.includes('+∞')
                ? yTop
                : rightTxt.includes('−∞')
                  ? yBot
                  : nextS === '+'
                    ? yBot
                    : yTop;
      return { isUndef: true, leftTxt, rightTxt, leftY, rightY };
    }

    const txt =
      typeof v === 'object' && v
        ? formatMathLabel(v.label ?? v.value ?? '')
        : formatMathLabel(v ?? '');
    let posY = yMid;
    if (typeof v === 'object' && v?.pos === 'top') posY = yTop;
    else if (typeof v === 'object' && v?.pos === 'bottom') posY = yBot;
    else if (typeof v === 'object' && v?.pos === 'mid') posY = yMid;
    else if (txt.includes('+∞')) posY = yTop;
    else if (txt.includes('−∞')) posY = yBot;
    else {
      const prevS = i > 0 ? signs[i - 1] : null;
      const nextS = i < n - 1 ? signs[i] : null;
      if (prevS === '+' && nextS === '−') posY = yTop;
      else if (prevS === '−' && nextS === '+') posY = yBot;
      else if (i === 0) posY = nextS === '+' ? yBot : nextS === '−' ? yTop : yMid;
      else if (i === n - 1) posY = prevS === '+' ? yTop : prevS === '−' ? yBot : yMid;
      else posY = yMid;
    }
    return { isUndef: false, txt: txt || (posY === yTop ? '+∞' : posY === yBot ? '−∞' : ''), y: posY };
  });

  const uidPrefix = options.idPrefix || 'bbt';
  const uidHash = Math.abs(Math.round(w * 13 + n * 37 + (signOnly ? 1 : 0)));
  const arrowId = `${uidPrefix}Arrow_${uidHash}`;
  const hatchId = `${uidPrefix}Hatch_${uidHash}`;

  const parts = [];

  // Miền gạch chéo ngoài tập xác định (nếu có)
  shadedIntervals.forEach((idx) => {
    if (idx >= 0 && idx < n - 1) {
      const sx1 = xPos(idx);
      const sx2 = xPos(idx + 1);
      parts.push(
        `<rect x="${sx1}" y="${r1}" width="${sx2 - sx1}" height="${h - r1}" fill="url(#${hatchId})"/>`
      );
    }
  });

  // Hàng 1: các mốc x
  xValues.forEach((xv, i) => {
    parts.push(
      `<text x="${xPos(i)}" y="24" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#000000">${esc(xv)}</text>`
    );
  });

  // Hàng 2: 0 / || / | tại mốc x và dấu + / − giữa khoảng
  marksAtX.forEach((mk, i) => {
    const cx = xPos(i);
    if (mk === '||') {
      const endY = signOnly || nodeLayout[i]?.row2DoubleOnly ? r2 : h;
      parts.push(
        `<line x1="${cx - 2.4}" y1="${r1}" x2="${cx - 2.4}" y2="${endY}" stroke="#000000" stroke-width="1.05"/>` +
          `<line x1="${cx + 2.4}" y1="${r1}" x2="${cx + 2.4}" y2="${endY}" stroke="#000000" stroke-width="1.05"/>`
      );
    } else if (mk === '|') {
      parts.push(
        `<line x1="${cx}" y1="${r1}" x2="${cx}" y2="${r2}" stroke="#000000" stroke-width="1.05"/>`
      );
    } else if (mk) {
      parts.push(
        `<text x="${cx}" y="${r1 + 23}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#000000">${esc(mk)}</text>`
      );
    }
  });

  signs.forEach((sg, i) => {
    if (!sg || shadedIntervals.has(i)) return;
    const midX = Math.round((xPos(i) + xPos(i + 1)) / 2);
    parts.push(
      `<text x="${midX}" y="${r1 + 24}" text-anchor="middle" font-family="Times New Roman, serif" font-size="16" font-weight="bold" fill="#000000">${esc(sg)}</text>`
    );
  });

  // Hàng 3: Giá trị f(x) và mũi tên biến thiên
  if (!signOnly) {
    nodeLayout.forEach((nd, i) => {
      const cx = xPos(i);
      if (nd.isUndef) {
        if (nd.leftTxt) {
          parts.push(
            `<text x="${cx - 19}" y="${nd.leftY}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#000000">${esc(nd.leftTxt)}</text>`
          );
        }
        if (nd.rightTxt) {
          parts.push(
            `<text x="${cx + 19}" y="${nd.rightY}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#000000">${esc(nd.rightTxt)}</text>`
          );
        }
      } else if (nd.txt) {
        parts.push(
          `<text x="${cx}" y="${nd.y}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#000000">${esc(nd.txt)}</text>`
        );
      }
    });

    const halfWidth = (txt) => Math.max(12, String(txt || '').length * 4.5 + 8);
    signs.forEach((sg, i) => {
      if (!sg || shadedIntervals.has(i)) return;
      const leftNd = nodeLayout[i];
      const rightNd = nodeLayout[i + 1];
      const leftGap = leftNd.isUndef ? 20 + halfWidth(leftNd.rightTxt) : halfWidth(leftNd.txt);
      const rightGap = rightNd.isUndef ? 20 + halfWidth(rightNd.leftTxt) : halfWidth(rightNd.txt);

      const x1 = xPos(i) + leftGap;
      const x2 = xPos(i + 1) - rightGap;
      const y1 = (leftNd.isUndef ? leftNd.rightY : leftNd.y) - 4;
      const y2 = (rightNd.isUndef ? rightNd.leftY : rightNd.y) - 4;

      if (x2 > x1 + 10) {
        parts.push(
          `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#000000" stroke-width="1.3" marker-end="url(#${arrowId})"/>`
        );
      }
    });
  }

  const classAttr = options.svgClass ? ` class="${esc(options.svgClass)}"` : ` width="${w}" height="${h}"`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${classAttr}>
    <defs>
      <marker id="${arrowId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#000000"/>
      </marker>
      <pattern id="${hatchId}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="8" stroke="#64748b" stroke-width="1.2" opacity="0.65"/>
      </pattern>
    </defs>
    <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="#ffffff" stroke="#333333" stroke-width="1"/>
    <line x1="${labelW}" y1="0" x2="${labelW}" y2="${h}" stroke="#333333" stroke-width="1"/>
    <line x1="0" y1="${r1}" x2="${w}" y2="${r1}" stroke="#333333" stroke-width="1"/>
    ${signOnly ? '' : `<line x1="0" y1="${r2}" x2="${w}" y2="${r2}" stroke="#333333" stroke-width="1"/>`}
    <text x="${labelW / 2}" y="24" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">${esc(xLabel)}</text>
    <text x="${labelW / 2}" y="${r1 + 23}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">${esc(dLabel)}</text>
    ${
      signOnly
        ? ''
        : `<text x="${labelW / 2}" y="${Math.round((r2 + h) / 2) + 5}" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="14" fill="#000000">${esc(fLabel)}</text>`
    }
    ${parts.join('\n    ')}
  </svg>`;
}

/**
 * Biểu đồ thống kê chuẩn đen-trắng / xám in ấn sắc nét (Cột, Đường gấp khúc, Quạt tròn)
 */
function renderStatChartSvg(params = {}, options = {}) {
  const chartType = String(params.chartType || 'bar').toLowerCase();
  const items =
    Array.isArray(params.data) && params.data.length > 0
      ? params.data.slice(0, 12).map((d) => ({
          label: String(d?.label ?? ''),
          value: num(d?.value, 0)
        }))
      : [
          { label: 'A', value: 25 },
          { label: 'B', value: 40 },
          { label: 'C', value: 30 },
          { label: 'D', value: 50 }
        ];

  const w = num(params.width, 360);
  const h = num(params.height, 215);
  const classAttr = options.svgClass ? ` class="${esc(options.svgClass)}"` : ` width="${w}" height="${h}"`;

  if (chartType === 'pie') {
    const total = Math.max(1e-6, items.reduce((s, d) => s + Math.max(0, d.value), 0));
    const cx = 118;
    const cy = 110;
    const r = 74;
    const fills = ['#e2e8f0', '#94a3b8', '#ffffff', '#cbd5e1', '#64748b', '#f1f5f9'];
    let angle = -Math.PI / 2;
    const slices = [];
    const legend = [];
    items.forEach((it, i) => {
      const frac = Math.max(0, it.value) / total;
      const sweep = frac * Math.PI * 2;
      const a1 = angle;
      const a2 = angle + sweep;
      angle = a2;
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const x2 = cx + r * Math.cos(a2);
      const y2 = cy + r * Math.sin(a2);
      const largeArc = sweep > Math.PI ? 1 : 0;
      const mid = (a1 + a2) / 2;
      const lx = cx + r * 0.62 * Math.cos(mid);
      const ly = cy + r * 0.62 * Math.sin(mid);
      const fill = fills[i % fills.length];
      slices.push(
        `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${fill}" stroke="#000000" stroke-width="1.2"/>`
      );
      if (frac >= 0.06) {
        slices.push(
          `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" font-weight="bold" fill="#000000">${Math.round(frac * 100)}%</text>`
        );
      }
      const lyRow = 44 + i * 22;
      legend.push(
        `<rect x="216" y="${lyRow - 10}" width="12" height="12" fill="${fill}" stroke="#000000" stroke-width="1"/>` +
          `<text x="234" y="${lyRow}" font-family="Times New Roman, serif" font-size="12" fill="#000000">${esc(it.label.slice(0, 18))} (${esc(it.value)})</text>`
      );
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${classAttr}>
      <rect width="${w}" height="${h}" fill="#ffffff"/>
      ${slices.join('\n      ')}
      ${legend.join('\n      ')}
    </svg>`;
  }

  const maxVal = Math.max(1, ...items.map((d) => d.value));
  const chartLeft = 46;
  const chartBottom = 176;
  const chartTop = 28;
  const chartHeight = chartBottom - chartTop;
  const slotW = (w - chartLeft - 22) / items.length;
  const barW = Math.min(36, Math.max(14, slotW - 14));

  const body = [];
  if (chartType === 'line') {
    const pts = items.map((it, idx) => {
      const cx = chartLeft + idx * slotW + slotW / 2;
      const cy = chartBottom - (it.value / maxVal) * chartHeight;
      return { cx, cy, ...it };
    });
    const dStr = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ');
    body.push(`<path d="${dStr}" fill="none" stroke="#000000" stroke-width="2"/>`);
    pts.forEach((p) => {
      body.push(`<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3.2" fill="#000000"/>`);
      body.push(`<text x="${p.cx.toFixed(1)}" y="${(p.cy - 8).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" font-weight="bold" fill="#000000">${esc(p.value)}</text>`);
      body.push(`<text x="${p.cx.toFixed(1)}" y="${chartBottom + 16}" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" fill="#000000">${esc(p.label.slice(0, 12))}</text>`);
    });
  } else {
    items.forEach((it, idx) => {
      const bh = (it.value / maxVal) * chartHeight;
      const x = chartLeft + idx * slotW + (slotW - barW) / 2;
      const y = chartBottom - bh;
      body.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" fill="#cbd5e1" stroke="#000000" stroke-width="1.2"/>`);
      body.push(`<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" font-weight="bold" fill="#000000">${esc(it.value)}</text>`);
      body.push(`<text x="${(x + barW / 2).toFixed(1)}" y="${chartBottom + 16}" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" fill="#000000">${esc(it.label.slice(0, 12))}</text>`);
    });
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${classAttr}>
    <rect width="${w}" height="${h}" fill="#ffffff"/>
    <line x1="${chartLeft}" y1="${chartTop - 6}" x2="${chartLeft}" y2="${chartBottom}" stroke="#000000" stroke-width="1.35"/>
    <line x1="${chartLeft}" y1="${chartBottom}" x2="${w - 14}" y2="${chartBottom}" stroke="#000000" stroke-width="1.35"/>
    ${body.join('\n    ')}
  </svg>`;
}

module.exports = {
  renderMathGraphSvg,
  renderVariationTableSvg,
  renderStatChartSvg,
  resolveGeometricSpec,
  buildEvaluator,
  sampleCurvePaths,
  formatMathLabel
};
