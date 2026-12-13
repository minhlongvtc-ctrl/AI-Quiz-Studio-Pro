/**
 * Procedural Vector Engine (18 hàm SVG chuẩn in ấn A4 — 0 Token)
 * Dùng chung cho Word (.docx qua @resvg/resvg-js) và Web Preview
 */

const COLORS = {
  red: '#E53935',
  orange: '#FB8C00',
  yellow: '#FDD835',
  green: '#43A047',
  blue: '#1E88E5',
  sky: '#64B5F6',
  purple: '#8E24AA',
  pink: '#F48FB1',
  amber: '#FFCC80',
  brown: '#795548',
  ink: '#1E293B',
  muted: '#64748B'
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function wrapSvg(width, height, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/>${inner}</svg>`;
}

function drawShapePrimitive(shape, cx, cy, size = 34, fill = COLORS.blue) {
  const r = size / 2;
  if (shape === 'circle') {
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#111" stroke-width="1.6"/>`;
  }
  if (shape === 'square') {
    return `<rect x="${cx - r}" y="${cy - r}" width="${size}" height="${size}" fill="${fill}" stroke="#111" stroke-width="1.6"/>`;
  }
  if (shape === 'rectangle') {
    const rw = size * 1.45;
    const rh = size * 0.82;
    return `<rect x="${cx - rw / 2}" y="${cy - rh / 2}" width="${rw}" height="${rh}" fill="${fill}" stroke="#111" stroke-width="1.6"/>`;
  }
  if (shape === 'triangle') {
    return `<polygon points="${cx},${cy - r} ${cx + r * 1.05},${cy + r} ${cx - r * 1.05},${cy + r}" fill="${fill}" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/>`;
  }
  if (shape === 'star') {
    const pts = [];
    for (let i = 0; i < 10; i += 1) {
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.1 : r * 0.48;
      pts.push(`${(cx + Math.cos(ang) * rad).toFixed(1)},${(cy + Math.sin(ang) * rad).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/>`;
  }
  if (shape === 'heart') {
    return `<path d="M${cx} ${cy + r * 0.85} C${cx - r * 1.2} ${cy + r * 0.1}, ${cx - r * 1.1} ${cy - r * 0.9}, ${cx} ${cy - r * 0.25} C${cx + r * 1.1} ${cy - r * 0.9}, ${cx + r * 1.2} ${cy + r * 0.1}, ${cx} ${cy + r * 0.85} Z" fill="${fill}" stroke="#111" stroke-width="1.5"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#111" stroke-width="1.6"/>`;
}

function drawCountObject(item, x, y, colorHex, crossed = false) {
  let g = '';
  if (item === 'fish') {
    g = `<g transform="translate(${x}, ${y})">
      <polygon points="0,8 12,18 0,28" fill="${colorHex}" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/>
      <ellipse cx="28" cy="18" rx="18" ry="11" fill="${colorHex}" stroke="#111" stroke-width="1.5"/>
      <circle cx="37" cy="15" r="2.2" fill="#111"/>
    </g>`;
  } else if (item === 'balloon') {
    g = `<g transform="translate(${x}, ${y})">
      <ellipse cx="18" cy="18" rx="14" ry="17" fill="${colorHex}" stroke="#111" stroke-width="1.5"/>
      <path d="M18 35 Q14 44 19 52" fill="none" stroke="#444" stroke-width="1.3"/>
    </g>`;
  } else if (item === 'apple') {
    g = `<g transform="translate(${x}, ${y})">
      <circle cx="18" cy="22" r="14" fill="${colorHex}" stroke="#111" stroke-width="1.5"/>
      <path d="M18 8 Q20 2 24 2" fill="none" stroke="#5D4037" stroke-width="2"/>
      <ellipse cx="24" cy="7" rx="5" ry="2.5" transform="rotate(-25 24 7)" fill="#43A047" stroke="#111" stroke-width="1"/>
    </g>`;
  } else if (item === 'cake') {
    g = `<g transform="translate(${x}, ${y})">
      <rect x="4" y="14" width="28" height="20" rx="2" fill="${colorHex}" stroke="#111" stroke-width="1.4"/>
      <rect x="4" y="14" width="28" height="6" fill="#FFFFFF" stroke="#111" stroke-width="1.2"/>
      <circle cx="18" cy="10" r="3.5" fill="#E53935" stroke="#111" stroke-width="1"/>
    </g>`;
  } else if (item === 'star') {
    g = drawShapePrimitive('star', x + 18, y + 20, 30, colorHex);
  } else if (item === 'heart') {
    g = drawShapePrimitive('heart', x + 18, y + 20, 30, colorHex);
  } else {
    g = `<circle cx="${x + 18}" cy="${y + 20}" r="14" fill="${colorHex}" stroke="#111" stroke-width="1.5"/>`;
  }

  if (crossed) {
    g += `<line x1="${x + 2}" y1="${y + 4}" x2="${x + 36}" y2="${y + 36}" stroke="#111" stroke-width="2.4"/>
          <line x1="${x + 36}" y1="${y + 4}" x2="${x + 2}" y2="${y + 36}" stroke="#111" stroke-width="2.4"/>`;
  }
  return g;
}

// 1. count_items (cá, bóng bay, táo, bánh, sao, tim — hỗ trợ 2 nhóm màu hoặc gạch chéo X)
function renderCountItems(spec) {
  const item = spec.item || 'fish';
  const step = item === 'fish' ? 50 : 42;
  const h = item === 'balloon' ? 62 : 48;
  const groups = Array.isArray(spec.groups)
    ? spec.groups
    : [{ count: Number(spec.count) || 5, color: spec.color || 'orange', crossedCount: Number(spec.crossedCount) || 0 }];

  const totalItems = groups.reduce((s, g) => s + (Number(g.count) || 0), 0);
  const groupGaps = Math.max(0, groups.length - 1) * 26;
  const width = Math.max(120, 24 + totalItems * step + groupGaps);

  let cursorX = 12;
  let inner = '';
  groups.forEach((grp, gIdx) => {
    const cnt = Number(grp.count) || 0;
    const crossed = Number(grp.crossedCount) || 0;
    const fill = COLORS[grp.color] || grp.color || COLORS.orange;
    for (let i = 0; i < cnt; i += 1) {
      const isCrossed = crossed > 0 && i >= cnt - crossed;
      inner += drawCountObject(item, cursorX, 6, fill, isCrossed);
      cursorX += step;
    }
    if (gIdx < groups.length - 1) cursorX += 26;
  });

  return wrapSvg(width, h, inner);
}

// 2. single_shape & shape_pattern
function renderSingleShape(spec) {
  const shape = spec.shape || 'circle';
  const fill = COLORS[spec.color] || spec.color || COLORS.red;
  return wrapSvg(76, 52, drawShapePrimitive(shape, 38, 26, 30, fill));
}

function renderShapePattern(spec) {
  const seq = spec.sequence || [];
  const step = 48;
  const width = 28 + seq.length * step + 36;
  let inner = '';
  seq.forEach((s, i) => {
    const fill = COLORS[s.color] || s.color || COLORS.red;
    inner += drawShapePrimitive(s.shape, 28 + i * step, 28, 30, fill);
  });
  inner += `<text x="${28 + seq.length * step}" y="38" font-family="Times New Roman, serif" font-size="30" font-weight="bold" fill="#111">?</text>`;
  return wrapSvg(width, 56, inner);
}

// 3. shape_grid (lưới 2 hàng hình 2D)
function renderShapeGrid(spec) {
  const items = spec.items || [];
  const perRow = Math.min(6, Math.ceil(items.length / 2));
  const stepX = 56;
  const width = Math.max(240, 36 + perRow * stepX);
  const height = items.length > perRow ? 104 : 56;
  let inner = '';
  items.forEach((s, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const fill = COLORS[s.color] || s.color || COLORS.green;
    inner += drawShapePrimitive(s.shape, 34 + col * stepX, 28 + row * 48, 30, fill);
  });
  return wrapSvg(width, height, inner);
}

// 4. labeled_shapes (Hình 1..4)
function renderLabeledShapes(spec) {
  const items = spec.items || [];
  const stepX = 96;
  const width = Math.max(320, 24 + items.length * stepX);
  let inner = '';
  items.forEach((s, i) => {
    const cx = 56 + i * stepX;
    const fill = COLORS[s.color] || s.color || COLORS.red;
    inner += drawShapePrimitive(s.shape, cx, 30, 34, fill);
    inner += `<text x="${cx}" y="68" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" fill="#111">${esc(s.label || `Hình ${i + 1}`)}</text>`;
  });
  return wrapSvg(width, 78, inner);
}

function drawIsoCube(x, y, s = 26, topCol = '#BBDEFB', frontCol = '#64B5F6', sideCol = '#42A5F5') {
  const dx = Math.round(s * 0.42);
  const dy = Math.round(s * 0.34);
  return `
    <polygon points="${x},${y} ${x + dx},${y - dy} ${x + s + dx},${y - dy} ${x + s},${y}" fill="${topCol}" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/>
    <rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${frontCol}" stroke="#111" stroke-width="1.3"/>
    <polygon points="${x + s},${y} ${x + s + dx},${y - dy} ${x + s + dx},${y + s - dy} ${x + s},${y + s}" fill="${sideCol}" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/>
  `;
}

function drawIsoBox(x, y, w = 44, h = 24, topCol = '#FFE0B2', frontCol = '#FFCC80', sideCol = '#FFB74D') {
  const dx = 12;
  const dy = 10;
  return `
    <polygon points="${x},${y} ${x + dx},${y - dy} ${x + w + dx},${y - dy} ${x + w},${y}" fill="${topCol}" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${frontCol}" stroke="#111" stroke-width="1.3"/>
    <polygon points="${x + w},${y} ${x + w + dx},${y - dy} ${x + w + dx},${y + h - dy} ${x + w},${y + h}" fill="${sideCol}" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/>
  `;
}

// 5. cube_stack_3d (chồng khối lập phương từ mảng chiều cao cột [2, 1, 1])
function renderCubeStack3d(spec) {
  const cols = Array.isArray(spec.columns) ? spec.columns : [2, 1, 1];
  const s = 28;
  const maxH = Math.max(1, ...cols);
  const width = 40 + cols.length * s + 24;
  const height = 28 + maxH * s + 16;
  const baseY = height - 12;
  let inner = '';
  for (let c = 0; c < cols.length; c += 1) {
    const hCount = cols[c];
    for (let r = 0; r < hCount; r += 1) {
      const cx = 20 + c * s;
      const cy = baseY - (r + 1) * s;
      inner += drawIsoCube(cx, cy, s);
    }
  }
  return wrapSvg(width, height, inner);
}

// 6. solid_row (khối lập phương, hộp chữ nhật, khối trụ, khối cầu)
function renderSolidRow(spec) {
  const items = Array.isArray(spec.items) ? spec.items : [{ kind: 'box' }];
  if (items.length === 1) {
    const k = items[0].kind;
    let shapeSvg = '';
    if (k === 'cube') shapeSvg = drawIsoCube(34, 24, 38);
    else if (k === 'cylinder') {
      shapeSvg = `<rect x="34" y="18" width="40" height="44" fill="#A5D6A7" stroke="#111" stroke-width="1.4"/>
        <ellipse cx="54" cy="62" rx="20" ry="7" fill="#81C784" stroke="#111" stroke-width="1.4"/>
        <ellipse cx="54" cy="18" rx="20" ry="7" fill="#C8E6C9" stroke="#111" stroke-width="1.4"/>`;
    } else if (k === 'sphere') {
      shapeSvg = `<circle cx="54" cy="40" r="24" fill="#90CAF9" stroke="#111" stroke-width="1.5"/>
        <ellipse cx="54" cy="40" rx="24" ry="8" fill="none" stroke="#1565C0" stroke-width="1.1" stroke-dasharray="3,3"/>`;
    } else {
      shapeSvg = drawIsoBox(22, 24, 62, 34);
    }
    return wrapSvg(114, 78, shapeSvg);
  }

  const step = 76;
  const width = 20 + items.length * step;
  let inner = '';
  items.forEach((it, idx) => {
    const x = 14 + idx * step;
    if (it.kind === 'cube') inner += drawIsoCube(x + 8, 22, 32);
    else if (it.kind === 'cylinder') {
      inner += `<rect x="${x + 12}" y="20" width="30" height="34" fill="#A5D6A7" stroke="#111" stroke-width="1.3"/>
        <ellipse cx="${x + 27}" cy="54" rx="15" ry="5" fill="#81C784" stroke="#111" stroke-width="1.3"/>
        <ellipse cx="${x + 27}" cy="20" rx="15" ry="5" fill="#C8E6C9" stroke="#111" stroke-width="1.3"/>`;
    } else if (it.kind === 'sphere') {
      inner += `<circle cx="${x + 27}" cy="38" r="18" fill="#90CAF9" stroke="#111" stroke-width="1.3"/>`;
    } else {
      inner += drawIsoBox(x, 24, 46, 30);
    }
    if (it.label) {
      inner += `<text x="${x + 26}" y="72" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(it.label)}</text>`;
    }
  });
  return wrapSvg(width, 82, inner);
}

// 7. spatial_scene (bàn-bóng-hộp / 3 hình ngang / 5 hình chữ thập)
function renderSpatialScene(spec) {
  const mode = spec.mode || 'table_ball_box';
  if (mode === 'horizontal_3') {
    const arr = spec.items || [
      { shape: 'circle', color: 'red' },
      { shape: 'square', color: 'blue' },
      { shape: 'triangle', color: 'green' }
    ];
    let inner = '';
    arr.forEach((s, i) => {
      inner += drawShapePrimitive(s.shape, 46 + i * 74, 34, 38, COLORS[s.color] || s.color);
    });
    return wrapSvg(240, 68, inner);
  }
  if (mode === 'cross_5') {
    const c = spec.center || { shape: 'square', color: 'blue' };
    const top = spec.top || { shape: 'circle', color: 'red' };
    const bottom = spec.bottom || { shape: 'triangle', color: 'green' };
    const left = spec.left || { shape: 'star', color: 'yellow' };
    const right = spec.right || { shape: 'heart', color: 'red' };
    const inner =
      drawShapePrimitive(c.shape, 100, 68, 32, COLORS[c.color] || c.color) +
      drawShapePrimitive(top.shape, 100, 24, 28, COLORS[top.color] || top.color) +
      drawShapePrimitive(bottom.shape, 100, 112, 28, COLORS[bottom.color] || bottom.color) +
      drawShapePrimitive(left.shape, 48, 68, 28, COLORS[left.color] || left.color) +
      drawShapePrimitive(right.shape, 152, 68, 28, COLORS[right.color] || right.color);
    return wrapSvg(200, 138, inner);
  }
  // table_ball_box
  const inner = `
    <text x="95" y="14" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" fill="#333">quả bóng</text>
    <circle cx="95" cy="34" r="16" fill="#E53935" stroke="#111" stroke-width="1.5"/>
    <rect x="30" y="50" width="130" height="8" fill="#795548" stroke="#111" stroke-width="1.4"/>
    <rect x="38" y="58" width="8" height="48" fill="#795548" stroke="#111" stroke-width="1.3"/>
    <rect x="144" y="58" width="8" height="48" fill="#795548" stroke="#111" stroke-width="1.3"/>
    ${drawIsoBox(62, 72, 56, 32)}
    <line x1="16" y1="106" x2="174" y2="106" stroke="#94A3B8" stroke-width="1.5"/>
    <text x="95" y="119" text-anchor="middle" font-family="Times New Roman, serif" font-size="11" fill="#333">cái hộp</text>
  `;
  return wrapSvg(190, 126, inner);
}

// 8. dot_split (chấm tròn đỏ + xanh tách gộp số)
function renderDotSplit(spec) {
  const left = Number(spec.left) || 5;
  const right = Number(spec.right) || 3;
  const step = 28;
  const width = 30 + (left + right) * step + 24;
  let inner = '';
  let x = 22;
  for (let i = 0; i < left; i += 1) {
    inner += `<circle cx="${x}" cy="20" r="10" fill="${COLORS.red}" stroke="#111" stroke-width="1.3"/>`;
    x += step;
  }
  x += 20;
  for (let i = 0; i < right; i += 1) {
    inner += `<circle cx="${x}" cy="20" r="10" fill="${COLORS.blue}" stroke="#111" stroke-width="1.3"/>`;
    x += step;
  }
  return wrapSvg(width, 40, inner);
}

// 9. oly_grid (Khung giấy kẻ ô ly 4 ô chuẩn Tiểu học Việt Nam)
function renderOlyGrid(spec) {
  const rows = Math.min(8, Math.max(1, Number(spec.rows) || 2));
  const cols = Number(spec.cols) || 18;
  const cell = 28; // 1 ô ly lớn = 28px (gồm 4 ô con 7px)
  const w = cols * cell + 2;
  const h = rows * cell + 2;
  let lines = `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="#ffffff" stroke="#5B8EC9" stroke-width="1.4"/>`;

  // Minor dotted lines (4x4 subgrid)
  for (let r = 0; r < rows * 4; r += 1) {
    const y = 1 + r * (cell / 4);
    if (r % 4 !== 0) {
      lines += `<line x1="1" y1="${y}" x2="${w - 1}" y2="${y}" stroke="#C8DEF4" stroke-width="0.6" stroke-dasharray="1.5,1.5"/>`;
    }
  }
  for (let c = 0; c < cols * 4; c += 1) {
    const x = 1 + c * (cell / 4);
    if (c % 4 !== 0) {
      lines += `<line x1="${x}" y1="1" x2="${x}" y2="${h - 1}" stroke="#C8DEF4" stroke-width="0.6" stroke-dasharray="1.5,1.5"/>`;
    }
  }
  // Major blue lines
  for (let r = 1; r < rows; r += 1) {
    const y = 1 + r * cell;
    lines += `<line x1="1" y1="${y}" x2="${w - 1}" y2="${y}" stroke="#6B9BD2" stroke-width="1.1"/>`;
  }
  for (let c = 1; c < cols; c += 1) {
    const x = 1 + c * cell;
    lines += `<line x1="${x}" y1="1" x2="${x}" y2="${h - 1}" stroke="#6B9BD2" stroke-width="0.9"/>`;
  }
  return wrapSvg(w, h, lines);
}

// 10. viet_illustration (15 tranh minh họa gọn nhẹ cho bài Đọc hiểu Tiếng Việt)
const VIET_ILLUS_IDS = [
  'kite', 'cat', 'flower', 'paper_boat', 'mango',
  'bee', 'pencil', 'birthday_cake', 'fishbowl', 'open_book',
  'sun', 'school_tree', 'duck_pond', 'butterfly', 'house'
];

function renderVietIllustration(spec) {
  const id = spec.illustrationId || spec.id || 'kite';
  let art = '';
  if (id === 'kite') {
    art = `<polygon points="60,12 92,48 60,84 28,48" fill="#E53935" stroke="#111" stroke-width="1.8"/>
      <line x1="60" y1="12" x2="60" y2="84" stroke="#111" stroke-width="1.2"/>
      <line x1="28" y1="48" x2="92" y2="48" stroke="#111" stroke-width="1.2"/>
      <path d="M60 84 Q70 92 55 98 Q68 104 60 110" fill="none" stroke="#111" stroke-width="1.5"/>`;
  } else if (id === 'cat') {
    art = `<ellipse cx="62" cy="70" rx="26" ry="18" fill="#FFB74D" stroke="#111" stroke-width="1.6"/>
      <circle cx="42" cy="48" r="16" fill="#FFB74D" stroke="#111" stroke-width="1.6"/>
      <polygon points="30,36 34,20 43,33" fill="#FFB74D" stroke="#111" stroke-width="1.5"/>
      <polygon points="44,33 52,20 55,36" fill="#FFB74D" stroke="#111" stroke-width="1.5"/>
      <circle cx="37" cy="46" r="2.2" fill="#111"/><circle cx="47" cy="46" r="2.2" fill="#111"/>
      <path d="M86 66 Q104 44 92 32" fill="none" stroke="#FB8C00" stroke-width="5" stroke-linecap="round"/>`;
  } else if (id === 'flower') {
    art = `<line x1="60" y1="54" x2="60" y2="104" stroke="#2E7D32" stroke-width="3.5"/>
      <ellipse cx="73" cy="84" rx="12" ry="6" transform="rotate(-25 73 84)" fill="#66BB6A" stroke="#111" stroke-width="1.2"/>
      <circle cx="60" cy="28" r="14" fill="#F06292" stroke="#111" stroke-width="1.4"/>
      <circle cx="77" cy="40" r="14" fill="#F06292" stroke="#111" stroke-width="1.4"/>
      <circle cx="71" cy="59" r="14" fill="#F06292" stroke="#111" stroke-width="1.4"/>
      <circle cx="49" cy="59" r="14" fill="#F06292" stroke="#111" stroke-width="1.4"/>
      <circle cx="43" cy="40" r="14" fill="#F06292" stroke="#111" stroke-width="1.4"/>
      <circle cx="60" cy="46" r="10" fill="#FDD835" stroke="#111" stroke-width="1.4"/>`;
  } else if (id === 'paper_boat') {
    art = `<polygon points="18,64 102,64 88,88 32,88" fill="#8D6E63" stroke="#111" stroke-width="1.6"/>
      <rect x="44" y="42" width="32" height="22" fill="#FFD54F" stroke="#111" stroke-width="1.5"/>
      <path d="M12 96 Q30 88 48 96 Q66 104 84 96 Q98 90 108 96" fill="none" stroke="#1E88E5" stroke-width="2.2"/>`;
  } else if (id === 'mango') {
    art = `<ellipse cx="62" cy="60" rx="24" ry="34" transform="rotate(18 62 60)" fill="#FFCA28" stroke="#111" stroke-width="1.8"/>
      <path d="M72 26 Q76 16 84 18" fill="none" stroke="#5D4037" stroke-width="2.5"/>`;
  } else if (id === 'bee') {
    art = `<ellipse cx="52" cy="44" rx="14" ry="10" fill="#E3F2FD" stroke="#111" stroke-width="1.3"/>
      <ellipse cx="68" cy="44" rx="14" ry="10" fill="#E3F2FD" stroke="#111" stroke-width="1.3"/>
      <ellipse cx="60" cy="64" rx="26" ry="16" fill="#FFD600" stroke="#111" stroke-width="1.6"/>
      <line x1="50" y1="49" x2="50" y2="79" stroke="#111" stroke-width="4.5"/>
      <line x1="64" y1="48" x2="64" y2="80" stroke="#111" stroke-width="4.5"/>
      <circle cx="88" cy="62" r="10" fill="#37474F" stroke="#111" stroke-width="1.4"/>`;
  } else if (id === 'pencil') {
    art = `<rect x="14" y="50" width="14" height="18" fill="#F48FB1" stroke="#111" stroke-width="1.5"/>
      <rect x="28" y="50" width="60" height="18" fill="#FDD835" stroke="#111" stroke-width="1.5"/>
      <polygon points="88,50 108,59 88,68" fill="#FFE0B2" stroke="#111" stroke-width="1.5"/>
      <polygon points="101,56 108,59 101,62" fill="#111"/>`;
  } else if (id === 'birthday_cake') {
    art = `<ellipse cx="60" cy="92" rx="40" ry="10" fill="#CBD5E1" stroke="#111" stroke-width="1.3"/>
      <rect x="28" y="56" width="64" height="34" rx="6" fill="#F48FB1" stroke="#111" stroke-width="1.5"/>
      <rect x="40" y="34" width="6" height="22" fill="#FFF" stroke="#111" stroke-width="1.2"/>
      <rect x="57" y="30" width="6" height="26" fill="#FFF" stroke="#111" stroke-width="1.2"/>
      <rect x="74" y="34" width="6" height="22" fill="#FFF" stroke="#111" stroke-width="1.2"/>
      <ellipse cx="43" cy="27" rx="4" ry="7" fill="#FF9800"/>
      <ellipse cx="60" cy="23" rx="4" ry="7" fill="#FF9800"/>
      <ellipse cx="77" cy="27" rx="4" ry="7" fill="#FF9800"/>`;
  } else if (id === 'fishbowl') {
    art = `<polygon points="18,46 36,60 18,74" fill="#FB8C00" stroke="#111" stroke-width="1.5"/>
      <ellipse cx="68" cy="60" rx="34" ry="20" fill="#FB8C00" stroke="#111" stroke-width="1.6"/>
      <circle cx="84" cy="55" r="3" fill="#111"/>`;
  } else if (id === 'open_book') {
    art = `<polygon points="18,34 60,42 60,92 18,84" fill="#E3F2FD" stroke="#111" stroke-width="1.6"/>
      <polygon points="102,34 60,42 60,92 102,84" fill="#E3F2FD" stroke="#111" stroke-width="1.6"/>
      <line x1="26" y1="50" x2="52" y2="55" stroke="#64748B" stroke-width="1.5"/>
      <line x1="26" y1="62" x2="52" y2="67" stroke="#64748B" stroke-width="1.5"/>
      <line x1="68" y1="55" x2="94" y2="50" stroke="#64748B" stroke-width="1.5"/>
      <line x1="68" y1="67" x2="94" y2="62" stroke="#64748B" stroke-width="1.5"/>`;
  } else if (id === 'house') {
    art = `<polygon points="60,18 18,54 102,54" fill="#E53935" stroke="#111" stroke-width="1.6"/>
      <rect x="28" y="54" width="64" height="46" fill="#FFF8E1" stroke="#111" stroke-width="1.6"/>
      <rect x="50" y="70" width="20" height="30" fill="#8D6E63" stroke="#111" stroke-width="1.4"/>`;
  } else if (id === 'school_tree') {
    art = `<rect x="52" y="64" width="16" height="38" fill="#795548" stroke="#111" stroke-width="1.5"/>
      <circle cx="60" cy="42" r="24" fill="#43A047" stroke="#111" stroke-width="1.5"/>
      <circle cx="42" cy="52" r="18" fill="#66BB6A" stroke="#111" stroke-width="1.4"/>
      <circle cx="78" cy="52" r="18" fill="#66BB6A" stroke="#111" stroke-width="1.4"/>`;
  } else if (id === 'sun') {
    art = `<circle cx="60" cy="60" r="24" fill="#FDD835" stroke="#111" stroke-width="1.6"/>` +
      Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return `<line x1="${60 + Math.cos(a) * 30}" y1="${60 + Math.sin(a) * 30}" x2="${60 + Math.cos(a) * 44}" y2="${60 + Math.sin(a) * 44}" stroke="#FB8C00" stroke-width="3" stroke-linecap="round"/>`;
      }).join('');
  } else if (id === 'butterfly') {
    art = `<ellipse cx="40" cy="48" rx="20" ry="14" fill="#BA68C8" stroke="#111" stroke-width="1.5"/>
      <ellipse cx="80" cy="48" rx="20" ry="14" fill="#BA68C8" stroke="#111" stroke-width="1.5"/>
      <ellipse cx="44" cy="70" rx="14" ry="12" fill="#F48FB1" stroke="#111" stroke-width="1.4"/>
      <ellipse cx="76" cy="70" rx="14" ry="12" fill="#F48FB1" stroke="#111" stroke-width="1.4"/>
      <rect x="56" y="36" width="8" height="46" rx="4" fill="#37474F"/>`;
  } else {
    // duck_pond fallback
    art = `<ellipse cx="62" cy="68" rx="24" ry="15" fill="#FDD835" stroke="#111" stroke-width="1.5"/>
      <circle cx="44" cy="46" r="13" fill="#FDD835" stroke="#111" stroke-width="1.5"/>
      <polygon points="24,48 33,44 33,52" fill="#FB8C00" stroke="#111" stroke-width="1.2"/>
      <circle cx="41" cy="44" r="2" fill="#111"/>
      <path d="M16 88 Q40 80 62 88 Q84 96 106 88" fill="none" stroke="#1E88E5" stroke-width="2.2"/>`;
  }
  const frame = `<rect x="2" y="2" width="116" height="116" rx="4" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>`;
  return wrapSvg(120, 120, frame + art);
}

// 11. analog_clock (Lớp 2-3: mặt đồng hồ kim chính xác từng phút)
function renderAnalogClock(spec) {
  const hour = Number(spec.hour) || 3;
  const minute = Number(spec.minute) || 0;
  const cx = 75;
  const cy = 75;
  const r = 60;
  let inner = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFDF7" stroke="#1E293B" stroke-width="2.6"/>`;

  for (let i = 0; i < 60; i += 1) {
    const a = (i * Math.PI) / 30 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const r1 = isHour ? r - 8 : r - 4;
    inner += `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * (r - 1)).toFixed(1)}" y2="${(cy + Math.sin(a) * (r - 1)).toFixed(1)}" stroke="#334155" stroke-width="${isHour ? 1.8 : 0.8}"/>`;
  }
  for (let h = 1; h <= 12; h += 1) {
    const a = (h * Math.PI) / 6 - Math.PI / 2;
    const tx = cx + Math.cos(a) * (r - 18);
    const ty = cy + Math.sin(a) * (r - 18) + 4.5;
    inner += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${h}</text>`;
  }

  const minAngle = (minute * Math.PI) / 30 - Math.PI / 2;
  const hourAngle = (((hour % 12) + minute / 60) * Math.PI) / 6 - Math.PI / 2;

  inner += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(hourAngle) * 32).toFixed(1)}" y2="${(cy + Math.sin(hourAngle) * 32).toFixed(1)}" stroke="#0F172A" stroke-width="3.6" stroke-linecap="round"/>`;
  inner += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(minAngle) * 46).toFixed(1)}" y2="${(cy + Math.sin(minAngle) * 46).toFixed(1)}" stroke="#E53935" stroke-width="2.2" stroke-linecap="round"/>`;
  inner += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#0F172A"/>`;

  return wrapSvg(150, 150, inner);
}

