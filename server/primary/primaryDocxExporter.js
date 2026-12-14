const JSZip = require('jszip');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  PageBreak,
  ShadingType,
  VerticalAlign,
  Footer,
  PageNumber
} = require('docx');
const { renderVisualSvg } = require('./vectorRenderer');
const { svgToPngBuffer } = require('./svgToPngConverter');

const FONT_NAME = 'Times New Roman';

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
};

const THIN_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '111827' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '111827' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '111827' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '111827' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '374151' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '374151' }
};

const BOX_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '64748B' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '64748B' }
};

function txt(text, opts = {}) {
  return new TextRun({
    text: String(text ?? ''),
    font: {
      ascii: FONT_NAME,
      hAnsi: FONT_NAME,
      cs: FONT_NAME,
      eastAsia: FONT_NAME
    },
    size: opts.size || 24,
    bold: Boolean(opts.bold),
    italics: Boolean(opts.italics),
    color: opts.color || '000000',
    superScript: Boolean(opts.superScript)
  });
}

function stripOptionPrefix(text) {
  return String(text ?? '')
    .trim()
    .replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '')
    .trim();
}

function getOptionText(opt) {
  if (typeof opt === 'string') return stripOptionPrefix(opt);
  if (opt && typeof opt === 'object') return stripOptionPrefix(opt.text ?? opt.label ?? '');
  return stripOptionPrefix(opt ?? '');
}

function getOptionVisual(opt) {
  if (opt && typeof opt === 'object' && opt.visual && opt.visual.type) {
    return opt.visual;
  }
  return null;
}

/**
 * Tạo ảnh PNG sắc nét cho khung điền phép tính [  ] (  ) [  ] = [  ]
 * (Tránh hoàn toàn lỗi font ký tự Unicode ☐ / ◯ bị biến dạng trong Times New Roman!)
 */
function buildEquationBoxesImageRun(rowCount = 1) {
  const rows = Math.max(1, Math.min(4, Number(rowCount) || 1));
  const cols = rows >= 4 ? 2 : 1;
  const rowsPerCol = Math.ceil(rows / cols);
  const cellW = 220;
  const rowH = 44;
  const width = cols === 2 ? 480 : 250;
  const height = rowsPerCol * rowH + 10;

  let inner = '';
  for (let i = 0; i < rows; i += 1) {
    const colIdx = cols === 2 ? i % 2 : 0;
    const rowIdx = cols === 2 ? Math.floor(i / 2) : i;
    const ox = colIdx * (cellW + 24) + 12;
    const oy = rowIdx * rowH + 8;

    inner += `
      <rect x="${ox}" y="${oy}" width="34" height="30" rx="4" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>
      <circle cx="${ox + 58}" cy="${oy + 15}" r="13" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>
      <rect x="${ox + 82}" y="${oy}" width="34" height="30" rx="4" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>
      <text x="${ox + 132}" y="${oy + 21}" text-anchor="middle" font-family="Times New Roman, serif" font-size="22" font-weight="bold" fill="#111827">=</text>
      <rect x="${ox + 148}" y="${oy}" width="34" height="30" rx="4" fill="#ffffff" stroke="#111827" stroke-width="1.6"/>
    `;
  }

  const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#ffffff"/>${inner}</svg>`;
  const png = svgToPngBuffer(svgStr);
  if (!png || !png.buffer) return null;
  return new ImageRun({
    data: png.buffer,
    type: 'png',
    transformation: {
      width: Math.min(440, png.width),
      height: Math.min(180, png.height)
    }
  });
}

/**
 * Chuẩn hóa chuỗi MathExpr ([[frac:a/b]], [[mixed:w|a/b]], cm^2 -> cm²) thành mảng TextRun đẹp trong Word
 */
function mathExprRuns(text, opts = {}) {
  const raw = String(text ?? '')
    .replace(/\[\[mixed:([^|\]]+)\|([^/\]]+)\/([^\]]+)\]\]/g, '$1 $2/$3')
    .replace(/\[\[frac:([^/\]]+)\/([^\]]+)\]\]/g, '$1/$2')
    .replace(/\b(km|hm|dam|dm|cm|mm|m)\^2\b/g, '$1²')
    .replace(/\b(km|dm|cm|mm|m)\^3\b/g, '$1³');

  return [txt(raw, opts)];
}

function visualToImageRun(visual, maxW = 420, maxH = 175) {
  if (!visual || !visual.type) return null;
  const svgString = renderVisualSvg(visual);
  if (!svgString || typeof svgString !== 'string') return null;
  const png = svgToPngBuffer(svgString);
  if (!png || !png.buffer) return null;

  const w = Math.max(1, png.width || 300);
  const h = Math.max(1, png.height || 120);
  const ratio = Math.min(maxW / w, maxH / h, 1);
  return new ImageRun({
    data: png.buffer,
    type: 'png',
    transformation: {
      width: Math.max(24, Math.round(w * ratio)),
      height: Math.max(18, Math.round(h * ratio))
    }
  });
}

function slugify(str) {
  return (
    String(str || 'Bo_De_Tieu_Hoc')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'Bo_De_Tieu_Hoc'
  );
}

function formatSchoolHeader(schoolName) {
  const clean = String(schoolName || '').trim();
  if (!clean) return 'TRƯỜNG TIỂU HỌC ......................................';
  const upper = clean.toUpperCase();
  if (upper.startsWith('TRƯỜNG')) return upper;
  if (upper.startsWith('TIỂU HỌC ') || upper.startsWith('TH ')) return `TRƯỜNG ${upper}`;
  return `TRƯỜNG TIỂU HỌC ${upper}`;
}

