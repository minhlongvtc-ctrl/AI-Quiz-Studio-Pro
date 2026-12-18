const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const XLSX = require('xlsx');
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
  Footer,
  PageNumber,
  UnderlineType
} = require('docx');
const env = require('../config/env');
const { queryOne } = require('../db/database');
const { readImageDimensions } = require('../routes/media.routes');
const {
  normalizeQuestionOptions,
  shuffleWithSeed,
  shuffleOptions
} = require('./antiCheatShuffle');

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
  top: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '000000' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '444444' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '444444' }
};

const LEVEL_META = {
  tieu_hoc: {
    label: 'Tiểu học',
    defaultGoverning: 'PHÒNG GIÁO DỤC VÀ ĐÀO TẠO',
    schoolPrefix: 'TRƯỜNG TIỂU HỌC'
  },
  thcs: {
    label: 'Trung học cơ sở',
    defaultGoverning: 'PHÒNG GIÁO DỤC VÀ ĐÀO TẠO',
    schoolPrefix: 'TRƯỜNG THCS'
  },
  thpt: {
    label: 'Trung học phổ thông',
    defaultGoverning: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
    schoolPrefix: 'TRƯỜNG THPT'
  },
  dai_hoc: {
    label: 'Đại học / Cao đẳng',
    defaultGoverning: 'BỘ GIÁO DỤC VÀ ĐÀO TẠO',
    schoolPrefix: ''
  }
};

function txt(text, opts = {}) {
  return new TextRun({
    text: String(text ?? ''),
    font: FONT_NAME,
    size: opts.size || 24,
    bold: Boolean(opts.bold),
    italics: Boolean(opts.italics),
    underline: opts.underline ? { type: UnderlineType.SINGLE } : undefined
  });
}

function slugifyFileName(str) {
  return (
    String(str || 'Bo_De_Thi')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'Bo_De_Thi'
  );
}

function formatSchoolDisplay(schoolName, educationLevel) {
  const clean = String(schoolName || '').trim();
  const meta = LEVEL_META[educationLevel] || LEVEL_META.thpt;
  if (!clean) return meta.schoolPrefix || 'TRƯỜNG HỌC';
  const upper = clean.toUpperCase();
  if (
    upper.startsWith('TRƯỜNG') ||
    upper.startsWith('HỌC VIỆN') ||
    upper.startsWith('ĐẠI HỌC') ||
    upper.startsWith('CAO ĐẲNG')
  ) {
    return upper;
  }
  if (
    upper.startsWith('THPT ') ||
    upper.startsWith('THCS ') ||
    upper.startsWith('TIỂU HỌC ')
  ) {
    return `TRƯỜNG ${upper}`;
  }
  return meta.schoolPrefix ? `${meta.schoolPrefix} ${upper}` : upper;
}

/**
 * Tải buffer ảnh từ /api/media/<id> (PostgreSQL BYTEA với fallback đĩa cục bộ) hoặc data:image/... để nhúng vào Word (.docx)
 */