// 12. polyline_measure (Lớp 2: đường gấp khúc ABCD ghi độ dài từng đoạn)
function renderPolylineMeasure(spec) {
  const points = spec.points || ['A', 'B', 'C', 'D'];
  const lengths = spec.lengths || ['4 cm', '6 cm', '5 cm'];
  const coords = points.map((_, i) => ({
    x: 34 + i * 96,
    y: i % 2 === 0 ? 74 : 26
  }));
  const width = Math.max(260, 68 + (points.length - 1) * 96);
  let inner = `<polyline points="${coords.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#1E40AF" stroke-width="2.5"/>`;
  coords.forEach((p, i) => {
    inner += `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="#111"/>`;
    const ly = i % 2 === 0 ? p.y + 18 : p.y - 9;
    inner += `<text x="${p.x}" y="${ly}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" font-weight="bold" fill="#111">${esc(points[i])}</text>`;
    if (i < coords.length - 1 && lengths[i]) {
      const mx = (p.x + coords[i + 1].x) / 2;
      const my = (p.y + coords[i + 1].y) / 2 - 8;
      inner += `<text x="${mx}" y="${my}" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">${esc(lengths[i])}</text>`;
    }
  });
  return wrapSvg(width, 102, inner);
}

// 13. geometry_2d_labeled (Lớp 3-5: HV, HCN, Tam giác có đường cao nét đứt, Hình thang, HBH, Hình tròn, Hình ghép chữ L)
function renderGeometry2dLabeled(spec) {
  const shape = spec.shape || 'rectangle';
  const labels = spec.labels || {};
  let inner = '';

  if (shape === 'square') {
    inner = `<rect x="60" y="20" width="90" height="90" fill="#E3F2FD" stroke="#111" stroke-width="1.8"/>
      <text x="105" y="128" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.side || '6 cm')}</text>`;
    return wrapSvg(210, 140, inner);
  }
  if (shape === 'rectangle') {
    inner = `<rect x="40" y="24" width="150" height="78" fill="#E3F2FD" stroke="#111" stroke-width="1.8"/>
      <text x="115" y="120" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.length || '8 cm')}</text>
      <text x="202" y="68" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.width || '5 cm')}</text>`;
    return wrapSvg(255, 134, inner);
  }
  if (shape === 'triangle') {
    inner = `<polygon points="105,18 205,112 35,112" fill="#FFF3E0" stroke="#111" stroke-width="1.8" stroke-linejoin="round"/>
      <line x1="105" y1="18" x2="105" y2="112" stroke="#D32F2F" stroke-width="1.5" stroke-dasharray="4,3"/>
      <rect x="105" y="102" width="10" height="10" fill="none" stroke="#111" stroke-width="1.2"/>
      <text x="120" y="130" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.base || '10 cm')}</text>
      <text x="98" y="72" text-anchor="end" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">${esc(labels.height || '6 cm')}</text>`;
    return wrapSvg(240, 142, inner);
  }
  if (shape === 'trapezoid') {
    inner = `<polygon points="70,24 165,24 205,108 35,108" fill="#E8F5E9" stroke="#111" stroke-width="1.8"/>
      <line x1="70" y1="24" x2="70" y2="108" stroke="#D32F2F" stroke-width="1.5" stroke-dasharray="4,3"/>
      <rect x="70" y="98" width="10" height="10" fill="none" stroke="#111" stroke-width="1.2"/>
      <text x="118" y="16" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.topBase || '6 cm')}</text>
      <text x="120" y="126" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.bottomBase || '10 cm')}</text>
      <text x="64" y="70" text-anchor="end" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">${esc(labels.height || '5 cm')}</text>`;
    return wrapSvg(240, 138, inner);
  }
  if (shape === 'circle') {
    const showDiameter = Boolean(labels.diameter);
    inner = `<circle cx="90" cy="70" r="52" fill="#E3F2FD" stroke="#111" stroke-width="1.8"/>
      <circle cx="90" cy="70" r="3" fill="#111"/>
      <text x="83" y="66" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">O</text>
      ${
        showDiameter
          ? `<line x1="38" y1="70" x2="142" y2="70" stroke="#D32F2F" stroke-width="1.6"/>
             <text x="90" y="88" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">d = ${esc(labels.diameter)}</text>`
          : `<line x1="90" y1="70" x2="142" y2="70" stroke="#D32F2F" stroke-width="1.6"/>
             <text x="116" y="64" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">r = ${esc(labels.radius || '4 cm')}</text>`
      }`;
    return wrapSvg(180, 138, inner);
  }
  // parallelogram
  inner = `<polygon points="62,24 202,24 172,104 32,104" fill="#F3E5F5" stroke="#111" stroke-width="1.8"/>
    <line x1="62" y1="24" x2="62" y2="104" stroke="#D32F2F" stroke-width="1.4" stroke-dasharray="4,3"/>
    <text x="105" y="122" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.base || '12 cm')}</text>
    <text x="56" y="68" text-anchor="end" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">${esc(labels.height || '7 cm')}</text>`;
  return wrapSvg(235, 134, inner);
}

