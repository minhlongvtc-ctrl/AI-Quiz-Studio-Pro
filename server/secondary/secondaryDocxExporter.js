const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  PageBreak,
  PageNumber,
  Footer,
  ImageRun,
  ShadingType
} = require('docx');
const JSZip = require('jszip');
const { buildRichDocxRuns } = require('./formulaToOmml');
const { renderDiagramPngBuffer } = require('./diagramRenderer');

/**
 * Print-Grade A4 DOCX Exporter cho Đề Thi THCS (Lớp 6–9)
 * - Công thức Toán/Lí/Hóa xuất bằng Office Math Native (<m:oMath>) -> chỉnh sửa trực tiếp trong Word
 * - Hình vẽ vector xuất PNG 300 DPI qua @resvg/resvg-js
 * - Định dạng chuẩn hành chính A4 (Times New Roman 12pt, lề 1.8/2.0/1.8/1.5cm, chống ngắt trang giữa câu)
 * - Đủ trọn bộ Teacher Pack theo Công văn 7991: Đề thi + Đáp án/HDC + Ma trận + Bản đặc tả
 */

const CM_TO_TWIPS = 567;
const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;

const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: '334155' };
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

const LEVEL_LABELS = {
  know: 'Biết',
  understand: 'Hiểu',
  apply: 'Vận dụng'
};

function makeCell(children, opts = {}) {
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.shading ? { type: ShadingType.CLEAR, fill: opts.shading } : undefined,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    borders: opts.noBorder
      ? { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER }
      : { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
    children: Array.isArray(children) ? children : [children]
  });
}

function p(text, opts = {}) {
  return new Paragraph({
    alignment: opts.alignment || AlignmentType.LEFT,
    spacing: { before: opts.before ?? 40, after: opts.after ?? 80, line: 276 },
    keepNext: Boolean(opts.keepNext),
    keepLines: Boolean(opts.keepLines),
    children: buildRichDocxRuns(text, {
      bold: Boolean(opts.bold),
      italics: Boolean(opts.italics),
      size: opts.size || 24,
      color: opts.color
    })
  });
}

function buildExamHeaderTable(exam, meta) {
  const deptLine = (meta.departmentLabel || 'PHÒNG GIÁO DỤC VÀ ĐÀO TẠO').toUpperCase();
  const schoolLine = (meta.schoolName || meta.defaultSchoolLabel || 'TRƯỜNG THCS ............................').toUpperCase();
  const termLine = (meta.termLabel || 'KIỂM TRA ĐỊNH KÌ').toUpperCase();
  const yearLine = `Năm học: ${meta.academicYear || '2026 – 2027'}`;

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell(
            [
              p(deptLine, { alignment: AlignmentType.CENTER, bold: true, size: 22, after: 20 }),
              p(schoolLine, { alignment: AlignmentType.CENTER, bold: true, size: 22, after: 40 }),
              p(`Mã đề: ${exam.examCode || `10${exam.examNumber}`}`, {
                alignment: AlignmentType.CENTER,
                bold: true,
                size: 22,
                after: 0
              })
            ],
            { width: 45, noBorder: true }
          ),
          makeCell(
            [
              p(termLine, { alignment: AlignmentType.CENTER, bold: true, size: 23, after: 20 }),
              p(`MÔN: ${String(meta.subjectName || '').toUpperCase()} — LỚP ${meta.grade}`, {
                alignment: AlignmentType.CENTER,
                bold: true,
                size: 23,
                after: 20
              }),
              p(`${yearLine} | Thời gian làm bài: ${meta.durationMinutes} phút`, {
                alignment: AlignmentType.CENTER,
                italics: true,
                size: 21,
                after: 0
              })
            ],
            { width: 55, noBorder: true }
          )
        ]
      })
    ]
  });
}

function buildStudentInfoBox(meta) {
  const isScore = meta.assessmentType !== 'comment';
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell(
            [
              p('Họ và tên học sinh: .....................................................................   Lớp: ...........', {
                size: 22,
                after: 40
              }),
              p('Số báo danh: .......................   Phòng thi: ...........', { size: 22, after: 0 })
            ],
            { width: 70 }
          ),
          makeCell(
            [
              p(isScore ? 'Điểm số' : 'Đánh giá (Đ / CĐ)', {
                alignment: AlignmentType.CENTER,
                bold: true,
                size: 22,
                after: 20
              }),
              p(' ', { alignment: AlignmentType.CENTER, size: 26, after: 0 })
            ],
            { width: 30 }
          )
        ]
      })
    ]
  });
}

