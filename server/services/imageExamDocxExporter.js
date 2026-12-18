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
  ImageRun,
  PageBreak
} = require('docx');
const { buildRichDocxRuns, patchDocxMathSettings } = require('../secondary/formulaToOmml');
const { svgToPngBuffer } = require('../primary/svgToPngConverter');
const { sanitizeSvgString } = require('./imageVisionService');

const MM_TO_TWIP = 56.6929;
const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
};

const THIN_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '333333' }
};

function mapAlignment(align) {
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return AlignmentType.LEFT;
}

function buildFigureParagraphs(fig, { maxWidthPx = 420, align = 'center', font, size, hideCaption = true }) {
  const out = [];
  const cleanSvg = sanitizeSvgString(fig?.svg);
  const preferCrop = fig?.renderMode === 'crop' || !cleanSvg;

  // Khi renderMode === 'svg' (mặc định): ưu tiên tuyệt đối vector SVG dựng sắc nét chuẩn SGK đen-trắng 300 DPI!
  if (!preferCrop && cleanSvg) {
    try {
      const png = svgToPngBuffer(cleanSvg, maxWidthPx);
      const ratio = png.width > 0 ? png.height / png.width : 0.6;
      const finalW = Math.min(maxWidthPx, Math.max(160, png.width));
      const finalH = Math.round(finalW * ratio);
      out.push(
        new Paragraph({
          alignment: mapAlignment(align),
          spacing: { before: 40, after: 60 },
          children: [
            new ImageRun({
              data: png.buffer,
              transformation: { width: finalW, height: finalH },
              type: 'png'
            })
          ]
        })
      );
      if (!hideCaption && fig?.caption) {
        out.push(
          new Paragraph({
            alignment: mapAlignment(align),
            spacing: { after: 80 },
            children: buildRichDocxRuns(fig.caption, { font, size: Math.max(20, size - 2), italics: true })
          })
        );
      }
      return out;
    } catch {
      // fallback to crop if SVG fails to rasterize
    }
  }

  // Dùng ảnh gốc khi người dùng chủ động bật chế độ ảnh gốc hoặc hình phức tạp không dựng SVG
  const cropUri = fig?.croppedImageDataUri || fig?.originalCropDataUri || '';
  if (cropUri && String(cropUri).startsWith('data:image/')) {
    try {
      const base64Part = String(cropUri).split(',')[1] || '';
      const imgBuf = Buffer.from(base64Part, 'base64');
      const origW = Number(fig.width) || maxWidthPx;
      const origH = Number(fig.height) || Math.round(maxWidthPx * 0.72);
      const ratio = origW > 0 ? origH / origW : 0.72;
      const finalW = Math.min(maxWidthPx, Math.max(130, origW));
      const finalH = Math.round(finalW * ratio);
      out.push(
        new Paragraph({
          alignment: mapAlignment(align),
          spacing: { before: 40, after: 60 },
          children: [
            new ImageRun({
              data: imgBuf,
              transformation: { width: finalW, height: finalH },
              type: 'png'
            })
          ]
        })
      );
      return out;
    } catch {
      // ignore malformed data URI
    }
  }

  return out;
}

function buildHeaderElements(header, { font, size }) {
  if (!header) return [];
  const elements = [];

  if (header.layout === 'single_center') {
    const lines = [...(header.leftLines || []), ...(header.rightLines || [])].filter(Boolean);
    lines.forEach((line, idx) => {
      elements.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 40 },
          children: buildRichDocxRuns(line, { font, size: idx === 0 ? size + 2 : size, bold: idx <= 1 })
        })
      );
    });
  } else {
    const leftParas = (header.leftLines || []).map(
      (line, idx) =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 30 },
          children: buildRichDocxRuns(line, { font, size, bold: idx === 1 || idx === 0 })
        })
    );
    const rightParas = (header.rightLines || []).map(
      (line, idx) =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 30 },
          children: buildRichDocxRuns(line, { font, size, bold: idx === 0, italics: idx >= 2 })
        })
    );
    if (header.examCode) {
      rightParas.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 60, after: 40 },
          children: [
            new TextRun({
              text: `  Mã đề: ${header.examCode}  `,
              font,
              size,
              bold: true,
              border: { style: BorderStyle.SINGLE, size: 6, color: '000000' }
            })
          ]
        })
      );
    }

    elements.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 44, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: leftParas.length > 0 ? leftParas : [new Paragraph('')]
              }),
              new TableCell({
                width: { size: 56, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: rightParas.length > 0 ? rightParas : [new Paragraph('')]
              })
            ]
          })
        ]
      })
    );
  }

  if (header.studentInfoBox) {
    elements.push(
      new Paragraph({
        spacing: { before: 120, after: 160 },
        children: [
          new TextRun({
            text: 'Họ và tên thí sinh: ....................................................   Số báo danh: .......................   Lớp: ...........',
            font,
            size
          })
        ]
      })
    );
  }

  return elements;
}