function buildExamHeaderBlock(examDoc, overrides = {}) {
  const schoolName = formatSchoolHeader(overrides.schoolName ?? examDoc.meta?.schoolName);
  const academicYear = overrides.academicYear || examDoc.meta?.academicYear || '2026 – 2027';
  const duration = Number(overrides.durationMinutes || examDoc.meta?.durationMinutes) || 40;
  const subjectLabel = examDoc.subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán';
  const titleText = (examDoc.meta?.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ').toUpperCase();

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({ children: [txt(schoolName, { bold: true, size: 22 })], spacing: { after: 60 } }),
              new Paragraph({ children: [txt('Họ và tên: ..................................................', { size: 23 })], spacing: { after: 60 } }),
              new Paragraph({ children: [txt(`Lớp: ${examDoc.grade}.........`, { size: 23 })], spacing: { after: 40 } })
            ]
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(titleText, { bold: true, size: 23 })], spacing: { after: 30 } }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(`ĐỀ SỐ ${examDoc.examNumber || 1}`, { bold: true, size: 24 })], spacing: { after: 30 } }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(`Môn: ${subjectLabel} – Lớp ${examDoc.grade}`, { bold: true, size: 22 })], spacing: { after: 30 } }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(`Năm học: ${academicYear}`, { italics: true, size: 21 })], spacing: { after: 30 } }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(`Thời gian làm bài: ${duration} phút`, { italics: true, size: 21 })] })
            ]
          })
        ]
      })
    ]
  });

  let scoreTable;
  if (examDoc.subject === 'vietnamese') {
    scoreTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: THIN_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Điểm Đọc', { bold: true, size: 21 })] })]
            }),
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Điểm Viết', { bold: true, size: 21 })] })]
            }),
            new TableCell({
              width: { size: 16, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Điểm chung', { bold: true, size: 21 })] })]
            }),
            new TableCell({
              width: { size: 54, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Nhận xét của giáo viên', { bold: true, size: 21 })] })]
            })
          ]
        }),
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ text: '', spacing: { before: 160, after: 160 } })] }),
            new TableCell({ children: [new Paragraph({ text: '', spacing: { before: 160, after: 160 } })] }),
            new TableCell({ children: [new Paragraph({ text: '', spacing: { before: 160, after: 160 } })] }),
            new TableCell({
              children: [
                new Paragraph({ children: [txt('..................................................................................', { size: 20 })], spacing: { before: 40, after: 60 } }),
                new Paragraph({ children: [txt('..................................................................................', { size: 20 })], spacing: { after: 40 } })
              ]
            })
          ]
        })
      ]
    });
  } else {
    scoreTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: THIN_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 22, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Điểm', { bold: true, size: 22 })], spacing: { after: 180 } }),
                new Paragraph({ text: '' })
              ]
            }),
            new TableCell({
              width: { size: 78, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Nhận xét của giáo viên', { bold: true, size: 22 })], spacing: { after: 80 } }),
                new Paragraph({ children: [txt('.............................................................................................................', { size: 21 })], spacing: { after: 60 } }),
                new Paragraph({ children: [txt('.............................................................................................................', { size: 21 })] })
              ]
            })
          ]
        })
      ]
    });
  }

  return [headerTable, new Paragraph({ text: '', spacing: { after: 80 } }), scoreTable];
}

function buildOptionsGrid(options, isImageOptions = false) {
  const letters = ['A', 'B', 'C', 'D'];
  const normalized = (options || []).map((o) => getOptionText(o));
  const count = normalized.length;
  const maxLen = Math.max(...normalized.map((o) => o.length), 0);

  if (count === 3 && maxLen <= 28) {
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: normalized.map((opt, idx) =>
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [
                new Paragraph({
                  children: [txt(`${letters[idx]}. `, { bold: true, size: 23 }), ...mathExprRuns(opt, { size: 23 })],
                  spacing: { after: 40 }
                })
              ]
            })
          )
        })
      ]
    });
  }

  if (count === 4 && maxLen <= 18 && !isImageOptions) {
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: normalized.map((opt, idx) =>
            new TableCell({
              width: { size: 25, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [
                new Paragraph({
                  children: [txt(`${letters[idx]}. `, { bold: true, size: 23 }), ...mathExprRuns(opt, { size: 23 })],
                  spacing: { after: 40 }
                })
              ]
            })
          )
        })
      ]
    });
  }

  if (maxLen <= 44) {
    const rows = [];
    for (let i = 0; i < count; i += 2) {
      rows.push(
        new TableRow({
          children: [0, 1].map((offset) => {
            const idx = i + offset;
            const opt = normalized[idx];
            return new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: opt !== undefined
                ? [
                    new Paragraph({
                      children: [txt(`${letters[idx]}. `, { bold: true, size: 23 }), ...mathExprRuns(opt, { size: 23 })],
                      spacing: { after: 40 }
                    })
                  ]
                : [new Paragraph({ text: '' })]
            });
          })
        })
      );
    }
    return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows });
  }

  // Long options: 1 per line
  return normalized.map(
    (opt, idx) =>
      new Paragraph({
        indent: { left: 260 },
        children: [txt(`${letters[idx]}. `, { bold: true, size: 23 }), ...mathExprRuns(opt, { size: 23 })],
        spacing: { after: 30 }
      })
  );
}

/**
 * Render toàn bộ nội dung 1 Đề Toán (Trang 1: Trắc nghiệm, Trang 2: Tự luận)
 */
