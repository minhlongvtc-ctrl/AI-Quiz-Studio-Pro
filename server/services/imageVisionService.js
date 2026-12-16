const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
const env = require('../config/env');
const { getPreferredProviderOrder, callOpenAIChat } = require('./aiProviderRuntime');
const { extractGeminiUsage, recordAiUsage } = require('./tokenTelemetryService');
const { isImageExtension } = require('../middleware/upload');
const { renderMathGraphSvg } = require('../secondary/mathGraphPlotter');
const { renderDiagramSvg } = require('../secondary/diagramRenderer');
const { sanitizeLatexString } = require('../secondary/secondaryValidator');
const { cropImageRegionToDataUri } = require('./imageCropper');

const BATCH_SIZE = 4; // Xử lý tối đa 4 trang ảnh/lượt để hỗ trợ tới 100 trang ổn định, không cắt cụt JSON

function mimeTypeFromExt(ext) {
  const lower = String(ext || '').toLowerCase();
  if (lower === '.png') return 'image/png';
  if (lower === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function readImageAsBase64(filePath, originalName = '') {
  const ext = path.extname(originalName || filePath || '').toLowerCase();
  const buf = fs.readFileSync(filePath);
  return {
    mimeType: mimeTypeFromExt(ext),
    base64: buf.toString('base64')
  };
}

function extractJsonText(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Làm sạch chuỗi SVG AI sinh ra để đảm bảo an toàn XSS trên Web App và tương thích @resvg/resvg-js
 */
function sanitizeSvgString(rawSvg) {
  const s = String(rawSvg || '').trim();
  if (!s || !/<svg[\s>]/i.test(s)) return '';

  const match = s.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return '';
  let svg = match[0];

  // Loại bỏ các thẻ & thuộc tính nguy hiểm
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  // Đảm bảo có xmlns và viewBox
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg viewBox="0 0 420 260"');
  }
  return svg.trim();
}

/**
 * Gọi AI Multimodal (Gemini Vision + chuỗi model dự phòng ↔ OpenAI/OpenRouter Vision)
 */
async function callVisionJson({
  systemInstruction,
  prompt,
  images = [],
  temperature = 0.25,
  featureAgent = 'image_vision'
}) {
  const providers = getPreferredProviderOrder();
  let lastError = null;
  let totalTokens = 0;

  for (const provider of providers) {
    if (provider === 'gemini' && env.GEMINI_API_KEY) {
      const ai = new GoogleGenAI({ apiKey: String(env.GEMINI_API_KEY).trim() });
      const models = Array.from(
        new Set([env.GEMINI_MODEL || 'gemini-3.5-flash', ...(env.GEMINI_FALLBACK_MODELS || [])].filter(Boolean))
      );

      for (const model of models) {
        const startedAt = Date.now();
        try {
          const parts = [
            { text: prompt },
            ...images.map((img) => ({
              inlineData: {
                mimeType: img.mimeType || 'image/jpeg',
                data: img.base64
              }
            }))
          ];
          const config = {
            systemInstruction,
            responseMimeType: 'application/json',
            temperature
          };
          if (/gemini-(3|4)/i.test(model) && env.GEMINI_THINKING_LEVEL) {
            config.thinkingConfig = { thinkingLevel: env.GEMINI_THINKING_LEVEL };
          }

          const resp = await ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts }],
            config
          });

          const usage = extractGeminiUsage(resp);
          totalTokens += usage.totalTokens;
          recordAiUsage({
            featureAgent,
            provider: 'gemini',
            model,
            ...usage,
            latencyMs: Date.now() - startedAt,
            status: 'success'
          });

          const parsed = JSON.parse(extractJsonText(resp.text || ''));
          return { data: parsed, tokensUsed: totalTokens, modelUsed: model };
        } catch (err) {
          recordAiUsage({
            featureAgent,
            provider: 'gemini',
            model,
            latencyMs: Date.now() - startedAt,
            status: 'error',
            errorMessage: err?.message || 'Gemini vision error'
          });
          lastError = err;
          const status = Number(err?.status || err?.statusCode || 0);
          if (status === 401 || status === 403) break;
        }
      }
    }

    if (provider === 'openai' && env.OPENAI_API_KEY) {
      try {
        const res = await callOpenAIChat({
          systemInstruction,
          prompt,
          images,
          temperature,
          jsonMode: true
        });
        const parsed = res.data || JSON.parse(extractJsonText(res.text || ''));
        return {
          data: parsed,
          tokensUsed: Number(res.tokensUsed || 0),
          modelUsed: res.modelUsed || env.OPENAI_MODEL
        };
      } catch (err) {
        lastError = err;
      }
    }
  }

  const err = new Error(
    `Hệ thống AI Vision tạm thời chưa xử lý được ảnh chụp (${lastError?.message || 'quá tải'}). Vui lòng thử lại sau ít phút.`
  );
  err.statusCode = lastError?.statusCode || 503;
  err.code = 'AI_BUSY';
  throw err;
}