function buildOptionsElements(question, { font, size, columns }) {
  const options = Array.isArray(question.options) ? question.options : [];
  if (options.length === 0) return [];

  const layout = question.optionsLayout || 'grid_2x2';
  const makeCellChildren = (opt) => {
    const out = [];
    if (opt?.figure) {
      out.push(
        ...buildFigureParagraphs(opt.figure, {
          maxWidthPx: columns === 2 ? 120 : 165,
          align: 'center',
          font,
          size,
          hideCaption: true
        })
      );
    }
    out.push(
      new Paragraph({
        alignment: opt?.figure && !opt?.contentMarkdown ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { before: 20, after: 40 },
        children: [
          new TextRun({
            text: opt?.contentMarkdown ? `${opt.label}. ` : `${opt.label}`,
            font,
            size,
            bold: true
          }),
          ...(opt?.contentMarkdown ? buildRichDocxRuns(opt.contentMarkdown, { font, size }) : [])
        ]
      })
    );
    return out;
  };

  // Nếu trang chia 2 cột thì tránh horizontal_4 quá chật -> tự chuyển grid_2x2
  const effectiveLayout = columns === 2 && layout === 'horizontal_4' ? 'grid_2x2' : layout;

  if (effectiveLayout === 'horizontal_4' && options.length === 4) {
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: options.map(
              (opt) =>
                new TableCell({
                  width: { size: 25, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: makeCellChildren(opt)
                })
            )
          })
        ]
      })
    ];
  }

  if (effectiveLayout === 'grid_2x2' && options.length >= 2) {
    const rows = [];
    for (let i = 0; i < options.length; i += 2) {
      const leftOpt = options[i];
      const rightOpt = options[i + 1];
      rows.push(
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: makeCellChildren(leftOpt)
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: rightOpt ? makeCellChildren(rightOpt) : [new Paragraph('')]
            })
          ]
        })
      );
    }
    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows
      })
    ];
  }

  // vertical_4
  const vertOut = [];
  options.forEach((opt, idx) => {
    vertOut.push(
      new Paragraph({
        keepNext: Boolean(opt?.figure) || idx < options.length - 1,
        indent: { left: 260 },
        spacing: { before: 20, after: opt?.figure ? 20 : 40 },
        children: [
          new TextRun({ text: `${opt.label}. `, font, size, bold: true }),
          ...buildRichDocxRuns(opt.contentMarkdown || '', { font, size })
        ]
      })
    );
    if (opt?.figure) {
      vertOut.push(
        ...buildFigureParagraphs(opt.figure, {
          maxWidthPx: 180,
          align: 'left',
          font,
          size,
          hideCaption: true
        })
      );
    }
  });
  return vertOut;
}

function buildDataTable(block, { font, size }) {
  const headers = Array.isArray(block.headers) ? block.headers : [];
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 1);
  const colWidthPct = Math.floor(100 / colCount);
  const borders = block.bordered === false ? NO_BORDERS : THIN_BORDERS;

  const tableRows = [];
  if (headers.length > 0) {
    tableRows.push(
      new TableRow({
        tableHeader: true,
        children: Array.from({ length: colCount }).map(
          (_, ci) =>
            new TableCell({
              width: { size: colWidthPct, type: WidthType.PERCENTAGE },
              borders,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 40, after: 40 },
                  children: buildRichDocxRuns(headers[ci] || '', { font, size, bold: true })
                })
              ]
            })
        )
      })
    );
  }

  rows.forEach((r) => {
    tableRows.push(
      new TableRow({
        children: Array.from({ length: colCount }).map(
          (_, ci) =>
            new TableCell({
              width: { size: colWidthPct, type: WidthType.PERCENTAGE },
              borders,
              children: [
                new Paragraph({
                  spacing: { before: 40, after: 40 },
                  children: buildRichDocxRuns(r[ci] || '', { font, size })
                })
              ]
            })
        )
      })
    );
  });

  if (tableRows.length === 0) return [];
  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders,
      rows: tableRows
    })
  ];
}

