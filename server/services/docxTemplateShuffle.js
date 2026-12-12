const JSZip = require('jszip');
const XLSX = require('xlsx');
const path = require('path');
const {
  shuffleWithSeed,
  detectPinToBottom
} = require('./antiCheatShuffle');
const { parseDocumentFile } = require('./documentParser');
const aiService = require('./aiService');
const { generateExamZipBundle } = require('./examExportService');

const QUESTION_START_RE = /^((?:Câu|Bài|Question)\s*)(\d+)(\s*[:.)\-]?\s*)/i;
const OPTION_START_RE = /^([A-Da-d])(\s*[.)\-:]\s*)/;
const END_MARKER_RE = /^(-{2,}\s*HẾT\s*-{2,}|HẾT|ĐÁP ÁN|BẢNG ĐÁP ÁN|HƯỚNG DẪN CHẤM)/i;
const EXAM_CODE_RE = /(Mã\s*đề(?:\s*thi)?\s*[:\-]?\s*)([A-Za-z0-9\-_]+|\.{2,}|_+)/i;

function unescapeXml(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractParagraphText(xml) {
  const parts = [];
  const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    parts.push(unescapeXml(m[1]));
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Thay thế chuỗi khớp ở đầu đoạn văn bản trong <w:p> mà giữ nguyên định dạng XML (<w:rPr>, font, bold...)
 */
function replaceLeadingTextInParagraph(pXml, matchLen, replacementText) {
  let remainingSkip = matchLen;
  let started = false;
  let leadingTrimmed = false;

  return pXml.replace(/<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (full, attrs = '', rawInner) => {
    if (remainingSkip <= 0) return full;

    let text = unescapeXml(rawInner);
    if (!leadingTrimmed) {
      const trimmed = text.replace(/^\s+/, '');
      if (trimmed.length === 0) return full;
      const leadingWs = text.slice(0, text.length - trimmed.length);
      leadingTrimmed = true;
      if (trimmed.length >= remainingSkip) {
        const rest = trimmed.slice(remainingSkip);
        remainingSkip = 0;
        return `<w:t xml:space="preserve">${escapeXml(leadingWs + replacementText + rest)}</w:t>`;
      }
      remainingSkip -= trimmed.length;
      started = true;
      return `<w:t xml:space="preserve">${escapeXml(leadingWs + replacementText)}</w:t>`;
    }

    if (text.length >= remainingSkip) {
      const rest = text.slice(remainingSkip);
      remainingSkip = 0;
      return `<w:t xml:space="preserve">${escapeXml(rest)}</w:t>`;
    }
    remainingSkip -= text.length;
    return started ? '<w:t></w:t>' : full;
  });
}

/**
 * Thay thế Mã đề trong XML (hỗ trợ cả trường hợp bị tách nhiều <w:t> trong 1 <w:p>)
 */
function replaceExamCodeInXml(xmlSegment, examCode) {
  let replaced = false;
  const out = xmlSegment.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (pXml) => {
    const plain = extractParagraphText(pXml);
    const match = plain.match(EXAM_CODE_RE);
    if (!match) return pXml;

    replaced = true;
    const prefix = match[1];
    const oldFull = match[0];
    const newFull = `${prefix}${examCode}`;

    // Thử thay trực tiếp trong 1 <w:t> trước
    if (EXAM_CODE_RE.test(pXml)) {
      return pXml.replace(EXAM_CODE_RE, `$1${escapeXml(examCode)}`);
    }

    // Nếu bị tách qua nhiều <w:t>, gom text vào <w:t> đầu tiên của đoạn chứa match
    const updatedPlain = plain.replace(oldFull, newFull);
    let firstDone = false;
    return pXml.replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, () => {
      if (!firstDone) {
        firstDone = true;
        return `<w:t xml:space="preserve">${escapeXml(updatedPlain)}</w:t>`;
      }
      return '<w:t></w:t>';
    });
  });

  return { xml: out, replaced };
}

/**
 * Tách các thẻ con trực tiếp trong <w:body>...</w:body> mà giữ nguyên 100% raw XML
 */
