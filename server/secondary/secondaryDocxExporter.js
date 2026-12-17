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
  ShadingType,
  PageOrientation
} = require('docx');
const JSZip = require('jszip');
const { buildRichDocxRuns, patchDocxMathSettings } = require('./formulaToOmml');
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

function formatExamNo(exam) {
  return String(Number(exam?.examNumber) || 1).padStart(2, '0');
}

function buildExamHeaderTable(exam, meta) {
  const deptLine = (meta.departmentLabel || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO ............................').toUpperCase();
  const schoolLine = (meta.schoolName || meta.defaultSchoolLabel || 'TRƯỜNG THPT ............................').toUpperCase();
  const termLine = (meta.termLabel || 'ĐỀ KIỂM TRA CUỐI HỌC KỲ I').toUpperCase();
  const yearLine = `NĂM HỌC ${meta.academicYear || '2026 – 2027'}`;
  const examNo = formatExamNo(exam);

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell(
            [
              p(deptLine, { alignment: AlignmentType.CENTER, bold: true, size: 22, after: 20 }),
              p(schoolLine, { alignment: AlignmentType.CENTER, bold: true, size: 22, after: 30 }),
              p('(Đề gồm có 3 trang)', { alignment: AlignmentType.CENTER, italics: true, size: 21, after: 20 }),
              p(`Mã đề: ${exam.examCode || `10${exam.examNumber}`}`, {
                alignment: AlignmentType.CENTER,
                bold: true,
                size: 22,
                after: 0
              })
            ],
            { width: 44, noBorder: true }
          ),
          makeCell(
            [
              p(`ĐỀ SỐ ${examNo}`, { alignment: AlignmentType.CENTER, bold: true, size: 23, after: 20 }),
              p(termLine, { alignment: AlignmentType.CENTER, bold: true, size: 23, after: 20 }),
              p(yearLine, { alignment: AlignmentType.CENTER, bold: true, size: 22, after: 20 }),
              p(`Môn: ${String(meta.subjectName || '').toUpperCase()} – Lớp ${meta.grade}`, {
                alignment: AlignmentType.CENTER,
                bold: true,
                size: 23,
                after: 20
              }),
              p(`Thời gian làm bài: ${meta.durationMinutes} phút, không kể thời gian phát đề`, {
                alignment: AlignmentType.CENTER,
                italics: true,
                size: 21,
                after: 0
              })
            ],
            { width: 56, noBorder: true }
          )
        ]
      })
    ]
  });
}

function buildStudentInfoBox() {
  return p(
    'Họ, tên học sinh: .................................................................................... Lớp: .........................',
    { size: 23, before: 80, after: 100 }
  );
}

function appendTableBlock(blocks, table) {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return;
  if (table.caption) {
    blocks.push(p(table.caption, { italics: true, size: 21, keepNext: true }));
  }
  const headerRow = new TableRow({
    tableHeader: true,
    children: table.headers.map((h) =>
      makeCell(p(h, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { shading: 'F1F5F9' })
    )
  });
  const bodyRows = table.rows.map(
    (r) =>
      new TableRow({
        cantSplit: true,
        children: r.map((cell) => makeCell(p(cell, { size: 21, after: 0 })))
      })
  );
  blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...bodyRows] }));
  blocks.push(p('', { after: 60 }));
}

function appendVisualBlocks(blocks, question) {
  if (question.diagram) {
    const png = renderDiagramPngBuffer(question.diagram);
    if (png) {
      blocks.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 80 },
          children: [
            new ImageRun({
              data: png.buffer,
              transformation: { width: png.widthPx, height: png.heightPx }
            })
          ]
        })
      );
    }
  }
  appendTableBlock(blocks, question.table);
}

/**
 * Render 4 phương án A, B, C, D chia 4 cột đều (hoặc xếp dọc khi ở cột trái 65% / công thức dài)
 */
