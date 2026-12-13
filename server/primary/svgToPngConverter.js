const crypto = require('crypto');
const { Resvg } = require('@resvg/resvg-js');

const MAX_CACHE_ITEMS = 120;
const pngCache = new Map();

/**
 * Chuyển đổi chuỗi SVG sang PNG buffer độ phân giải 2x bằng @resvg/resvg-js (có LRU cache)
 */
function svgToPngBuffer(svgString, targetWidth = null) {
  const key = crypto
    .createHash('sha1')
    .update(`${targetWidth || 'auto'}::${svgString}`)
    .digest('hex');

  if (pngCache.has(key)) {
    const val = pngCache.get(key);
    pngCache.delete(key);
    pngCache.set(key, val);
    return val;
  }

  const opts = {
    background: '#ffffff',
    font: {
      loadSystemFonts: true,
      defaultFontFamily: 'Times New Roman'
    }
  };
  if (targetWidth) {
    opts.fitTo = { mode: 'width', value: Math.round(targetWidth * 2) };
  } else {
    opts.fitTo = { mode: 'zoom', value: 2 };
  }

  const resvg = new Resvg(svgString, opts);
  const rendered = resvg.render();
  const buffer = rendered.asPng();
  const result = {
    buffer,
    width: Math.round(rendered.width / 2),
    height: Math.round(rendered.height / 2)
  };

  if (pngCache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = pngCache.keys().next().value;
    pngCache.delete(oldestKey);
  }
  pngCache.set(key, result);
  return result;
}

module.exports = { svgToPngBuffer };