function appendVisualBlocks(blocks, question) {
  if (question.diagram) {
    const png = renderDiagramPngBuffer(question.diagram);
    if (png) {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 60 },
          keepNext: Boolean(question.diagram.caption),
          children: [
            new ImageRun({
              data: png.buffer,
              transformation: { width: png.widthPx, height: png.heightPx }
            })
          ]
        })
      );
      if (question.diagram.caption) {
        blocks.push(p(question.diagram.caption, { alignment: AlignmentType.CENTER, italics: true, size: 20, after: 80 }));
      }
    }
  }

  if (question.table && Array.isArray(question.table.headers) && Array.isArray(question.table.rows)) {
    if (question.table.caption) {
      blocks.push(p(question.table.caption, { italics: true, size: 21, keepNext: true }));
    }
    const headerRow = new TableRow({
      tableHeader: true,
      children: question.table.headers.map((h) =>
        makeCell(p(h, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { shading: 'F1F5F9' })
      )
    });
    const bodyRows = question.table.rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: r.map((cell) => makeCell(p(cell, { size: 21, after: 0 })))
        })
    );
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...bodyRows] }));
    blocks.push(p('', { after: 60 }));
  }
}

function buildStudentExamBlocks(exam, meta) {
  const blocks = [
    buildExamHeaderTable(exam, meta),
    p('', { after: 60 }),
    buildStudentInfoBox(meta),
    p('', { after: 80 })
  ];

  // Phần I: MCQ 4 lựa chọn
  if (exam.mcq4?.length > 0) {
    const pts = Math.round(exam.mcq4.reduce((s, q) => s + q.points, 0) * 100) / 100;
    blocks.push(
      p(`PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (${pts} điểm). Hãy chọn chữ cái đứng trước câu trả lời đúng.`, {
        bold: true,
        before: 100,
        keepNext: true
      })
    );
    exam.mcq4.forEach((q, idx) => {
      blocks.push(
        new Paragraph({
          spacing: { before: 80, after: 40, line: 276 },
          keepNext: true,
          keepLines: true,
          children: [
            new TextRun({ text: `Câu ${idx + 1}. `, bold: true, font: 'Times New Roman', size: 24 }),
            ...buildRichDocxRuns(q.stem, { size: 24 })
          ]
        })
      );
      appendVisualBlocks(blocks, q);
      const letters = ['A', 'B', 'C', 'D'];
      q.options.forEach((opt, oi) => {
        const cleanOpt = String(opt ?? '').trim().replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '').trim();
        blocks.push(
          new Paragraph({
            indent: { left: 320 },
            spacing: { before: 20, after: 20, line: 264 },
            keepLines: true,
            children: [
              new TextRun({ text: `${letters[oi]}. `, bold: true, font: 'Times New Roman', size: 24 }),
              ...buildRichDocxRuns(cleanOpt, { size: 24 })
            ]
          })
        );
      });
    });
  }

  // Phần II: Đúng – Sai (4 ý)
  if (exam.tf4?.length > 0) {
    const pts = Math.round(exam.tf4.reduce((s, q) => s + q.points, 0) * 100) / 100;
    blocks.push(
      p(
        `PHẦN II. Trắc nghiệm Đúng – Sai (${pts} điểm). Trong mỗi ý a), b), c), d) ở mỗi câu, học sinh chọn Đúng hoặc Sai.`,
        { bold: true, before: 140, keepNext: true }
      )
    );
    exam.tf4.forEach((q, idx) => {
      blocks.push(
        new Paragraph({
          spacing: { before: 80, after: 40, line: 276 },
          keepNext: true,
          keepLines: true,
          children: [
            new TextRun({ text: `Câu ${idx + 1} (${q.points} điểm). `, bold: true, font: 'Times New Roman', size: 24 }),
            ...buildRichDocxRuns(q.stem, { size: 24 })
          ]
        })
      );
      appendVisualBlocks(blocks, q);
      q.statements.forEach((st) => {
        blocks.push(
          new Paragraph({
            indent: { left: 320 },
            spacing: { before: 20, after: 20, line: 264 },
            keepLines: true,
            children: [
              new TextRun({ text: `${st.label}) `, bold: true, font: 'Times New Roman', size: 24 }),
              ...buildRichDocxRuns(st.text, { size: 24 })
            ]
          })
        );
      });
    });
  }

  // Phần III: Trả lời ngắn
  if (exam.short_answer?.length > 0) {
    const pts = Math.round(exam.short_answer.reduce((s, q) => s + q.points, 0) * 100) / 100;
    blocks.push(
      p(`PHẦN III. Trắc nghiệm trả lời ngắn (${pts} điểm). Ghi kết quả ngắn gọn vào ô trả lời.`, {
        bold: true,
        before: 140,
        keepNext: true
      })
    );
    exam.short_answer.forEach((q, idx) => {
      blocks.push(
        new Paragraph({
          spacing: { before: 80, after: 40, line: 276 },
          keepLines: true,
          children: [
            new TextRun({ text: `Câu ${idx + 1} (${q.points} điểm). `, bold: true, font: 'Times New Roman', size: 24 }),
            ...buildRichDocxRuns(q.stem, { size: 24 })
          ]
        })
      );
      appendVisualBlocks(blocks, q);
      blocks.push(p('Trả lời: .................................................................', { indent: 320, italics: true, after: 60 }));
    });
  }

  // Phần IV: Tự luận
  if (exam.essay?.length > 0) {
    const pts = Math.round(exam.essay.reduce((s, q) => s + q.points, 0) * 100) / 100;
    const partHeading =
      meta.subject === 'literature'
        ? `PHẦN TỰ LUẬN — ĐỌC HIỂU & VIẾT (${pts} điểm)`
        : `PHẦN ${exam.short_answer?.length > 0 ? 'IV' : exam.tf4?.length > 0 ? 'III' : 'TỰ LUẬN'}. Tự luận (${pts} điểm)`;
    blocks.push(p(partHeading, { bold: true, before: 140, keepNext: true }));

    exam.essay.forEach((q, idx) => {
      if (q.passage) {
        blocks.push(p('Đọc ngữ liệu sau và trả lời câu hỏi:', { bold: true, italics: true, keepNext: true }));
        blocks.push(p(q.passage, { italics: true, size: 23, after: 40 }));
        if (q.passageSource) {
          blocks.push(p(`(${q.passageSource})`, { alignment: AlignmentType.RIGHT, italics: true, size: 21, after: 60 }));
        }
      }
      blocks.push(
        new Paragraph({
          spacing: { before: 80, after: 60, line: 276 },
          keepLines: true,
          children: [
            new TextRun({ text: `Bài ${idx + 1} (${q.points} điểm). `, bold: true, font: 'Times New Roman', size: 24 }),
            ...buildRichDocxRuns(q.stem, { size: 24 })
          ]
        })
      );
      appendVisualBlocks(blocks, q);
    });
  }

  // Nhiệm vụ đánh giá bằng nhận xét (Đạt / Chưa đạt)
  if (exam.rubric_tasks?.length > 0) {
    blocks.push(p('PHIẾU NHIỆM VỤ ĐÁNH GIÁ THEO TIÊU CHÍ (ĐẠT / CHƯA ĐẠT — THÔNG TƯ 22/2021)', { bold: true, before: 120, keepNext: true }));
    exam.rubric_tasks.forEach((t, idx) => {
      blocks.push(p(`Nhiệm vụ ${idx + 1}: ${t.title}`, { bold: true, keepNext: true }));
      blocks.push(p(t.requirement, { after: 60 }));
      blocks.push(p('Tiêu chí đánh giá mức ĐẠT:', { bold: true, italics: true, size: 22, keepNext: true }));
      t.criteriaPass.forEach((c) => blocks.push(p(`- ${c}`, { size: 22, after: 20 })));
      if (t.criteriaNotPass) {
        blocks.push(p(`Mức CHƯA ĐẠT: ${t.criteriaNotPass}`, { italics: true, size: 22, after: 80 }));
      }
    });
  }

  blocks.push(p('--- HẾT ---', { alignment: AlignmentType.CENTER, bold: true, before: 160 }));
  return blocks;
}