function buildMathExamChildren(examDoc, overrides = {}) {
  const children = [...buildExamHeaderBlock(examDoc, overrides)];
  const mcqSec = examDoc.sections?.[0];
  const essaySec = examDoc.sections?.[1];

  // PHẦN I. TRẮC NGHIỆM
  if (mcqSec) {
    children.push(
      new Paragraph({
        children: [txt(mcqSec.title || 'PHẦN I. TRẮC NGHIỆM', { bold: true, size: 24 })],
        spacing: { before: 140, after: 40 }
      })
    );
    if (mcqSec.instruction) {
      children.push(
        new Paragraph({
          children: [txt(mcqSec.instruction, { italics: true, size: 22 })],
          spacing: { after: 80 }
        })
      );
    }

    (mcqSec.items || []).forEach((q, idx) => {
      children.push(
        new Paragraph({
          children: [
            txt(`Câu ${idx + 1}. `, { bold: true, size: 23 }),
            ...mathExprRuns(q.question || '', { size: 23 })
          ],
          spacing: { before: 70, after: 40 }
        })
      );

      if (q.visual) {
        const imgRun = visualToImageRun(q.visual, 420, 145);
        if (imgRun) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [imgRun],
              spacing: { after: 50 }
            })
          );
        }
      }

      const optionVisualList = Array.isArray(q.optionVisuals) && q.optionVisuals.length > 0
        ? q.optionVisuals
        : (q.options || []).some((o) => Boolean(getOptionVisual(o)))
          ? (q.options || []).map((o) => getOptionVisual(o))
          : null;

      if (optionVisualList) {
        const letters = ['A', 'B', 'C', 'D'];
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: optionVisualList.map((ov, oi) => {
                  const run = ov ? visualToImageRun(ov, 110, 82) : null;
                  const optTxt = getOptionText(q.options?.[oi]);
                  return new TableCell({
                    width: { size: 25, type: WidthType.PERCENTAGE },
                    borders: NO_BORDERS,
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: run ? [run] : [txt(optTxt, { size: 22 })],
                        spacing: { after: 30 }
                      }),
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [txt(letters[oi], { bold: true, size: 22 })]
                      })
                    ]
                  });
                })
              })
            ]
          })
        );
      } else {
        const gridOrList = buildOptionsGrid(q.options || []);
        if (Array.isArray(gridOrList)) children.push(...gridOrList);
        else children.push(gridOrList);
      }
    });
  }

  // NGẮT TRANG → PHẦN II. TỰ LUẬN
  if (essaySec) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(
      new Paragraph({
        children: [txt(essaySec.title || 'PHẦN II. TỰ LUẬN', { bold: true, size: 24 })],
        spacing: { after: 90 }
      })
    );

    (essaySec.items || []).forEach((es) => {
      const ptsLabel = `(${String(es.points ?? 1).replace('.', ',')} điểm)`;
      const isWordOrGeo = es.type === 'math_word_problem' || es.type === 'math_geometry_problem';
      const headerPrompt = isWordOrGeo ? '' : (es.prompt || es.instruction || '');

      children.push(
        new Paragraph({
          children: [
            txt(`${es.title || 'Bài'}. `, { bold: true, size: 23 }),
            txt(`${ptsLabel} `, { italics: true, size: 22 }),
            ...(headerPrompt ? mathExprRuns(headerPrompt, { size: 23 }) : [])
          ],
          spacing: { before: 100, after: 60 }
        })
      );

      if (es.visual) {
        const imgRun = visualToImageRun(es.visual, 450, 170);
        if (imgRun) {
          children.push(
            new Paragraph({ alignment: AlignmentType.CENTER, children: [imgRun], spacing: { after: 60 } })
          );
        }
      }

      if (es.type === 'math_calc_grid') {
        const rows = [];
        for (let i = 0; i < (es.items || []).length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = es.items[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [new Paragraph({ children: mathExprRuns(`${it.expr} = .............`, { size: 23 }), spacing: { after: 55 } })]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (es.type === 'math_number_strip') {
        const stripList = es.strips || es.rows || [];
        stripList.forEach((rowVals) => {
          children.push(
            new Table({
              width: { size: 92, type: WidthType.PERCENTAGE },
              alignment: AlignmentType.CENTER,
              borders: THIN_BORDERS,
              rows: [
                new TableRow({
                  children: rowVals.map((val) =>
                    new TableCell({
                      verticalAlign: VerticalAlign.CENTER,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          children: [txt(val === null || val === undefined ? ' ' : String(val), { bold: true, size: 24 })],
                          spacing: { before: 60, after: 60 }
                        })
                      ]
                    })
                  )
                })
              ]
            })
          );
          children.push(new Paragraph({ text: '', spacing: { after: 50 } }));
        });
      } else if (es.type === 'math_compare') {
        const rows = [];
        for (let i = 0; i < (es.items || []).length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = es.items[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [
                        new Paragraph({
                          children: [
                            txt(`${it.label || ''} `, { bold: true, size: 23 }),
                            ...mathExprRuns(`${it.left}   ........   ${it.right}`, { size: 23 })
                          ],
                          spacing: { after: 55 }
                        })
                      ]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (es.type === 'math_matching') {
        const leftList = es.leftItems || (es.pairs || []).map((p) => p.left);
        const rightList = es.rightItems || es.rightRow || (es.pairs || []).map((p) => p.right);
        children.push(
          new Table({
            width: { size: 96, type: WidthType.PERCENTAGE },
            alignment: AlignmentType.CENTER,
            borders: NO_BORDERS,
            rows: [
              new TableRow({
                children: leftList.map((val) =>
                  new TableCell({
                    borders: BOX_BORDERS,
                    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: mathExprRuns(val, { bold: true, size: 23 }), spacing: { before: 50, after: 50 } })]
                  })
                )
              }),
              new TableRow({
                children: leftList.map(() =>
                  new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '', spacing: { before: 160, after: 160 } })] })
                )
              }),
              new TableRow({
                children: rightList.map((val) =>
                  new TableCell({
                    borders: BOX_BORDERS,
                    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: mathExprRuns(val, { bold: true, size: 23 }), spacing: { before: 50, after: 50 } })]
                  })
                )
              })
            ]
          })
        );
      } else if (es.type === 'math_missing_operand') {
        const rows = [];
        for (let i = 0; i < (es.items || []).length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = es.items[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [
                        new Paragraph({
                          children: [
                            txt(`${it.label || ''} `, { bold: true, size: 23 }),
                            ...mathExprRuns(String(it.template || '').replace(/\[ \]/g, ' ...... '), { size: 23 })
                          ],
                          spacing: { after: 55 }
                        })
                      ]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (es.type === 'math_sort_numbers') {
        children.push(
          new Paragraph({
            children: [txt('a) Theo thứ tự từ bé đến lớn: ........................................................................', { size: 23 })],
            spacing: { after: 50 }
          }),
          new Paragraph({
            children: [txt('b) Theo thứ tự từ lớn đến bé: ........................................................................', { size: 23 })],
            spacing: { after: 50 }
          })
        );
      } else if (es.type === 'math_count_shapes') {
        children.push(
          new Paragraph({
            children: [
              txt(
                es.template ||
                  'Hình bên có: ......... hình vuông;   ......... hình tròn;   ......... hình tam giác;   ......... hình chữ nhật.',
                { size: 23 }
              )
            ],
            spacing: { after: 60 }
          })
        );
      } else if (es.type === 'math_fact_family') {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [txt((es.numbers || []).map((n) => `[ ${n} ]`).join('      '), { bold: true, size: 25 })],
            spacing: { after: 70 }
          })
        );
        const eqRun = buildEquationBoxesImageRun(es.rowCount || 4);
        if (eqRun) {
          children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [eqRun], spacing: { after: 60 } }));
        }
      } else if (es.type === 'math_picture_equation') {
        if (es.caption) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [txt(es.caption, { italics: true, size: 22 })],
              spacing: { after: 50 }
            })
          );
        }
        const eqRun = buildEquationBoxesImageRun(1);
        if (eqRun) {
          children.push(
            new Paragraph({ alignment: AlignmentType.CENTER, children: [eqRun], spacing: { before: 40, after: 70 } })
          );
        }
      } else if (es.type === 'math_number_bond') {
        if (es.exampleCaption) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [txt(es.exampleCaption, { italics: true, size: 22 })],
              spacing: { after: 50 }
            })
          );
        }
        const bondItems = es.items || [];
        const rows = [];
        for (let i = 0; i < bondItems.length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = bondItems[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [
                        new Paragraph({
                          children: mathExprRuns(it.text || it.prompt || '', { size: 23 }),
                          spacing: { after: 55 }
                        })
                      ]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (es.type === 'math_spatial_fill' || es.type === 'math_count_solids') {
        (es.items || []).forEach((it) => {
          children.push(
            new Paragraph({
              indent: { left: 220 },
              children: [
                txt(`${it.label || ''} `, { bold: true, size: 23 }),
                ...mathExprRuns(it.text || it.prompt || '', { size: 23 })
              ],
              spacing: { after: 45 }
            })
          );
        });
      } else if (es.type === 'math_vertical_calc') {
        const items = es.items || [];
        const cols = items.map(
          (it) =>
            new TableCell({
              width: { size: Math.floor(100 / Math.max(1, items.length)), type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: mathExprRuns(`${it.label ? it.label + ' ' : ''}${it.a} ${it.op} ${it.b}`, { bold: true, size: 23 }),
                  spacing: { after: 360 }
                }),
                new Paragraph({ text: '' })
              ]
            })
        );
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows: [new TableRow({ children: cols })] }));
      } else if (es.type === 'math_expression_value') {
        const rows = [];
        for (let i = 0; i < (es.items || []).length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = es.items[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [
                        new Paragraph({
                          children: [txt(`${it.label || ''} `, { bold: true, size: 23 }), ...mathExprRuns(it.expr, { size: 23 })],
                          spacing: { after: 55 }
                        }),
                        new Paragraph({ children: [txt('= ............................................', { size: 22 })], spacing: { after: 55 } }),
                        new Paragraph({ children: [txt('= ............................................', { size: 22 })], spacing: { after: 70 } })
                      ]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (es.type === 'math_unit_convert') {
        const rows = [];
        for (let i = 0; i < (es.items || []).length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = es.items[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [
                        new Paragraph({
                          children: [
                            txt(`${it.label || ''} `, { bold: true, size: 23 }),
                            ...mathExprRuns(`${it.leftExpr} = ............... ${it.targetUnit}`, { size: 23 })
                          ],
                          spacing: { after: 55 }
                        })
                      ]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (es.type === 'math_word_problem' || es.type === 'math_geometry_problem') {
        const probText = es.prompt || es.problemText || '';
        if (probText) {
          children.push(
            new Paragraph({
              children: mathExprRuns(probText, { size: 23 }),
              spacing: { after: 60 }
            })
          );
        }
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [txt('Bài giải', { bold: true, italics: true, size: 23 })],
            spacing: { after: 40 }
          })
        );
        const lines = Math.max(4, Number(es.solutionLines || es.answerLines) || 6);
        const ruledRun = visualToImageRun({ type: 'ruled_writing_lines', lineCount: lines, lineGap: 26, width: 520 }, 465, 220);
        if (ruledRun) {
          children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [ruledRun], spacing: { after: 60 } }));
        }
      } else if (es.type === 'math_chart_analysis') {
        (es.subQuestions || []).forEach((sq) => {
          children.push(
            new Paragraph({
              indent: { left: 180 },
              children: [
                txt(`${sq.label || ''} `, { bold: true, size: 23 }),
                ...mathExprRuns(`${sq.question || sq.prompt || ''} ..................................................`, { size: 23 })
              ],
              spacing: { after: 55 }
            })
          );
        });
      }
    });
  }

  return children;
}

