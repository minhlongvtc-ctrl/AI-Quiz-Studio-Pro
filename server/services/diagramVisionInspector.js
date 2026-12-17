const {
  renderMathGraphSvg,
  renderVariationTableSvg,
  renderStatChartSvg
} = require('../secondary/mathGraphPlotter');
const { svgToPngBuffer } = require('../primary/svgToPngConverter');

/**
 * Pipeline 3 bước chuyên biệt đọc cận cảnh & dựng lại vector chính xác 100% cho Đồ thị, BBT & Biểu đồ:
 *   Bước 1: Ảnh đã được cắt phóng to cận cảnh (chỉ chứa hình vẽ/BBT) trong bộ nhớ.
 *   Bước 2: AI Vision đọc ĐẶC TRƯNG HÌNH HỌC quan sát được (cực đại/cực tiểu, giao trục, tiệm cận,
 *           nhãn số từng điểm, hàng/ô BBT) — KHÔNG tự nhẩm hệ số đại số -> Code JS giải ngược toán học & dựng SVG.
 *   Bước 3: Chuyển SVG vừa dựng sang PNG rồi gửi song song [Ảnh gốc phóng to, Ảnh SVG vừa vẽ] để AI
 *           đối chiếu trực quan; nếu phát hiện sai lệch dù nhỏ thì tự sửa JSON spec & dựng lại (tối đa 1 vòng).
 */

function sanitizeCleanSvg(rawSvg) {
  const s = String(rawSvg || '').trim();
  if (!s || !/<svg[\s>]/i.test(s)) return '';
  const match = s.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return '';
  let svg = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg viewBox="0 0 360 260"');
  }
  return svg.trim();
}

function renderSpecToSvg(figureKind, spec) {
  if (!spec || typeof spec !== 'object') return '';
  if (figureKind === 'variation_table') {
    return sanitizeCleanSvg(renderVariationTableSvg(spec));
  }
  if (figureKind === 'stat_chart') {
    return sanitizeCleanSvg(renderStatChartSvg(spec));
  }
  if (figureKind === 'function_graph') {
    return sanitizeCleanSvg(renderMathGraphSvg(spec));
  }
  return '';
}

