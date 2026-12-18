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

async function persistZipMediaEntry(zip, entryPath, userId) {
  if (!userId || !entryPath) return '';
  const cleanPath = entryPath.replace(/^\/+/, '');
  const file = zip.file(cleanPath);
  if (!file) return '';

  const ext = path.extname(cleanPath).toLowerCase();
  const extMimeMap = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp'
  };

  try {
    const {
      persistImageBufferToMedia,
      normalizeOrPersistMediaRef
    } = require('./quizMediaPersister');
    if (ext === '.svg') {
      const svgStr = await file.async('string');
      return await normalizeOrPersistMediaRef(userId, svgStr);
    }
    const mimeType = extMimeMap[ext];
    if (!mimeType) return '';
    const buf = await file.async('nodebuffer');
    if (!buf || buf.length === 0) return '';
    return await persistImageBufferToMedia(userId, buf, { mimeType });
  } catch (err) {
    console.warn('[documentParser] Media extract warning:', cleanPath, err?.message || err);
    return '';
  }
}

function unescapeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function splitTopLevelXmlBlocks(innerXml) {
  const nodes = [];
  let i = 0;
  const len = innerXml.length;

  while (i < len) {
    const lt = innerXml.indexOf('<', i);
    if (lt < 0) break;
    const tagMatch = innerXml.slice(lt).match(/^<([A-Za-z0-9_:-]+)(\s[^>]*?)?(\/?)>/);
    if (!tagMatch) break;

    const fullOpen = tagMatch[0];
    const tagName = tagMatch[1];
    const selfClosing = tagMatch[3] === '/';
    if (selfClosing) {
      nodes.push({ tag: tagName, xml: fullOpen });
      i = lt + fullOpen.length;
      continue;
    }

    let depth = 1;
    let pos = lt + fullOpen.length;
    const openRe = new RegExp(`<${tagName}(?:\\s[^>]*)?(/?)>`, 'g');
    const closeTag = `</${tagName}>`;

    while (depth > 0 && pos < len) {
      const nextClose = innerXml.indexOf(closeTag, pos);
      if (nextClose < 0) {
        pos = len;
        break;
      }
      openRe.lastIndex = pos;
      let nextOpen = openRe.exec(innerXml);
      while (nextOpen && nextOpen.index < nextClose) {
        if (nextOpen[1] !== '/') depth += 1;
        nextOpen = openRe.exec(innerXml);
      }
      depth -= 1;
      pos = nextClose + closeTag.length;
    }

    nodes.push({ tag: tagName, xml: innerXml.slice(lt, pos) });
    i = pos;
  }
  return nodes;
}

function extractDocxParagraphLine(pXml, rIdToMediaUrl) {
  const pieces = [];
  const tokenRe =
    /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<m:t(?:\s[^>]*)?>([\s\S]*?)<\/m:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<a:blip\b[^>]*?\br:embed="([^"]+)"[^>]*\/?>|<v:imagedata\b[^>]*?\br:id="([^"]+)"[^>]*\/?>/g;
  let m;
  while ((m = tokenRe.exec(pXml)) !== null) {
    if (m[1] !== undefined) {
      pieces.push(unescapeXmlEntities(m[1]));
    } else if (m[2] !== undefined) {
      pieces.push(unescapeXmlEntities(m[2]));
    } else if (m[3] || m[4]) {
      const rId = m[3] || m[4];
      const mediaUrl = rIdToMediaUrl.get(rId);
      if (mediaUrl) {
        pieces.push(` [[IMG:${mediaUrl}]] `);
      }
    } else if (m[0].startsWith('<w:tab')) {
      pieces.push(' ');
    } else if (m[0].startsWith('<w:br')) {
      pieces.push('\n');
    }
  }
  return pieces
    .join('')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function normalizeOptionImageCellText(cellText) {
  const compact = String(cellText || '').replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  // Trường hợp ô đáp án có ảnh ở dòng trên và nhãn "A" hoặc "A. Chú thích" ở dòng dưới (chuẩn xuất đề Tiểu học / ExamExport)
  const imgFirstMatch = compact.match(/^((?:\[\[IMG:[^\]]+\]\]\s*)+)\(?([A-Fa-f])\)?(?:[.):]\s*(.*))?$/);
  if (imgFirstMatch) {
    const imgs = imgFirstMatch[1].trim();
    const letter = imgFirstMatch[2].toUpperCase();
    const rest = (imgFirstMatch[3] || '').trim();
    return `${letter}. ${rest ? `${rest} ` : ''}${imgs}`.trim();
  }
  return compact;
}