function buildMcqOptionsBlock(options, forceVertical = false) {
  const letters = ['A', 'B', 'C', 'D'];
  const cleaned = options.map((opt) =>
    String(opt ?? '').trim().replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '').trim()
  );
  const maxLen = Math.max(...cleaned.map((o) => o.length), 0);

  if (forceVertical || maxLen > 38) {
    return cleaned.map(
      (opt, oi) =>
        new Paragraph({
          indent: { left: 260 },
          spacing: { before: 20, after: 20, line: 276 },
          keepLines: true,
          children: [
            new TextRun({ text: `${letters[oi]}. `, bold: true, font: 'Times New Roman', size: 24 }),
            ...buildRichDocxRuns(opt, { size: 24 })
          ]
        })
    );
  }

  // Bảng 1 hàng 4 cột đều nhau không viền (Mục 5.3)
  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          cantSplit: true,
          children: cleaned.map((opt, oi) =>
            makeCell(
              new Paragraph({
                spacing: { before: 20, after: 20, line: 264 },
                children: [
                  new TextRun({ text: `${letters[oi]}. `, bold: true, font: 'Times New Roman', size: 24 }),
                  ...buildRichDocxRuns(opt, { size: 24 })
                ]
              }),
              { width: 25, noBorder: true }
            )
          )
        })
      ]
    })
  ];
}

/**
 * Mục 5.4: Bố cục 2 cột ngang (65% trái: đề + đáp án, 33% phải: hình vẽ căn lề trên ngang hàng dòng đầu, KHÔNG caption)
 */
function buildSideBySideQuestionTable(leftParagraphs, diagramSpec) {
  const png = renderDiagramPngBuffer(diagramSpec);
  if (!png) return leftParagraphs;

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(leftParagraphs, { width: 65, noBorder: true }),
            makeCell(
              [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 20, after: 20 },
                  children: [
                    new ImageRun({
                      data: png.buffer,
                      transformation: { width: Math.min(205, png.widthPx), height: Math.min(150, png.heightPx) }
                    })
                  ]
                })
              ],
              { width: 35, noBorder: true }
            )
          ]
        })
      ]
    })
  ];
}