function splitBodyChildren(bodyInnerXml) {
  const nodes = [];
  let i = 0;
  const len = bodyInnerXml.length;

  while (i < len) {
    const lt = bodyInnerXml.indexOf('<', i);
    if (lt < 0) break;
    if (lt > i) {
      const ws = bodyInnerXml.slice(i, lt);
      if (ws.trim()) nodes.push({ tag: '#text', xml: ws });
    }

    const tagMatch = bodyInnerXml.slice(lt).match(/^<([A-Za-z0-9_:-]+)(\s[^>]*?)?(\/?)>/);
    if (!tagMatch) {
      nodes.push({ tag: '#raw', xml: bodyInnerXml.slice(lt) });
      break;
    }

    const fullOpen = tagMatch[0];
    const tagName = tagMatch[1];
    const selfClosing = tagMatch[3] === '/';

    if (selfClosing) {
      nodes.push({ tag: tagName, xml: fullOpen });
      i = lt + fullOpen.length;
      continue;
    }

    // Find matching close tag accounting for nesting of same tagName
    let depth = 1;
    let pos = lt + fullOpen.length;
    const openRe = new RegExp(`<${tagName}(?:\\s[^>]*)?(/?)>`, 'g');
    const closeTag = `</${tagName}>`;

    while (depth > 0 && pos < len) {
      const nextClose = bodyInnerXml.indexOf(closeTag, pos);
      if (nextClose < 0) {
        pos = len;
        break;
      }
      openRe.lastIndex = pos;
      let nextOpen = openRe.exec(bodyInnerXml);
      while (nextOpen && nextOpen.index < nextClose) {
        if (nextOpen[1] !== '/') depth += 1;
        nextOpen = openRe.exec(bodyInnerXml);
      }
      depth -= 1;
      pos = nextClose + closeTag.length;
    }

    nodes.push({ tag: tagName, xml: bodyInnerXml.slice(lt, pos) });
    i = pos;
  }

  return nodes;
}

/**
 * Parse bảng đáp án dạng "1A, 2C, 3B..." hoặc "Câu 1: A"
 */
function parseAnswerKeyText(rawText) {
  const map = new Map(); // 1-based question number -> 'A'|'B'|'C'|'D'
  const str = String(rawText || '');
  const re = /(?:Câu\s*)?(\d+)\s*[:.\-\s]*([A-Da-d])(?![A-Za-z])/gi;
  let m;
  while ((m = re.exec(str)) !== null) {
    map.set(Number(m[1]), m[2].toUpperCase());
  }
  return map;
}

/**
 * Xáo trộn trực tiếp trên file .docx mẫu của người dùng (giữ nguyên 100% font, logo, bảng đầu đề, công thức!)
 */
