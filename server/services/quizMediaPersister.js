const crypto = require('crypto');
const { query, queryOne, newId } = require('../db/database');
const { readImageDimensions } = require('../routes/media.routes');
const { renderVisualSvg } = require('../primary/vectorRenderer');
const { svgToPngBuffer } = require('../primary/svgToPngConverter');
const { renderDiagramPngBuffer } = require('../secondary/diagramRenderer');
const {
  renderMathGraphSvg,
  renderVariationTableSvg,
  renderStatChartSvg
} = require('../secondary/mathGraphPlotter');
const { sanitizeSvgString } = require('./imageVisionService');

const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripMediaUrlToken(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const match = raw.match(/\/api\/media\/([^/?#\s]+)/);
  return match ? `/api/media/${decodeURIComponent(match[1])}` : raw;
}

/**
 * Lưu buffer ảnh (PNG/JPEG/WEBP/GIF) vào bảng PostgreSQL media_assets (BYTEA)
 * có khử trùng SHA-256 theo user -> trả về URL chuẩn `/api/media/<id>`.
 */
async function persistImageBufferToMedia(userId, buffer, { mimeType = 'image/png', width = 0, height = 0 } = {}) {
  if (!userId || !buffer || buffer.length === 0) return '';
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const normalizedMime = String(mimeType || 'image/png').toLowerCase().trim();
  const safeMime = MIME_TO_EXT[normalizedMime] ? normalizedMime : 'image/png';
  const ext = MIME_TO_EXT[safeMime] || '.png';
  const contentHash = crypto.createHash('sha256').update(buf).digest('hex');

  const existing = await queryOne(
    'SELECT id, file_data FROM media_assets WHERE user_id = $1 AND content_hash = $2 LIMIT 1',
    [userId, contentHash]
  );
  if (existing) {
    if (!existing.file_data) {
      await query('UPDATE media_assets SET file_data = $1, file_size = $2 WHERE id = $3', [
        buf,
        buf.length,
        existing.id
      ]);
    }
    return `/api/media/${existing.id}`;
  }

  const dims =
    width > 0 && height > 0
      ? { width: Math.round(width), height: Math.round(height) }
      : readImageDimensions(buf, safeMime);
  const id = newId('img');
  const fileName = `${id}${ext}`;
  const now = new Date().toISOString();

  await query(
    `INSERT INTO media_assets (
      id, user_id, file_name, mime_type, file_size, width, height, content_hash, file_data, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      userId,
      fileName,
      safeMime,
      buf.length,
      dims.width || 0,
      dims.height || 0,
      contentHash,
      buf,
      now
    ]
  );

  return `/api/media/${id}`;
}

/**
 * Chuẩn hóa mọi tham chiếu ảnh (URL `/api/media/<id>?token=...`, `data:image/...`, hoặc chuỗi `<svg>...</svg>`)
 * về URL sạch `/api/media/<id>` lưu bền vững trong PostgreSQL (không lưu token hết hạn vào DB).
 */
async function normalizeOrPersistMediaRef(userId, rawRef, { maxWidthPx = 460 } = {}) {
  const ref = String(rawRef || '').trim();
  if (!ref) return '';

  const mediaMatch = ref.match(/\/api\/media\/([^/?#\s]+)/);
  if (mediaMatch) {
    return `/api/media/${decodeURIComponent(mediaMatch[1])}`;
  }

  const svgDataMatch = ref.match(/^data:image\/svg\+xml;(base64|utf8|charset=utf-8),([\s\S]+)$/i);
  if (svgDataMatch) {
    try {
      const mode = svgDataMatch[1].toLowerCase();
      const rawSvg =
        mode === 'base64'
          ? Buffer.from(svgDataMatch[2], 'base64').toString('utf8')
          : decodeURIComponent(svgDataMatch[2]);
      const cleanSvg = sanitizeSvgString(rawSvg);
      if (cleanSvg) {
        const png = svgToPngBuffer(cleanSvg, maxWidthPx);
        if (png?.buffer) {
          return await persistImageBufferToMedia(userId, png.buffer, {
            mimeType: 'image/png',
            width: png.width || 0,
            height: png.height || 0
          });
        }
      }
    } catch (err) {
      console.warn('[quizMediaPersister] SVG data URI persist failed:', err?.message || err);
    }
    return '';
  }

  const rasterDataMatch = ref.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (rasterDataMatch) {
    try {
      const mimeType = rasterDataMatch[1].toLowerCase();
      const buf = Buffer.from(rasterDataMatch[2].replace(/\s+/g, ''), 'base64');
      if (buf.length > 0) {
        return await persistImageBufferToMedia(userId, buf, { mimeType });
      }
    } catch (err) {
      console.warn('[quizMediaPersister] Raster data URI persist failed:', err?.message || err);
    }
    return '';
  }

  if (ref.startsWith('<svg')) {
    try {
      const cleanSvg = sanitizeSvgString(ref);
      if (cleanSvg) {
        const png = svgToPngBuffer(cleanSvg, maxWidthPx);
        if (png?.buffer) {
          return await persistImageBufferToMedia(userId, png.buffer, {
            mimeType: 'image/png',
            width: png.width || 0,
            height: png.height || 0
          });
        }
      }
    } catch (err) {
      console.warn('[quizMediaPersister] Raw SVG persist failed:', err?.message || err);
    }
    return '';
  }

  return ref;
}

/**
 * Render visual Tiểu học (count_items, analog_clock, single_shape, cube_stack_3d...) -> PNG -> /api/media/<id>
 */
async function persistPrimaryVisualToMedia(userId, visual, { targetWidth = 420 } = {}) {
  if (!visual) return '';
  if (typeof visual === 'string') {
    return normalizeOrPersistMediaRef(userId, visual, { maxWidthPx: targetWidth });
  }
  if (typeof visual !== 'object' || !visual.type) return '';
  try {
    const svg = renderVisualSvg(visual);
    if (!svg) return '';
    const png = svgToPngBuffer(svg, targetWidth);
    if (!png?.buffer) return '';
    return await persistImageBufferToMedia(userId, png.buffer, {
      mimeType: 'image/png',
      width: png.width || 0,
      height: png.height || 0
    });
  } catch (err) {
    console.warn('[quizMediaPersister] Primary visual render failed:', visual?.type, err?.message || err);
    return '';
  }
}

/**
 * Render diagram THCS / THPT (coord_graph, cubic_graph, rational_graph, variation_table, geometry_2d/3d, circuit_dc...) -> PNG -> /api/media/<id>
 */
async function persistDiagramSpecToMedia(userId, diagramSpec) {
  if (!diagramSpec) return '';
  if (typeof diagramSpec === 'string') {
    return normalizeOrPersistMediaRef(userId, diagramSpec);
  }
  if (typeof diagramSpec !== 'object' || !diagramSpec.type) return '';
  try {
    const png = renderDiagramPngBuffer(diagramSpec);
    if (!png?.buffer) return '';
    return await persistImageBufferToMedia(userId, png.buffer, {
      mimeType: 'image/png',
      width: png.widthPx || 0,
      height: png.heightPx || 0
    });
  } catch (err) {
    console.warn('[quizMediaPersister] Diagram spec render failed:', diagramSpec?.type, err?.message || err);
    return '';
  }
}

/**
 * Render bảng số liệu `{ headers, rows, caption }` thành ảnh PNG sắc nét -> /api/media/<id>
 */
async function persistTableToMedia(userId, tableSpec, { maxWidthPx = 520 } = {}) {
  if (!tableSpec || typeof tableSpec !== 'object') return '';
  const headers = Array.isArray(tableSpec.headers) ? tableSpec.headers : [];
  const rows = Array.isArray(tableSpec.rows) ? tableSpec.rows : [];
  const colCount = Math.max(headers.length, ...rows.map((r) => (Array.isArray(r) ? r.length : 0)), 0);
  if (colCount === 0 || (headers.length === 0 && rows.length === 0)) return '';

  try {
    const cleanCellText = (val) =>
      String(val ?? '')
        .replace(/\$+/g, '')
        .replace(/\\dfrac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
        .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
        .replace(/\\infty/g, '∞')
        .replace(/\\pm/g, '±')
        .replace(/\\times/g, '×')
        .replace(/\\cdot/g, '·')
        .trim();

    const colWidths = Array.from({ length: colCount }, (_, ci) => {
      const hLen = cleanCellText(headers[ci]).length;
      const rLen = Math.max(0, ...rows.map((r) => cleanCellText(r?.[ci]).length));
      return Math.min(220, Math.max(68, Math.max(hLen, rLen) * 8.5 + 24));
    });
    const tableW = colWidths.reduce((s, w) => s + w, 0);
    const padX = 12;
    const captionH = tableSpec.caption ? 24 : 0;
    const rowH = 30;
    const totalRows = (headers.length > 0 ? 1 : 0) + rows.length;
    const svgW = Math.round(tableW + padX * 2);
    const svgH = Math.round(captionH + totalRows * rowH + 20);

    let inner = `<rect width="${svgW}" height="${svgH}" fill="#ffffff" rx="8"/>`;
    if (tableSpec.caption) {
      inner += `<text x="${svgW / 2}" y="18" text-anchor="middle" font-family="Times New Roman, serif" font-style="italic" font-size="13" fill="#334155">${escXml(cleanCellText(tableSpec.caption))}</text>`;
    }

    let curY = captionH + 10;
    const drawRow = (cells, isHeader) => {
      let curX = padX;
      for (let ci = 0; ci < colCount; ci += 1) {
        const cw = colWidths[ci];
        inner += `<rect x="${curX}" y="${curY}" width="${cw}" height="${rowH}" fill="${isHeader ? '#f1f5f9' : '#ffffff'}" stroke="#334155" stroke-width="1.2"/>`;
        inner += `<text x="${curX + cw / 2}" y="${curY + 19}" text-anchor="middle" font-family="Times New Roman, serif" font-weight="${isHeader ? 'bold' : 'normal'}" font-size="13" fill="#0f172a">${escXml(cleanCellText(cells?.[ci]))}</text>`;
        curX += cw;
      }
      curY += rowH;
    };

    if (headers.length > 0) drawRow(headers, true);
    rows.forEach((r) => drawRow(r, false));

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${inner}</svg>`;
    const png = svgToPngBuffer(svg, Math.min(maxWidthPx, svgW));
    if (!png?.buffer) return '';
    return await persistImageBufferToMedia(userId, png.buffer, {
      mimeType: 'image/png',
      width: png.width || 0,
      height: png.height || 0
    });
  } catch (err) {
    console.warn('[quizMediaPersister] Table render failed:', err?.message || err);
    return '';
  }
}

function buildFallbackSvgFromFigureSpec(fig) {
  if (!fig || typeof fig !== 'object') return '';
  try {
    if (fig.variationTable && typeof fig.variationTable === 'object') {
      return renderVariationTableSvg(fig.variationTable) || '';
    }
    if (fig.graphSpec && typeof fig.graphSpec === 'object') {
      return renderMathGraphSvg(fig.graphSpec) || '';
    }
    if (fig.statChart && typeof fig.statChart === 'object') {
      return renderStatChartSvg(fig.statChart) || '';
    }
  } catch {
    // ignore fallback plot errors
  }
  return '';
}

/**
 * Render figure (hoặc mảng inlineFigures) từ Đề số hóa từ ảnh
 * (SVG ưu tiên, tự tái tạo từ graphSpec/variationTable/statChart nếu svg trống, fallback croppedImageDataUri / originalCropDataUri)
 * -> PNG -> /api/media/<id>
 */
async function persistImageExamFigureToMedia(userId, figOrList, { maxWidthPx = 460 } = {}) {
  if (!figOrList) return '';

  if (Array.isArray(figOrList)) {
    for (const item of figOrList) {
      const url = await persistImageExamFigureToMedia(userId, item, { maxWidthPx });
      if (url) return url;
    }
    return '';
  }

  if (typeof figOrList === 'string') {
    return normalizeOrPersistMediaRef(userId, figOrList, { maxWidthPx });
  }

  const fig = figOrList;
  if (typeof fig !== 'object') return '';

  if (fig.url || fig.image) {
    const direct = await normalizeOrPersistMediaRef(userId, fig.url || fig.image, { maxWidthPx });
    if (direct) return direct;
  }

  const rawSvg = fig.svg || buildFallbackSvgFromFigureSpec(fig);
  const cleanSvg = sanitizeSvgString(rawSvg);
  const preferCrop = fig.renderMode === 'crop' || !cleanSvg;

  if (!preferCrop && cleanSvg) {
    try {
      const png = svgToPngBuffer(cleanSvg, maxWidthPx);
      if (png?.buffer) {
        return await persistImageBufferToMedia(userId, png.buffer, {
          mimeType: 'image/png',
          width: png.width || 0,
          height: png.height || 0
        });
      }
    } catch (err) {
      console.warn('[quizMediaPersister] Image exam SVG rasterize failed, falling back to crop:', err?.message || err);
    }
  }

  const cropUri = String(fig.croppedImageDataUri || fig.originalCropDataUri || '').trim();
  if (cropUri) {
    const persistedCrop = await normalizeOrPersistMediaRef(userId, cropUri, { maxWidthPx });
    if (persistedCrop) return persistedCrop;
  }

  // Nếu preferCrop nhưng không có cropUri mà vẫn có cleanSvg -> fallback sang SVG
  if (preferCrop && cleanSvg) {
    try {
      const png = svgToPngBuffer(cleanSvg, maxWidthPx);
      if (png?.buffer) {
        return await persistImageBufferToMedia(userId, png.buffer, {
          mimeType: 'image/png',
          width: png.width || 0,
          height: png.height || 0
        });
      }
    } catch {
      // ignore
    }
  }

  return '';
}

module.exports = {
  stripMediaUrlToken,
  persistImageBufferToMedia,
  normalizeOrPersistMediaRef,
  persistPrimaryVisualToMedia,
  persistDiagramSpecToMedia,
  persistTableToMedia,
  persistImageExamFigureToMedia
};