function buildStudentExamBlocks(exam, meta) {
  const blocks = [
    buildExamHeaderTable(exam, meta),
    buildStudentInfoBox()
  ];

  // Đánh số câu liên tục 1..22 khi là đề 100% trắc nghiệm (Mục 2.1 TieuChuanDeThiTHPT.md)
  const continuousNumbering = (exam.essay?.length || 0) === 0;
  let runningQNum = 0;

  // Phần I: MCQ 4 lựa chọn (KHÔNG ghi (0.25 điểm) vào từng câu)
  if (exam.mcq4?.length > 0) {
    const pts = Math.round(exam.mcq4.reduce((s, q) => s + q.points, 0) * 100) / 100;
    blocks.push(
      p(
        `PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${String(pts).replace('.', ',')} điểm). Thí sinh trả lời từ câu 1 đến câu ${exam.mcq4.length}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.`,
        { bold: true, before: 100, keepNext: true }
      )
    );
    exam.mcq4.forEach((q, idx) => {
      runningQNum += 1;
      const qNo = continuousNumbering ? runningQNum : idx + 1;
      const hasSideDiagram = Boolean(q.diagram && q.diagram.type !== 'variation_table');
      const stemPara = new Paragraph({
        spacing: { before: 80, after: 40, line: 276 },
        keepNext: true,
        keepLines: true,
        children: [
          new TextRun({ text: `Câu ${qNo}. `, bold: true, font: 'Times New Roman', size: 24 }),
          ...buildRichDocxRuns(q.stem, { size: 24 })
        ]
      });

      if (hasSideDiagram) {
        const leftItems = [stemPara, ...buildMcqOptionsBlock(q.options, true)];
        blocks.push(...buildSideBySideQuestionTable(leftItems, q.diagram));
        appendTableBlock(blocks, q.table);
      } else {
        blocks.push(stemPara);
        if (q.diagram?.type === 'variation_table') {
          appendVisualBlocks(blocks, q);
          if (q.stemAfterVisual) {
            blocks.push(p(q.stemAfterVisual, { before: 20, after: 40, keepNext: true }));
          }
        } else {
          appendTableBlock(blocks, q.table);
        }
        blocks.push(...buildMcqOptionsBlock(q.options, false));
      }
    });
  }

  // Phần II: Đúng – Sai (4 ý, KHÔNG ghi (1.0 điểm) vào từng câu)
  if (exam.tf4?.length > 0) {
    const pts = Math.round(exam.tf4.reduce((s, q) => s + q.points, 0) * 100) / 100;
    const startNo = continuousNumbering ? runningQNum + 1 : 1;
    const endNo = continuousNumbering ? runningQNum + exam.tf4.length : exam.tf4.length;
    blocks.push(
      p(
        `PHẦN II. Câu trắc nghiệm đúng sai (${String(pts).replace('.', ',')} điểm). Thí sinh trả lời từ câu ${startNo} đến câu ${endNo}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.`,
        { bold: true, before: 140, keepNext: true }
      )
    );
    exam.tf4.forEach((q, idx) => {
      runningQNum += 1;
      const qNo = continuousNumbering ? runningQNum : idx + 1;
      const hasSideDiagram = Boolean(q.diagram && q.diagram.type !== 'variation_table');
      const stemPara = new Paragraph({
        spacing: { before: 80, after: 40, line: 276 },
        keepNext: true,
        keepLines: true,
        children: [
          new TextRun({ text: `Câu ${qNo}. `, bold: true, font: 'Times New Roman', size: 24 }),
          ...buildRichDocxRuns(q.stem, { size: 24 })
        ]
      });
      const stmtParas = q.statements.map(
        (st) =>
          new Paragraph({
            indent: { left: 260 },
            spacing: { before: 20, after: 20, line: 276 },
            keepLines: true,
            children: [
              new TextRun({ text: `${st.label}) `, bold: true, font: 'Times New Roman', size: 24 }),
              ...buildRichDocxRuns(st.text, { size: 24 })
            ]
          })
      );

      if (hasSideDiagram) {
        blocks.push(...buildSideBySideQuestionTable([stemPara, ...stmtParas], q.diagram));
        appendTableBlock(blocks, q.table);
      } else {
        blocks.push(stemPara);
        appendVisualBlocks(blocks, q);
        if (q.stemAfterVisual) blocks.push(p(q.stemAfterVisual, { before: 20, after: 40, keepNext: true }));
        blocks.push(...stmtParas);
      }
    });
  }

  // Phần III: Trả lời ngắn (KHÔNG ghi (0.5 điểm) vào từng câu)
  if (exam.short_answer?.length > 0) {
    const pts = Math.round(exam.short_answer.reduce((s, q) => s + q.points, 0) * 100) / 100;
    const startNo = continuousNumbering ? runningQNum + 1 : 1;
    const endNo = continuousNumbering ? runningQNum + exam.short_answer.length : exam.short_answer.length;
    blocks.push(
      p(
        `PHẦN III. Câu trắc nghiệm trả lời ngắn (${String(pts).replace('.', ',')} điểm). Thí sinh trả lời từ câu ${startNo} đến câu ${endNo}.`,
        { bold: true, before: 140, keepNext: true }
      )
    );
    exam.short_answer.forEach((q, idx) => {
      runningQNum += 1;
      const qNo = continuousNumbering ? runningQNum : idx + 1;
      const hasSideDiagram = Boolean(q.diagram && q.diagram.type !== 'variation_table');
      const stemPara = new Paragraph({
        spacing: { before: 80, after: 40, line: 276 },
        keepLines: true,
        children: [
          new TextRun({ text: `Câu ${qNo}. `, bold: true, font: 'Times New Roman', size: 24 }),
          ...buildRichDocxRuns(q.stem, { size: 24 })
        ]
      });
      if (hasSideDiagram) {
        blocks.push(...buildSideBySideQuestionTable([stemPara], q.diagram));
        appendTableBlock(blocks, q.table);
      } else {
        blocks.push(stemPara);
        appendVisualBlocks(blocks, q);
        if (q.stemAfterVisual) blocks.push(p(q.stemAfterVisual, { before: 20, after: 40 }));
      }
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

  blocks.push(p('———— HẾT ————', { alignment: AlignmentType.CENTER, bold: true, before: 160, after: 60 }));
  blocks.push(p('Thí sinh không được sử dụng tài liệu.', { alignment: AlignmentType.CENTER, italics: true, size: 21, after: 20 }));
  blocks.push(p('Giám thị không giải thích gì thêm.', { alignment: AlignmentType.CENTER, italics: true, size: 21, after: 0 }));
  return blocks;
}

function buildAnswerKeyBlocks(exam) {
  const examNo = formatExamNo(exam);
  const continuousNumbering = (exam.essay?.length || 0) === 0;
  const mcqLen = exam.mcq4?.length || 0;
  const tfLen = exam.tf4?.length || 0;
  const letters = ['A', 'B', 'C', 'D'];

  const blocks = [
    p(`ĐÁP ÁN VÀ HƯỚNG DẪN GIẢI — ĐỀ SỐ ${examNo} (MÃ ĐỀ ${exam.examCode || `10${exam.examNumber}`})`, {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: 26,
      after: 120
    }),
    p('A. ĐÁP ÁN', { bold: true, size: 24, before: 60, after: 60 })
  ];

  // Bảng đáp án Phần I (2 hàng ngang)
  if (mcqLen > 0) {
    blocks.push(p('PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (Mỗi câu trả lời đúng thí sinh được 0,25 điểm.)', { bold: true, size: 22, keepNext: true }));
    const headerRow = new TableRow({
      children: exam.mcq4.map((_, i) => makeCell(p(`Câu ${i + 1}`, { bold: true, alignment: AlignmentType.CENTER, size: 20, after: 0 }), { shading: 'F1F5F9' }))
    });
    const ansRow = new TableRow({
      children: exam.mcq4.map((q) =>
        makeCell(p(letters[q.correctIndex] || 'A', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }))
      )
    });
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ansRow] }));
    blocks.push(p('', { after: 60 }));
  }

  // Bảng đáp án Phần II (4 hàng x 5 cột: Câu | Ý a) | Ý b) | Ý c) | Ý d))
  if (tfLen > 0) {
    blocks.push(
      p(
        'PHẦN II. Trắc nghiệm đúng sai (Đúng 1 ý: 0,1 điểm; Đúng 2 ý: 0,25 điểm; Đúng 3 ý: 0,5 điểm; Đúng 4 ý: 1,0 điểm.)',
        { bold: true, size: 22, keepNext: true }
      )
    );
    const tfHeader = new TableRow({
      tableHeader: true,
      children: ['Câu', 'Ý a)', 'Ý b)', 'Ý c)', 'Ý d)'].map((h) =>
        makeCell(p(h, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 20, shading: 'F1F5F9' })
      )
    });
    const tfRows = exam.tf4.map((q, idx) => {
      const qNo = continuousNumbering ? mcqLen + idx + 1 : idx + 1;
      return new TableRow({
        cantSplit: true,
        children: [
          makeCell(p(`Câu ${qNo}`, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 20 }),
          ...q.statements.map((s) =>
            makeCell(p(s.isTrue ? 'Đúng' : 'Sai', { alignment: AlignmentType.CENTER, bold: s.isTrue, size: 21, after: 0 }), { width: 20 })
          )
        ]
      });
    });
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [tfHeader, ...tfRows] }));
    blocks.push(p('', { after: 60 }));
  }

  // Bảng đáp án Phần III (6 hàng x 2 cột: Câu | Đáp án)
  if (exam.short_answer?.length > 0) {
    blocks.push(p('PHẦN III. Trắc nghiệm trả lời ngắn (Mỗi câu trả lời đúng thí sinh được 0,5 điểm.)', { bold: true, size: 22, keepNext: true }));
    const saHeader = new TableRow({
      tableHeader: true,
      children: [
        makeCell(p('Câu', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 30, shading: 'F1F5F9' }),
        makeCell(p('Đáp án', { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 70, shading: 'F1F5F9' })
      ]
    });
    const saRows = exam.short_answer.map((q, idx) => {
      const qNo = continuousNumbering ? mcqLen + tfLen + idx + 1 : idx + 1;
      return new TableRow({
        cantSplit: true,
        children: [
          makeCell(p(`Câu ${qNo}`, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 30 }),
          makeCell(p(`${q.correctAnswer}${q.unit ? ` ${q.unit}` : ''}`, { bold: true, alignment: AlignmentType.CENTER, size: 21, after: 0 }), { width: 70 })
        ]
      });
    });
    blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [saHeader, ...saRows] }));
    blocks.push(p('', { after: 80 }));
  }

  // Mục B. HƯỚNG DẪN GIẢI CHI TIẾT
  blocks.push(p('B. HƯỚNG DẪN GIẢI', { bold: true, size: 24, before: 80, after: 60 }));

  if (mcqLen > 0) {
    blocks.push(p('Phần I. Trắc nghiệm nhiều phương án lựa chọn', { bold: true, size: 22, keepNext: true }));
    exam.mcq4.forEach((q, idx) => {
      const ansChar = letters[q.correctIndex] || 'A';
      const exp = q.explanation ? `${q.explanation} ` : '';
      const suffix = /Chọn\s+[A-D]\.?$/i.test(exp.trim()) ? '' : `Chọn ${ansChar}.`;
      blocks.push(p(`Câu ${idx + 1}. ${exp}${suffix}`, { size: 22, after: 40 }));
    });
  }

  if (tfLen > 0) {
    blocks.push(p('Phần II. Trắc nghiệm đúng sai', { bold: true, size: 22, before: 60, keepNext: true }));
    exam.tf4.forEach((q, idx) => {
      const qNo = continuousNumbering ? mcqLen + idx + 1 : idx + 1;
      const summary = q.statements.map((s) => `${s.label}) ${s.isTrue ? 'Đúng' : 'Sai'}`).join(' | ');
      blocks.push(p(`Câu ${qNo}. ${summary}`, { bold: true, size: 22, after: 20 }));
      if (q.explanation) {
        blocks.push(p(q.explanation, { size: 21, after: 60 }));
      }
    });
  }

  if (exam.short_answer?.length > 0) {
    blocks.push(p('Phần III. Trắc nghiệm trả lời ngắn', { bold: true, size: 22, before: 60, keepNext: true }));
    exam.short_answer.forEach((q, idx) => {
      const qNo = continuousNumbering ? mcqLen + tfLen + idx + 1 : idx + 1;
      const exp = q.explanation ? `${q.explanation} ` : '';
      const suffix = /Đáp án:/i.test(exp) ? '' : `Đáp án: ${q.correctAnswer}.`;
      blocks.push(p(`Câu ${qNo}. ${exp}${suffix}`, { size: 22, after: 50 }));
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

  blocks.push(p('———— HẾT ————', { alignment: AlignmentType.CENTER, bold: true, before: 140 }));
  return blocks;
}

function buildMatrixAndSpecBlocks(matrix, specification) {
  const blocks = [
    p(matrix?.title || '1. MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ', {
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
    if (matrix?.competencyLegend || specification?.competencyLegend) {
      blocks.push(
        p(`Ghi chú: ${matrix?.competencyLegend || specification?.competencyLegend}`, {
          italics: true,
          size: 20,
          before: 100,
          after: 40
        })
      );
    }
  }

  return blocks;
}

function makeSectionFooter(label) {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          new TextRun({ text: 'Trang ', font: 'Times New Roman', size: 20, color: '475569' }),
          new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 20, color: '475569' }),
          new TextRun({ text: ` – ${label}`, font: 'Times New Roman', size: 20, color: '475569' })
        ]
      })
    ]
  });
}