function buildAnswerKeyBlocks(exam) {
  const blocks = [
    new Paragraph({ children: [new PageBreak()] }),
    p(`HƯỚNG DẪN CHẤM & ĐÁP ÁN CHI TIẾT — MÃ ĐỀ ${exam.examCode || `10${exam.examNumber}`}`, {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: 26,
      after: 120
    })
  ];

  const letters = ['A', 'B', 'C', 'D'];

  if (exam.mcq4?.length > 0) {
    blocks.push(p('I. Đáp án Trắc nghiệm nhiều phương án lựa chọn (0,25 điểm/câu)', { bold: true, keepNext: true }));
    const headerRow = new TableRow({
      children: exam.mcq4.map((_, i) => makeCell(p(`C${i + 1}`, { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { shading: 'F1F5F9' }))
    });
    const ansRow = new TableRow({
      children: exam.mcq4.map((q) =>
        makeCell(p(letters[q.correctIndex] || 'A', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }))
      )
    });
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ansRow] }));
    blocks.push(p('', { after: 60 }));
  }

  if (exam.tf4?.length > 0) {
    blocks.push(
      p(
        'II. Đáp án Trắc nghiệm Đúng – Sai (Quy tắc CV 7991: Đúng 1 ý = 0,1đ | 2 ý = 0,25đ | 3 ý = 0,5đ | 4 ý = 1,0đ)',
        { bold: true, keepNext: true }
      )
    );
    exam.tf4.forEach((q, idx) => {
      const summary = q.statements.map((s) => `${s.label}) ${s.isTrue ? 'Đúng' : 'Sai'}`).join('   |   ');
      blocks.push(p(`Câu ${idx + 1}: ${summary}`, { bold: true, size: 22, after: 20 }));
      if (q.explanation) {
        blocks.push(p(`Giải thích: ${q.explanation}`, { italics: true, size: 21, after: 60 }));
      }
    });
  }

  if (exam.short_answer?.length > 0) {
    blocks.push(p('III. Đáp án Trắc nghiệm trả lời ngắn', { bold: true, before: 80, keepNext: true }));
    exam.short_answer.forEach((q, idx) => {
      blocks.push(
        p(`Câu ${idx + 1} (${q.points}đ): ${q.correctAnswer}${q.unit ? ` ${q.unit}` : ''}${q.explanation ? ` — ${q.explanation}` : ''}`, {
          size: 22,
          after: 40
        })
      );
    });
  }

  if (exam.essay?.length > 0) {
    blocks.push(p('IV. Biểu điểm & Hướng dẫn chấm Tự luận', { bold: true, before: 100, keepNext: true }));
    const rows = [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell(p('Bài', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 12, shading: 'F1F5F9' }),
          makeCell(p('Nội dung / Các bước giải chi tiết', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 73, shading: 'F1F5F9' }),
          makeCell(p('Điểm', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 15, shading: 'F1F5F9' })
        ]
      })
    ];
    exam.essay.forEach((q, idx) => {
      q.solutionSteps.forEach((st, si) => {
        rows.push(
          new TableRow({
            cantSplit: true,
            children: [
              makeCell(p(si === 0 ? `Bài ${idx + 1}` : '', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 12 }),
              makeCell(p(st.step, { size: 21, after: 0 }), { width: 73 }),
              makeCell(p(`${st.points}đ`, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 15 })
            ]
          })
        );
      });
    });
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
  }

  return blocks;
}