async function loadImageForDocx(imageRef) {
  const ref = String(imageRef || '').trim();
  if (!ref) return null;

  try {
    // Case 1: /api/media/<id> (hỗ trợ cả URL có kèm ?token=...)
    const mediaMatch = ref.match(/\/api\/media\/([A-Za-z0-9_-]+)/);
    if (mediaMatch) {
      const row = await queryOne(
        'SELECT file_data, file_name, mime_type, width, height FROM media_assets WHERE id = $1',
        [mediaMatch[1]]
      );
      if (!row) return null;
      let buffer = null;
      if (row.file_data) {
        buffer = Buffer.isBuffer(row.file_data) ? row.file_data : Buffer.from(row.file_data);
      } else if (row.file_name) {
        const diskPath = path.join(env.MEDIA_DIR, row.file_name);
        if (fs.existsSync(diskPath)) {
          buffer = fs.readFileSync(diskPath);
        }
      }
      if (!buffer || buffer.length === 0) return null;
      const type = row.mime_type === 'image/jpeg' || row.mime_type === 'image/jpg'
        ? 'jpg'
        : row.mime_type === 'image/gif'
          ? 'gif'
          : 'png';
      const dims = row.width > 0 && row.height > 0
        ? { width: row.width, height: row.height }
        : readImageDimensions(buffer, row.mime_type);
      return { buffer, type, width: dims.width || 300, height: dims.height || 160 };
    }

    // Case 2: data:image/...;base64,...
    const dataMatch = ref.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (dataMatch) {
      const mimeType = dataMatch[1];
      const buffer = Buffer.from(dataMatch[2], 'base64');
      const type = mimeType.includes('jpeg') || mimeType.includes('jpg')
        ? 'jpg'
        : mimeType.includes('gif')
          ? 'gif'
          : 'png';
      const dims = readImageDimensions(buffer, mimeType);
      return { buffer, type, width: dims.width || 300, height: dims.height || 160 };
    }
  } catch (err) {
    console.warn('Could not load image for docx:', ref, err.message);
  }
  return null;
}

/**
 * Tự động co giãn kích thước ảnh giữ nguyên tỷ lệ khung hình (không méo, không tràn lề A4)
 */
function fitImageBox(origW, origH, maxW, maxH) {
  const w = Math.max(1, Number(origW) || maxW);
  const h = Math.max(1, Number(origH) || maxH);
  const ratio = Math.min(maxW / w, maxH / h, 1);
  return {
    width: Math.max(24, Math.round(w * ratio)),
    height: Math.max(24, Math.round(h * ratio))
  };
}

function makeDocxImageRun(imgInfo, maxW, maxH) {
  const { width, height } = fitImageBox(imgInfo.width, imgInfo.height, maxW, maxH);
  return new ImageRun({
    data: imgInfo.buffer,
    type: imgInfo.type,
    transformation: { width, height }
  });
}

/**
 * Tạo 1 file .docx chuẩn đề thi trường học Việt Nam (hỗ trợ ảnh câu hỏi, ảnh đáp án, tự luận & khung Điểm/Nhận xét Tiểu học)
 */
