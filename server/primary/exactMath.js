/**
 * Exact Math Core — Tính toán chính xác tuyệt đối cho Tiểu học (Lớp 1–5)
 * Triệt tiêu lỗi dấu phẩy động JS và chuẩn hóa định dạng số/biểu thức Việt Nam
 */

function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function lcm(a, b) {
  return Math.abs(Math.trunc(a) * Math.trunc(b)) / gcd(a, b);
}

/** Tạo phân số rút gọn { n, d } với d > 0 */
function frac(n, d = 1) {
  if (d === 0) throw new Error('Division by zero');
  const sign = d < 0 ? -1 : 1;
  const g = gcd(n, d);
  return { n: (sign * Math.trunc(n)) / g, d: Math.abs(Math.trunc(d)) / g };
}

function fracAdd(a, b) {
  return frac(a.n * b.d + b.n * a.d, a.d * b.d);
}

function fracSub(a, b) {
  return frac(a.n * b.d - b.n * a.d, a.d * b.d);
}

function fracMul(a, b) {
  return frac(a.n * b.n, a.d * b.d);
}

function fracDiv(a, b) {
  return frac(a.n * b.d, a.d * b.n);
}

function fracCompare(a, b) {
  const diff = a.n * b.d - b.n * a.d;
  return diff === 0 ? 0 : diff > 0 ? 1 : -1;
}

function fracToMarkup(f) {
  const r = frac(f.n, f.d);
  if (r.d === 1) return String(r.n);
  return `[[frac:${r.n}/${r.d}]]`;
}

function fracToPlain(f) {
  const r = frac(f.n, f.d);
  if (r.d === 1) return String(r.n);
  return `${r.n}/${r.d}`;
}

/**
 * Số thập phân chính xác bằng số nguyên tỷ lệ (scale = 10^places, mặc định 1000)
 */
function decFromScaled(intVal, places = 2) {
  return { intVal: Math.trunc(intVal), places };
}

function decToVN(numOrScaled, places = null) {
  if (typeof numOrScaled === 'object' && numOrScaled !== null && 'intVal' in numOrScaled) {
    const p = numOrScaled.places;
    const scale = 10 ** p;
    const neg = numOrScaled.intVal < 0 ? '-' : '';
    const abs = Math.abs(numOrScaled.intVal);
    const whole = Math.floor(abs / scale);
    const rem = abs % scale;
    const wholeStr = formatIntVN(whole);
    if (rem === 0 || p === 0) return `${neg}${wholeStr}`;
    const fracStr = String(rem).padStart(p, '0').replace(/0+$/, '');
    return `${neg}${wholeStr},${fracStr}`;
  }

  const n = Number(numOrScaled);
  if (!Number.isFinite(n)) return '0';
  const rounded = places !== null ? Number(n.toFixed(places)) : Number(n.toFixed(4));
  const [intPart, decPart] = String(rounded).split('.');
  const formattedInt = formatIntVN(Number(intPart));
  return decPart ? `${formattedInt},${decPart}` : formattedInt;
}

function formatIntVN(n) {
  const num = Math.trunc(Number(n) || 0);
  const sign = num < 0 ? '-' : '';
  const digits = String(Math.abs(num));
  if (digits.length <= 4) return `${sign}${digits}`;
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Cộng/trừ thời gian (giờ, phút) chính xác */
function addTimeHM(h1, m1, h2, m2) {
  const totalMin = (h1 + h2) * 60 + (m1 + m2);
  return {
    hours: Math.floor(totalMin / 60),
    minutes: totalMin % 60
  };
}

function subTimeHM(h1, m1, h2, m2) {
  const totalMin = Math.max(0, h1 * 60 + m1 - (h2 * 60 + m2));
  return {
    hours: Math.floor(totalMin / 60),
    minutes: totalMin % 60
  };
}

function formatTimeHM(h, m) {
  if (m === 0) return `${h} giờ`;
  if (h === 0) return `${m} phút`;
  return `${h} giờ ${m} phút`;
}

/** Chuyển đổi ký hiệu đơn vị lũy thừa sang chuẩn Unicode (cm^2 -> cm², m^3 -> m³) */
function formatUnitsUnicode(str) {
  return String(str || '')
    .replace(/\b(mm|cm|dm|m|km)\^2\b/g, '$1²')
    .replace(/\b(mm|cm|dm|m|km)\^3\b/g, '$1³');
}

/**
 * Chuyển chuỗi MathExpr sang text thuần (dùng cho preview hoặc so sánh)
 */
function mathExprToPlain(str) {
  return formatUnitsUnicode(
    String(str || '')
      .replace(/\[\[mixed:(\d+)\|(\d+)\/(\d+)\]\]/g, '$1 $2/$3')
      .replace(/\[\[frac:(-?\d+)\/(\d+)\]\]/g, '$1/$2')
  );
}

/** Tạo đáp án nhiễu không trùng lặp quanh đáp án số nguyên */
function makeNumericDistractors(correct, count = 3, minVal = 0, maxVal = 100, rng = Math.random) {
  const set = new Set([correct]);
  const deltas = [-3, -2, -1, 1, 2, 3, 4, -4, 5, -5, 10, -10];
  let safety = 0;
  while (set.size < count + 1 && safety < 80) {
    safety += 1;
    const d = deltas[Math.floor(rng() * deltas.length)];
    const cand = correct + d;
    if (cand >= minVal && cand <= maxVal && !set.has(cand)) {
      set.add(cand);
    }
  }
  let fallback = minVal;
  while (set.size < count + 1) {
    if (!set.has(fallback)) set.add(fallback);
    fallback += 1;
  }
  return Array.from(set).filter((x) => x !== correct).slice(0, count);
}

module.exports = {
  gcd,
  lcm,
  frac,
  fracAdd,
  fracSub,
  fracMul,
  fracDiv,
  fracCompare,
  fracToMarkup,
  fracToPlain,
  decFromScaled,
  decToVN,
  formatIntVN,
  addTimeHM,
  subTimeHM,
  formatTimeHM,
  formatUnitsUnicode,
  mathExprToPlain,
  makeNumericDistractors
};
