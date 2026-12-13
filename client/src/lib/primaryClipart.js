/**
 * Thư viện 28 hình ảnh 1 đơn vị (1 unit) chuẩn in ấn A4 cho đề Tiểu học (Lớp 1–5)
 * Hỗ trợ kéo thả nhiều hình vào cùng 1 câu hỏi -> tự động ghép thành ảnh PNG 2x sắc nét cho Web & Word (.docx)
 */

const UNIT_SIZE = 72;

function wrapUnitSvg(inner, size = UNIT_SIZE) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 72 72"><rect width="72" height="72" fill="#ffffff"/>${inner}</svg>`;
}

export const CLIPART_CATEGORIES = [
  'Tất cả',
  'Trái cây & Kẹo',
  'Động vật',
  'Đồ vật & Thiên nhiên',
  'Hình học'
];

export const PRIMARY_CLIPART = [
  // ==================== 1. TRÁI CÂY & KẸO (8 hình 1-unit) ====================
  {
    id: 'unit_orange',
    label: 'Quả cam',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <circle cx="36" cy="40" r="22" fill="#FB923C" stroke="#1E293B" stroke-width="2.4"/>
      <circle cx="29" cy="33" r="2" fill="#FED7AA"/>
      <circle cx="24" cy="41" r="1.6" fill="#FED7AA"/>
      <path d="M36 18 Q37 11 41 9" fill="none" stroke="#5D4037" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="45" cy="14" rx="8" ry="4" transform="rotate(-22 45 14)" fill="#4ADE80" stroke="#1E293B" stroke-width="1.8"/>
    `
  },
  {
    id: 'unit_apple',
    label: 'Trái táo',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M32 22 C17 20, 12 36, 18 50 C22 59, 31 60, 36 56 C41 60, 50 59, 54 50 C60 36, 55 20, 40 22 C38 22, 36 24, 36 24 C36 24, 34 22, 32 22 Z" fill="#EF4444" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M25 32 Q23 39 26 44" fill="none" stroke="#FCA5A5" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M36 23 Q37 13 42 10" fill="none" stroke="#5D4037" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="46" cy="15" rx="7.5" ry="3.8" transform="rotate(-24 46 15)" fill="#4ADE80" stroke="#1E293B" stroke-width="1.8"/>
    `
  },
  {
    id: 'unit_lollipop',
    label: 'Kẹo mút',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <line x1="36" y1="42" x2="36" y2="65" stroke="#64748B" stroke-width="4" stroke-linecap="round"/>
      <circle cx="36" cy="26" r="18" fill="#F472B6" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M36 26 m-10 0 a10 10 0 1 0 20 0 a7 7 0 1 0 -14 0 a4 4 0 1 0 8 0" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_candy',
    label: 'Viên kẹo',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <polygon points="8,24 22,36 8,48" fill="#FBBF24" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="64,24 50,36 64,48" fill="#FBBF24" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
      <ellipse cx="36" cy="36" rx="17" ry="13" fill="#38BDF8" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M29 24 L33 48 M39 24 L43 48" stroke="#FFFFFF" stroke-width="2.6"/>
    `
  },
  {
    id: 'unit_banana',
    label: 'Quả chuối',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M16 48 C24 58, 52 54, 58 24 C59 18, 54 15, 51 18 C47 34, 34 44, 18 42 C14 42, 13 45, 16 48 Z" fill="#FACC15" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M53 16 L57 12" stroke="#5D4037" stroke-width="3" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_strawberry',
    label: 'Dâu tây',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M36 60 C22 52, 16 36, 20 26 C24 19, 48 19, 52 26 C56 36, 50 52, 36 60 Z" fill="#F43F5E" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M22 24 L30 16 L36 22 L42 16 L50 24 L42 26 L36 23 L30 26 Z" fill="#22C55E" stroke="#1E293B" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="29" cy="34" r="1.5" fill="#FEF08A"/><circle cx="42" cy="34" r="1.5" fill="#FEF08A"/>
      <circle cx="36" cy="42" r="1.5" fill="#FEF08A"/><circle cx="31" cy="48" r="1.5" fill="#FEF08A"/>
      <circle cx="41" cy="48" r="1.5" fill="#FEF08A"/>
    `
  },
  {
    id: 'unit_watermelon',
    label: 'Dưa hấu',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M10 34 A26 26 0 0 0 62 34 Z" fill="#16A34A" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M15 34 A21 21 0 0 0 57 34 Z" fill="#FB7185" stroke="#1E293B" stroke-width="1.6"/>
      <circle cx="28" cy="41" r="1.8" fill="#1E293B"/><circle cx="36" cy="45" r="1.8" fill="#1E293B"/><circle cx="44" cy="41" r="1.8" fill="#1E293B"/>
    `
  },
  {
    id: 'unit_cupcake',
    label: 'Bánh ngọt',
    category: 'Trái cây & Kẹo',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <polygon points="20,40 52,40 47,62 25,62" fill="#FDBA74" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M17 40 C16 28, 26 22, 36 22 C46 22, 56 28, 55 40 Z" fill="#F9A8D4" stroke="#1E293B" stroke-width="2.2"/>
      <circle cx="36" cy="18" r="5" fill="#EF4444" stroke="#1E293B" stroke-width="1.8"/>
    `
  },

  // ==================== 2. ĐỘNG VẬT (6 hình 1-unit) ====================
  {
    id: 'unit_fish',
    label: 'Con cá',
    category: 'Động vật',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M10 36 C19 19, 43 19, 52 36 C43 53, 19 53, 10 36 Z" fill="#38BDF8" stroke="#1E293B" stroke-width="2.4"/>
      <polygon points="51,36 64,23 64,49" fill="#0284C7" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="22" cy="33" r="2.8" fill="#1E293B"/>
      <path d="M31 27 Q35 36 31 45" fill="none" stroke="#1E293B" stroke-width="2"/>
    `
  },
  {
    id: 'unit_duck',
    label: 'Con vịt',
    category: 'Động vật',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <ellipse cx="38" cy="46" rx="20" ry="13" fill="#FDE047" stroke="#1E293B" stroke-width="2.3"/>
      <circle cx="26" cy="27" r="11" fill="#FDE047" stroke="#1E293B" stroke-width="2.3"/>
      <polygon points="15,26 8,29 15,32" fill="#FB923C" stroke="#1E293B" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="23" cy="25" r="2" fill="#1E293B"/>
      <path d="M33 44 Q42 50 48 42" fill="none" stroke="#CA8A04" stroke-width="2" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_cat',
    label: 'Con mèo',
    category: 'Động vật',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <polygon points="17,28 21,12 31,23" fill="#FDBA74" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="55,28 51,12 41,23" fill="#FDBA74" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="36" cy="39" r="20" fill="#FDBA74" stroke="#1E293B" stroke-width="2.4"/>
      <circle cx="29" cy="36" r="2.4" fill="#1E293B"/><circle cx="43" cy="36" r="2.4" fill="#1E293B"/>
      <polygon points="34,42 38,42 36,45" fill="#F43F5E"/>
      <path d="M12 40 H22 M12 45 H22 M50 40 H60 M50 45 H60" stroke="#1E293B" stroke-width="1.6" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_chick',
    label: 'Gà con',
    category: 'Động vật',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <circle cx="36" cy="40" r="19" fill="#FEF08A" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M33 21 Q36 14 39 21" fill="none" stroke="#EAB308" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="29" cy="37" r="2.2" fill="#1E293B"/><circle cx="43" cy="37" r="2.2" fill="#1E293B"/>
      <polygon points="33,42 39,42 36,47" fill="#F97316" stroke="#1E293B" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M30 59 V64 M42 59 V64" stroke="#F97316" stroke-width="2.4" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_butterfly',
    label: 'Con bướm',
    category: 'Động vật',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <ellipse cx="22" cy="29" rx="13" ry="11" fill="#C084FC" stroke="#1E293B" stroke-width="2.2"/>
      <ellipse cx="50" cy="29" rx="13" ry="11" fill="#C084FC" stroke="#1E293B" stroke-width="2.2"/>
      <ellipse cx="24" cy="46" rx="10" ry="9" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <ellipse cx="48" cy="46" rx="10" ry="9" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <rect x="33" y="20" width="6" height="34" rx="3" fill="#334155"/>
      <path d="M34 20 Q29 12 25 14 M38 20 Q43 12 47 14" fill="none" stroke="#1E293B" stroke-width="1.8" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_bee',
    label: 'Con ong',
    category: 'Động vật',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <ellipse cx="30" cy="25" rx="10" ry="7" fill="#E0F2FE" stroke="#1E293B" stroke-width="1.8"/>
      <ellipse cx="42" cy="25" rx="10" ry="7" fill="#E0F2FE" stroke="#1E293B" stroke-width="1.8"/>
      <ellipse cx="36" cy="43" rx="18" ry="12" fill="#FACC15" stroke="#1E293B" stroke-width="2.4"/>
      <line x1="29" y1="32" x2="29" y2="54" stroke="#1E293B" stroke-width="4"/>
      <line x1="39" y1="31" x2="39" y2="55" stroke="#1E293B" stroke-width="4"/>
      <circle cx="52" cy="41" r="2.2" fill="#1E293B"/>
    `
  },

  // ==================== 3. ĐỒ VẬT & THIÊN NHIÊN (8 hình 1-unit) ====================
  {
    id: 'unit_star',
    label: 'Ngôi sao',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <polygon points="36,10 43,27 62,28 47,40 52,59 36,48 20,59 25,40 10,28 29,27" fill="#FACC15" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>
    `
  },
  {
    id: 'unit_flower',
    label: 'Bông hoa',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <circle cx="36" cy="20" r="10.5" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <circle cx="51" cy="31" r="10.5" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <circle cx="45" cy="49" r="10.5" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <circle cx="27" cy="49" r="10.5" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <circle cx="21" cy="31" r="10.5" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
      <circle cx="36" cy="36" r="8.5" fill="#FDE047" stroke="#1E293B" stroke-width="2.2"/>
    `
  },
  {
    id: 'unit_balloon',
    label: 'Bóng bay',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <ellipse cx="36" cy="29" rx="17" ry="20" fill="#A855F7" stroke="#1E293B" stroke-width="2.4"/>
      <ellipse cx="30" cy="22" rx="3.5" ry="6" transform="rotate(-18 30 22)" fill="#E9D5FF"/>
      <polygon points="33,49 39,49 36,53" fill="#A855F7" stroke="#1E293B" stroke-width="1.6"/>
      <path d="M36 53 Q41 59 34 65" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_leaf',
    label: 'Chiếc lá',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M16 54 C16 26, 36 14, 58 14 C56 38, 44 56, 16 54 Z" fill="#4ADE80" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M12 58 L52 20" stroke="#1E293B" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M30 42 L28 32 M40 32 L38 24 M34 38 L44 40" stroke="#166534" stroke-width="1.8" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_pencil',
    label: 'Bút chì',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <g transform="rotate(-35 36 36)">
        <rect x="10" y="29" width="10" height="14" rx="2" fill="#F472B6" stroke="#1E293B" stroke-width="2.2"/>
        <rect x="20" y="29" width="32" height="14" fill="#FACC15" stroke="#1E293B" stroke-width="2.2"/>
        <polygon points="52,29 64,36 52,43" fill="#FED7AA" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
        <polygon points="60,34 64,36 60,38" fill="#1E293B"/>
      </g>
    `
  },
  {
    id: 'unit_book',
    label: 'Quyển sách',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <rect x="16" y="14" width="40" height="46" rx="4" fill="#3B82F6" stroke="#1E293B" stroke-width="2.4"/>
      <line x1="23" y1="14" x2="23" y2="60" stroke="#1E293B" stroke-width="2.2"/>
      <rect x="28" y="23" width="22" height="10" rx="2" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.6"/>
      <line x1="29" y1="42" x2="49" y2="42" stroke="#DBEAFE" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="29" y1="48" x2="44" y2="48" stroke="#DBEAFE" stroke-width="2.4" stroke-linecap="round"/>
    `
  },
  {
    id: 'unit_ball',
    label: 'Quả bóng',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <circle cx="36" cy="36" r="22" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>
      <polygon points="36,26 44,32 41,42 31,42 28,32" fill="#1E293B"/>
      <path d="M36 14 V26 M44 32 L56 28 M41 42 L48 54 M31 42 L24 54 M28 32 L16 28" stroke="#1E293B" stroke-width="2"/>
    `
  },
  {
    id: 'unit_car',
    label: 'Ô tô',
    category: 'Đồ vật & Thiên nhiên',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <path d="M12 46 V35 L20 24 H48 L57 35 H62 V46 Z" fill="#EF4444" stroke="#1E293B" stroke-width="2.3" stroke-linejoin="round"/>
      <polygon points="23,27 34,27 34,35 19,35" fill="#E0F2FE" stroke="#1E293B" stroke-width="1.6"/>
      <polygon points="37,27 46,27 52,35 37,35" fill="#E0F2FE" stroke="#1E293B" stroke-width="1.6"/>
      <circle cx="22" cy="48" r="6.5" fill="#334155" stroke="#1E293B" stroke-width="2"/><circle cx="22" cy="48" r="2.2" fill="#E2E8F0"/>
      <circle cx="50" cy="48" r="6.5" fill="#334155" stroke="#1E293B" stroke-width="2"/><circle cx="50" cy="48" r="2.2" fill="#E2E8F0"/>
    `
  },

  // ==================== 4. HÌNH HỌC & KÝ HIỆU (6 hình 1-unit) ====================
  {
    id: 'shape_circle',
    label: 'Hình tròn',
    category: 'Hình học',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `<circle cx="36" cy="36" r="22" fill="#CBD5E1" stroke="#1E293B" stroke-width="2.8"/>`
  },
  {
    id: 'shape_triangle',
    label: 'Hình tam giác',
    category: 'Hình học',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `<polygon points="36,13 60,57 12,57" fill="#CBD5E1" stroke="#1E293B" stroke-width="2.8" stroke-linejoin="round"/>`
  },
  {
    id: 'shape_square',
    label: 'Hình vuông',
    category: 'Hình học',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `<rect x="15" y="15" width="42" height="42" fill="#CBD5E1" stroke="#1E293B" stroke-width="2.8"/>`
  },
  {
    id: 'shape_rect',
    label: 'Hình chữ nhật',
    category: 'Hình học',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `<rect x="8" y="21" width="56" height="30" fill="#CBD5E1" stroke="#1E293B" stroke-width="2.8"/>`
  },
  {
    id: 'shape_cube',
    label: 'Khối lập phương',
    category: 'Hình học',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <polygon points="16,26 28,15 58,15 46,26" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="16" y="26" width="30" height="30" fill="#60A5FA" stroke="#1E293B" stroke-width="2.2"/>
      <polygon points="46,26 58,15 58,45 46,56" fill="#2563EB" stroke="#1E293B" stroke-width="2.2" stroke-linejoin="round"/>
    `
  },
  {
    id: 'unit_question',
    label: 'Dấu hỏi (?)',
    category: 'Hình học',
    width: UNIT_SIZE,
    height: UNIT_SIZE,
    inner: `
      <rect x="12" y="12" width="48" height="48" rx="10" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5,4"/>
      <text x="36" y="48" text-anchor="middle" font-family="Times New Roman, serif" font-size="38" font-weight="bold" fill="#0F172A">?</text>
    `
  }
].map((item) => ({
  ...item,
  svg: wrapUnitSvg(item.inner, item.width)
}));

export function getClipartById(id) {
  return PRIMARY_CLIPART.find((c) => c.id === id) || null;
}

export function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Ghép danh sách nhiều hình 1-unit (1..20 hình) thành 1 SVG tổng hợp cân đối, tự xuống hàng gọn gàng
 */
export function composeUnitsSvg(unitIds) {
  const items = (unitIds || []).map(getClipartById).filter(Boolean);
  if (items.length === 0) return { svg: '', width: 72, height: 72 };

  const maxPerRow = items.length <= 8 ? items.length : Math.ceil(items.length / 2);
  const rowCount = Math.ceil(items.length / maxPerRow);
  const cellW = 68;
  const cellH = 68;
  const padX = 12;
  const padY = 8;
  const width = padX * 2 + maxPerRow * cellW;
  const height = padY * 2 + rowCount * cellH;

  let inner = '';
  for (let r = 0; r < rowCount; r += 1) {
    const rowItems = items.slice(r * maxPerRow, (r + 1) * maxPerRow);
    const rowW = rowItems.length * cellW;
    const startX = Math.round((width - rowW) / 2);
    const y = padY + r * cellH;

    rowItems.forEach((it, ci) => {
      const x = startX + ci * cellW;
      // Scale nhẹ từ viewBox 72x72 sang 64x64 đặt giữa ô 68x68
      inner += `<g transform="translate(${x + 2}, ${y + 2}) scale(0.8889)">${it.inner}</g>`;
    });
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/>${inner}</svg>`;
  return { svg, width, height };
}

/**
 * Render 1 SVG (đơn lẻ hoặc ghép nhiều hình) thành file PNG sắc nét 2x để upload lên /api/media/upload
 */
async function renderSvgToPngFile(svg, width, height, fileName) {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, Math.round(width * scale));
  canvas.height = Math.max(64, Math.round(height * scale));
  const ctx = canvas.getContext('2d');

  const img = new Image();
  img.src = svgToDataUrl(svg);
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return new File([blob], fileName, { type: 'image/png' });
}

export async function clipartToPngFile(clipart) {
  return renderSvgToPngFile(clipart.svg, clipart.width, clipart.height, `${clipart.id}.png`);
}

export async function composeClipartUnitsToPngFile(unitIds) {
  const { svg, width, height } = composeUnitsSvg(unitIds);
  if (!svg) return null;
  const name = `composed_${unitIds.length}u_${Date.now()}.png`;
  return renderSvgToPngFile(svg, width, height, name);
}