function buildMatrixAndSpecBlocks(matrix, specification) {
  const blocks = [
    new Paragraph({ children: [new PageBreak()] }),
    p(matrix?.title || 'MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ (CÔNG VĂN 7991/BGDĐT-GDTrH)', {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: 25,
      after: 80
    })
  ];

  if (matrix?.rows?.length > 0) {
    const header = new TableRow({
      tableHeader: true,
      children: [
        makeCell(p('TT', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 7, shading: 'F1F5F9' }),
        makeCell(p('Chủ đề / Mạch nội dung', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 41, shading: 'F1F5F9' }),
        makeCell(p('Biết', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 12, shading: 'F1F5F9' }),
        makeCell(p('Hiểu', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 12, shading: 'F1F5F9' }),
        makeCell(p('Vận dụng', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 14, shading: 'F1F5F9' }),
        makeCell(p('Tổng (%)', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 14, shading: 'F1F5F9' })
      ]
    });

    const dataRows = matrix.rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(p(String(r.order), { alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 7 }),
            makeCell(p(r.topic, { size: 20, after: 0 }), { width: 41 }),
            makeCell(p(`${r.levelPoints.know}đ`, { alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 12 }),
            makeCell(p(`${r.levelPoints.understand}đ`, { alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 12 }),
            makeCell(p(`${r.levelPoints.apply}đ`, { alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 14 }),
            makeCell(p(`${r.totalPoints}đ (${r.percent}%)`, { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 14 })
          ]
        })
    );

    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...dataRows] }));
  }

  if (specification?.rows?.length > 0) {
    blocks.push(
      p(specification.title || 'BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ', {
        alignment: AlignmentType.CENTER,
        bold: true,
        size: 25,
        before: 180,
        after: 80
      })
    );
    const specHeader = new TableRow({
      tableHeader: true,
      children: [
        makeCell(p('TT', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 7, shading: 'F1F5F9' }),
        makeCell(p('Nội dung / Đơn vị kiến thức', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 28, shading: 'F1F5F9' }),
        makeCell(p('Yêu cầu cần đạt theo 3 mức độ (Biết – Hiểu – Vận dụng)', { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 65, shading: 'F1F5F9' })
      ]
    });
    const specRows = specification.rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(p(String(r.order), { alignment: AlignmentType.CENTER, size: 20, after: 0 }), { width: 7 }),
            makeCell(p(r.topic, { bold: true, size: 20, after: 0 }), { width: 28 }),
            makeCell(
              [
                p(`• Biết: ${r.requirements.know}`, { size: 20, after: 20 }),
                p(`• Hiểu: ${r.requirements.understand}`, { size: 20, after: 20 }),
                p(`• Vận dụng: ${r.requirements.apply}`, { size: 20, after: 0 })
              ],
              { width: 65 }
            )
          ]
        })
    );
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [specHeader, ...specRows] }));
  }

  return blocks;
}

