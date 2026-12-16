const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { XMLParser } = require('fast-xml-parser');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const pdfParseModule = require('pdf-parse');

const xmlParser = new XMLParser({
  ignoreAttributes: true,
  trimValues: true,
  parseTagValue: false
});

function cleanText(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeInline(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function collectXmlTextNodes(node, bucket = []) {
  if (node == null) return bucket;
  if (typeof node === 'string' || typeof node === 'number') {
    const t = String(node).trim();
    if (t) bucket.push(t);
    return bucket;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectXmlTextNodes(item, bucket);
    return bucket;
  }
  if (typeof node === 'object') {
    // PowerPoint paragraphs live in a:p -> a:r -> a:t
    if (node['a:p']) {
      const paras = Array.isArray(node['a:p']) ? node['a:p'] : [node['a:p']];
      for (const p of paras) {
        const lineParts = [];
        collectLeafText(p, lineParts);
        const line = normalizeInline(lineParts.join(' '));
        if (line) bucket.push(line);
      }
      return bucket;
    }
    for (const key of Object.keys(node)) {
      if (key === 'a:t') {
        const val = node[key];
        if (typeof val === 'string' || typeof val === 'number') {
          const t = String(val).trim();
          if (t) bucket.push(t);
        } else {
          collectXmlTextNodes(val, bucket);
        }
      } else {
        collectXmlTextNodes(node[key], bucket);
      }
    }
  }
  return bucket;
}

function collectLeafText(node, out) {
  if (node == null) return;
  if (typeof node === 'string' || typeof node === 'number') {
    const t = String(node).trim();
    if (t) out.push(t);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectLeafText(item, out);
    return;
  }
  if (typeof node === 'object') {
    for (const key of Object.keys(node)) {
      if (key === 'a:t') {
        const val = node[key];
        if (typeof val === 'string' || typeof val === 'number') {
          out.push(String(val).trim());
        } else {
          collectLeafText(val, out);
        }
      } else if (key !== 'a:fld' && key !== 'a:rPr' && key !== 'a:pPr' && key !== 'a:endParaRPr') {
        collectLeafText(node[key], out);
      }
    }
  }
}

async function parsePptx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });

  const sections = [];
  for (const slidePath of slideEntries) {
    const num = Number(slidePath.match(/slide(\d+)\.xml/i)?.[1] || sections.length + 1);
    const xmlStr = await zip.files[slidePath].async('string');
    const parsed = xmlParser.parse(xmlStr);
    const lines = collectXmlTextNodes(parsed, []).filter((l) => l.length > 0);

    // Deduplicate adjacent identical lines
    const uniqueLines = [];
    for (const line of lines) {
      if (uniqueLines[uniqueLines.length - 1] !== line) {
        uniqueLines.push(line);
      }
    }

    // Try speaker notes
    const notePath = `ppt/notesSlides/notesSlide${num}.xml`;
    let notesText = '';
    if (zip.files[notePath]) {
      try {
        const noteXml = await zip.files[notePath].async('string');
        const noteParsed = xmlParser.parse(noteXml);
        const noteLines = collectXmlTextNodes(noteParsed, []).filter(
          (l) => l && !/^\d+$/.test(l)
        );
        notesText = noteLines.join(' ').trim();
      } catch {
        // ignore notes error
      }
    }

    const title = uniqueLines[0] ? uniqueLines[0].slice(0, 120) : `Slide ${num}`;
    const bodyLines = uniqueLines.slice(1).map((l) => `- ${l}`);
    let md = `## Slide ${num}: ${title}\n`;
    if (bodyLines.length > 0) {
      md += bodyLines.join('\n') + '\n';
    }
    if (notesText) {
      md += `> Ghi chú: ${notesText}\n`;
    }

    sections.push({
      ref: `Slide ${num}`,
      title,
      markdown: md.trim(),
      preview: uniqueLines.slice(0, 3).join(' • ').slice(0, 180)
    });
  }

  return {
    unitLabel: 'Slide',
    unitCount: sections.length,
    sections
  };
}