async function buildSingleExamDocx(meta, examCode, mcqQuestions, essayQuestions = []) {
  const levelInfo = LEVEL_META[meta.educationLevel] || LEVEL_META.thpt;
  const isPrimary = meta.educationLevel === 'tieu_hoc';
  const governingText = (meta.governingBody || levelInfo.defaultGoverning).trim().toUpperCase();
  const schoolDisplay = formatSchoolDisplay(meta.schoolName, meta.educationLevel);
  const examTermUpper = String(meta.examTerm || 'KIỂM TRA HỌC KỲ I').trim().toUpperCase();
  const academicYear = String(meta.academicYear || '2026 - 2027').trim();
  const subjectName = String(meta.subject || meta.quizTitle || 'Trắc nghiệm').trim();
  const durationMinutes = Number(meta.durationMinutes) || 45;

  // 1. Header 2 cột chuẩn Bộ GD&ĐT
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 46, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [txt(governingText, { size: 22 })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [txt(schoolDisplay, { size: 22, bold: true, underline: true })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40 },
                children: [
                  txt(
                    `(Đề thi gồm ${mcqQuestions.length + essayQuestions.length} câu hỏi)`,
                    { size: 20, italics: true }
                  )
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 54, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [txt(examTermUpper, { size: 23, bold: true })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [txt(`NĂM HỌC ${academicYear}`, { size: 22, bold: true })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 30 },
                children: [txt(`Môn: ${subjectName}`, { size: 22, bold: true })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  txt(`Thời gian làm bài: ${durationMinutes} phút (không kể thời gian phát đề)`, {
                    size: 20,
                    italics: true
                  })
                ]
              })
            ]
          })
        ]
      })
    ]
  });

  // 2. Dòng thông tin thí sinh + Khung Mã đề thi có viền
  const studentAndCodeTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 74, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [
              new Paragraph({
                spacing: { before: 80, after: 40 },
                children: [
                  txt('Họ và tên học sinh: ', { size: 23, bold: true }),
                  txt('......................................................................', { size: 23 })
                ]
              }),
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  txt('Lớp: ', { size: 23, bold: true }),
                  txt('........................   ', { size: 23 }),
                  txt('Số báo danh: ', { size: 23, bold: true }),
                  txt('....................................', { size: 23 })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 26, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 10, color: '000000' },
              bottom: { style: BorderStyle.SINGLE, size: 10, color: '000000' },
              left: { style: BorderStyle.SINGLE, size: 10, color: '000000' },
              right: { style: BorderStyle.SINGLE, size: 10, color: '000000' }
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 30 },
                children: [txt('MÃ ĐỀ THI', { size: 20, bold: true })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 80 },
                children: [txt(String(examCode), { size: 28, bold: true })]
              })
            ]
          })
        ]
      })
    ]
  });

  const bodyElements = [
    headerTable,
    new Paragraph({ spacing: { before: 60, after: 60 }, children: [] }),
    studentAndCodeTable
  ];

  // 2B. Khung "Điểm | Nhận xét của giáo viên" đặc trưng cho cấp Tiểu học
  if (isPrimary) {
    const primaryScoreBox = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: THIN_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 24, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 60, after: 280 },
                  children: [txt('Điểm', { size: 23, bold: true })]
                })
              ]
            }),
            new TableCell({
              width: { size: 76, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 60, after: 60 },
                  children: [txt('Nhận xét của giáo viên', { size: 23, bold: true })]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 60 },
                  children: [txt('.........................................................................................................', { size: 21 })]
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 80 },
                  children: [txt('.........................................................................................................', { size: 21 })]
                })
              ]
            })
          ]
        })
      ]
    });
    bodyElements.push(
      new Paragraph({ spacing: { before: 80, after: 40 }, children: [] }),
      primaryScoreBox
    );
  }

  // 3. PHẦN I. TRẮC NGHIỆM
  if (mcqQuestions.length > 0) {
    bodyElements.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [
          txt(
            essayQuestions.length > 0 ? 'PHẦN I. TRẮC NGHIỆM' : 'PHẦN TRẮC NGHIỆM KHÁCH QUAN',
            { size: 24, bold: true }
          )
        ]
      }),
      new Paragraph({
        spacing: { after: 100 },
        children: [
          txt('Khoanh tròn vào chữ cái đặt trước câu trả lời đúng.', { size: 22, italics: true })
        ]
      })
    );

    for (let idx = 0; idx < mcqQuestions.length; idx += 1) {
      const q = mcqQuestions[idx];
      // Dòng câu hỏi
      bodyElements.push(
        new Paragraph({
          spacing: { before: 130, after: 60 },
          children: [
            txt(`Câu ${idx + 1}. `, { size: 24, bold: true }),
            txt(q.question, { size: 24 })
          ]
        })
      );

      // Hình minh họa của câu hỏi (tự động căn giữa & giữ đúng tỷ lệ)
      const qImg = await loadImageForDocx(q.questionImage);
      if (qImg) {
        bodyElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 80 },
            children: [makeDocxImageRun(qImg, 430, 175)]
          })
        );
      }

      // Kiểm tra xem các đáp án có chứa hình ảnh hay không
      const hasOptionImages = q.options.some((o) => Boolean(o.image));

      if (hasOptionImages) {
        // Bố cục chuẩn 1 hàng x N cột đều nhau (hình trên, chữ A/B/C/D căn giữa bên dưới)
        const colPct = Math.floor(100 / Math.max(1, q.options.length));
        const optionCells = await Promise.all(
          q.options.map(async (opt, oIdx) => {
            const letter = String.fromCharCode(65 + oIdx);
            const oImg = await loadImageForDocx(opt.image);
            const cellChildren = [];
            if (oImg) {
              cellChildren.push(
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 40, after: 40 },
                  children: [makeDocxImageRun(oImg, 100, 76)]
                })
              );
            }
            cellChildren.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  txt(opt.text ? `${letter}. ` : letter, { size: 23, bold: true }),
                  ...(opt.text ? [txt(opt.text, { size: 22 })] : [])
                ]
              })
            );
            return new TableCell({
              width: { size: colPct, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: cellChildren
            });
          })
        );
        const optionImgTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows: [
            new TableRow({
              children: optionCells
            })
          ]
        });
        bodyElements.push(optionImgTable);
      } else {
        // Bố cục thông minh cho đáp án văn bản:
        // - Rất ngắn (<= 14 ký tự, VD: "6", "7", "8", "9" hoặc "7 - 1") -> 4 đáp án trên 1 hàng ngang!
        // - Vừa (<= 28 ký tự) -> 2 hàng x 2 cột!
        // - Dài -> mỗi đáp án 1 dòng riêng!
        const allVeryShort =
          q.options.length === 4 && q.options.every((o) => (o.text || '').length <= 14);
        const allMedium =
          q.options.length === 4 && q.options.every((o) => (o.text || '').length <= 28);

        if (allVeryShort) {
          bodyElements.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              rows: [
                new TableRow({
                  children: q.options.map((opt, oIdx) => {
                    const letter = String.fromCharCode(65 + oIdx);
                    return new TableCell({
                      width: { size: 25, type: WidthType.PERCENTAGE },
                      borders: NO_BORDERS,
                      children: [
                        new Paragraph({
                          spacing: { after: 40 },
                          indent: { left: 180 },
                          children: [
                            txt(`${letter}. `, { size: 24, bold: true }),
                            txt(opt.text, { size: 24 })
                          ]
                        })
                      ]
                    });
                  })
                })
              ]
            })
          );
        } else if (allMedium) {
          bodyElements.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              rows: [
                new TableRow({
                  children: [0, 1].map((oIdx) => {
                    const letter = String.fromCharCode(65 + oIdx);
                    return new TableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      borders: NO_BORDERS,
                      children: [
                        new Paragraph({
                          spacing: { after: 40 },
                          indent: { left: 240 },
                          children: [
                            txt(`${letter}. `, { size: 24, bold: true }),
                            txt(q.options[oIdx].text, { size: 24 })
                          ]
                        })
                      ]
                    });
                  })
                }),
                new TableRow({
                  children: [2, 3].map((oIdx) => {
                    const letter = String.fromCharCode(65 + oIdx);
                    return new TableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      borders: NO_BORDERS,
                      children: [
                        new Paragraph({
                          spacing: { after: 50 },
                          indent: { left: 240 },
                          children: [
                            txt(`${letter}. `, { size: 24, bold: true }),
                            txt(q.options[oIdx].text, { size: 24 })
                          ]
                        })
                      ]
                    });
                  })
                })
              ]
            })
          );
        } else {
          q.options.forEach((opt, oIdx) => {
            const letter = String.fromCharCode(65 + oIdx);
            bodyElements.push(
              new Paragraph({
                spacing: { after: 40 },
                indent: { left: 360 },
                children: [
                  txt(`${letter}. `, { size: 24, bold: true }),
                  txt(opt.text, { size: 24 })
                ]
              })
            );
          });
        }
      }
    }
  }

  // 4. PHẦN II. TỰ LUẬN (nếu bộ đề có câu tự luận)
  if (essayQuestions.length > 0) {
    bodyElements.push(
      new Paragraph({
        spacing: { before: 220, after: 100 },
        children: [txt('PHẦN II. TỰ LUẬN', { size: 24, bold: true })]
      })
    );

    for (let idx = 0; idx < essayQuestions.length; idx += 1) {
      const q = essayQuestions[idx];
      bodyElements.push(
        new Paragraph({
          spacing: { before: 120, after: 60 },
          children: [
            txt(`Bài ${idx + 1}. `, { size: 24, bold: true }),
            txt(q.question, { size: 24 })
          ]
        })
      );

      const qImg = await loadImageForDocx(q.questionImage);
      if (qImg) {
        bodyElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 80 },
            children: [makeDocxImageRun(qImg, 430, 190)]
          })
        );
      }

      // Dòng kẻ trả lời cho học sinh điền trực tiếp trên giấy
      bodyElements.push(
        new Paragraph({
          spacing: { before: 40, after: 60 },
          indent: { left: 240 },
          children: [
            txt(
              'Trả lời: ...........................................................................................................................',
              { size: 23 }
            )
          ]
        }),
        new Paragraph({
          spacing: { after: 100 },
          indent: { left: 240 },
          children: [
            txt(
              '..........................................................................................................................................',
              { size: 23 }
            )
          ]
        })
      );
    }
  }

  // 5. Kết thúc đề thi
  bodyElements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 60 },
      children: [txt('----------- HẾT -----------', { size: 24, bold: true })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        txt('(Học sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.)', {
          size: 21,
          italics: true
        })
      ]
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 850, right: 850, bottom: 850, left: 1050 }
          }
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  txt(`Mã đề ${examCode} — Trang `, { size: 20, italics: true }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: 20, italics: true }),
                  txt(' / ', { size: 20, italics: true }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_NAME, size: 20, italics: true })
                ]
              })
            ]
          })
        },
        children: bodyElements
      }
    ]
  });

  return Packer.toBuffer(doc);
}