async function tryTemplatePreservingDocxShuffle(buffer, options = {}) {
  const variantCount = Math.min(30, Math.max(1, Number(options.variantCount) || 4));
  const startCode = Math.max(1, Number(options.startCode) || 101);
  const answerKeyMap = parseAnswerKeyText(options.answerKeyText || '');

  const srcZip = await JSZip.loadAsync(buffer);
  const docXmlFile = srcZip.file('word/document.xml');
  if (!docXmlFile) return null;

  const docXml = await docXmlFile.async('string');
  const bodyMatch = docXml.match(/(<w:body(?:\s[^>]*)?>)([\s\S]*?)(<\/w:body>)/);
  if (!bodyMatch) return null;

  const bodyStartTag = bodyMatch[1];
  const bodyInner = bodyMatch[2];
  const bodyEndTag = bodyMatch[3];
  const docBeforeBody = docXml.slice(0, bodyMatch.index);
  const docAfterBody = docXml.slice(bodyMatch.index + bodyMatch[0].length);

  const nodes = splitBodyChildren(bodyInner);

  // Tìm vị trí câu hỏi đầu tiên và các khối câu hỏi
  let firstQNodeIdx = -1;
  let tailStartIdx = nodes.length;
  const questionBlocks = [];
  let currentBlock = null;

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.tag === 'w:sectPr') {
      if (tailStartIdx === nodes.length) tailStartIdx = i;
      break;
    }

    const plain = node.tag === 'w:p' ? extractParagraphText(node.xml) : '';

    if (firstQNodeIdx === -1) {
      if (node.tag === 'w:p' && QUESTION_START_RE.test(plain)) {
        firstQNodeIdx = i;
      } else {
        continue;
      }
    }

    if (node.tag === 'w:p' && END_MARKER_RE.test(plain)) {
      tailStartIdx = i;
      break;
    }

    const qMatch = node.tag === 'w:p' ? plain.match(QUESTION_START_RE) : null;
    if (qMatch) {
      if (currentBlock) questionBlocks.push(currentBlock);
      currentBlock = {
        origNum: Number(qMatch[2]),
        labelPrefix: qMatch[1], // "Câu " / "Bài " / "Question "
        stemNodes: [node],
        optionNodes: [], // { origLetter, text, pinToBottom, node }
        afterOptionNodes: []
      };
      continue;
    }

    if (!currentBlock) continue;

    const optMatch = node.tag === 'w:p' ? plain.match(OPTION_START_RE) : null;
    if (optMatch) {
      const optLetter = optMatch[1].toUpperCase();
      const optText = plain.slice(optMatch[0].length).trim();
      currentBlock.optionNodes.push({
        origLetter: optLetter,
        text: optText,
        pinToBottom: detectPinToBottom(optText),
        node
      });
    } else if (currentBlock.optionNodes.length === 0) {
      // Đoạn tiếp theo thuộc phần đề bài (hình ảnh, bảng, công thức, dòng phụ của câu hỏi)
      currentBlock.stemNodes.push(node);
    } else {
      currentBlock.afterOptionNodes.push(node);
    }
  }

  if (currentBlock) questionBlocks.push(currentBlock);

  // Chỉ áp dụng template-preserving nếu nhận diện được ít nhất 2 câu hỏi rõ ràng
  if (firstQNodeIdx === -1 || questionBlocks.length < 2) {
    return null;
  }

  const preambleNodes = nodes.slice(0, firstQNodeIdx);
  const tailNodes = nodes.slice(tailStartIdx);

  // Kiểm tra các file header*.xml xem có chứa "Mã đề" không
  const headerXmlNames = Object.keys(srcZip.files).filter((f) =>
    /^word\/header\d*\.xml$/i.test(f)
  );
  const headerXmlContents = {};
  for (const hName of headerXmlNames) {
    headerXmlContents[hName] = await srcZip.files[hName].async('string');
  }

  const outZip = new JSZip();
  const baseSeed = `tpl_shuffle_${Date.now()}`;
  const matrixRows = [['Câu mới', ...Array.from({ length: variantCount }, (_, i) => `Mã ${startCode + i}`)]];
  const answerRows = [['Câu', ...Array.from({ length: variantCount }, (_, i) => `Mã ${startCode + i}`)]];
  const hasAnswerKey = answerKeyMap.size > 0;

  for (let q = 0; q < questionBlocks.length; q += 1) {
    matrixRows.push([q + 1]);
    answerRows.push([q + 1]);
  }

  for (let vIdx = 0; vIdx < variantCount; vIdx += 1) {
    const examCode = String(startCode + vIdx);
    const variantZip = await JSZip.loadAsync(buffer);

    // 1. Cập nhật Mã đề trong header*.xml nếu có
    let codeReplacedAnywhere = false;
    for (const hName of headerXmlNames) {
      const res = replaceExamCodeInXml(headerXmlContents[hName], examCode);
      if (res.replaced) {
        codeReplacedAnywhere = true;
        variantZip.file(hName, res.xml);
      }
    }

    // 2. Cập nhật Mã đề trong phần đầu trang (preambleNodes)
    let preambleXml = preambleNodes.map((n) => n.xml).join('');
    const preRes = replaceExamCodeInXml(preambleXml, examCode);
    if (preRes.replaced) {
      codeReplacedAnywhere = true;
      preambleXml = preRes.xml;
    }

    // Nếu file gốc chưa có dòng "Mã đề", tự chèn 1 dòng gọn gàng trên cùng
    if (!codeReplacedAnywhere) {
      const codeBannerXml =
        `<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:after="120"/></w:pPr>` +
        `<w:r><w:rPr><w:b/><w:sz w:val="24"/></w:rPr>` +
        `<w:t xml:space="preserve">Mã đề thi: ${escapeXml(examCode)}</w:t></w:r></w:p>`;
      preambleXml = codeBannerXml + preambleXml;
    }

    // 3. Xáo trộn thứ tự câu hỏi & xáo trộn đáp án trong từng câu
    const shuffledBlocks = shuffleWithSeed(
      questionBlocks,
      `${baseSeed}_code_${examCode}_questions`
    );

    const renderedQuestionsXml = shuffledBlocks.map((blk, newQIdx) => {
      const newNum = newQIdx + 1;

      // Đánh lại số thứ tự "Câu 1:", "Câu 2:"...
      const firstStemPlain = extractParagraphText(blk.stemNodes[0].xml);
      const qMatch = firstStemPlain.match(QUESTION_START_RE);
      let firstStemXml = blk.stemNodes[0].xml;
      if (qMatch) {
        const replacement = `${qMatch[1]}${newNum}${qMatch[3]}`;
        firstStemXml = replaceLeadingTextInParagraph(firstStemXml, qMatch[0].length, replacement);
      }
      const otherStemsXml = blk.stemNodes.slice(1).map((n) => n.xml).join('');

      // Xáo trộn các option nếu tách dòng chuẩn (>= 2 option)
      let optionsXml = '';
      let mappedAnswerLetter = '';
      const origCorrectLetter = answerKeyMap.get(blk.origNum);

      if (blk.optionNodes.length >= 2) {
        const normalOpts = blk.optionNodes.filter((o) => !o.pinToBottom);
        const pinnedOpts = blk.optionNodes.filter((o) => o.pinToBottom);
        const shuffledOpts = [
          ...shuffleWithSeed(normalOpts, `${baseSeed}_code_${examCode}_q${blk.origNum}`),
          ...pinnedOpts
        ];

        optionsXml = shuffledOpts
          .map((optItem, optIdx) => {
            const newLetter = String.fromCharCode(65 + optIdx);
            if (origCorrectLetter && optItem.origLetter === origCorrectLetter) {
              mappedAnswerLetter = newLetter;
            }
            const optPlain = extractParagraphText(optItem.node.xml);
            const oMatch = optPlain.match(OPTION_START_RE);
            if (oMatch) {
              return replaceLeadingTextInParagraph(
                optItem.node.xml,
                oMatch[0].length,
                `${newLetter}${oMatch[2]}`
              );
            }
            return optItem.node.xml;
          })
          .join('');
      } else {
        optionsXml = blk.optionNodes.map((o) => o.node.xml).join('');
        mappedAnswerLetter = origCorrectLetter || '';
      }

      const afterXml = blk.afterOptionNodes.map((n) => n.xml).join('');

      matrixRows[newQIdx + 1].push(`Câu ${blk.origNum} gốc`);
      answerRows[newQIdx + 1].push(mappedAnswerLetter || '');

      return firstStemXml + otherStemsXml + optionsXml + afterXml;
    });

    const tailXml = tailNodes.map((n) => n.xml).join('');
    const newDocXml =
      docBeforeBody +
      bodyStartTag +
      preambleXml +
      renderedQuestionsXml.join('') +
      tailXml +
      bodyEndTag +
      docAfterBody;

    variantZip.file('word/document.xml', newDocXml);
    const variantBuf = await variantZip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });
    outZip.file(`De_Thi_Ma_${examCode}.docx`, variantBuf);
  }

  // Đính kèm Ma trận xáo đề + Bảng đáp án Excel (nếu có nhập đáp án)
  const wb = XLSX.utils.book_new();
  if (hasAnswerKey) {
    const wsAns = XLSX.utils.aoa_to_sheet(answerRows);
    XLSX.utils.book_append_sheet(wb, wsAns, 'Bang_Dap_An');
  }
  const wsMat = XLSX.utils.aoa_to_sheet(matrixRows);
  XLSX.utils.book_append_sheet(wb, wsMat, 'Ma_Tran_Xao_De');
  const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  outZip.file(hasAnswerKey ? 'Bang_Dap_An_Va_Ma_Tran.xlsx' : 'Ma_Tran_Xao_De.xlsx', xlsxBuf);

  const zipBuffer = await outZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  return {
    zipBuffer,
    mode: 'template-preserved',
    questionCount: questionBlocks.length,
    variantCount
  };
}