// 14. geometry_3d_labeled (Lớp 5: Hình hộp chữ nhật / Hình lập phương có cạnh khuất nét đứt + kích thước a, b, h)
function renderGeometry3dLabeled(spec) {
  const isCube = spec.shape === 'cube';
  const w = isCube ? 84 : 124;
  const h = isCube ? 84 : 68;
  const dx = 30;
  const dy = 24;
  const x = 36;
  const y = 36;
  const labels = spec.labels || {};

  const inner = `
    <polygon points="${x},${y} ${x + dx},${y - dy} ${x + w + dx},${y - dy} ${x + w},${y}" fill="#FFF3E0" stroke="#111" stroke-width="1.6"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#FFE0B2" fill-opacity="0.7" stroke="#111" stroke-width="1.6"/>
    <polygon points="${x + w},${y} ${x + w + dx},${y - dy} ${x + w + dx},${y + h - dy} ${x + w},${y + h}" fill="#FFCC80" fill-opacity="0.8" stroke="#111" stroke-width="1.6"/>
    <line x1="${x + dx}" y1="${y - dy}" x2="${x + dx}" y2="${y + h - dy}" stroke="#64748B" stroke-width="1.1" stroke-dasharray="4,3"/>
    <line x1="${x}" y1="${y + h}" x2="${x + dx}" y2="${y + h - dy}" stroke="#64748B" stroke-width="1.1" stroke-dasharray="4,3"/>
    <line x1="${x + dx}" y1="${y + h - dy}" x2="${x + w + dx}" y2="${y + h - dy}" stroke="#64748B" stroke-width="1.1" stroke-dasharray="4,3"/>
    <text x="${x + w / 2}" y="${y + h + 18}" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.length || '8 dm')}</text>
    ${!isCube ? `<text x="${x + w + dx / 2 + 16}" y="${y + h - dy / 2 + 12}" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(labels.width || '5 dm')}</text>` : ''}
    ${!isCube ? `<text x="${x + w + dx + 8}" y="${y + h / 2 - dy / 2 + 4}" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">${esc(labels.height || '4 dm')}</text>` : ''}
  `;
  return wrapSvg(x + w + dx + 68, y + h + 28, inner);
}

// 15. tape_diagram (Lớp 2-5: Sơ đồ đoạn thẳng cho Tổng-Hiệu / Tổng-Tỉ / Hiệu-Tỉ)
function renderTapeDiagram(spec) {
  const rows = spec.rows || [
    { label: 'Số bé', parts: 2 },
    { label: 'Số lớn', parts: 3 }
  ];
  const unitW = 36;
  const maxParts = Math.max(1, ...rows.map((r) => Number(r.parts) || 1));
  const labelW = 92;
  const width = labelW + maxParts * unitW + 84;
  const height = 24 + rows.length * 36 + 10;

  let inner = '';
  rows.forEach((r, idx) => {
    const y = 20 + idx * 36;
    const pCount = Number(r.parts) || 1;
    inner += `<text x="${labelW - 8}" y="${y + 15}" text-anchor="end" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(r.label)}:</text>`;
    for (let p = 0; p < pCount; p += 1) {
      inner += `<rect x="${labelW + p * unitW}" y="${y}" width="${unitW}" height="20" fill="${idx === 0 ? '#DBEAFE' : '#FEF3C7'}" stroke="#111" stroke-width="1.3"/>`;
    }
    if (r.extraLabel) {
      inner += `<text x="${labelW + pCount * unitW + 8}" y="${y + 15}" font-family="Times New Roman, serif" font-size="12" fill="#B91C1C">${esc(r.extraLabel)}</text>`;
    }
  });
  if (spec.totalLabel) {
    const rx = labelW + maxParts * unitW + 14;
    inner += `<path d="M${rx},20 L${rx + 8},20 L${rx + 8},${height - 16} L${rx},${height - 16}" fill="none" stroke="#111" stroke-width="1.3"/>
      <text x="${rx + 14}" y="${height / 2 + 4}" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#B91C1C">${esc(spec.totalLabel)}</text>`;
  }
  return wrapSvg(width, height, inner);
}