const DEFAULT_VIET_SCORING = {
  1: { readAloud: 7, readComprehension: 3, readingTotal: 10, writingTotal: 10, targetWpm: '25–35 tiếng/phút' },
  2: { readAloud: 4, readComprehension: 6, readingTotal: 10, writingTotal: 10, targetWpm: '40–60 tiếng/phút' },
  3: { readAloud: 3, readComprehension: 7, readingTotal: 10, writingTotal: 10, targetWpm: '60–70 tiếng/phút' },
  4: { readAloud: 3, readComprehension: 7, readingTotal: 10, writingTotal: 10, targetWpm: '80–90 tiếng/phút' },
  5: { readAloud: 3, readComprehension: 7, readingTotal: 10, writingTotal: 10, targetWpm: '90–100 tiếng/phút' }
};

function fmtPtsVN(val, fallback = 1) {
  const num = Number(val);
  const safe = Number.isFinite(num) && num >= 0 ? num : fallback;
  return String(Number(safe.toFixed(2))).replace('.', ',');
}

function getSafeVietScoringDoc(examDoc) {
  const g = Math.min(5, Math.max(1, Number(examDoc?.grade) || 1));
  const def = DEFAULT_VIET_SCORING[g] || DEFAULT_VIET_SCORING[1];
  const sc = examDoc?.scoring || {};
  return {
    readComprehension: Number.isFinite(Number(sc.readComprehension)) ? Number(sc.readComprehension) : def.readComprehension,
    readAloud: Number.isFinite(Number(sc.readAloud)) ? Number(sc.readAloud) : def.readAloud,
    readingTotal: Number.isFinite(Number(sc.readingTotal)) ? Number(sc.readingTotal) : def.readingTotal,
    writingTotal: Number.isFinite(Number(sc.writingTotal)) ? Number(sc.writingTotal) : def.writingTotal,
    targetWpm: def.targetWpm
  };
}