/**
 * Tạo file Bảng Đáp Án Tổng Hợp (.docx) cho tất cả các mã đề
 */
async function buildAnswerKeyDocx(meta, variants) {
  const schoolDisplay = formatSchoolDisplay(meta.schoolName, meta.educationLevel);
  const examTermUpper = String(meta.examTerm || 'KIỂM TRA HỌC KỲ I').trim().toUpperCase();
  const totalQ = variants[0]?.answers?.length || 0;

  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [txt(schoolDisplay, { size: 24, bold: true })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [txt(`BẢNG ĐÁP ÁN TỔNG HỢP — ${examTermUpper}`, { size: 26, bold: true })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        txt(
          `Môn: ${meta.subject || meta.quizTitle} | Năm học: ${meta.academicYear || '2026 - 2027'} | Tổng: ${variants.length} mã đề (${totalQ} câu trắc nghiệm/đề)`,
          { size: 22, italics: true }
        )
      ]
    })
  ];

  const CHUNK_SIZE = 6;
  for (let start = 0; start < variants.length; start += CHUNK_SIZE) {
    const chunk = variants.slice(start, start + CHUNK_SIZE);

    const headerCells = [
      new TableCell({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [txt('Câu', { size: 22, bold: true })]
          })
        ]
      }),
      ...chunk.map(
        (v) =>
          new TableCell({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [txt(`Mã ${v.examCode}`, { size: 22, bold: true })]
              })
            ]
          })
      )
    ];

    const bodyRows = [];
    for (let qIdx = 0; qIdx < totalQ; qIdx += 1) {
      bodyRows.push(
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [txt(String(qIdx + 1), { size: 22, bold: true })]
                })
              ]
            }),
            ...chunk.map(
              (v) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [txt(v.answers[qIdx] || '-', { size: 22 })]
                    })
                  ]
                })
            )
          ]
        })
      );
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: THIN_BORDERS,
        rows: [new TableRow({ tableHeader: true, children: headerCells }), ...bodyRows]
      }),
      new Paragraph({ spacing: { before: 160, after: 100 }, children: [] })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 900, right: 900, bottom: 900, left: 900 } }
        },
        children
      }
    ]
  });

  return Packer.toBuffer(doc);
}

