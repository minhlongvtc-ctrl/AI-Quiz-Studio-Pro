/**
 * Bộ khử độc HTML/CSS máy chủ cho Popup Sự kiện (Chế độ Custom Code)
 * và khử độc CSV Formula Injection khi xuất danh sách đối soát.
 */

const FORBIDDEN_BLOCK_TAGS = [
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'noscript',
  'template',
  'form'
];

const FORBIDDEN_VOID_TAGS = [
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'meta',
  'base',
  'link',
  'form',
  'input',
  'textarea',
  'select'
];

function decodeHtmlEntitiesForSchemeCheck(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '')
    .replace(/&newline;/gi, '')
    .replace(/[\u0000-\u0020\s]+/g, '')
    .toLowerCase();
}

function isDangerousUrlValue(rawValue) {
  const normalized = decodeHtmlEntitiesForSchemeCheck(rawValue);
  if (!normalized) return false;
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('file:') ||
    normalized.startsWith('data:text/html') ||
    normalized.startsWith('data:text/javascript') ||
    normalized.startsWith('data:application/') ||
    normalized.startsWith('data:image/svg+xml')
  );
}

/**
 * Khử độc CSS tùy biến: chặn @import, expression(), behavior:, -moz-binding, url(javascript:...)
 * và ngăn phá vỡ thẻ </style> hoặc chèn <script>.
 */
function sanitizeCustomCss(rawCss) {
  let css = String(rawCss || '').slice(0, 40000);
  if (!css.trim()) return '';

  // Loại bỏ thẻ đóng/mở HTML tiềm ẩn trong CSS
  css = css.replace(/<\/?(?:style|script)[^>]*>/gi, '');
  css = css.replace(/<!--|-->/g, '');

  // Chặn @import và @charset nạp tài nguyên ngoài
  css = css.replace(/@import\b[^;{}]*(?:;|$)/gi, '');
  css = css.replace(/@charset\b[^;]*(?:;|$)/gi, '');

  // Chặn IE expression(), behavior:, -moz-binding:
  css = css.replace(/expression\s*\([^)]*\)/gi, 'none');
  css = css.replace(/(?:behavior|-moz-binding)\s*:[^;{}]*(?:;|$)/gi, '');

  // Kiểm tra mọi url(...) trong CSS
  css = css.replace(/url\s*\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (full, quote, innerUrl) => {
    if (isDangerousUrlValue(innerUrl)) {
      return 'url("about:blank")';
    }
    return full;
  });

  return css.trim();
}

/**
 * Khử độc HTML tùy biến (Hàng rào 1 ở Server):
 * - Gỡ sạch <script>, <iframe>, <object>, <embed>, <form>, <meta>, <base>, <link>...
 * - Gỡ sạch mọi thuộc tính sự kiện inline (onclick, onerror, onload, onmouseover...)
 * - Chặn mọi giao thức javascript:, vbscript:, data:text/html
 */
function sanitizeCustomHtml(rawHtml) {
  let html = String(rawHtml || '').slice(0, 60000);
  if (!html.trim()) return '';

  // Gỡ HTML comments & DOCTYPE
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<!DOCTYPE[^>]*>/gi, '');

  // Nếu người dùng dán kèm <style>...</style> trong HTML, làm sạch nội dung bên trong
  html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_, innerCss) => {
    const cleanCss = sanitizeCustomCss(innerCss);
    return cleanCss ? `<style>${cleanCss}</style>` : '';
  });

  // Vòng lặp fixed-point để triệt tiêu các kỹ thuật lồng thẻ (<scr<script>ipt>)
  let prev = '';
  let guard = 0;
  while (html !== prev && guard < 8) {
    prev = html;
    guard += 1;

    for (const tag of FORBIDDEN_BLOCK_TAGS) {
      const blockRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
      html = html.replace(blockRe, '');
    }

    const voidUnion = FORBIDDEN_VOID_TAGS.join('|');
    const openOrCloseRe = new RegExp(`<\\/?(?:${voidUnion})\\b[^>]*\\/?>`, 'gi');
    html = html.replace(openOrCloseRe, '');

    // Gỡ mọi thuộc tính on* (onclick, onerror, onload, onfocus, onanimationstart...)
    html = html.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '');
    html = html.replace(/\s+on[a-z0-9_-]+(?=\s|>|\/)/gi, '');

    // Gỡ srcdoc & formaction
    html = html.replace(/\s+(?:srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '');
  }

  // Kiểm tra các thuộc tính chứa URL (href, src, xlink:href, action, poster, background)
  html = html.replace(
    /\s+(href|src|xlink:href|action|poster|background)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
    (full, attrName, dqVal, sqVal, bareVal) => {
      const val = dqVal ?? sqVal ?? bareVal ?? '';
      if (isDangerousUrlValue(val)) {
        return ` ${attrName}="#"`;
      }
      return full;
    }
  );

  // Làm sạch thuộc tính inline style="..."
  html = html.replace(
    /\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_, dqStyle, sqStyle) => {
      const cleanInline = sanitizeCustomCss(dqStyle ?? sqStyle ?? '').replace(/"/g, "'");
      return cleanInline ? ` style="${cleanInline}"` : '';
    }
  );

  return html.trim();
}

/**
 * Khử độc ô CSV chống CSV Formula Injection (=, +, -, @, \t, \r ở đầu chuỗi)
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

module.exports = {
  sanitizeCustomHtml,
  sanitizeCustomCss,
  sanitizeCsvCell,
  isDangerousUrlValue
};