function buildPortraitPageProps(restartNumbering = true) {
  return {
    page: {
      size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS, orientation: PageOrientation.PORTRAIT },
      margin: {
        top: Math.round(1.6 * CM_TO_TWIPS),
        bottom: Math.round(1.6 * CM_TO_TWIPS),
        left: Math.round(1.8 * CM_TO_TWIPS),
        right: Math.round(1.5 * CM_TO_TWIPS)
      },
      ...(restartNumbering ? { pageNumbers: { start: 1 } } : {})
    }
  };
}

function buildLandscapePageProps() {
  return {
    page: {
      size: { width: A4_HEIGHT_TWIPS, height: A4_WIDTH_TWIPS, orientation: PageOrientation.LANDSCAPE },
      margin: {
        top: Math.round(1.4 * CM_TO_TWIPS),
        bottom: Math.round(1.4 * CM_TO_TWIPS),
        left: Math.round(1.5 * CM_TO_TWIPS),
        right: Math.round(1.5 * CM_TO_TWIPS)
      },
      pageNumbers: { start: 1 }
    }
  };
}

async function buildMatrixSpecOnlyDocxBuffer(matrix, specification) {
  const doc = new Document({
    sections: [
      {
        properties: buildLandscapePageProps(),
        footers: { default: makeSectionFooter('Ma trận & Bản đặc tả') },
        children: buildMatrixAndSpecBlocks(matrix, specification)
      }
    ]
  });
  return Packer.toBuffer(doc);
}