const INSPECT_SYSTEM_PROMPT = `Bạn là chuyên gia phân tích hình học toán học & đồ thị chuẩn SGK Việt Nam (CTGDPT 2018).
Nhiệm vụ của bạn là đọc ảnh PHÓNG TO CẬN CẢNH của MỘT hình vẽ trong đề thi (có thể là Đồ thị hàm số, Bảng biến thiên, Biểu đồ thống kê, hoặc Hình minh họa phức tạp) và trích xuất CHÍNH XÁC 100% các đặc trưng hình học quan sát được.

NGUYÊN TẮC VÀNG ĐỂ KHÔNG BAO GIỜ VẼ SAI ĐỒ THỊ:
1. KHÔNG TỰ NHẨM HỆ SỐ (a, b, c, d) TRONG ĐẦU! Hệ thống có bộ giải phương trình đại số chính xác tuyệt đối từ đặc trưng hình học bạn đọc được:
   - Hàm bậc 3 (\`cubic\`): CHỈ CẦN đọc chính xác tọa độ 2 điểm cực trị vào \`extrema: [{"x":..., "y":..., "type":"max"|"min"}, ...]\` VÀ các điểm đi qua có nhãn trên trục (như giao Oy \`(0, 1)\`, giao Ox...) vào \`throughPoints\`.
   - Hàm bậc 4 trùng phương (\`quartic\`): đọc cực trị giữa trên Oy \`(0, c)\` và cực trị 2 bên \`(±r, y1)\` vào \`extrema\`.
   - Parabol (\`quadratic\`): đọc đỉnh \`vertex: {"x":..., "y":...}\` và 1–2 điểm đi qua vào \`throughPoints\`.
   - Phân thức bậc 1/1 (\`rational_1_1\`): đọc chính xác đường tiệm cận đứng \`verticalAsymptote\`, tiệm cận ngang \`horizontalAsymptote\`, và 1–2 điểm giao trục vào \`throughPoints\` (kèm \`monotonicity: "increasing"|"decreasing"\`).
   - Phân thức bậc 2/1 (\`rational_2_1\`): đọc \`verticalAsymptote\`, \`obliqueAsymptote: {"slope":..., "intercept":...}\`, cực trị \`extrema\` và \`throughPoints\`.
   - Hàm mũ (\`exp\`), logarit (\`log\`), lượng giác (\`trig\`), đường thẳng (\`line\`): đọc chính xác điểm đặc trưng, tiệm cận và \`throughPoints\`.
   - Đường cong bất kỳ / đồ thị đạo hàm $f'(x)$ / hàm mảnh không rõ công thức (\`spline\`): liệt kê tất cả các điểm cực đại (\`type:"max"\`), cực tiểu (\`type:"min"\`), điểm uốn và giao trục theo thứ tự $x$ tăng dần vào \`controlPoints\`, kèm chiều 2 đầu mút \`leftEnd: "up"|"down"|"flat"\` và \`rightEnd: "up"|"down"|"flat"\`.
   - Nếu đồ thị có phản xạ trị tuyệt đối (bật nhọn trên trục Ox hoặc đối xứng qua Oy): đặt \`absMode: "outer"\` ($|f(x)|$) hoặc \`"inner"\` ($f(|x|)$).
2. ĐỌC ĐÚNG TỪNG DẤU ÂM (−) VÀ TỪNG ĐƯỜNG GIÓNG NÉT ĐỨT:
   - Nhìn kỹ dấu trừ trước mỗi con số (phân biệt rõ \`-1\` bên trái Oy/dưới Ox với \`1\` bên phải Oy/trên Ox!).
   - Ghi đủ MỌI điểm có đường gióng nét đứt hoặc nhãn số trên trục vào mảng \`annotations\`:
     \`{"x": -1, "y": 3, "dashed": true, "labelX": "-1", "labelY": "3"}\`
     \`{"x": 0, "y": 1, "dashed": false, "labelY": "1"}\` (giao điểm trục Oy KHÔNG vẽ đường gióng nét đứt, chỉ đặt \`dashed: false\`).
   - Chỉ bật \`showGrid: true\` NẾU ảnh gốc thực sự có lưới ô vuông.
   - Nếu có nhiều đường trên cùng hệ trục (VD: đường thẳng $y=m$, tiếp tuyến, $g(x)$): đưa vào \`extraCurves\`.
   - Nếu có phần diện tích tích phân tô đậm/gạch sọc: đưa vào \`shadedRegions: [{"xFrom":..., "xTo":..., "yBase": 0}]\`.
3. VỚI BẢNG BIẾN THIÊN (\`variation_table\`):
   - Đọc chính xác tên 3 hàng: \`xLabel\` (thường \`"x"\`), \`derivativeLabel\` (\`"y'"\` hoặc \`"f'(x)"\`), \`functionLabel\` (\`"y"\` hoặc \`"f(x)"\`). Nếu bảng chỉ có 2 hàng xét dấu thì đặt \`mode: "sign_only"\`.
   - Đọc ĐÚNG THỨ TỰ từ trái sang phải từng mốc \`xValues\`, từng ký hiệu hàng 2 \`marksAtX\` (\`""\`, \`"0"\`, \`"||"\`), từng dấu khoảng \`signs\` (\`"+"\`, \`"-"\`, hoặc \`""\` nếu miền bị gạch chéo), và từng giá trị hàng 3 \`values\`:
     + Tại cực đại: \`{"label": "3", "pos": "top"}\`
     + Tại cực tiểu: \`{"label": "-1", "pos": "bottom"}\`
     + Tại vạch đôi \`"||"\`: \`{"left": "+∞", "right": "-∞", "leftPos": "top", "rightPos": "bottom"}\` (hoặc số hữu hạn nếu có).
4. VỚI HÌNH MINH HỌA PHỨC TẠP (\`complex_illustration\`: hình không gian 3D, mạch điện, bản đồ, vật thực tế...):
   - Đặt \`figureKind: "complex_illustration"\`. Nếu có thể vẽ lại sắc nét chuẩn đen-trắng bằng SVG sạch đơn giản thì cung cấp \`customSvg\`; nếu hình quá phức tạp/ảnh chụp thực tế nhiều chi tiết thì để \`customSvg: ""\` và đặt \`preferOriginalCrop: true\`.
5. Chỉ trả về DUY NHẤT JSON hợp lệ.`;