// 16. stat_chart (Biểu đồ tranh / Biểu đồ cột / Biểu đồ hình quạt tròn)
function renderStatChart(spec) {
  const kind = spec.kind || 'bar';
  const data = spec.data || [];

  if (kind === 'pie') {
    const cx = 78;
    const cy = 78;
    const r = 60;
    const palette = ['#60A5FA', '#FBBF24', '#34D399', '#F87171', '#A78BFA'];
    let angle = -Math.PI / 2;
    let slices = '';
    let legend = '';

    data.forEach((d, idx) => {
      const pct = Number(d.value) || 0;
      const sweep = (pct / 100) * Math.PI * 2;
      const x1 = cx + Math.cos(angle) * r;
      const y1 = cy + Math.sin(angle) * r;
      const endA = angle + sweep;
      const x2 = cx + Math.cos(endA) * r;
      const y2 = cy + Math.sin(endA) * r;
      const largeArc = sweep > Math.PI ? 1 : 0;
      const col = palette[idx % palette.length];
      slices += `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${largeArc} 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${col}" stroke="#111" stroke-width="1.3"/>`;

      const midA = angle + sweep / 2;
      const lx = cx + Math.cos(midA) * (r * 0.6);
      const ly = cy + Math.sin(midA) * (r * 0.6) + 4;
      if (pct >= 10) {
        slices += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#111">${pct}%</text>`;
      }
      const legY = 30 + idx * 24;
      legend += `<rect x="160" y="${legY - 10}" width="14" height="14" fill="${col}" stroke="#111" stroke-width="1"/>
        <text x="180" y="${legY + 1}" font-family="Times New Roman, serif" font-size="12" fill="#111">${esc(d.label)} (${pct}%)</text>`;
      angle = endA;
    });
    return wrapSvg(320, 156, slices + legend);
  }

  if (kind === 'pictogram') {
    const rowH = 30;
    const h = 34 + data.length * rowH + 22;
    let inner = `<rect x="8" y="8" width="334" height="${h - 32}" fill="#fff" stroke="#111" stroke-width="1.3"/>`;
    data.forEach((d, idx) => {
      const y = 8 + idx * rowH;
      if (idx > 0) inner += `<line x1="8" y1="${y}" x2="342" y2="${y}" stroke="#111" stroke-width="1"/>`;
      inner += `<text x="16" y="${y + 20}" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(d.label)}</text>`;
      const icons = Math.min(8, Number(d.icons) || 1);
      for (let k = 0; k < icons; k += 1) {
        inner += drawShapePrimitive(spec.icon || 'star', 120 + k * 26, y + 15, 16, COLORS.yellow);
      }
    });
    inner += `<line x1="100" y1="8" x2="100" y2="${h - 24}" stroke="#111" stroke-width="1.2"/>`;
    if (spec.legend) {
      inner += `<text x="12" y="${h - 6}" font-family="Times New Roman, serif" font-size="11.5" font-style="italic" fill="#333">${esc(spec.legend)}</text>`;
    }
    return wrapSvg(350, h, inner);
  }

  // bar chart (Lớp 4)
  const maxVal = Math.max(10, ...data.map((d) => Number(d.value) || 0));
  const chartW = Math.max(280, 60 + data.length * 64);
  const chartH = 165;
  const baseY = 132;
  const maxBarH = 96;
  const palette = ['#60A5FA', '#34D399', '#FBBF24', '#F87171', '#A78BFA'];

  let inner = `<line x1="42" y1="22" x2="42" y2="${baseY}" stroke="#111" stroke-width="1.5"/>
    <line x1="42" y1="${baseY}" x2="${chartW - 14}" y2="${baseY}" stroke="#111" stroke-width="1.5"/>`;

  data.forEach((d, idx) => {
    const val = Number(d.value) || 0;
    const bh = Math.round((val / maxVal) * maxBarH);
    const bx = 58 + idx * 62;
    const by = baseY - bh;
    inner += `<rect x="${bx}" y="${by}" width="34" height="${bh}" fill="${palette[idx % palette.length]}" stroke="#111" stroke-width="1.2"/>`;
    inner += `<text x="${bx + 17}" y="${by - 5}" text-anchor="middle" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#111">${val}</text>`;
    inner += `<text x="${bx + 17}" y="${baseY + 16}" text-anchor="middle" font-family="Times New Roman, serif" font-size="12" fill="#111">${esc(d.label)}</text>`;
  });
  if (spec.unit) {
    inner += `<text x="10" y="16" font-family="Times New Roman, serif" font-size="11" font-style="italic" fill="#444">(${esc(spec.unit)})</text>`;
  }
  return wrapSvg(chartW, chartH, inner);
}