async function parsePptx(buffer, { userId = '' } = {}) {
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

    const slideMediaUrls = [];
    if (userId) {
      const relPath = `ppt/slides/_rels/slide${num}.xml.rels`;
      if (zip.files[relPath]) {
        try {
          const relXml = await zip.files[relPath].async('string');
          const relRe = /<Relationship\b[^>]*?\bId="([^"]+)"[^>]*?\bTarget="([^"]+)"[^>]*\/?>/gi;
          const rMap = new Map();
          let rm;
          while ((rm = relRe.exec(relXml)) !== null) {
            const target = rm[2];
            if (/media\//i.test(target)) {
              const resolvedPath = path.posix.normalize(path.posix.join('ppt/slides', target));
              const url = await persistZipMediaEntry(zip, resolvedPath, userId);
              if (url) rMap.set(rm[1], url);
            }
          }
          const blipRe = /r:embed="([^"]+)"/g;
          let bm;
          while ((bm = blipRe.exec(xmlStr)) !== null) {
            const u = rMap.get(bm[1]);
            if (u && !slideMediaUrls.includes(u)) slideMediaUrls.push(u);
          }
        } catch {
          // ignore slide rel errors
        }
      }
    }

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
    if (slideMediaUrls.length > 0) {
      md += slideMediaUrls.map((u) => `[[IMG:${u}]]`).join(' ') + '\n';
    }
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