async function parsePdf(buffer) {
  let pages = [];
  if (typeof pdfParseModule === 'function') {
    const data = await pdfParseModule(buffer);
    const raw = cleanText(data.text || '');
    const chunks = raw.split(/\f+/).filter((c) => c.trim().length > 0);
    pages = chunks.map((text, idx) => ({ num: idx + 1, text: cleanText(text) }));
  } else if (pdfParseModule && typeof pdfParseModule.PDFParse === 'function') {
    const parser = new pdfParseModule.PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      if (Array.isArray(result.pages) && result.pages.length > 0) {
        pages = result.pages
          .map((p, idx) => ({
            num: Number(p.num) || idx + 1,
            text: cleanText(p.text || '')
          }))
          .filter((p) => p.text.length > 0);
      } else if (result.text) {
        pages = [{ num: 1, text: cleanText(result.text) }];
      }
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy().catch(() => {});
      }
    }
  } else {
    throw new Error('Không thể khởi tạo trình đọc PDF.');
  }

  const sections = pages.map((p) => {
    const lines = p.text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const title = (lines[0] || `Trang ${p.num}`).slice(0, 120);
    const md = `## Trang ${p.num}\n${p.text}`;
    return {
      ref: `Trang ${p.num}`,
      title,
      markdown: md,
      preview: lines.slice(0, 3).join(' • ').slice(0, 180)
    };
  });

  return {
    unitLabel: 'Trang',
    unitCount: sections.length,
    sections
  };
}