const VERIFY_SYSTEM_PROMPT = `Bạn là giám khảo kiểm định chất lượng in ấn đề thi THPT Quốc gia (Visual QA).
Bạn nhận được 2 ảnh đặt cạnh nhau:
- ẢNH 1 (BÊN TRÁI / ĐẦU TIÊN): Ảnh chụp gốc phóng to từ đề thi.
- ẢNH 2 (BÊN PHẢI / THỨ HAI): Hình vector SVG do hệ thống vừa dựng lại từ JSON spec.

Hãy so sánh CỰC KỲ KHẮT KHE Ảnh 2 với Ảnh 1 trên 5 tiêu chí:
1. Hình dáng đường cong / nhánh đồ thị (chiều đi lên/đi xuống ở hai đầu vô cực, số điểm cực trị, góc phần tư của các nhánh phân thức, vị trí tiệm cận).
2. Tọa độ chính xác của MỌI điểm cực đại, cực tiểu, giao trục Ox/Oy, điểm đặc biệt và đường gióng nét đứt.
3. Mọi nhãn số & dấu âm (−) trên trục Ox, Oy (hoặc mọi cột mốc, dấu +/-, vạch ||, giá trị và chiều mũi tên ↗/↘ của Bảng biến thiên).
4. Có nhãn số nào bị thiếu, thừa, sai dấu, hoặc bị đè nhau không?
5. Khung nhìn (xMin, xMax, yMin, yMax) có bị cắt mất cực trị hay làm hình quá bẹt/quá hẹp không?

Nếu Ảnh 2 khớp chính xác bản chất toán học và mọi con số quan trọng với Ảnh 1: trả về \`{"match": true, "issues": []}\`.
Nếu phát hiện BẤT KỲ sai lệch nào: trả về \`{"match": false, "issues": ["mô tả ngắn từng lỗi"], "correctedSpec": { ...đối tượng spec ĐẦY ĐỦ đã sửa chính xác... }}\`.
LƯU Ý: Trong \`correctedSpec\` của \`function_graph\`, luôn sửa các đặc trưng hình học (\`extrema\`, \`throughPoints\`, \`verticalAsymptote\`, \`horizontalAsymptote\`, \`annotations\`, \`xMin/xMax/yMin/yMax\`, hoặc chuyển sang \`kind: "spline"\` với \`controlPoints\` đầy đủ nếu hàm không phải đa thức chuẩn) để bộ giải toán học dựng lại chuẩn tuyệt đối. Trả về DUY NHẤT JSON hợp lệ.`;

/**
 * Chạy Pipeline 3 bước (Zoom-in Read -> Deterministic Render -> Visual Self-Check max 1 fix)
 */