function sanitizeVietTitle(raw, fallback) {
  const s = String(raw || '').trim();
  if (!s || /undefined|nan/i.test(s)) return fallback;
  return s;
}

/**
 * Render toàn bộ nội dung 1 Đề Tiếng Việt (Trang 1: A. Đọc hiểu, Trang 2: B. Kiểm tra Viết)
 */
function buildVietnameseExamChildren(examDoc, overrides = {}) {
  const children = [...buildExamHeaderBlock(examDoc, overrides)];
  const readingSec = examDoc.sections?.[0];
  const writingSec = examDoc.sections?.[1];
  const safeSc = getSafeVietScoringDoc(examDoc);
  const readingTitle = sanitizeVietTitle(
    readingSec?.title,
    `A. KIỂM TRA ĐỌC (${fmtPtsVN(safeSc.readComprehension)} điểm đọc hiểu + ${fmtPtsVN(safeSc.readAloud)} điểm đọc thành tiếng)`
  );
  const writingTitle = sanitizeVietTitle(
    writingSec?.title,
    `B. KIỂM TRA VIẾT (${fmtPtsVN(safeSc.writingTotal)} điểm)`
  );

  // A. KIỂM TRA ĐỌC
  if (readingSec) {
    children.push(
      new Paragraph({
        children: [txt(readingTitle, { bold: true, size: 24 })],
        spacing: { before: 120, after: 70 }
      })
    );

    const p = readingSec.passage || {};
    const illusRun = p.visual ? visualToImageRun(p.visual, 145, 130) : null;

    const passageParagraphs = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [txt(p.title || 'Bài đọc', { bold: true, size: 24 })],
        spacing: { after: 60 }
      }),
      ...(p.paragraphs || []).map(
        (para) =>
          new Paragraph({
            indent: { firstLine: 360 },
            children: [txt(para, { size: 23 })],
            spacing: { after: 55, line: 276 }
          })
      ),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [txt(p.author || '', { italics: true, size: 21 })],
        spacing: { after: 40 }
      })
    ];

    if (illusRun) {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: BOX_BORDERS,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 73, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 80, bottom: 80, left: 120, right: 100 },
                  children: passageParagraphs
                }),
                new TableCell({
                  width: { size: 27, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  verticalAlign: VerticalAlign.CENTER,
                  margins: { top: 80, bottom: 80, left: 60, right: 80 },
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [illusRun] })]
                })
              ]
            })
          ]
        })
      );
    } else {
      children.push(...passageParagraphs);
    }

    children.push(
      new Paragraph({
        children: [txt('Dựa vào bài đọc trên, khoanh vào chữ cái đặt trước câu trả lời đúng và thực hiện yêu cầu:', { italics: true, size: 22 })],
        spacing: { before: 90, after: 60 }
      })
    );

    (readingSec.mcqs || []).forEach((q, idx) => {
      const ptsStr = `(${String(q.points ?? 1).replace('.', ',')} điểm)`;
      children.push(
        new Paragraph({
          children: [
            txt(`Câu ${idx + 1}. `, { bold: true, size: 23 }),
            txt(`${ptsStr} `, { italics: true, size: 21 }),
            txt(q.question || '', { size: 23 })
          ],
          spacing: { before: 60, after: 35 }
        })
      );
      const gridOrList = buildOptionsGrid(q.options || []);
      if (Array.isArray(gridOrList)) children.push(...gridOrList);
      else children.push(gridOrList);
    });

    (readingSec.openQuestions || []).forEach((oq) => {
      const ptsStr = `(${String(oq.points ?? 1).replace('.', ',')} điểm)`;
      children.push(
        new Paragraph({
          children: [
            txt(`Câu ${oq.index}. `, { bold: true, size: 23 }),
            txt(`${ptsStr} `, { italics: true, size: 21 }),
            txt(oq.question || '', { size: 23 })
          ],
          spacing: { before: 80, after: 45 }
        })
      );

      const writingGridVisual =
        oq.lineStyle === 'oly_4'
          ? { type: 'oly_grid', rows: Math.max(2, Number(oq.lineCount) || 2), cols: 16 }
          : { type: 'ruled_writing_lines', lineCount: Math.max(2, Number(oq.lineCount) || 3), lineGap: 26, width: 520 };
      const gridRun = visualToImageRun(writingGridVisual, 465, 160);
      if (gridRun) {
        children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [gridRun], spacing: { after: 50 } }));
      }
    });
  }

  // NGẮT TRANG → B. KIỂM TRA VIẾT
  if (writingSec) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(
      new Paragraph({
        children: [txt(writingTitle, { bold: true, size: 24 })],
        spacing: { after: 90 }
      })
    );

    (writingSec.items || []).forEach((blk) => {
      const ptsStr = `(${String(blk.points ?? 1).replace('.', ',')} điểm)`;
      children.push(
        new Paragraph({
          children: [txt(`${blk.title} `, { bold: true, size: 23 }), txt(ptsStr, { italics: true, size: 22 })],
          spacing: { before: 90, after: 50 }
        })
      );

      if (blk.type === 'viet_copy_writing') {
        if (blk.instruction) {
          children.push(new Paragraph({ children: [txt(blk.instruction, { italics: true, size: 22 })], spacing: { after: 50 } }));
        }
        // Khung màu kem chứa đoạn tập chép
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: BOX_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    shading: { type: ShadingType.SOLID, color: 'FFFBEB', fill: 'FFFBEB' },
                    margins: { top: 80, bottom: 80, left: 140, right: 140 },
                    children: [
                      ...(blk.copyTitle
                        ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(blk.copyTitle, { bold: true, size: 23 })], spacing: { after: 40 } })]
                        : []),
                      new Paragraph({ indent: { firstLine: 320 }, children: [txt(blk.copyText || '', { size: 23 })], spacing: { line: 276 } })
                    ]
                  })
                ]
              })
            ]
          })
        );
        children.push(new Paragraph({ text: '', spacing: { after: 60 } }));
        const olyRun = visualToImageRun({ type: 'oly_grid', rows: blk.olyRows || 5, cols: blk.olyCols || 16 }, 465, 220);
        if (olyRun) {
          children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [olyRun], spacing: { after: 70 } }));
        }
      } else if (blk.type === 'viet_orthography_blank') {
        const items = blk.items || [];
        const rows = [];
        for (let i = 0; i < items.length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = items[i + off];
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [new Paragraph({ children: [txt(`•  ${it.prompt}`, { size: 23 })], spacing: { after: 50 } })]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (blk.type === 'viet_choose_rhyme') {
        const items = blk.items || [];
        const rows = [];
        for (let i = 0; i < items.length; i += 2) {
          rows.push(
            new TableRow({
              children: [0, 1].map((off) => {
                const it = items[i + off];
                const choiceStr = Array.isArray(it?.choices) ? `(${it.choices.join(' / ')})` : '';
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: it
                    ? [new Paragraph({ children: [txt(`•  ${it.prompt}  `, { size: 23 }), txt(choiceStr, { italics: true, size: 22 })], spacing: { after: 50 } })]
                    : [new Paragraph({ text: '' })]
                });
              })
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (blk.type === 'viet_match_sentences') {
        const left = blk.left || [];
        const right = blk.right || [];
        const n = Math.max(left.length, right.length);
        const rows = [];
        for (let i = 0; i < n; i += 1) {
          rows.push(
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 42, type: WidthType.PERCENTAGE },
                  borders: BOX_BORDERS,
                  margins: { top: 60, bottom: 60, left: 90, right: 90 },
                  children: [new Paragraph({ children: [txt(left[i] || '', { size: 22 })] })]
                }),
                new TableCell({
                  width: { size: 16, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: [new Paragraph({ text: '' })]
                }),
                new TableCell({
                  width: { size: 42, type: WidthType.PERCENTAGE },
                  borders: BOX_BORDERS,
                  margins: { top: 60, bottom: 60, left: 90, right: 90 },
                  children: [new Paragraph({ children: [txt(right[i] || '', { size: 22 })] })]
                })
              ]
            })
          );
        }
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows }));
      } else if (blk.type === 'viet_dictation_blank') {
        if (blk.instruction) {
          children.push(new Paragraph({ children: [txt(blk.instruction, { italics: true, size: 22 })], spacing: { after: 55 } }));
        }
        const dictVisual =
          blk.lineStyle === 'oly_4'
            ? { type: 'oly_grid', rows: Math.min(8, Number(blk.lineCount) || 6), cols: 16 }
            : { type: 'ruled_writing_lines', lineCount: Math.max(5, Number(blk.lineCount) || 8), lineGap: 26, width: 520 };
        const run = visualToImageRun(dictVisual, 465, 260);
        if (run) {
          children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [run], spacing: { after: 70 } }));
        }
      } else if (blk.type === 'viet_essay_prompt') {
        if (Array.isArray(blk.choices) && blk.choices.length > 1) {
          blk.choices.forEach((ch, ci) => {
            children.push(
              new Paragraph({
                children: [txt(`Đề ${ci + 1}: `, { bold: true, size: 23 }), txt(ch, { size: 23 })],
                spacing: { after: 40 }
              })
            );
          });
        } else if (blk.prompt) {
          children.push(new Paragraph({ children: [txt(blk.prompt, { size: 23 })], spacing: { after: 45 } }));
        }

        if (Array.isArray(blk.hints) && blk.hints.length > 0) {
          children.push(new Paragraph({ children: [txt('Gợi ý:', { bold: true, italics: true, size: 22 })], spacing: { after: 30 } }));
          blk.hints.forEach((h) => {
            children.push(new Paragraph({ indent: { left: 260 }, children: [txt(`– ${h}`, { italics: true, size: 21 })], spacing: { after: 25 } }));
          });
        }

        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [txt('Bài làm', { bold: true, size: 23 })],
            spacing: { before: 70, after: 45 }
          })
        );
        const totalLines = Math.max(6, Number(blk.lineCount) || 12);
        // Nếu quá nhiều dòng (>12), tách thành 2 block PNG để chữ sắc nét vừa trang A4
        const chunk1 = Math.min(12, totalLines);
        const chunk2 = totalLines - chunk1;
        const r1 = visualToImageRun({ type: 'ruled_writing_lines', lineCount: chunk1, lineGap: 25, width: 520 }, 465, 340);
        if (r1) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [r1], spacing: { after: 30 } }));
        if (chunk2 > 0) {
          const r2 = visualToImageRun({ type: 'ruled_writing_lines', lineCount: chunk2, lineGap: 25, width: 520 }, 465, 340);
          if (r2) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [r2], spacing: { after: 40 } }));
        }
      }
    });
  }

  return children;
}

