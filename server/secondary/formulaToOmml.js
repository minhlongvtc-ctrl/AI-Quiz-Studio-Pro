const temml = require('temml');
const { mml2omml } = require('mathml2omml');
const { TextRun, ImportedXmlComponent } = require('docx');

/**
 * Chuyển đổi văn bản trộn công thức LaTeX ($...$, $$...$$) và Hóa học (\ce{...})
 * sang mảng các thành phần native của Word (.docx): TextRun + Office Math (<m:oMath>).
 *
 * Bảo mật:
 * - temml chạy với trust: false, maxExpand: 100 (chặn macro bomb & javascript URL).
 * - Mọi fallback đều escape văn bản thuần qua TextRun của thư viện docx.
 */

const OMML_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

function ensureOmmlNamespace(ommlXml) {
  let xml = String(ommlXml || '').trim();
  if (!xml) return '';
  // Nếu root <m:oMath> chưa có xmlns:m thì bổ sung để ImportedXmlComponent parse hợp lệ
  if (xml.startsWith('<m:oMath') && !xml.includes('xmlns:m=')) {
    xml = xml.replace('<m:oMath', `<m:oMath xmlns:m="${OMML_NS}"`);
  }
  return xml;
}

/**
 * Chuyển 1 biểu thức LaTeX / \ce{...} sang ImportedXmlComponent (<m:oMath>)
 */
function latexToOmmlComponent(expr, displayMode = false) {
  let clean = String(expr || '').trim();
  if (!clean) return null;
  // Quy chuẩn Mục 5.1 & 5.2 TieuChuanDeThiTHPT.md: mũi tên vectơ trên đầu + phân số rõ nét
  clean = clean
    .replace(/\\underrightarrow\{([^{}]+)\}/g, '\\overrightarrow{$1}')
    .replace(/\\vec\{([A-Za-z0-9']{2,})\}/g, '\\overrightarrow{$1}');

  try {
    const rawMathml = temml.renderToString(clean, {
      displayMode: Boolean(displayMode),
      xml: true,
      throwOnError: true,
      trust: false,
      maxExpand: 100
    });
    // Chuẩn hóa <mpadded> -> <mrow> để mathml2omml giữ trọn vẹn phần tử con mà không cảnh báo
    const mathml = rawMathml
      .replace(/<mpadded\b[^>]*>/g, '<mrow>')
      .replace(/<\/mpadded>/g, '</mrow>');
    const rawOmml = mml2omml(mathml);
    const omml = ensureOmmlNamespace(rawOmml);
    if (!omml || !omml.includes('m:oMath')) return null;

    // ImportedXmlComponent.fromXmlString trả về một root wrapper; lấy node <m:oMath> đầu tiên bên trong
    const wrapped = ImportedXmlComponent.fromXmlString(omml);
    if (wrapped && Array.isArray(wrapped.root) && wrapped.root.length > 0) {
      return wrapped.root[0];
    }
    return wrapped;
  } catch {
    return null;
  }
}

/**
 * Tách một chuỗi hỗn hợp (văn bản + $...$ + $$...$$) thành danh sách TextRun & native OMML components.
 * Hỗ trợ tuỳ chọn style cơ bản (font, size, bold, italics, color) cho các TextRun đi kèm.
 */
function buildRichDocxRuns(text, runStyle = {}) {
  const src = String(text ?? '');
  const baseStyle = {
    font: 'Times New Roman',
    size: 24, // 12pt
    ...runStyle
  };

  if (!src) return [new TextRun({ text: '', ...baseStyle })];

  const regex = /(\$\$[\s\S]+?\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;
  const children = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(src)) !== null) {
    if (match.index > lastIndex) {
      const plain = src.slice(lastIndex, match.index);
      if (plain) {
        children.push(new TextRun({ text: plain, ...baseStyle }));
      }
    }

    const token = match[0];
    const displayMode = token.startsWith('$$');
    const expr = displayMode ? token.slice(2, -2).trim() : token.slice(1, -1).trim();
    const ommlNode = latexToOmmlComponent(expr, displayMode);

    if (ommlNode) {
      children.push(ommlNode);
    } else {
      // Fallback an toàn: hiển thị công thức dạng văn bản gọn gàng (không làm vỡ file Word)
      children.push(new TextRun({ text: expr, ...baseStyle, italics: true }));
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < src.length) {
    const tail = src.slice(lastIndex);
    if (tail) {
      children.push(new TextRun({ text: tail, ...baseStyle }));
    }
  }

  return children.length > 0 ? children : [new TextRun({ text: src, ...baseStyle })];
}

module.exports = {
  latexToOmmlComponent,
  buildRichDocxRuns
};