// 17. motion_diagram (Lớp 5: sơ đồ chuyển động đều A <-> B)
function renderMotionDiagram(spec) {
  const opposite = spec.direction !== 'same';
  const inner = `
    <line x1="36" y1="54" x2="314" y2="54" stroke="#111" stroke-width="2.2"/>
    <circle cx="36" cy="54" r="4" fill="#111"/>
    <circle cx="314" cy="54" r="4" fill="#111"/>
    <text x="36" y="74" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" font-weight="bold" fill="#111">A</text>
    <text x="314" y="74" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" font-weight="bold" fill="#111">B</text>
    <line x1="48" y1="36" x2="124" y2="36" stroke="#1E88E5" stroke-width="2.2"/>
    <polygon points="124,31 134,36 124,41" fill="#1E88E5"/>
    <text x="88" y="26" text-anchor="middle" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#1E40AF">${esc(spec.v1 || '42 km/giờ')}</text>
    ${
      opposite
        ? `<line x1="302" y1="36" x2="226" y2="36" stroke="#E53935" stroke-width="2.2"/>
           <polygon points="226,31 216,36 226,41" fill="#E53935"/>
           <text x="262" y="26" text-anchor="middle" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#B91C1C">${esc(spec.v2 || '48 km/giờ')}</text>`
        : `<line x1="176" y1="36" x2="252" y2="36" stroke="#E53935" stroke-width="2.2"/>
           <polygon points="252,31 262,36 252,41" fill="#E53935"/>
           <text x="214" y="26" text-anchor="middle" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#B91C1C">${esc(spec.v2 || '36 km/giờ')}</text>`
    }
    <text x="175" y="76" text-anchor="middle" font-family="Times New Roman, serif" font-size="13" font-weight="bold" fill="#111">${esc(spec.distance || '180 km')}</text>
  `;
  return wrapSvg(350, 88, inner);
}

// 18. ruled_writing_lines (Lớp 2-5: khung dòng kẻ ngang chấm/mờ chuẩn giấy kiểm tra)
function renderRuledWritingLines(spec) {
  const rows = Math.min(26, Math.max(2, Number(spec.rows) || 6));
  const w = 520;
  const rowH = 26;
  const h = rows * rowH + 8;
  let lines = '';
  for (let i = 1; i <= rows; i += 1) {
    const y = i * rowH;
    lines += `<line x1="4" y1="${y}" x2="${w - 4}" y2="${y}" stroke="#64748B" stroke-width="1" stroke-dasharray="2,3"/>`;
  }
  return wrapSvg(w, h, lines);
}

/**
 * Dispatcher trung tâm: Nhận visual spec JSON -> trả chuỗi SVG hoàn chỉnh
 */
function renderVisualSvg(visual) {
  if (!visual || !visual.type) return '';
  switch (visual.type) {
    case 'count_items':
      return renderCountItems(visual);
    case 'single_shape':
      return renderSingleShape(visual);
    case 'shape_pattern':
      return renderShapePattern(visual);
    case 'shape_grid':
      return renderShapeGrid(visual);
    case 'labeled_shapes':
      return renderLabeledShapes(visual);
    case 'cube_stack_3d':
      return renderCubeStack3d(visual);
    case 'solid_row':
      return renderSolidRow(visual);
    case 'spatial_scene':
      return renderSpatialScene(visual);
    case 'dot_split':
      return renderDotSplit(visual);
    case 'oly_grid':
      return renderOlyGrid(visual);
    case 'viet_illustration':
      return renderVietIllustration(visual);
    case 'analog_clock':
      return renderAnalogClock(visual);
    case 'polyline_measure':
      return renderPolylineMeasure(visual);
    case 'geometry_2d_labeled':
      return renderGeometry2dLabeled(visual);
    case 'geometry_3d_labeled':
      return renderGeometry3dLabeled(visual);
    case 'tape_diagram':
      return renderTapeDiagram(visual);
    case 'stat_chart':
      return renderStatChart(visual);
    case 'motion_diagram':
      return renderMotionDiagram(visual);
    case 'ruled_writing_lines':
      return renderRuledWritingLines(visual);
    default:
      return '';
  }
}

module.exports = {
  VIET_ILLUS_IDS,
  renderVisualSvg
};