/**
 * LUỒNG B (DOCUMENT_MODE): Chuyển đổi 1..100 trang ảnh chụp tài liệu/sách thành Markdown hoàn chỉnh + tóm tắt
 */
async function parseDocumentImagesToMarkdown(imageFiles, { titleHint = '' } = {}) {
  const safeFiles = Array.isArray(imageFiles) ? imageFiles.slice(0, 100) : [];
  if (safeFiles.length === 0) {
    throw new Error('Không có ảnh tài liệu nào để xử lý.');
  }

  const systemInstruction = `Bạn là chuyên gia OCR học liệu & biên tập tài liệu học thuật (Document Vision-to-Markdown).
Nhiệm vụ của bạn là đọc chính xác 100% nội dung các trang ảnh chụp tài liệu/sách/slide và chuyển sang định dạng Markdown chuẩn GFM.

QUY TẮC BẮT BUỘC:
1. Giữ nguyên ngôn ngữ gốc của tài liệu (tiếng Việt giữ đủ dấu chuẩn xác, tiếng Anh giữ nguyên tiếng Anh).
2. Giữ cấu trúc Heading (#, ##, ###), danh sách gạch đầu dòng/đánh số, bảng biểu Markdown chuẩn GFM.
3. Mọi công thức Toán/Lý/Hóa PHẢI viết bằng LaTeX chuẩn đặt trong \`$...$\` (inline) hoặc \`$$...$$\` (display); công thức Hóa học dùng \`$\\ce{...}$\`.
4. Nếu trang có hình vẽ/đồ thị/sơ đồ quan trọng: dựng lại một chuỗi SVG vector sạch, rõ nét (có \`viewBox="0 0 420 260"\`, nền trắng, nét đen/xanh rõ ràng, nhãn tiếng Việt/ký hiệu đúng như ảnh gốc) vào mảng \`figures\` và mô tả ngắn trong Markdown tại đúng vị trí đó.
5. Trả về DUY NHẤT JSON hợp lệ theo schema yêu cầu.`;

  const sections = [];
  const summaryParts = [];
  let totalTokens = 0;
  let detectedTitle = titleHint || '';

  for (let start = 0; start < safeFiles.length; start += BATCH_SIZE) {
    const batch = safeFiles.slice(start, start + BATCH_SIZE);
    const images = batch.map((f) => readImageAsBase64(f.path, f.originalname));
    const pageStart = start + 1;
    const pageEnd = start + batch.length;

    const prompt = `Hãy đọc và chuyển đổi ${batch.length} trang ảnh tài liệu đính kèm (từ Trang ${pageStart} đến Trang ${pageEnd} trong tổng số ${safeFiles.length} trang) thành Markdown chuẩn.
${titleHint ? `Tên tài liệu gợi ý: ${titleHint}` : ''}

TRẢ VỀ JSON ĐÚNG SCHEMA:
{
  "documentTitle": "Tiêu đề ngắn gọn của tài liệu (nếu nhận diện được)",
  "pages": [
    {
      "pageNumber": ${pageStart},
      "title": "Tiêu đề chính của trang",
      "markdown": "Nội dung Markdown đầy đủ của trang (có Heading, bảng biểu GFM, công thức LaTeX $...$)",
      "summary": "Tóm tắt cô đọng các ý cốt lõi, định nghĩa và số liệu của trang bằng gạch đầu dòng",
      "figures": [
        {
          "caption": "Chú thích hình vẽ/đồ thị",
          "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 260'>...</svg>"
        }
      ]
    }
  ]
}`;

    const res = await callVisionJson({
      systemInstruction,
      prompt,
      images,
      temperature: 0.2,
      featureAgent: 'image_document_ocr'
    });
    totalTokens += res.tokensUsed || 0;

    if (!detectedTitle && res.data?.documentTitle) {
      detectedTitle = String(res.data.documentTitle).trim();
    }

    const pages = Array.isArray(res.data?.pages) ? res.data.pages : [];
    batch.forEach((file, idx) => {
      const pageNum = start + idx + 1;
      const p = pages[idx] || {};
      const pageTitle = String(p.title || `Trang ảnh ${pageNum}`).trim().slice(0, 120);
      let mdBody = String(p.markdown || '').trim();
      const figs = Array.isArray(p.figures) ? p.figures : [];
      const figNotes = figs
        .map((fg, fIdx) => {
          const cleanSvg = sanitizeSvgString(fg?.svg);
          const cap = String(fg?.caption || `Hình minh họa ${fIdx + 1}`).trim();
          return cleanSvg ? `\n> [Hình vẽ SVG: ${cap}]\n` : '';
        })
        .filter(Boolean)
        .join('\n');

      if (!mdBody) {
        mdBody = `(Không trích xuất được văn bản rõ ràng ở Trang ${pageNum})`;
      }
      const fullPageMd = `## Trang ${pageNum}: ${pageTitle}\n${mdBody}${figNotes ? `\n${figNotes}` : ''}`.trim();
      const pageSummary = String(p.summary || '').trim() || mdBody.slice(0, 600);

      sections.push({
        ref: `Trang ${pageNum}`,
        title: pageTitle,
        markdown: fullPageMd,
        preview: mdBody.replace(/[#>*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180)
      });
      summaryParts.push(`## Trang ${pageNum}: ${pageTitle}\n${pageSummary}`);
    });
  }

  const extractedMarkdown = sections.map((s) => s.markdown).join('\n\n');
  const summaryMarkdown = summaryParts.join('\n\n').slice(0, 32000);
  const outline = sections.slice(0, 60).map((s) => ({
    ref: s.ref,
    title: s.title,
    preview: s.preview
  }));

  return {
    title: detectedTitle || `Tài liệu ảnh (${safeFiles.length} trang)`,
    fileType: 'IMAGE',
    unitLabel: 'Trang ảnh',
    unitCount: sections.length,
    extractedMarkdown,
    summaryMarkdown,
    outline,
    charCount: extractedMarkdown.length,
    tokensUsed: totalTokens
  };
}

function resolveFigureAsset(fig, batchFiles = []) {
  if (!fig || typeof fig !== 'object') return null;

  // Ưu tiên số 1: Cắt (crop) trực tiếp từ ảnh đề gốc theo box_2d để giữ nguyên 100% nguyên mẫu đề gốc!
  if (Array.isArray(fig.box_2d) && fig.box_2d.length === 4 && batchFiles.length > 0) {
    const pIdx = Math.min(batchFiles.length - 1, Math.max(0, Number(fig.pageIndex) || 0));
    const targetFile = batchFiles[pIdx];
    if (targetFile?.path) {
      try {
        const ext = path.extname(targetFile.originalname || targetFile.path || '').toLowerCase();
        const cropped = cropImageRegionToDataUri(targetFile.path, mimeTypeFromExt(ext), fig.box_2d);
        if (cropped?.dataUri) {
          return {
            croppedImageDataUri: cropped.dataUri,
            width: cropped.width,
            height: cropped.height,
            svg: '',
            caption: '' // Mục 5.4 TieuChuanDeThiTHPT.md: KHÔNG chèn caption thừa dưới hình vẽ
          };
        }
      } catch (err) {
        console.warn('[imageVisionService] Crop box_2d warning:', err?.message);
      }
    }
  }

  // Hỗ trợ Bảng biến thiên SVG chuẩn SGK (Mục 5.3)
  if (fig.variationTable && typeof fig.variationTable === 'object') {
    const svg = sanitizeSvgString(renderDiagramSvg({ type: 'variation_table', params: fig.variationTable }));
    if (svg) return { svg, croppedImageDataUri: '', caption: '', isVariationTable: true };
  }

  // Fallback toán học nếu có graphSpec
  if (fig.graphSpec && typeof fig.graphSpec === 'object') {
    const svg = sanitizeSvgString(renderMathGraphSvg(fig.graphSpec));
    if (svg) return { svg, croppedImageDataUri: '', caption: '' };
  }

  // Fallback cuối: SVG sạch
  const svg = sanitizeSvgString(fig.svg);
  if (svg) return { svg, croppedImageDataUri: '', caption: '' };
  return null;
}

/**
 * Chuẩn hóa 1 block trong DocumentLayoutAST (crop hình gốc theo box_2d + làm sạch chuỗi Mục 5 TieuChuanDeThiTHPT.md)
 */
function normalizeAstBlock(block, idx, batchFiles = []) {
  if (!block || typeof block !== 'object') return null;
  const id = String(block.id || `blk_${idx + 1}`);
  const type = String(block.type || 'paragraph');

  if (type === 'section_heading') {
    return {
      type: 'section_heading',
      id,
      text: sanitizeLatexString(block.text || ''),
      align: block.align === 'center' ? 'center' : 'left',
      bold: block.bold !== false
    };
  }

  if (type === 'table') {
    const headers = Array.isArray(block.headers) ? block.headers.map((h) => sanitizeLatexString(h ?? '')) : [];
    const rows = Array.isArray(block.rows)
      ? block.rows.map((r) => (Array.isArray(r) ? r.map((c) => sanitizeLatexString(c ?? '')) : []))
      : [];
    return {
      type: 'table',
      id,
      headers,
      rows,
      bordered: block.bordered !== false
    };
  }

  if (type === 'figure') {
    const asset = resolveFigureAsset(block, batchFiles);
    if (!asset) return null;
    return {
      type: 'figure',
      id,
      svg: asset.svg || '',
      croppedImageDataUri: asset.croppedImageDataUri || '',
      width: asset.width || null,
      height: asset.height || null,
      isVariationTable: Boolean(asset.isVariationTable),
      caption: '',
      align: ['left', 'center', 'right'].includes(block.align) ? block.align : 'center',
      widthPercent: Math.min(100, Math.max(25, Number(block.widthPercent) || 65))
    };
  }

  if (type === 'question') {
    const qType = ['multiple_choice', 'true_false', 'short_answer', 'essay'].includes(block.questionType)
      ? block.questionType
      : 'multiple_choice';
    const rawOptions = Array.isArray(block.options) ? block.options : [];
    const options = rawOptions.map((opt, oi) => {
      if (typeof opt === 'string') {
        const defaultLabel = qType === 'true_false' ? ['a', 'b', 'c', 'd'][oi] || String(oi + 1) : ['A', 'B', 'C', 'D', 'E', 'F'][oi] || String(oi + 1);
        return { label: defaultLabel, contentMarkdown: sanitizeLatexString(opt) };
      }
      return {
        label: String(opt?.label || ['A', 'B', 'C', 'D'][oi] || String(oi + 1)).trim(),
        contentMarkdown: sanitizeLatexString(opt?.contentMarkdown || opt?.text || '')
      };
    });

    const inlineFigures = (Array.isArray(block.inlineFigures) ? block.inlineFigures : [])
      .map((f) => resolveFigureAsset(f, batchFiles))
      .filter(Boolean);

    const optLayout = ['horizontal_4', 'grid_2x2', 'vertical_4'].includes(block.optionsLayout)
      ? block.optionsLayout
      : inlineFigures.some((f) => !f.isVariationTable)
        ? 'vertical_4'
        : 'grid_2x2';

    const answerSource = ['inline', 'uploaded_key', 'ai_inferred', 'user_verified'].includes(block.answerSource)
      ? block.answerSource
      : block.aiInferred
        ? 'ai_inferred'
        : block.correctAnswer
          ? 'inline'
          : 'ai_inferred';

    return {
      type: 'question',
      id,
      questionNumber: String(block.questionNumber || `Câu ${idx + 1}.`).trim(),
      questionType: qType,
      stemMarkdown: sanitizeLatexString(block.stemMarkdown || ''),
      stemAfterVisual: block.stemAfterVisual ? sanitizeLatexString(block.stemAfterVisual) : '',
      inlineFigures,
      options,
      optionsLayout: optLayout,
      correctAnswer: block.correctAnswer ?? '',
      explanationMarkdown: sanitizeLatexString(block.explanationMarkdown || ''),
      points: block.points !== undefined && block.points !== null ? Number(block.points) : null,
      answerSource,
      aiInferred: answerSource === 'ai_inferred'
    };
  }

  return {
    type: 'paragraph',
    id,
    contentMarkdown: sanitizeLatexString(block.contentMarkdown || block.text || ''),
    align: ['left', 'center', 'right', 'justify'].includes(block.align) ? block.align : 'left'
  };
}

/**
 * LUỒNG A (EXAM_MODE): Số hóa 1..100 trang ảnh Đề thi sang DocumentLayoutAST giữ nguyên bố cục + SVG vector
 */
async function parseExamImagesToAst(imageFiles, { customTitle = '' } = {}) {
  const safeFiles = Array.isArray(imageFiles) ? imageFiles.slice(0, 100) : [];
  if (safeFiles.length === 0) {
    throw new Error('Không có ảnh đề thi nào để xử lý.');
  }

  const systemInstruction = `Bạn là chuyên gia số hóa đề thi giữ nguyên bố cục (Layout-Aware Exam Digitizer) và họa sĩ vẽ hình học/đồ thị SVG chính xác.
Nhiệm vụ của bạn là đọc các trang ảnh chụp đề thi theo đúng thứ tự và xuất ra cấu trúc JSON \`DocumentLayoutAST\` trung thực 100% với bản gốc.

QUY TẮC BẮT BUỘC:
1. BỐ CỤC GỐC:
   - Nhận diện chính xác đề thi gốc chia 1 cột hay 2 cột (\`meta.columns: 1 | 2\`).
   - Nhận diện phần Header (ở trang đầu tiên): 2 cột kiểu Việt Nam (\`two_column_vn_exam\`: Sở/Trường bên trái, Tên kỳ thi/Môn/Thời gian bên phải), \`examCode\` (VD: "Mã đề 101"), và \`studentInfoBox\` (dòng Họ tên/SBD/Lớp).
   - Nhận diện kiểu trình bày 4 đáp án của từng câu hỏi trắc nghiệm:
     + \`horizontal_4\`: 4 đáp án nằm trên 1 hàng ngang.
     + \`grid_2x2\`: 2 hàng x 2 cột.
     + \`vertical_4\`: mỗi đáp án 1 dòng dọc.
2. CÔNG THỨC TOÁN / LÝ / HÓA & VECTƠ (Mục 5 TieuChuanDeThiTHPT.md):
   - Viết bằng LaTeX chuẩn đặt trong \`$...$\` (inline) hoặc \`$$...$$\` (display); phân số trong dòng dùng \`\\dfrac{tu}{mau}\`; công thức Hóa học dùng \`$\\ce{...}$\`.
   - Vectơ 2 điểm (2+ ký tự) BẮT BUỘC dùng \`\\overrightarrow{AB}\` (cấm \`\\underrightarrow\` hay \`\\vec{AB}\`); vectơ 1 chữ dùng \`\\vec{a}\`.
   - Escape kép dấu gạch chéo ngược trong JSON (\`\\\\dfrac{1}{2}\`, \`\\\\overrightarrow{AB}\`, \`\\\\ce{H2O}\`).
   - KHÔNG giữ tiền tố "A.", "B.", "C.", "D." bên trong \`contentMarkdown\` của mỗi option. KHÔNG ghi nhãn điểm số như \`(0.25 điểm)\` vào nội dung câu hỏi.
3. HÌNH VẼ / ĐỒ THỊ / SƠ ĐỒ (SAO CHÉP NGUYÊN MẪU 100% TỪ ẢNH GỐC — KHÔNG TỰ VẼ LẠI SVG):
   - Với MỌI đồ thị hàm số, hình học, mạch điện, hình vẽ minh họa có trong ảnh đề gốc:
     **TUYỆT ĐỐI KHÔNG tự vẽ lại \`<svg>\` bằng tay!** Thay vào đó, trả về chính xác tọa độ khung hình bao trọn đồ thị (bao gồm cả mũi tên trục $x, y$, nhãn $O$ và mọi con số trên trục) vào \`inlineFigures\` (hoặc block \`figure\`) theo chuẩn:
     \`{ "pageIndex": 0, "box_2d": [ymin, xmin, ymax, xmax] }\` (trong đó \`pageIndex\` là chỉ số 0-based của trang ảnh trong lượt gửi này; \`ymin, xmin, ymax, xmax\` là số nguyên thang \`0–1000\`).
   - Backend sẽ cắt (crop) trực tiếp vùng ảnh đó từ ảnh gốc để giữ nguyên 100% nguyên mẫu!
   - KHÔNG sinh dòng \`caption\` kiểu "Đồ thị hàm số câu 4" (để chuỗi rỗng \`""\`).
   - Riêng Bảng biến thiên (BBT) chứa $x, f'(x), f(x)$: có thể trả về \`variationTable: { "xValues": [...], "marksAtX": [...], "signs": [...], "values": [...] }\` HOẶC \`box_2d\` để crop trực tiếp từ ảnh gốc (TUYỆT ĐỐI KHÔNG dùng \`type: "table"\` thô cho BBT).
4. ĐÁP ÁN:
   - Nếu trong ảnh đề thi CÓ sẵn đáp án (khoanh tròn, gạch chân, bôi đậm, hoặc có bảng đáp án cuối trang): trích xuất vào \`correctAnswer\` và đặt \`answerSource: "inline"\`.
   - Nếu ảnh là ĐỀ TRẮNG (chưa có đáp án): TỰ GIẢI chính xác từng câu để điền \`correctAnswer\` (VD: "A", hoặc mảng ["Đúng","Sai","Đúng","Sai"] cho Đúng/Sai, hoặc đáp số ngắn) kèm \`explanationMarkdown\` ngắn gọn, và BẮT BUỘC đặt \`answerSource: "ai_inferred"\`!
5. Chỉ trả về DUY NHẤT một đối tượng JSON hợp lệ khớp schema.`;

  let mergedMeta = {
    pageSize: 'A4',
    orientation: 'portrait',
    columns: 1,
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    marginsMm: { top: 15, right: 15, bottom: 15, left: 15 }
  };
  let mergedHeader = null;
  let mergedFooterNote = '';
  const allBlocks = [];
  let totalTokens = 0;

  for (let start = 0; start < safeFiles.length; start += BATCH_SIZE) {
    const batch = safeFiles.slice(start, start + BATCH_SIZE);
    const images = batch.map((f) => readImageAsBase64(f.path, f.originalname));
    const pageStart = start + 1;
    const pageEnd = start + batch.length;
    const isFirstBatch = start === 0;

    const prompt = `Hãy số hóa ${batch.length} trang ảnh đề thi đính kèm (Trang ${pageStart}–${pageEnd} / tổng ${safeFiles.length} trang) thành JSON \`DocumentLayoutAST\`.
${isFirstBatch ? 'Đây là nhóm trang ĐẦU TIÊN: hãy trích xuất đầy đủ \`meta\` và \`header\` của đề thi.' : 'Đây là nhóm trang TIẾP THEO: giữ \`header: null\`, chỉ trích xuất tiếp các \`blocks\` (câu hỏi, tiêu đề phần, bảng biểu, hình vẽ SVG) theo đúng thứ tự nối tiếp.'}

TRẢ VỀ JSON ĐÚNG SCHEMA:
{
  "meta": {
    "pageSize": "A4",
    "orientation": "portrait",
    "columns": 1,
    "fontFamily": "Times New Roman",
    "fontSizePt": 12,
    "marginsMm": { "top": 15, "right": 15, "bottom": 15, "left": 15 }
  },
  "header": ${
    isFirstBatch
      ? `{
    "layout": "two_column_vn_exam",
    "leftLines": ["SỞ GD&ĐT ...", "TRƯỜNG ..."],
    "rightLines": ["ĐỀ KIỂM TRA ...", "Môn: ... — Thời gian: ... phút"],
    "examCode": "101",
    "studentInfoBox": true
  }`
      : 'null'
  },
  "blocks": [
    {
      "type": "section_heading",
      "id": "sec_1",
      "text": "PHẦN I. TRẮC NGHIỆM KHÁCH QUAN",
      "align": "left",
      "bold": true
    },
    {
      "type": "question",
      "id": "q_1",
      "questionNumber": "Câu 1.",
      "questionType": "multiple_choice",
      "stemMarkdown": "Nội dung câu hỏi (dùng LaTeX $...$ nếu có)",
      "stemAfterVisual": "Dòng câu hỏi chính sau bảng biến thiên (chỉ dùng nếu có BBT ở giữa, không thì để rỗng)",
      "inlineFigures": [
        { "pageIndex": 0, "box_2d": [120, 620, 380, 960] }
      ],
      "options": [
        { "label": "A", "contentMarkdown": "Phương án A" },
        { "label": "B", "contentMarkdown": "Phương án B" },
        { "label": "C", "contentMarkdown": "Phương án C" },
        { "label": "D", "contentMarkdown": "Phương án D" }
      ],
      "optionsLayout": "horizontal_4",
      "correctAnswer": "A",
      "explanationMarkdown": "Giải thích ngắn gọn",
      "points": 0.25,
      "answerSource": "inline | ai_inferred"
    },
    {
      "type": "table",
      "id": "tbl_1",
      "headers": ["Cột 1", "Cột 2"],
      "rows": [["Giá trị 1", "Giá trị 2"]],
      "bordered": true
    },
    {
      "type": "figure",
      "id": "fig_1",
      "pageIndex": 0,
      "box_2d": [420, 200, 650, 800],
      "align": "center",
      "widthPercent": 65
    }
  ],
  "footerNote": "--- HẾT ---"
}`;

    const res = await callVisionJson({
      systemInstruction,
      prompt,
      images,
      temperature: 0.2,
      featureAgent: 'image_exam_digitize'
    });
    totalTokens += res.tokensUsed || 0;

    if (isFirstBatch && res.data?.meta) {
      mergedMeta = {
        ...mergedMeta,
        ...res.data.meta,
        columns: Number(res.data.meta.columns) === 2 ? 2 : 1,
        fontSizePt: Math.min(16, Math.max(10, Number(res.data.meta.fontSizePt) || 12))
      };
    }
    if (isFirstBatch && res.data?.header) {
      mergedHeader = {
        layout: res.data.header.layout === 'single_center' ? 'single_center' : 'two_column_vn_exam',
        leftLines: Array.isArray(res.data.header.leftLines) ? res.data.header.leftLines.map(String) : [],
        rightLines: Array.isArray(res.data.header.rightLines) ? res.data.header.rightLines.map(String) : [],
        examCode: String(res.data.header.examCode || '').trim(),
        studentInfoBox: Boolean(res.data.header.studentInfoBox)
      };
    }
    if (res.data?.footerNote) {
      mergedFooterNote = String(res.data.footerNote).trim();
    }

    const batchBlocks = Array.isArray(res.data?.blocks) ? res.data.blocks : [];
    batchBlocks.forEach((b) => {
      const normalized = normalizeAstBlock(b, allBlocks.length, batch);
      if (normalized) {
        normalized.id = `blk_${allBlocks.length + 1}`;
        allBlocks.push(normalized);
      }
    });
  }

  const derivedTitle =
    customTitle ||
    (mergedHeader?.rightLines?.[0] ? mergedHeader.rightLines[0].trim() : '') ||
    `Đề thi số hóa từ ảnh (${safeFiles.length} trang)`;

  const ast = {
    title: derivedTitle,
    pageCount: safeFiles.length,
    meta: mergedMeta,
    header: mergedHeader || {
      layout: 'two_column_vn_exam',
      leftLines: ['TRƯỜNG ..........................'],
      rightLines: [derivedTitle.toUpperCase(), 'Thời gian làm bài: 45 phút'],
      examCode: '',
      studentInfoBox: true
    },
    blocks: allBlocks,
    footerNote: mergedFooterNote || '--- HẾT ---'
  };

  return { ast, tokensUsed: totalTokens };
}

/**
 * Đối chiếu & cập nhật đáp án từ file người dùng tải lên (Word/PDF/Excel/TXT/Ảnh chụp đáp án) hoặc text dán
 * vào DocumentLayoutAST. Ưu tiên 100% đáp án người dùng tải lên (`answerSource: "uploaded_key"`).
 */
async function reconcileAnswersWithExamAst({
  ast,
  answerMarkdown = '',
  answerImageFiles = [],
  answerKeyText = ''
}) {
  const questionBlocks = (ast?.blocks || []).filter((b) => b.type === 'question');
  if (questionBlocks.length === 0) {
    return { ast, matchedCount: 0, missingQuestionIds: [], tokensUsed: 0 };
  }

  const images = (Array.isArray(answerImageFiles) ? answerImageFiles : [])
    .filter((f) => isImageExtension(path.extname(f.originalname || f.path || '')))
    .slice(0, 20)
    .map((f) => readImageAsBase64(f.path, f.originalname));

  const compactQuestions = questionBlocks.map((q) => ({
    id: q.id,
    questionNumber: q.questionNumber,
    questionType: q.questionType,
    stemPreview: String(q.stemMarkdown || '').slice(0, 140),
    optionLabels: (q.options || []).map((o) => o.label)
  }));

  const systemInstruction = `Bạn là trợ lý đối chiếu đáp án & hướng dẫn chấm đề thi chính xác tuyệt đối.
Nhiệm vụ của bạn là đọc nguồn ĐÁP ÁN DO NGƯỜI DÙNG TẢI LÊN (văn bản từ Word/PDF/Excel/TXT hoặc ảnh chụp bảng đáp án/hướng dẫn chấm), sau đó ánh xạ chính xác vào từng câu hỏi tương ứng theo \`id\` trong danh sách câu hỏi.

QUY TẮC BẮT BUỘC:
1. TUYỆT ĐỐI CHỈ điền những câu thực sự tìm thấy đáp án rõ ràng trong nguồn đáp án người dùng cung cấp!
2. Với câu hỏi không có trong nguồn đáp án người dùng: KHÔNG thêm vào mảng \`matches\`, hãy đưa \`id\` của câu đó vào \`missingIds\`.
3. Với \`multiple_choice\`: \`correctAnswer\` là chữ cái nhãn đáp án ("A", "B", "C", "D"...).
4. Với \`true_false\`: \`correctAnswer\` là mảng 4 phần tử kiểu ["Đúng", "Sai", "Đúng", "Sai"] hoặc chuỗi rõ ràng khớp các ý a, b, c, d.
5. Với \`short_answer\` / \`essay\`: \`correctAnswer\` là đáp số hoặc hướng dẫn chấm tóm tắt; nếu nguồn có lời giải chi tiết hãy đưa vào \`explanationMarkdown\`.
6. Trả về DUY NHẤT JSON hợp lệ.`;

  const prompt = `DANH SÁCH CÂU HỎI HIỆN CÓ TRONG ĐỀ THI:
${JSON.stringify(compactQuestions, null, 2)}

${answerMarkdown ? `=== NỘI DUNG FILE ĐÁP ÁN NGƯỜI DÙNG TẢI LÊN ===\n${String(answerMarkdown).slice(0, 24000)}\n` : ''}
${answerKeyText ? `=== BẢNG ĐÁP ÁN NGƯỜI DÙNG DÁN KÈM ===\n${String(answerKeyText).slice(0, 8000)}\n` : ''}
${images.length > 0 ? `=== ĐÍNH KÈM ${images.length} ẢNH CHỤP BẢNG ĐÁP ÁN / HƯỚNG DẪN CHẤM ===\n` : ''}

TRẢ VỀ JSON ĐÚNG SCHEMA:
{
  "matches": [
    {
      "id": "blk_2",
      "correctAnswer": "B",
      "explanationMarkdown": "Lời giải / hướng dẫn chấm từ file đáp án (nếu có, không thì để rỗng)"
    }
  ],
  "missingIds": ["blk_5"]
}`;

  const res = await callVisionJson({
    systemInstruction,
    prompt,
    images,
    temperature: 0.1,
    featureAgent: 'image_exam_reconcile_answers'
  });

  const matchMap = new Map();
  const rawMatches = Array.isArray(res.data?.matches) ? res.data.matches : [];
  rawMatches.forEach((m) => {
    if (m?.id && m.correctAnswer !== undefined && m.correctAnswer !== null && String(m.correctAnswer).trim() !== '') {
      matchMap.set(String(m.id), m);
    }
  });

  const nextAst = JSON.parse(JSON.stringify(ast));
  let matchedCount = 0;
  const missingQuestionIds = [];

  nextAst.blocks = (nextAst.blocks || []).map((blk) => {
    if (blk.type !== 'question') return blk;
    const hit = matchMap.get(String(blk.id));
    if (hit) {
      matchedCount += 1;
      return {
        ...blk,
        correctAnswer: hit.correctAnswer,
        explanationMarkdown: String(hit.explanationMarkdown || '').trim() || blk.explanationMarkdown || '',
        answerSource: 'uploaded_key',
        aiInferred: false
      };
    }
    missingQuestionIds.push(blk.id);
    return blk;
  });

  return {
    ast: nextAst,
    matchedCount,
    missingQuestionIds,
    tokensUsed: res.tokensUsed || 0
  };
}

module.exports = {
  sanitizeSvgString,
  parseDocumentImagesToMarkdown,
  parseExamImagesToAst,
  reconcileAnswersWithExamAst
};