function buildAnswerKeyXlsx(variants) {
  const totalQ = variants[0]?.answers?.length || 0;
  const header = ['Câu', ...variants.map((v) => `Mã ${v.examCode}`)];
  const rows = [header];
  for (let qIdx = 0; qIdx < totalQ; qIdx += 1) {
    rows.push([qIdx + 1, ...variants.map((v) => v.answers[qIdx] || '')]);
  }
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Bang_Dap_An');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * Sinh trọn bộ N mã đề chuẩn Việt Nam (.docx) có hỗ trợ ảnh + Bảng đáp án tổng hợp -> nén .zip
 */
async function generateExamZipBundle(quiz, rawQuestions, options = {}) {
  const variantCount = Math.min(30, Math.max(1, Number(options.variantCount) || 4));
  const startCode = Math.max(1, Number(options.startCode) || 101);
  const includeAnswerKey = options.includeAnswerKey !== false;

  const meta = {
    quizTitle: quiz.title,
    schoolName: options.schoolName || '',
    governingBody: options.governingBody || '',
    educationLevel: options.educationLevel || 'thpt',
    examTerm: options.examTerm || 'Kiểm tra Học kỳ I',
    subject: options.subject || quiz.title,
    academicYear: options.academicYear || '2026 - 2027',
    durationMinutes: Number(options.durationMinutes) || 45
  };

  const normalizedAll = rawQuestions.map((q, idx) => {
    const qId = q.id || `q_${idx + 1}`;
    const opts = normalizeQuestionOptions(q.options, q.correctIndex, qId);
    return {
      questionId: qId,
      question: q.question,
      questionImage: q.questionImage || '',
      questionType: q.questionType || 'mcq',
      options: opts
    };
  });

  const mcqBase = normalizedAll.filter((q) => q.questionType !== 'essay');
  const essayBase = normalizedAll.filter((q) => q.questionType === 'essay');

  const zip = new JSZip();
  const variantsSummary = [];
  const baseSeed = `export_${quiz.id}_${Date.now()}`;

  for (let vIdx = 0; vIdx < variantCount; vIdx += 1) {
    const examCode = String(startCode + vIdx);
    const shuffledMcq = shuffleWithSeed(
      mcqBase,
      `${baseSeed}_code_${examCode}_questions`
    ).map((q) => {
      const shuffledOpts = shuffleOptions(
        q.options,
        `${baseSeed}_code_${examCode}_${q.questionId}`
      );
      return { ...q, options: shuffledOpts };
    });

    const answers = shuffledMcq.map((q) => {
      const cIdx = q.options.findIndex((o) => o.isCorrect);
      return cIdx >= 0 ? String.fromCharCode(65 + cIdx) : '?';
    });

    const docxBuffer = await buildSingleExamDocx(meta, examCode, shuffledMcq, essayBase);
    zip.file(`De_Thi_Ma_${examCode}.docx`, docxBuffer);
    variantsSummary.push({ examCode, answers });
  }

  if (includeAnswerKey && mcqBase.length > 0) {
    const answerDocx = await buildAnswerKeyDocx(meta, variantsSummary);
    const answerXlsx = buildAnswerKeyXlsx(variantsSummary);
    zip.file('Bang_Dap_An_Tong_Hop.docx', answerDocx);
    zip.file('Bang_Dap_An_Tong_Hop.xlsx', answerXlsx);
  }

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  const fileSlug = slugifyFileName(meta.subject || quiz.title);
  const fileName = `Bo_De_Thi_${fileSlug}_${variantCount}_MaDe.zip`;

  return { zipBuffer, fileName, variantCount };
}

module.exports = {
  LEVEL_META,
  generateExamZipBundle
};