async function buildSingleExamDocxBuffer(exam, meta, { includeAnswers = true, includeMatrix = true, matrix = null, specification = null } = {}) {
  const children = [...buildStudentExamBlocks(exam, meta)];
  if (includeAnswers) {
    children.push(...buildAnswerKeyBlocks(exam));
  }
  if (includeMatrix && (matrix || specification)) {
    children.push(...buildMatrixAndSpecBlocks(matrix, specification));
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS },
            margin: {
              top: Math.round(1.8 * CM_TO_TWIPS),
              bottom: Math.round(1.8 * CM_TO_TWIPS),
              left: Math.round(2.0 * CM_TO_TWIPS),
              right: Math.round(1.5 * CM_TO_TWIPS)
            }
          }
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: 'Trang ', font: 'Times New Roman', size: 20, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 20, color: '64748B' }),
                  new TextRun({ text: ' / ', font: 'Times New Roman', size: 20, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Times New Roman', size: 20, color: '64748B' })
                ]
              })
            ]
          })
        },
        children
      }
    ]
  });

  return Packer.toBuffer(doc);
}

/**
 * Xuất 1 file .docx (khi bộ có 1 đề) hoặc 1 gói .zip (khi bộ có nhiều đề)
 */
async function exportSecondaryExamsBundle({ exams, meta, matrix, specification, includeAnswers = true, includeMatrix = true }) {
  const prefix = meta.filePrefix || 'De_THCS';
  const safeBaseName = `${prefix}_${meta.subject}_Lop${meta.grade}_${meta.term}`.replace(/[^a-zA-Z0-9_-]/g, '_');

  if (exams.length === 1) {
    const buffer = await buildSingleExamDocxBuffer(exams[0], meta, {
      includeAnswers,
      includeMatrix,
      matrix,
      specification
    });
    return {
      buffer,
      filename: `${safeBaseName}_MaDe${exams[0].examCode || '101'}.docx`,
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < exams.length; i++) {
    const exam = exams[i];
    const buf = await buildSingleExamDocxBuffer(exam, meta, {
      includeAnswers,
      includeMatrix: includeMatrix && i === 0, // Ma trận & Đặc tả gắn vào đề đầu tiên để gọn nhẹ
      matrix,
      specification
    });
    zip.file(`${safeBaseName}_De${i + 1}_MaDe${exam.examCode || 101 + i}.docx`, buf);
  }

  const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return {
    buffer: zipBuffer,
    filename: `${safeBaseName}_${exams.length}De.zip`,
    contentType: 'application/zip'
  };
}

module.exports = {
  LEVEL_LABELS,
  buildSingleExamDocxBuffer,
  exportSecondaryExamsBundle
};
