const fs = require('fs');
const { Resvg } = require('@resvg/resvg-js');

/**
 * Đọc kích thước (width, height) từ header nhị phân của PNG / JPEG / WEBP (không cần thư viện native ngoài)
 */
function readImageDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;

  // PNG: bytes 16..23 là width (4B BE), height (4B BE)
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    if (buf.length >= 24) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    return null;
  }

  // WEBP: RIFF....WEBP + VP8 / VP8L / VP8X
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width: w, height: h };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { width: w, height: h };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      const w = (bits & 0x3fff) + 1;
      const h = ((bits >> 14) & 0x3fff) + 1;
      return { width: w, height: h };
    }
    return null;
  }

  // JPEG: duyệt các marker SOF0..SOF3 (0xC0..0xC3), SOF5..SOF7, SOF9..SOF11
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buf[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      if (offset + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(offset);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 7 < buf.length) {
          const height = buf.readUInt16BE(offset + 3);
          const width = buf.readUInt16BE(offset + 5);
          return { width, height };
        }
        break;
      }
      if (segLen < 2) break;
      offset += segLen;
    }
  }

  return null;
}

/**
 * Cắt chính xác vùng hình ảnh theo tọa độ chuẩn hóa box_2d = [ymin, xmin, ymax, xmax] (thang 0..1000)
 * Hỗ trợ tùy chỉnh paddingPct và maxWidth (dùng cả cho zoom-in Vision inspection lẫn ảnh đối chiếu gốc).
 */
function cropImageRegionToDataUri(
  filePath,
  mimeType,
  box2d,
  { paddingPct = 18, maxWidth = 960 } = {}
) {
  if (!filePath || !Array.isArray(box2d) || box2d.length !== 4) return null;
  const nums = box2d.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;

  let [ymin, xmin, ymax, xmax] = nums;
  if (ymax <= ymin || xmax <= xmin) return null;

  // Thêm padding an toàn tránh cắt sát chữ/mũi tên trục/dấu trừ
  ymin = Math.max(0, ymin - paddingPct);
  xmin = Math.max(0, xmin - paddingPct);
  ymax = Math.min(1000, ymax + paddingPct);
  xmax = Math.min(1000, xmax + paddingPct);

  const buf = fs.readFileSync(filePath);
  const dims = readImageDimensions(buf);
  if (!dims || dims.width < 10 || dims.height < 10) return null;

  const cropX = Math.floor((xmin / 1000) * dims.width);
  const cropY = Math.floor((ymin / 1000) * dims.height);
  const cropW = Math.max(20, Math.ceil(((xmax - xmin) / 1000) * dims.width));
  const cropH = Math.max(20, Math.ceil(((ymax - ymin) / 1000) * dims.height));
  const safeW = Math.min(cropW, dims.width - cropX);
  const safeH = Math.min(cropH, dims.height - cropY);
  if (safeW < 16 || safeH < 16) return null;

  const base64 = buf.toString('base64');
  const safeMime = mimeType || 'image/jpeg';
  const svgWrapper = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cropX} ${cropY} ${safeW} ${safeH}" width="${safeW}" height="${safeH}">
    <rect x="${cropX}" y="${cropY}" width="${safeW}" height="${safeH}" fill="#ffffff"/>
    <image href="data:${safeMime};base64,${base64}" x="0" y="0" width="${dims.width}" height="${dims.height}"/>
  </svg>`;

  // Giữ độ phân giải cao (tối đa maxWidth) để AI Vision đọc rõ từng con số nhỏ -1, 1, 3
  const outWidth = Math.min(maxWidth, Math.max(420, Math.round(safeW * 1.35)));
  const resvg = new Resvg(svgWrapper, {
    fitTo: { mode: 'width', value: outWidth },
    background: '#ffffff'
  });
  const rendered = resvg.render();
  const pngBuf = rendered.asPng();
  const pngBase64 = pngBuf.toString('base64');

  return {
    dataUri: `data:image/png;base64,${pngBase64}`,
    base64: pngBase64,
    mimeType: 'image/png',
    width: rendered.width,
    height: rendered.height
  };
}

function dataUriToInlineImage(dataUri) {
  const s = String(dataUri || '');
  const m = s.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

module.exports = {
  readImageDimensions,
  cropImageRegionToDataUri,
  dataUriToInlineImage
};