function buildAnswerKeySection(ast, { font, size }) {
  const questions = (ast.blocks || []).filter((b) => b.type === 'question');
  if (questions.length === 0) return [];

  const out = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: 'ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM',
          font,
          size: size + 4,
          bold: true
        })
      ]
    })
  ];

  const rows = [
    new TableRow({
      tableHeader: true,
      children: ['Câu', 'Đáp án đúng', 'Lời giải / Ghi chú'].map(
        (h, idx) =>
          new TableCell({
            width: { size: idx === 0 ? 15 : idx === 1 ? 25 : 60, type: WidthType.PERCENTAGE },
            borders: THIN_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 40 },
                children: [new TextRun({ text: h, font, size, bold: true })]
              })
            ]
          })
      )
    })
  ];

  questions.forEach((q) => {
    const ansText = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.map((v, i) => `${['a', 'b', 'c', 'd'][i] || i + 1}: ${v}`).join('; ')
      : String(q.correctAnswer || '—');
    rows.push(
      new TableRow({
        children: [
          new TableCell({
            width: { size: 15, type: WidthType.PERCENTAGE },
            borders: THIN_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 40 },
                children: [new TextRun({ text: q.questionNumber || '', font, size, bold: true })]
              })
            ]
          }),
          new TableCell({
            width: { size: 25, type: WidthType.PERCENTAGE },
            borders: THIN_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 40 },
                children: buildRichDocxRuns(ansText, { font, size, bold: true })
              })
            ]
          }),
          new TableCell({
            width: { size: 60, type: WidthType.PERCENTAGE },
            borders: THIN_BORDERS,
            children: [
              new Paragraph({
                spacing: { before: 40, after: 40 },
                children: buildRichDocxRuns(q.explanationMarkdown || '', { font, size })
              })
            ]
          })
        ]
      })
    );
  });

  out.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: THIN_BORDERS,
      rows
    })
  );

  return out;
}

/**
 * Xuất file .docx từ DocumentLayoutAST giữ nguyên bố cục gốc (Header 2 cột, 1-2 cột thân trang, lưới đáp án, OMML, SVG->PNG)
 */