/**
 * Luồng tổng hợp: Xáo trộn file bộ đề người dùng tải lên -> Nén N mã đề vào .zip
 * - Ưu tiên giữ nguyên 100% mẫu .docx gốc nếu là file Word chuẩn.
 * - Fallback tự động sang trích xuất AI + render .docx chuẩn trường học cho PDF/Excel/TXT hoặc file Word phức tạp.
 */
async function shuffleUploadedExamToZip({
  filePath,
  originalName,
  variantCount = 4,
  startCode = 101,
  answerKeyText = '',
  schoolName = '',
  educationLevel = 'thpt',
  examTerm = 'Kiểm tra Học kỳ I',
  durationMinutes = 45
}) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const fs = require('fs');
  const buffer = fs.readFileSync(filePath);

  // 1. Nếu là file .docx -> ưu tiên xáo trực tiếp giữ nguyên 100% mẫu gốc
  if (ext === '.docx') {
    try {
      const preserved = await tryTemplatePreservingDocxShuffle(buffer, {
        variantCount,
        startCode,
        answerKeyText
      });
      if (preserved) {
        const cleanSlug = originalName
          .replace(/\.[^.]+$/, '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .slice(0, 40) || 'Bo_De';
        return {
          ...preserved,
          fileName: `Xao_De_${cleanSlug}_${preserved.variantCount}_MaDe.zip`
        };
      }
    } catch (err) {
      console.warn('Template-preserving docx shuffle fallback:', err.message);
    }
  }

  // 2. Fallback cho PDF / Excel / TXT hoặc .docx không tách được block câu hỏi
  const parsed = await parseDocumentFile(filePath, originalName);
  const extracted = await aiService.extractQuizFromUploadedFile({
    quizMarkdown: parsed.extractedMarkdown,
    answerKeyText,
    originalName
  });

  const bundle = await generateExamZipBundle(
    { id: `upload_${Date.now()}`, title: extracted.title },
    extracted.questions,
    {
      schoolName: schoolName || extracted.title,
      educationLevel,
      examTerm,
      subject: extracted.title,
      durationMinutes,
      variantCount,
      startCode,
      includeAnswerKey: true
    }
  );

  return {
    ...bundle,
    mode: 'rendered-standard',
    questionCount: extracted.questions.length
  };
}

module.exports = {
  tryTemplatePreservingDocxShuffle,
  shuffleUploadedExamToZip
};
