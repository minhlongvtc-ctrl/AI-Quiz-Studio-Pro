/**
 * Thư viện hình ảnh minh họa chuẩn in ấn A4 cho đề Tiểu học (Toán lớp 1-5)
 * Render SVG sắc nét -> chuyển sang PNG 2x để nhúng đồng bộ vào Web & Word (.docx)
 */

function repeatSvg(count, itemWidth, renderItem, totalHeight = 76) {
  const pad = 10;
  const width = pad * 2 + count * itemWidth;
  const items = Array.from({ length: count }, (_, i) => renderItem(pad + i * itemWidth, i)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}"><rect width="100%" height="100%" fill="#ffffff"/>${items}</svg>`;
}

const fishItem = (x) => `
  <g transform="translate(${x}, 14)">
    <path d="M12 24 C20 10, 42 10, 50 24 C42 38, 20 38, 12 24 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>
    <polygon points="50,24 62,13 62,35" fill="#cbd5e1" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="23" cy="21" r="2.6" fill="#1e293b"/>
    <path d="M31 16 Q35 24 31 32" fill="none" stroke="#1e293b" stroke-width="1.8"/>
  </g>
`;

const flowerItem = (x) => `
  <g transform="translate(${x + 28}, 38)">
    <circle cx="0" cy="-14" r="9" fill="#e2e8f0" stroke="#1e293b" stroke-width="2"/>
    <circle cx="13" cy="-4" r="9" fill="#e2e8f0" stroke="#1e293b" stroke-width="2"/>
    <circle cx="8" cy="12" r="9" fill="#e2e8f0" stroke="#1e293b" stroke-width="2"/>
    <circle cx="-8" cy="12" r="9" fill="#e2e8f0" stroke="#1e293b" stroke-width="2"/>
    <circle cx="-13" cy="-4" r="9" fill="#e2e8f0" stroke="#1e293b" stroke-width="2"/>
    <circle cx="0" cy="0" r="6" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
  </g>
`;

const appleItem = (x) => `
  <g transform="translate(${x + 8}, 12)">
    <path d="M22 14 C10 14, 6 28, 11 40 C15 48, 22 47, 25 44 C28 47, 35 48, 39 40 C44 28, 40 14, 28 14 C26 14, 24 16, 25 16 C26 16, 24 14, 22 14 Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="2.2"/>
    <path d="M25 15 Q26 6 31 4" fill="none" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round"/>
    <ellipse cx="32" cy="10" rx="6" ry="3.2" transform="rotate(-20 32 10)" fill="#cbd5e1" stroke="#1e293b" stroke-width="1.8"/>
  </g>
`;

export const PRIMARY_CLIPART = [
  // Hình học cơ bản (dùng làm đáp án A/B/C/D hoặc minh họa)
  {
    id: 'shape_circle',
    label: 'Hình tròn',
    category: 'Hình học',
    width: 140,
    height: 110,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="110" viewBox="0 0 140 110"><rect width="140" height="110" fill="#ffffff"/><circle cx="70" cy="55" r="38" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/></svg>`
  },
  {
    id: 'shape_triangle',
    label: 'Hình tam giác',
    category: 'Hình học',
    width: 140,
    height: 110,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="110" viewBox="0 0 140 110"><rect width="140" height="110" fill="#ffffff"/><polygon points="70,15 116,92 24,92" fill="#cbd5e1" stroke="#1e293b" stroke-width="3" stroke-linejoin="round"/></svg>`
  },
  {
    id: 'shape_square',
    label: 'Hình vuông',
    category: 'Hình học',
    width: 140,
    height: 110,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="110" viewBox="0 0 140 110"><rect width="140" height="110" fill="#ffffff"/><rect x="33" y="18" width="74" height="74" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/></svg>`
  },
  {
    id: 'shape_rect',
    label: 'Hình chữ nhật',
    category: 'Hình học',
    width: 160,
    height: 110,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="110" viewBox="0 0 160 110"><rect width="160" height="110" fill="#ffffff"/><rect x="18" y="28" width="124" height="54" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/></svg>`
  },
  // Hình đếm số & quy luật Toán lớp 1
  {
    id: 'count_fish_8',
    label: '8 con cá',
    category: 'Đếm số',
    width: 548,
    height: 76,
    svg: repeatSvg(8, 66, fishItem, 76)
  },
  {
    id: 'count_fish_5',
    label: '5 con cá',
    category: 'Đếm số',
    width: 350,
    height: 76,
    svg: repeatSvg(5, 66, fishItem, 76)
  },
  {
    id: 'count_flowers_6',
    label: '6 bông hoa',
    category: 'Đếm số',
    width: 368,
    height: 76,
    svg: repeatSvg(6, 58, flowerItem, 76)
  },
  {
    id: 'count_apples_4',
    label: '4 quả táo',
    category: 'Đếm số',
    width: 244,
    height: 76,
    svg: repeatSvg(4, 56, appleItem, 76)
  },
  {
    id: 'pattern_sq_circle',
    label: 'Quy luật Vuông-Tròn-?',
    category: 'Quy luật',
    width: 470,
    height: 76,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="470" height="76" viewBox="0 0 470 76">
      <rect width="470" height="76" fill="#ffffff"/>
      <rect x="16" y="20" width="34" height="34" fill="#334155" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="88" cy="37" r="18" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="142" cy="37" r="18" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
      <rect x="178" y="20" width="34" height="34" fill="#334155" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="250" cy="37" r="18" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="304" cy="37" r="18" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
      <rect x="340" y="20" width="34" height="34" fill="#334155" stroke="#0f172a" stroke-width="2.5"/>
      <text x="396" y="48" font-family="Times New Roman, serif" font-size="34" font-weight="bold" fill="#0f172a">?</text>
      <circle cx="442" cy="37" r="18" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/>
    </svg>`
  }
];

export function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Render SVG clipart thành file PNG sắc nét 2x để upload lên /api/media/upload
 */
export async function clipartToPngFile(clipart) {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = clipart.width * scale;
  canvas.height = clipart.height * scale;
  const ctx = canvas.getContext('2d');

  const img = new Image();
  img.src = svgToDataUrl(clipart.svg);
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return new File([blob], `${clipart.id}.png`, { type: 'image/png' });
}