async function parseDocx(buffer) {
  let markdownRaw = '';
  if (typeof mammoth.convertToMarkdown === 'function') {
    const res = await mammoth.convertToMarkdown({ buffer });
    markdownRaw = cleanText(res.value || '');
  } else {
    const res = await mammoth.extractRawText({ buffer });
    markdownRaw = cleanText(res.value || '');
  }

  // Split by markdown headings or chunk into ~1500 char sections
  const lines = markdownRaw.split('\n');
  const sections = [];
  let currentTitle = 'Mở đầu';
  let currentLines = [];
  let secIdx = 0;

  const flush = () => {
    const text = cleanText(currentLines.join('\n'));
    if (!text) return;
    secIdx += 1;
    const ref = `Mục ${secIdx}`;
    sections.push({
      ref,
      title: currentTitle.slice(0, 120),
      markdown: `## ${ref}: ${currentTitle}\n${text}`,
      preview: normalizeInline(text).slice(0, 180)
    });
    currentLines = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentTitle = headingMatch[1].replace(/[*_`]/g, '').trim();
    } else {
      currentLines.push(line);
      if (currentLines.join('\n').length > 2200) {
        flush();
        currentTitle = `Phần tiếp theo (${secIdx + 1})`;
      }
    }
  }
  flush();

  return {
    unitLabel: 'Mục',
    unitCount: sections.length,
    sections
  };
}

async function parseExcel(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sections = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      blankrows: false
    });

    const nonEmptyRows = rows
      .map((r) => (Array.isArray(r) ? r.map((cell) => normalizeInline(cell)) : []))
      .filter((r) => r.some((c) => c.length > 0));

    if (nonEmptyRows.length === 0) continue;

    // Limit columns and rows per sheet to keep markdown clean & token-efficient
    const maxCols = Math.min(
      12,
      nonEmptyRows.reduce((m, r) => Math.max(m, r.length), 0)
    );
    const maxRows = 120;
    const slicedRows = nonEmptyRows.slice(0, maxRows);

    const headerRow = slicedRows[0].slice(0, maxCols).map((c, idx) => c || `Cột ${idx + 1}`);
    const mdLines = [
      `## Sheet: ${sheetName} (${nonEmptyRows.length} dòng)`,
      `| ${headerRow.map((h) => h.replace(/\|/g, '/')).join(' | ')} |`,
      `| ${headerRow.map(() => '---').join(' | ')} |`
    ];

    for (let i = 1; i < slicedRows.length; i += 1) {
      const row = [];
      for (let c = 0; c < maxCols; c += 1) {
        row.push((slicedRows[i][c] || '').replace(/\|/g, '/').slice(0, 140));
      }
      mdLines.push(`| ${row.join(' | ')} |`);
    }

    if (nonEmptyRows.length > maxRows) {
      mdLines.push(`> *(Đã rút gọn ${nonEmptyRows.length - maxRows} dòng còn lại để tối ưu token)*`);
    }

    sections.push({
      ref: `Sheet "${sheetName}"`,
      title: `${sheetName} (${nonEmptyRows.length} dòng)`,
      markdown: mdLines.join('\n'),
      preview: `Cột: ${headerRow.slice(0, 6).join(', ')}`.slice(0, 180)
    });
  }

  return {
    unitLabel: 'Sheet',
    unitCount: sections.length,
    sections
  };
}

async function parsePlainText(buffer, originalName) {
  const raw = cleanText(buffer.toString('utf8'));
  const paragraphs = raw.split(/\n{2,}/).filter(Boolean);
  const sections = [];
  let chunk = '';
  let idx = 0;

  for (const p of paragraphs) {
    if ((chunk + '\n\n' + p).length > 1800 && chunk) {
      idx += 1;
      const firstLine = chunk.split('\n')[0].replace(/^#+\s*/, '').slice(0, 100);
      sections.push({
        ref: `Mục ${idx}`,
        title: firstLine || `${originalName} #${idx}`,
        markdown: `## Mục ${idx}\n${chunk}`,
        preview: normalizeInline(chunk).slice(0, 180)
      });
      chunk = p;
    } else {
      chunk = chunk ? `${chunk}\n\n${p}` : p;
    }
  }
  if (chunk) {
    idx += 1;
    const firstLine = chunk.split('\n')[0].replace(/^#+\s*/, '').slice(0, 100);
    sections.push({
      ref: `Mục ${idx}`,
      title: firstLine || `${originalName} #${idx}`,
      markdown: `## Mục ${idx}\n${chunk}`,
      preview: normalizeInline(chunk).slice(0, 180)
    });
  }

  return {
    unitLabel: 'Mục',
    unitCount: sections.length,
    sections
  };
}

/**
 * Tạo bản tóm tắt Markdown gọn nhẹ (tiết kiệm 50-75% token) phục vụ Bước 1: Đề xuất bộ đề
 */
function buildTokenSavingMarkdownSummary(originalName, unitLabel, sections) {
  const header = `# Tóm tắt tài liệu: ${originalName}\n- Tổng số ${unitLabel.toLowerCase()}: ${sections.length}\n`;
  const MAX_SUMMARY_CHARS = 9000;
  const perSectionBudget = Math.max(180, Math.floor((MAX_SUMMARY_CHARS - 400) / Math.max(1, sections.length)));

  const parts = [header];
  let used = header.length;

  for (const sec of sections) {
    // Strip markdown table dividers & extra spaces to pack high-signal info
    const lines = sec.markdown
      .split('\n')
      .slice(1) // skip heading already captured
      .map((l) => l.trim())
      .filter((l) => l && !/^\|[\s\-|]+\|$/.test(l));

    let body = '';
    for (const line of lines) {
      const next = body ? `${body}\n${line}` : line;
      if (next.length > perSectionBudget) {
        const rem = perSectionBudget - body.length;
        if (rem > 40) body += (body ? '\n' : '') + line.slice(0, rem) + '…';
        break;
      }
      body = next;
    }

    const block = `### ${sec.ref} — ${sec.title}\n${body || sec.preview}\n`;
    if (used + block.length > MAX_SUMMARY_CHARS) {
      parts.push(`\n> *(Còn ${sections.length - parts.length + 1} ${unitLabel.toLowerCase()} khác trong tài liệu gốc)*`);
      break;
    }
    parts.push(block);
    used += block.length;
  }

  return parts.join('\n').trim();
}

async function parseDocumentFile(filePath, originalName) {
  const ext = path.extname(originalName || filePath).toLowerCase();

  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    const { parseDocumentImagesToMarkdown } = require('./imageVisionService');
    const imgParsed = await parseDocumentImagesToMarkdown(
      [{ path: filePath, originalname: originalName }],
      { titleHint: originalName.replace(/\.[^.]+$/, '') }
    );
    return {
      fileType: ext.replace('.', ''),
      unitLabel: imgParsed.unitLabel,
      unitCount: imgParsed.unitCount,
      extractedMarkdown: `# ${originalName}\n\n${imgParsed.extractedMarkdown}`,
      summaryMarkdown: imgParsed.summaryMarkdown,
      outline: imgParsed.outline,
      charCount: imgParsed.charCount,
      aiSummarized: true
    };
  }

  const buffer = fs.readFileSync(filePath);

  let parsed;
  if (ext === '.pptx') {
    parsed = await parsePptx(buffer);
  } else if (ext === '.pdf') {
    parsed = await parsePdf(buffer);
  } else if (ext === '.docx') {
    parsed = await parseDocx(buffer);
  } else if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
    parsed = await parseExcel(buffer);
  } else {
    parsed = await parsePlainText(buffer, originalName);
  }

  if (!parsed.sections || parsed.sections.length === 0) {
    throw new Error(
      `Không tìm thấy nội dung văn bản nào trong "${originalName}". (Nếu là PDF dạng ảnh scan, vui lòng dùng file PDF có text hoặc xuất sang Word/PowerPoint).`
    );
  }

  const extractedMarkdown = `# ${originalName}\n\n` + parsed.sections.map((s) => s.markdown).join('\n\n');
  const summaryMarkdown = buildTokenSavingMarkdownSummary(
    originalName,
    parsed.unitLabel,
    parsed.sections
  );
  const outline = parsed.sections.map((s) => ({
    ref: s.ref,
    title: s.title,
    preview: s.preview
  }));

  return {
    fileType: ext.replace('.', ''),
    unitLabel: parsed.unitLabel,
    unitCount: parsed.unitCount,
    extractedMarkdown,
    summaryMarkdown,
    outline,
    charCount: extractedMarkdown.length
  };
}

module.exports = {
  parseDocumentFile,
  buildTokenSavingMarkdownSummary
};