async function exportImageExamAstToDocx(ast, { includeAnswers = true } = {}) {
  const meta = ast?.meta || {};
  const font = meta.fontFamily || 'Times New Roman';
  const size = Math.round((Number(meta.fontSizePt) || 12) * 2); // half-points
  const columns = Number(meta.columns) === 2 ? 2 : 1;
  const margins = meta.marginsMm || { top: 15, right: 15, bottom: 15, left: 15 };
  const maxImgWidthPx = columns === 2 ? 240 : 440;

  const headerChildren = buildHeaderElements(ast.header, { font, size });
  const bodyChildren = [];

  for (const block of ast.blocks || []) {
    if (block.type === 'section_heading') {
      bodyChildren.push(
        new Paragraph({
          alignment: mapAlignment(block.align),
          spacing: { before: 160, after: 80 },
          keepNext: true,
          children: buildRichDocxRuns(block.text || '', { font, size, bold: block.bold !== false })
        })
      );
    } else if (block.type === 'paragraph') {
      bodyChildren.push(
        new Paragraph({
          alignment: mapAlignment(block.align),
          spacing: { before: 40, after: 80 },
          children: buildRichDocxRuns(block.contentMarkdown || '', { font, size })
        })
      );
    } else if (block.type === 'table') {
      bodyChildren.push(...buildDataTable(block, { font, size }));
    } else if (block.type === 'figure') {
      const pct = Math.min(100, Math.max(25, Number(block.widthPercent) || 65));
      bodyChildren.push(
        ...buildFigureParagraphs(block, {
          maxWidthPx: Math.round((maxImgWidthPx * pct) / 100),
          align: block.align || 'center',
          font,
          size,
          hideCaption: true
        })
      );
    } else if (block.type === 'question') {
      const inlineFigs = Array.isArray(block.inlineFigures) ? block.inlineFigures : [];
      const bbtFigs = inlineFigs.filter((f) => f.isVariationTable || f.figureKind === 'variation_table');
      const sideFigs = inlineFigs.filter((f) => !f.isVariationTable && f.figureKind !== 'variation_table');

      const stemPara = new Paragraph({
        keepNext: true,
        spacing: { before: 100, after: 40 },
        children: [
          new TextRun({ text: `${block.questionNumber || ''} `, font, size, bold: true }),
          ...buildRichDocxRuns(block.stemMarkdown || '', { font, size })
        ]
      });

      // Mục 5.4 TieuChuanDeThiTHPT.md: Câu có hình vẽ / đồ thị -> bảng 1 hàng 2 cột không viền (65% trái / 35% phải, KHÔNG caption)
      if (sideFigs.length > 0 && columns === 1) {
        const leftChildren = [
          stemPara,
          ...buildOptionsElements({ ...block, optionsLayout: 'vertical_4' }, { font, size, columns: 2 })
        ];
        const rightChildren = [];
        for (const fig of sideFigs) {
          rightChildren.push(
            ...buildFigureParagraphs(fig, {
              maxWidthPx: 205,
              align: 'center',
              font,
              size,
              hideCaption: true
            })
          );
        }
        bodyChildren.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: 65, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: leftChildren
                  }),
                  new TableCell({
                    width: { size: 35, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: rightChildren.length > 0 ? rightChildren : [new Paragraph('')]
                  })
                ]
              })
            ]
          })
        );
      } else {
        bodyChildren.push(stemPara);
        for (const fig of [...bbtFigs, ...sideFigs]) {
          bodyChildren.push(
            ...buildFigureParagraphs(fig, {
              maxWidthPx: fig.isVariationTable || fig.figureKind === 'variation_table' ? 440 : Math.round(maxImgWidthPx * 0.75),
              align: 'center',
              font,
              size,
              hideCaption: true
            })
          );
        }
        if (block.stemAfterVisual) {
          bodyChildren.push(
            new Paragraph({
              keepNext: true,
              spacing: { before: 20, after: 40 },
              children: buildRichDocxRuns(block.stemAfterVisual, { font, size })
            })
          );
        }
        bodyChildren.push(...buildOptionsElements(block, { font, size, columns }));
      }
    }
  }

  if (ast.footerNote) {
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 80 },
        children: [new TextRun({ text: ast.footerNote, font, size, bold: true })]
      })
    );
  }

  const pageMargins = {
    top: Math.round((Number(margins.top) || 15) * MM_TO_TWIP),
    right: Math.round((Number(margins.right) || 15) * MM_TO_TWIP),
    bottom: Math.round((Number(margins.bottom) || 15) * MM_TO_TWIP),
    left: Math.round((Number(margins.left) || 15) * MM_TO_TWIP)
  };

  const sections = [];

  if (columns === 2) {
    // Section 1: Header 1 cột toàn chiều rộng
    sections.push({
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: pageMargins
        }
      },
      children: headerChildren.length > 0 ? headerChildren : [new Paragraph('')]
    });
    // Section 2: Thân đề thi chia 2 cột song song (continuous)
    sections.push({
      properties: {
        type: 'continuous',
        page: {
          size: { width: 11906, height: 16838 },
          margin: pageMargins
        },
        column: {
          count: 2,
          space: 450
        }
      },
      children: bodyChildren
    });
  } else {
    sections.push({
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: pageMargins
        }
      },
      children: [...headerChildren, ...bodyChildren]
    });
  }

  if (includeAnswers) {
    const answerChildren = buildAnswerKeySection(ast, { font, size });
    if (answerChildren.length > 0) {
      sections.push({
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: pageMargins
          }
        },
        children: answerChildren
      });
    }
  }

  const doc = new Document({ sections });
  const rawBuffer = await Packer.toBuffer(doc);
  return patchDocxMathSettings(rawBuffer);
}

module.exports = {
  exportImageExamAstToDocx
};
