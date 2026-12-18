const crypto = require('crypto');
const { query, queryOne, newId } = require('../db/database');
const { readImageDimensions } = require('../routes/media.routes');
const { renderVisualSvg } = require('../primary/vectorRenderer');
const { svgToPngBuffer } = require('../primary/svgToPngConverter');
const { renderDiagramPngBuffer } = require('../secondary/diagramRenderer');
const { sanitizeSvgString } = require('./imageVisionService');

const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

/**
 * Lưu buffer ảnh (PNG/JPEG/WEBP/GIF) vào bảng PostgreSQL media_assets (BYTEA)
 * có khử trùng SHA-256 theo user -> trả về URL chuẩn `/api/media/<id>`.
 */
async function persistImageBufferToMedia(userId, buffer, { mimeType = 'image/png', width = 0, height = 0 } = {}) {
  if (!userId || !buffer || buffer.length === 0) return '';
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const safeMime = MIME_TO_EXT[mimeType] ? mimeType : 'image/png';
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
 * Render visual Tiểu học (count_items, analog_clock, single_shape, cube_stack_3d...) -> PNG -> /api/media/<id>
 */
async function persistPrimaryVisualToMedia(userId, visual, { targetWidth = 420 } = {}) {
  if (!visual || typeof visual !== 'object' || !visual.type) return '';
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
  if (!diagramSpec || typeof diagramSpec !== 'object' || !diagramSpec.type) return '';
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
 * Render figure từ Đề số hóa từ ảnh (SVG ưu tiên, fallback croppedImageDataUri / originalCropDataUri) -> PNG -> /api/media/<id>
 */
async function persistImageExamFigureToMedia(userId, fig, { maxWidthPx = 460 } = {}) {
  if (!fig || typeof fig !== 'object') return '';

  const cleanSvg = sanitizeSvgString(fig.svg);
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
  const dataMatch = cropUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataMatch) {
    try {
      const mimeType = dataMatch[1].toLowerCase();
      const buf = Buffer.from(dataMatch[2], 'base64');
      if (buf.length > 0) {
        return await persistImageBufferToMedia(userId, buf, {
          mimeType,
          width: Number(fig.width) || 0,
          height: Number(fig.height) || 0
        });
      }
    } catch (err) {
      console.warn('[quizMediaPersister] Image exam crop data URI decode failed:', err?.message || err);
    }
  }

  return '';
}

module.exports = {
  persistImageBufferToMedia,
  persistPrimaryVisualToMedia,
  persistDiagramSpecToMedia,
  persistImageExamFigureToMedia
};