async function parseDocxWithXmlAndMedia(buffer, userId = '') {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) return '';

  const rIdToMediaUrl = new Map();
  if (userId) {
    const relFile = zip.file('word/_rels/document.xml.rels');
    if (relFile) {
      const relXml = await relFile.async('string');
      const relTags = relXml.match(/<Relationship\b[^>]*\/?>/gi) || [];
      for (const tag of relTags) {
        const idMatch = tag.match(/\bId="([^"]+)"/i);
        const targetMatch = tag.match(/\bTarget="([^"]+)"/i);
        const modeMatch = tag.match(/\bTargetMode="([^"]+)"/i);
        if (!idMatch || !targetMatch) continue;
        if (modeMatch && modeMatch[1].toLowerCase() === 'external') continue;
        const target = targetMatch[1];
        if (!/media\//i.test(target)) continue;
        const entryPath = target.startsWith('/')
          ? target.replace(/^\/+/, '')
          : path.posix.normalize(path.posix.join('word', target));
        const mediaUrl = await persistZipMediaEntry(zip, entryPath, userId);
        if (mediaUrl) {
          rIdToMediaUrl.set(idMatch[1], mediaUrl);
        }
      }
    }
  }

  const docXml = await docFile.async('string');
  const bodyMatch = docXml.match(/<w:body(?:\s[^>]*)?>([\s\S]*?)<\/w:body>/);
  if (!bodyMatch) return '';

  const topBlocks = splitTopLevelXmlBlocks(bodyMatch[1]);
  const outLines = [];

  for (const blk of topBlocks) {
    if (blk.tag === 'w:p') {
      const line = extractDocxParagraphLine(blk.xml, rIdToMediaUrl);
      if (line) outLines.push(line);
      continue;
    }

    if (blk.tag === 'w:tbl') {
      const rowNodes = splitTopLevelXmlBlocks(
        blk.xml.replace(/^<w:tbl(?:\s[^>]*)?>|<\/w:tbl>$/g, '')
      ).filter((n) => n.tag === 'w:tr');

      const parsedRows = rowNodes.map((tr) => {
        const cellNodes = splitTopLevelXmlBlocks(
          tr.xml.replace(/^<w:tr(?:\s[^>]*)?>|<\/w:tr>$/g, '')
        ).filter((n) => n.tag === 'w:tc');

        return cellNodes.map((tc) => {
          const pMatches = tc.xml.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || [];
          const cellLines = pMatches
            .map((pXml) => extractDocxParagraphLine(pXml, rIdToMediaUrl))
            .filter(Boolean);
          return cellLines;
        });
      });

      // Trường hợp 1: Bảng 1 hàng 2 cột song song (65% câu hỏi + đáp án bên trái / 35% hình vẽ bên phải)
      if (parsedRows.length === 1 && parsedRows[0].length === 2) {
        const leftLines = parsedRows[0][0];
        const rightLines = parsedRows[0][1];
        const rightCombined = rightLines.join(' ').trim();
        const leftCombined = leftLines.join(' ').trim();
        const isOnlyImages = (s) => Boolean(s) && /^(?:\[\[IMG:[^\]]+\]\]\s*)+$/.test(s);

        if (isOnlyImages(rightCombined) && leftLines.length > 0) {
          // Chèn hình minh họa ngay sau dòng dẫn đề đầu tiên (trước phương án A.) để không bị gán nhầm vào đáp án D
          const firstOptIdx = leftLines.findIndex((l) => /^\(?[A-Fa-f]\s*[.):]/.test(l));
          if (firstOptIdx > 0) {
            outLines.push(...leftLines.slice(0, firstOptIdx), rightCombined, ...leftLines.slice(firstOptIdx));
          } else {
            outLines.push(leftLines[0], rightCombined, ...leftLines.slice(1));
          }
          continue;
        }
        if (isOnlyImages(leftCombined) && rightLines.length > 0) {
          outLines.push(rightLines[0], leftCombined, ...rightLines.slice(1));
          continue;
        }
      }

      // Trường hợp 2: Bảng lưới phương án A/B/C/D (1x4, 1x3, hoặc 2x2 — có hoặc không có hình ảnh đáp án)
      const flatCells = parsedRows
        .flat()
        .map((cLines) => normalizeOptionImageCellText(cLines.join(' ')))
        .filter(Boolean);
      const optionLikeCount = flatCells.filter((c) => /^\(?[A-Fa-f]\s*[.):]/.test(c)).length;
      if (flatCells.length >= 2 && flatCells.length <= 6 && optionLikeCount >= 2) {
        outLines.push(...flatCells);
        continue;
      }

      // Trường hợp 3: Bảng dữ liệu hoặc bảng đầu đề thông thường
      for (const rowCells of parsedRows) {
        const nonEmpty = rowCells.map((cLines) => cLines.join(' ').trim());
        if (!nonEmpty.some(Boolean)) continue;
        if (nonEmpty.length === 1) {
          outLines.push(nonEmpty[0]);
        } else {
          outLines.push(`| ${nonEmpty.map((c) => c.replace(/\|/g, '/')).join(' | ')} |`);
        }
      }
    }
  }

  return cleanText(outLines.join('\n'));
}

async function parseDocx(buffer, { userId = '', extractExamMedia = false } = {}) {
  let markdownRaw = '';
  if (extractExamMedia && userId) {
    try {
      markdownRaw = await parseDocxWithXmlAndMedia(buffer, userId);
    } catch (err) {
      console.warn('[documentParser] parseDocxWithXmlAndMedia fallback to mammoth:', err?.message || err);
    }
  }

  if (!markdownRaw) {
    if (typeof mammoth.convertToMarkdown === 'function') {
      const convertOpts = { buffer };
      if (mammoth.images && typeof mammoth.images.imgElement === 'function') {
        convertOpts.convertImage = mammoth.images.imgElement(async (image) => {
          if (extractExamMedia && userId) {
            try {
              const { persistImageBufferToMedia } = require('./quizMediaPersister');
              const imgBuf = await image.read();
              const url = await persistImageBufferToMedia(userId, imgBuf, {
                mimeType: image.contentType || 'image/png'
              });
              if (url) return { src: url, alt: `IMG:${url}` };
            } catch {
              // ignore
            }
          }
          return { src: '' };
        });
      }
      const res = await mammoth.convertToMarkdown(convertOpts);
      markdownRaw = cleanText(
        String(res.value || '').replace(/!\[IMG:(\/api\/media\/[^\]]+)\]\([^)]*\)/g, '[[IMG:$1]]')
      );
    } else {
      const res = await mammoth.extractRawText({ buffer });
      markdownRaw = cleanText(res.value || '');
    }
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