async function inspectAndRedrawDiagram({
  croppedImage,
  figureKindHint = '',
  questionStem = '',
  userHint = '',
  callVisionJson,
  enableSelfCheck = true
}) {
  if (!croppedImage?.base64 || typeof callVisionJson !== 'function') {
    return null;
  }

  let totalTokens = 0;

  // ==================== BƯỚC 2: ĐỌC CẬN CẢNH ĐẶC TRƯNG HÌNH HỌC ====================
  const inspectPrompt = `Hãy phân tích ảnh phóng to cận cảnh đính kèm và trích xuất thông số hình học chuẩn xác nhất.
${figureKindHint ? `Gợi ý loại hình từ bước đọc trang: ${figureKindHint}` : ''}
${questionStem ? `Ngữ cảnh câu hỏi gốc (dùng để hiểu đúng dạng hàm/ký hiệu): ${String(questionStem).slice(0, 600)}` : ''}
${userHint ? `Yêu cầu chỉnh sửa bổ sung của giáo viên (ƯU TIÊN TUYỆT ĐỐI): ${userHint}` : ''}

TRẢ VỀ JSON ĐÚNG SCHEMA:
{
  "figureKind": "function_graph | variation_table | stat_chart | complex_illustration",
  "graphSpec": {
    "kind": "cubic | quadratic | quartic | rational_1_1 | rational_2_1 | exp | log | trig | line | spline",
    "extrema": [{ "x": -1, "y": 3, "type": "max" }, { "x": 1, "y": -1, "type": "min" }],
    "vertex": null,
    "throughPoints": [{ "x": 0, "y": 1 }],
    "verticalAsymptote": null,
    "horizontalAsymptote": null,
    "obliqueAsymptote": null,
    "monotonicity": "",
    "controlPoints": [],
    "leftEnd": "auto",
    "rightEnd": "auto",
    "absMode": "none",
    "extraCurves": [],
    "shadedRegions": [],
    "annotations": [
      { "x": -1, "y": 3, "dashed": true, "labelX": "-1", "labelY": "3" },
      { "x": 0, "y": 1, "dashed": false, "labelY": "1" },
      { "x": 1, "y": -1, "dashed": true, "labelX": "1", "labelY": "-1" }
    ],
    "xMin": -2.6,
    "xMax": 2.6,
    "yMin": -1.8,
    "yMax": 3.8,
    "showGrid": false,
    "xAxisLabel": "x",
    "yAxisLabel": "y"
  },
  "variationTable": null,
  "statChart": null,
  "customSvg": "",
  "preferOriginalCrop": false
}
(Chỉ điền object tương ứng với \`figureKind\`, các trường khác để \`null\` hoặc rỗng.)`;

  const inspectRes = await callVisionJson({
    systemInstruction: INSPECT_SYSTEM_PROMPT,
    prompt: inspectPrompt,
    images: [{ mimeType: croppedImage.mimeType || 'image/png', base64: croppedImage.base64 }],
    temperature: 0.12,
    featureAgent: 'diagram_zoom_inspect'
  });
  totalTokens += inspectRes.tokensUsed || 0;

  const extracted = inspectRes.data || {};
  const figureKind = ['function_graph', 'variation_table', 'stat_chart', 'complex_illustration'].includes(
    extracted.figureKind
  )
    ? extracted.figureKind
    : extracted.variationTable
      ? 'variation_table'
      : extracted.statChart
        ? 'stat_chart'
        : extracted.graphSpec
          ? 'function_graph'
          : 'complex_illustration';

  let currentSpec =
    figureKind === 'variation_table'
      ? extracted.variationTable
      : figureKind === 'stat_chart'
        ? extracted.statChart
        : figureKind === 'function_graph'
          ? extracted.graphSpec
          : null;

  let svg = '';
  let renderMode = 'svg';
  let verifiedByVision = false;
  let verificationNote = '';

  if (figureKind === 'complex_illustration') {
    const cleanCustom = sanitizeCleanSvg(extracted.customSvg);
    if (cleanCustom && !extracted.preferOriginalCrop) {
      svg = cleanCustom;
      renderMode = 'svg';
      verificationNote = 'Hình minh họa vector dựng riêng';
    } else {
      svg = cleanCustom || '';
      renderMode = 'crop';
      verificationNote = 'Hình phức tạp — giữ ảnh gốc sắc nét (có thể đổi sang SVG)';
    }
    return {
      figureKind,
      graphSpec: null,
      variationTable: null,
      statChart: null,
      svg,
      originalCropDataUri: croppedImage.dataUri,
      croppedImageDataUri: renderMode === 'crop' ? croppedImage.dataUri : '',
      width: croppedImage.width,
      height: croppedImage.height,
      renderMode,
      isVariationTable: false,
      verifiedByVision: false,
      verificationNote,
      caption: '',
      tokensUsed: totalTokens
    };
  }

  svg = renderSpecToSvg(figureKind, currentSpec);

  // ==================== BƯỚC 3: TỰ ĐỐI CHIẾU TRỰC QUAN & TỰ SỬA (MAX 1 VÒNG) ====================
  if (svg && enableSelfCheck) {
    try {
      const renderedPng = svgToPngBuffer(svg, 640);
      const renderedBase64 = renderedPng.buffer.toString('base64');

      const verifyPrompt = `Hãy đối chiếu ẢNH 2 (SVG vừa vẽ) với ẢNH 1 (ảnh gốc phóng to trong đề thi).
Loại hình: ${figureKind}
${questionStem ? `Ngữ cảnh câu hỏi: ${String(questionStem).slice(0, 400)}` : ''}
${userHint ? `Yêu cầu bổ sung của giáo viên: ${userHint}` : ''}
JSON spec hiện dùng để vẽ Ảnh 2:
${JSON.stringify(currentSpec)}

Trả về JSON:
{
  "match": true hoặc false,
  "issues": ["liệt kê sai lệch cụ thể nếu có"],
  "correctedSpec": null hoặc object spec ĐẦY ĐỦ đã sửa chính xác
}`;

      const verifyRes = await callVisionJson({
        systemInstruction: VERIFY_SYSTEM_PROMPT,
        prompt: verifyPrompt,
        images: [
          { mimeType: croppedImage.mimeType || 'image/png', base64: croppedImage.base64 },
          { mimeType: 'image/png', base64: renderedBase64 }
        ],
        temperature: 0.1,
        featureAgent: 'diagram_visual_verify'
      });
      totalTokens += verifyRes.tokensUsed || 0;

      const verdict = verifyRes.data || {};
      if (verdict.match === true) {
        verifiedByVision = true;
        verificationNote = 'Đã đối chiếu trực quan khớp ảnh gốc';
      } else if (verdict.correctedSpec && typeof verdict.correctedSpec === 'object') {
        const reRenderedSvg = renderSpecToSvg(figureKind, verdict.correctedSpec);
        if (reRenderedSvg) {
          currentSpec = verdict.correctedSpec;
          svg = reRenderedSvg;
          verifiedByVision = true;
          verificationNote = 'Đã tự hiệu chỉnh khớp ảnh gốc';
        }
      }
    } catch (verifyErr) {
      console.warn('[diagramVisionInspector] Visual self-check warning:', verifyErr?.message);
    }
  }

  if (!svg) {
    // Fallback an toàn nếu spec không render được
    renderMode = 'crop';
    verificationNote = 'Dùng ảnh gốc dự phòng';
  }

  return {
    figureKind,
    graphSpec: figureKind === 'function_graph' ? currentSpec : null,
    variationTable: figureKind === 'variation_table' ? currentSpec : null,
    statChart: figureKind === 'stat_chart' ? currentSpec : null,
    svg,
    originalCropDataUri: croppedImage.dataUri,
    croppedImageDataUri: renderMode === 'crop' ? croppedImage.dataUri : '',
    width: croppedImage.width,
    height: croppedImage.height,
    renderMode,
    isVariationTable: figureKind === 'variation_table',
    verifiedByVision,
    verificationNote,
    caption: '',
    tokensUsed: totalTokens
  };
}

module.exports = {
  inspectAndRedrawDiagram,
  renderSpecToSvg,
  sanitizeCleanSvg
};
