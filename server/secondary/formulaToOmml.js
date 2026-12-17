const temml = require('temml');
const { mml2omml } = require('mathml2omml');
const JSZip = require('jszip');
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
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const OMML_RUN_RPR =
  '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:cs="Cambria Math" w:eastAsia="Cambria Math"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>';
const SETTINGS_MATH_PR =
  '<m:mathPr><m:mathFont m:val="Cambria Math"/><m:brkBin m:val="before"/><m:brkBinSub m:val="--"/><m:smallFrac m:val="0"/><m:dispDef/><m:lMargin m:val="0"/><m:rMargin m:val="0"/><m:defJc m:val="centerGroup"/><m:wrapIndent m:val="1440"/><m:intLim m:val="subSup"/><m:naryLim m:val="undOvr"/></m:mathPr>';

function ensureOmmlNamespace(ommlXml) {
  let xml = String(ommlXml || '').trim();
  if (!xml) return '';
  // Bổ sung xmlns:m và xmlns:w trên root <m:oMath> / <m:oMathPara> để <w:rPr> bên trong <m:r> hợp lệ chuẩn OOXML
  if (/^<m:oMath(?:Para)?\b/.test(xml)) {
    if (!xml.includes('xmlns:m=')) {
      xml = xml.replace(/^<m:oMath(Para)?/, `<m:oMath$1 xmlns:m="${OMML_NS}"`);
    }
    if (!xml.includes('xmlns:w=')) {
      xml = xml.replace(/^<m:oMath(Para)?/, `<m:oMath$1 xmlns:w="${WORD_NS}"`);
    }
  }
  return xml;
}

/**
 * Mục 5.2 TieuChuanDeThiTHPT.md:
 * - Gắn rõ <w:rPr> (Cambria Math, 12pt = w:sz w:val="24" + w:szCs w:val="24") cho từng <m:r> trong OMML
 * - Tắt chế độ thu nhỏ phân số (smallFrac) và khử trùng lặp <m:argPr> để XML hợp lệ tuyệt đối khi mở trong Word
 */
function enforceOmmlFontAndSize(ommlXml) {
  let xml = ensureOmmlNamespace(ommlXml);
  if (!xml) return '';

  // Khử trùng lặp <m:argPr> liền kề (tránh lỗi schema Word khi vừa có \displaystyle vừa có \dfrac)
  xml = xml.replace(/(<m:argPr\b[^>]*>[\s\S]*?<\/m:argPr>)(\s*<m:argPr\b[^>]*>[\s\S]*?<\/m:argPr>)+/g, '$1');

  // Loại bỏ <m:r> trống không chứa ký tự (tránh run rác)
  xml = xml.replace(/<m:r\b[^>]*>(?:<m:rPr[\s\S]*?<\/m:rPr>)?<m:t\b[^>]*\/>(<\/m:r>)/g, '');

  // Tắt smallFrac nếu có trong block OMML
  xml = xml
    .replace(/<m:smallFrac\b[^>]*\/>/g, '<m:smallFrac m:val="0"/>')
    .replace(/<m:smallFrac\b[^>]*>[\s\S]*?<\/m:smallFrac>/g, '<m:smallFrac m:val="0"/>');

  // Gắn <w:rPr> Cambria Math 12pt cho từng <m:r>
  xml = xml.replace(/<m:r(\s[^>]*)?>([\s\S]*?)<\/m:r>/g, (_full, attrs = '', inner = '') => {
    let body = inner;
    if (/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/.test(body)) {
      body = body.replace(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/, (_rFull, rInner) => {
        let nextInner = rInner;
        nextInner = nextInner.replace(/<w:rFonts\b[^>]*\/>/g, '');
        nextInner = nextInner
          .replace(/<w:sz\b[^>]*\/>/g, '')
          .replace(/<w:szCs\b[^>]*\/>/g, '');
        return `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:cs="Cambria Math" w:eastAsia="Cambria Math"/>${nextInner}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>`;
      });
    } else if (/<m:rPr\b[^>]*>[\s\S]*?<\/m:rPr>/.test(body)) {
      body = body.replace(/(<m:rPr\b[^>]*>[\s\S]*?<\/m:rPr>)/, `$1${OMML_RUN_RPR}`);
    } else {
      body = `${OMML_RUN_RPR}${body}`;
    }
    return `<m:r${attrs || ''}>${body}</m:r>`;
  });

  return xml;
}

/**
 * Chèn <m:mathPr><m:mathFont m:val="Cambria Math"/><m:smallFrac m:val="0"/>...</m:mathPr> vào word/settings.xml
 * để Microsoft Word tắt hoàn toàn chế độ thu nhỏ phân số (smallFrac) trên toàn bộ file .docx.
 */
async function patchDocxMathSettings(docxBuffer) {
  if (!Buffer.isBuffer(docxBuffer)) return docxBuffer;
  try {
    const zip = await JSZip.loadAsync(docxBuffer);
    const settingsFile = zip.file('word/settings.xml');
    if (!settingsFile) return docxBuffer;

    let xml = await settingsFile.async('string');
    if (/<m:mathPr\b[\s\S]*?<\/m:mathPr>/.test(xml)) {
      xml = xml.replace(/<m:mathPr\b[\s\S]*?<\/m:mathPr>/, SETTINGS_MATH_PR);
    } else if (xml.includes('</w:settings>')) {
      xml = xml.replace('</w:settings>', `${SETTINGS_MATH_PR}</w:settings>`);
    }
    zip.file('word/settings.xml', xml);
    return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch {
    return docxBuffer;
  }
}

/**
 * Chuyển 1 biểu thức LaTeX / \ce{...} sang ImportedXmlComponent (<m:oMath>)
 */
function latexToOmmlComponent(expr, displayMode = false) {
  let clean = String(expr || '').trim();
  if (!clean) return null;
  // Quy chuẩn Mục 5.1 & 5.2 TieuChuanDeThiTHPT.md: mũi tên vectơ trên đầu + phân số \dfrac đầy đủ kích thước
  clean = clean
    .replace(/\\underrightarrow\{([^{}]+)\}/g, '\\overrightarrow{$1}')
    .replace(/\\vec\{([A-Za-z0-9']{2,})\}/g, '\\overrightarrow{$1}')
    .replace(/\\frac(?=\{)/g, '\\dfrac');

  if (!displayMode && !/\\(?:display|text|script)style\b/.test(clean)) {
    clean = `\\displaystyle ${clean}`;
  }

  try {
    const rawMathml = temml.renderToString(clean, {
      displayMode: true,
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
    const omml = enforceOmmlFontAndSize(rawOmml);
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
  buildRichDocxRuns,
  enforceOmmlFontAndSize,
  patchDocxMathSettings
};