async function parseDocumentFile(filePath, originalName, options = {}) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const userId = options?.userId || '';
  const extractExamMedia = Boolean(options?.extractExamMedia && userId);

  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    if (extractExamMedia) {
      const { parseExamImagesToAst } = require('./imageVisionService');
      const { persistImageExamFigureToMedia, persistTableToMedia } = require('./quizMediaPersister');
      const { ast } = await parseExamImagesToAst(
        [{ path: filePath, originalname: originalName }],
        { customTitle: originalName.replace(/\.[^.]+$/, '') }
      );
      const mdBlocks = [];
      for (const blk of ast?.blocks || []) {
        if (blk.type === 'section_heading' && blk.text) {
          mdBlocks.push(`## ${blk.text}`);
        } else if (blk.type === 'paragraph' && blk.contentMarkdown) {
          mdBlocks.push(blk.contentMarkdown);
        } else if (blk.type === 'figure') {
          const figUrl = await persistImageExamFigureToMedia(userId, blk, { maxWidthPx: 460 });
          if (figUrl) mdBlocks.push(`[[IMG:${figUrl}]]`);
        } else if (blk.type === 'table') {
          const tblUrl = await persistTableToMedia(userId, blk);
          if (tblUrl) mdBlocks.push(`[[IMG:${tblUrl}]]`);
        } else if (blk.type === 'question') {
          const qLines = [];
          const qImgUrl =
            Array.isArray(blk.inlineFigures) && blk.inlineFigures.length > 0
              ? await persistImageExamFigureToMedia(userId, blk.inlineFigures, { maxWidthPx: 460 })
              : '';
          qLines.push(`${blk.questionNumber || ''} ${blk.stemMarkdown || ''}`.trim());
          if (qImgUrl) qLines.push(`[[IMG:${qImgUrl}]]`);
          if (blk.stemAfterVisual) qLines.push(blk.stemAfterVisual);
          for (const opt of blk.options || []) {
            const optImgUrl = opt?.figure
              ? await persistImageExamFigureToMedia(userId, opt.figure, { maxWidthPx: 220 })
              : '';
            qLines.push(
              `${opt.label}. ${opt.contentMarkdown || ''}${optImgUrl ? ` [[IMG:${optImgUrl}]]` : ''}`.trim()
            );
          }
          if (blk.correctAnswer && blk.answerSource === 'inline') {
            const ansStr = Array.isArray(blk.correctAnswer)
              ? blk.correctAnswer.join(', ')
              : String(blk.correctAnswer);
            qLines.push(`Đáp án: ${ansStr}`);
          }
          if (blk.explanationMarkdown) {
            qLines.push(`Giải thích: ${blk.explanationMarkdown}`);
          }
          mdBlocks.push(qLines.filter(Boolean).join('\n'));
        }
      }
      const extractedMarkdown = `# ${originalName}\n\n${mdBlocks.join('\n\n')}`;
      return {
        fileType: ext.replace('.', ''),
        unitLabel: 'Trang',
        unitCount: 1,
        extractedMarkdown,
        summaryMarkdown: extractedMarkdown.slice(0, 9000),
        outline: [{ ref: 'Trang 1', title: ast?.title || originalName, preview: mdBlocks[0] || '' }],
        charCount: extractedMarkdown.length,
        aiSummarized: true
      };
    }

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
    parsed = await parsePptx(buffer, { userId: extractExamMedia ? userId : '' });
  } else if (ext === '.pdf') {
    parsed = await parsePdf(buffer);
  } else if (ext === '.docx') {
    parsed = await parseDocx(buffer, { userId, extractExamMedia });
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