async function buildSingleExamDocxBuffer(exam, meta, { includeAnswers = true, includeMatrix = true, matrix = null, specification = null } = {}) {
  const examNo = formatExamNo(exam);
  const sections = [];

  // Hợp phần 1: Ma trận & Bản đặc tả (Khổ A4 Ngang / Landscape)
  if (includeMatrix && (matrix || specification)) {
    sections.push({
      properties: buildLandscapePageProps(),
      footers: { default: makeSectionFooter('Ma trận & Bản đặc tả') },
      children: buildMatrixAndSpecBlocks(matrix, specification)
    });
  }

  // Hợp phần 2: Đề kiểm tra (Khổ A4 Dọc / Portrait — đánh số lại từ Trang 1)
  sections.push({
    properties: buildPortraitPageProps(true),
    footers: { default: makeSectionFooter(`Đề số ${examNo}`) },
    children: buildStudentExamBlocks(exam, meta)
  });

  // Hợp phần 3: Đáp án & Hướng dẫn giải (Khổ A4 Dọc / Portrait — đánh số lại từ Trang 1)
  if (includeAnswers) {
    sections.push({
      properties: buildPortraitPageProps(true),
      footers: { default: makeSectionFooter(`Đáp án đề số ${examNo}`) },
      children: buildAnswerKeyBlocks(exam)
    });
  }

  const doc = new Document({ sections });
  const rawBuf = await Packer.toBuffer(doc);
  return patchDocxMathSettings(rawBuf);
}

/**
 * Xuất 1 file .docx (khi bộ có 1 đề — chia 3 section độc lập A4 Ngang/Dọc)
 * hoặc 1 gói .zip (khi bộ có 2–10 đề — gồm 1 file Ma trận & Đặc tả A4 Ngang riêng + từng file Đề & Đáp án riêng)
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
  if (includeMatrix && (matrix || specification)) {
    const matrixBuf = await buildMatrixSpecOnlyDocxBuffer(matrix, specification);
    zip.file(`00_${safeBaseName}_MaTran_BanDacTa_A4Ngang.docx`, matrixBuf);
  }
  for (let i = 0; i < exams.length; i++) {
    const exam = exams[i];
    const buf = await buildSingleExamDocxBuffer(exam, meta, {
      includeAnswers,
      includeMatrix: false,
      matrix: null,
      specification: null
    });
    zip.file(`${safeBaseName}_De${String(i + 1).padStart(2, '0')}_MaDe${exam.examCode || 101 + i}.docx`, buf);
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