function buildTeacherReadingSlipsChildren(exams) {
  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [txt('PHIẾU KIỂM TRA ĐỌC THÀNH TIẾNG (DÀNH CHO GIÁO VIÊN)', { bold: true, size: 26 })],
      spacing: { after: 140 }
    })
  ];

  exams.forEach((ex, idx) => {
    const slip = ex.teacherPack?.readingSlip;
    if (!slip) return;
    if (idx > 0) children.push(new Paragraph({ text: '', spacing: { before: 120 } }));

    const safeSc = getSafeVietScoringDoc(ex);
    const slipPts = fmtPtsVN(slip.points, safeSc.readAloud);
    const slipWpm =
      slip.targetWpm && !/undefined/i.test(String(slip.targetWpm))
        ? String(slip.targetWpm)
        : safeSc.targetWpm;

    children.push(
      new Paragraph({
        children: [
          txt(`ĐỀ SỐ ${ex.examNumber} – Lớp ${ex.grade} `, { bold: true, size: 24 }),
          txt(`(${slipPts} điểm • Tốc độ chuẩn: ${slipWpm})`, { italics: true, size: 22 })
        ],
        spacing: { after: 60 }
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: THIN_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                margins: { top: 80, bottom: 80, left: 140, right: 140 },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(slip.title || '', { bold: true, size: 24 })], spacing: { after: 50 } }),
                  ...String(slip.excerpt || '')
                    .split('\n')
                    .filter(Boolean)
                    .map((line) => new Paragraph({ indent: { firstLine: 320 }, children: [txt(line, { size: 23 })], spacing: { after: 45 } })),
                  new Paragraph({ alignment: AlignmentType.RIGHT, children: [txt(slip.author || '', { italics: true, size: 21 })], spacing: { after: 60 } }),
                  new Paragraph({ children: [txt('Câu hỏi vấn đáp: ', { bold: true, size: 22 }), txt(slip.oralQuestion || '', { size: 22 })], spacing: { after: 35 } }),
                  new Paragraph({ children: [txt('Gợi ý trả lời: ', { bold: true, italics: true, size: 21 }), txt(slip.oralAnswer || '', { italics: true, size: 21 })], spacing: { after: 50 } }),
                  ...(slip.scoringGuide || []).map((g) => {
                    const cleanGuide = String(g || '')
                      .replace(/undefined/gi, slipWpm)
                      .replace(/NaN/gi, fmtPtsVN(safeSc.readAloud * 0.25));
                    return new Paragraph({ children: [txt(`• ${cleanGuide}`, { size: 20 })], spacing: { after: 20 } });
                  })
                ]
              })
            ]
          })
        ]
      })
    );
  });

  return children;
}

function buildTeacherDictationSlipsChildren(exams) {
  const withDict = exams.filter((e) => e.teacherPack?.dictationSlip);
  if (withDict.length === 0) return [];

  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [txt('PHIẾU ĐỌC CHÍNH TẢ (NGHE – VIẾT) DÀNH CHO GIÁO VIÊN', { bold: true, size: 26 })],
      spacing: { after: 140 }
    })
  ];

  withDict.forEach((ex) => {
    const d = ex.teacherPack.dictationSlip;
    children.push(
      new Paragraph({
        children: [txt(`ĐỀ SỐ ${ex.examNumber} – Lớp ${ex.grade} (${d.wordCount} chữ)`, { bold: true, size: 24 })],
        spacing: { before: 100, after: 50 }
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: THIN_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                margins: { top: 80, bottom: 80, left: 140, right: 140 },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(d.title || '', { bold: true, size: 23 })], spacing: { after: 50 } }),
                  new Paragraph({ indent: { firstLine: 320 }, children: [txt(d.text || '', { size: 23 })], spacing: { after: 50, line: 276 } }),
                  new Paragraph({ alignment: AlignmentType.RIGHT, children: [txt(d.author || '', { italics: true, size: 21 })], spacing: { after: 40 } }),
                  new Paragraph({ children: [txt(`Lưu ý GV: ${d.teacherNote || ''}`, { italics: true, size: 20 })] })
                ]
              })
            ]
          })
        ]
      })
    );
  });

  return children;
}

function buildAnswerKeyAndMatrixChildren(exams) {
  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [txt('ĐÁP ÁN, HƯỚNG DẪN CHẤM & MA TRẬN (TT 27 & TT 89/2026)', { bold: true, size: 26 })],
      spacing: { after: 140 }
    })
  ];

  exams.forEach((ex, idx) => {
    if (idx > 0) children.push(new Paragraph({ children: [new PageBreak()] }));
    const subjLabel = ex.subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán';
    children.push(
      new Paragraph({
        children: [txt(`ĐÁP ÁN ĐỀ SỐ ${ex.examNumber} – Môn ${subjLabel} Lớp ${ex.grade}`, { bold: true, size: 24 })],
        spacing: { after: 80 }
      })
    );

    if (ex.subject === 'math') {
      const ak = ex.answerKey || {};
      const mcqList = ak.mcqAnswers || [];
      if (mcqList.length > 0) {
        children.push(
          new Paragraph({ children: [txt('I. TRẮC NGHIỆM:', { bold: true, size: 23 })], spacing: { after: 50 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: THIN_BORDERS,
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Câu', { bold: true, size: 21 })] })] }),
                  ...mcqList.map((m) => new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(String(m.index), { bold: true, size: 21 })] })] }))
                ]
              }),
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt('Đáp án', { bold: true, size: 21 })] })] }),
                  ...mcqList.map((m) => new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(m.letter, { bold: true, size: 22 })] })] }))
                ]
              })
            ]
          })
        );
      }
      children.push(new Paragraph({ children: [txt('II. TỰ LUẬN:', { bold: true, size: 23 })], spacing: { before: 90, after: 50 } }));
      (ak.essayAnswers || []).forEach((ea) => {
        children.push(
          new Paragraph({
            children: [txt(`${ea.title} (${String(ea.points).replace('.', ',')}đ):`, { bold: true, size: 22 })],
            spacing: { before: 40, after: 25 }
          })
        );
        (ea.lines || []).forEach((ln) => {
          children.push(new Paragraph({ indent: { left: 260 }, children: mathExprRuns(`– ${ln}`, { size: 22 }), spacing: { after: 20 } }));
        });
      });
    } else {
      const ak = ex.answerKey || {};
      children.push(new Paragraph({ children: [txt('A. ĐỌC HIỂU:', { bold: true, size: 23 })], spacing: { after: 45 } }));
      (ak.readingMcqs || []).forEach((m) => {
        children.push(
          new Paragraph({
            indent: { left: 200 },
            children: [txt(`Câu ${m.index} (${String(m.points).replace('.', ',')}đ): `, { bold: true, size: 22 }), txt(`${m.letter}. ${m.text}`, { size: 22 })],
            spacing: { after: 25 }
          })
        );
      });
      (ak.readingOpen || []).forEach((oq) => {
        children.push(
          new Paragraph({
            indent: { left: 200 },
            children: [txt(`Câu ${oq.index} (${String(oq.points).replace('.', ',')}đ): `, { bold: true, size: 22 }), txt(oq.sampleAnswer || '', { size: 22 })],
            spacing: { after: 35 }
          })
        );
      });

      children.push(new Paragraph({ children: [txt('B. KIỂM TRA VIẾT:', { bold: true, size: 23 })], spacing: { before: 70, after: 45 } }));
      (ak.writing || []).forEach((w) => {
        children.push(new Paragraph({ children: [txt(`${w.title} (${String(w.points).replace('.', ',')}đ):`, { bold: true, size: 22 })], spacing: { after: 25 } }));
        (w.lines || []).forEach((ln) => {
          children.push(new Paragraph({ indent: { left: 240 }, children: [txt(ln, { size: 22 })], spacing: { after: 20 } }));
        });
      });
    }

    // Ma trận nhận thức TT27 (M1 / M2 / M3)
    const cm = ex.cognitiveMatrix;
    if (cm && Array.isArray(cm.strands) && cm.strands.length > 0) {
      children.push(
        new Paragraph({ children: [txt('MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ (THEO TT 27 & TT 89/2026):', { bold: true, size: 22 })], spacing: { before: 110, after: 50 } }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: THIN_BORDERS,
          rows: [
            new TableRow({
              children: ['Mạch kiến thức / Kĩ năng', 'Mức 1 (Biết)', 'Mức 2 (Hiểu)', 'Mức 3 (Vận dụng)', 'Tổng điểm'].map((h) =>
                new TableCell({
                  shading: { type: ShadingType.SOLID, color: 'F1F5F9', fill: 'F1F5F9' },
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(h, { bold: true, size: 20 })] })]
                })
              )
            }),
            ...cm.strands.map((st) => {
              const rowSum = Number(((st.m1 || 0) + (st.m2 || 0) + (st.m3 || 0)).toFixed(2));
              return new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [txt(st.name, { size: 20 })] })] }),
                  ...[st.m1 || 0, st.m2 || 0, st.m3 || 0, rowSum].map((v) =>
                    new TableCell({
                      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(String(v).replace('.', ','), { size: 20 })] })]
                    })
                  )
                ]
              });
            }),
            new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ children: [txt('TỔNG CỘNG', { bold: true, size: 20 })] })] }),
                ...[
                  cm.levels?.m1 || 0,
                  cm.levels?.m2 || 0,
                  cm.levels?.m3 || 0,
                  Number(((cm.levels?.m1 || 0) + (cm.levels?.m2 || 0) + (cm.levels?.m3 || 0)).toFixed(2))
                ].map((v) =>
                  new TableCell({
                    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [txt(String(v).replace('.', ','), { bold: true, size: 20 })] })]
                  })
                )
              ]
            })
          ]
        })
      );
    }
  });

  return children;
}

function wrapA4Document(children) {
  return new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 chuẩn (twips)
            margin: { top: 850, bottom: 850, left: 960, right: 850 }
          }
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [txt('Trang ', { size: 18, italics: true }), new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: 18 })]
              })
            ]
          })
        },
        children
      }
    ]
  });
}

async function buildSinglePrimaryExamDocx(examDoc, overrides = {}) {
  const children =
    examDoc.subject === 'vietnamese'
      ? buildVietnameseExamChildren(examDoc, overrides)
      : buildMathExamChildren(examDoc, overrides);
  const doc = wrapA4Document(children);
  return Packer.toBuffer(doc);
}

/**
 * Xuất trọn bộ đề Tiểu học theo 2 chế độ:
 * - 'zip': Gồm từng file De_So_01.docx .. De_So_N.docx + Phieu_Doc_Thanh_Tieng_GV.docx + Phieu_Chinh_Ta_GV.docx + Dap_An_Va_Huong_Dan_Cham.docx
 * - 'merged_docx': 1 file .docx gộp toàn bộ các đề + phiếu GV + đáp án & ma trận
 */
async function exportPrimaryExamsBundle({
  exams = [],
  title = 'Bo_De_Tieu_Hoc',
  exportMode = 'zip',
  overrides = {}
}) {
  if (!Array.isArray(exams) || exams.length === 0) {
    throw new Error('Không có đề nào để xuất file.');
  }
  const baseSlug = slugify(title);
  const isViet = exams[0].subject === 'vietnamese';

  if (exportMode === 'merged_docx') {
    const mergedChildren = [];
    exams.forEach((ex, idx) => {
      if (idx > 0) mergedChildren.push(new Paragraph({ children: [new PageBreak()] }));
      const part = isViet
        ? buildVietnameseExamChildren(ex, overrides)
        : buildMathExamChildren(ex, overrides);
      mergedChildren.push(...part);
    });

    if (isViet) {
      mergedChildren.push(new Paragraph({ children: [new PageBreak()] }));
      mergedChildren.push(...buildTeacherReadingSlipsChildren(exams));
      const dictChildren = buildTeacherDictationSlipsChildren(exams);
      if (dictChildren.length > 0) {
        mergedChildren.push(new Paragraph({ children: [new PageBreak()] }));
        mergedChildren.push(...dictChildren);
      }
    }

    mergedChildren.push(new Paragraph({ children: [new PageBreak()] }));
    mergedChildren.push(...buildAnswerKeyAndMatrixChildren(exams));

    const buffer = await Packer.toBuffer(wrapA4Document(mergedChildren));
    return {
      buffer,
      fileName: `${baseSlug}_Gop_${exams.length}_De.docx`,
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
  }

  // Default: ZIP Bundle
  const zip = new JSZip();
  for (let i = 0; i < exams.length; i += 1) {
    const ex = exams[i];
    const numStr = String(ex.examNumber || i + 1).padStart(2, '0');
    const examBuf = await buildSinglePrimaryExamDocx(ex, overrides);
    zip.file(`De_So_${numStr}.docx`, examBuf);
  }

  if (isViet) {
    const readBuf = await Packer.toBuffer(wrapA4Document(buildTeacherReadingSlipsChildren(exams)));
    zip.file('Phieu_Doc_Thanh_Tieng_GV.docx', readBuf);

    const dictChildren = buildTeacherDictationSlipsChildren(exams);
    if (dictChildren.length > 0) {
      const dictBuf = await Packer.toBuffer(wrapA4Document(dictChildren));
      zip.file('Phieu_Chinh_Ta_GV.docx', dictBuf);
    }
  }

  const answerBuf = await Packer.toBuffer(wrapA4Document(buildAnswerKeyAndMatrixChildren(exams)));
  zip.file('Dap_An_Va_Huong_Dan_Cham.docx', answerBuf);

  const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return {
    buffer: zipBuffer,
    fileName: `${baseSlug}_${exams.length}_De.zip`,
    contentType: 'application/zip'
  };
}

module.exports = {
  buildSinglePrimaryExamDocx,
  exportPrimaryExamsBundle
};
