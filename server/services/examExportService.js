const JSZip = require('jszip');
const XLSX = require('xlsx');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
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
    size: opts.size || 24, // 12pt = 24 half-points
    bold: Boolean(opts.bold),
    italics: Boolean(opts.italics),
    underline: opts.underline ? { type: UnderlineType.SINGLE } : undefined
  });
}

function slugifyFileName(str) {
  return String(str || 'Bo_De_Thi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Bo_De_Thi';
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
 * Tạo 1 file .docx chuẩn đề thi trường học Việt Nam cho 1 Mã đề cụ thể
 */
async function buildSingleExamDocx(meta, examCode, shuffledQuestions) {
  const levelInfo = LEVEL_META[meta.educationLevel] || LEVEL_META.thpt;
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
                children: [txt(`(Đề thi gồm ${shuffledQuestions.length} câu trắc nghiệm)`, { size: 20, italics: true })]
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
                  txt('Họ và tên thí sinh: ', { size: 23, bold: true }),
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
                spacing: { before: 100, after: 40 },
                children: [txt('MÃ ĐỀ THI', { size: 20, bold: true })]
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 100 },
                children: [txt(String(examCode), { size: 28, bold: true })]
              })
            ]
          })
        ]
      })
    ]
  });

  // 3. Danh sách câu hỏi
  const questionParagraphs = [];

  questionParagraphs.push(
    new Paragraph({
      spacing: { before: 180, after: 120 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' }
      },
      children: [
        txt('PHẦN TRẮC NGHIỆM KHÁCH QUAN', { size: 24, bold: true }),
        txt(` (Cấp ${levelInfo.label} — Chọn 01 đáp án đúng nhất cho mỗi câu hỏi)`, {
          size: 21,
          italics: true
        })
      ]
    })
  );

  shuffledQuestions.forEach((q, idx) => {
    // Dòng câu hỏi
    questionParagraphs.push(
      new Paragraph({
        spacing: { before: 140, after: 60 },
        children: [
          txt(`Câu ${idx + 1}: `, { size: 24, bold: true }),
          txt(q.question, { size: 24 })
        ]
      })
    );

    // Nếu cả 4 đáp án đều ngắn (< 24 ký tự) -> ghép 2 đáp án/dòng cho gọn trang giấy
    const allShort = q.options.length === 4 && q.options.every((o) => o.text.length <= 24);
    if (allShort) {
      questionParagraphs.push(
        new Paragraph({
          spacing: { after: 40 },
          indent: { left: 360 },
          children: [
            txt('A. ', { size: 24, bold: true }),
            txt(`${q.options[0].text}          `, { size: 24 }),
            txt('B. ', { size: 24, bold: true }),
            txt(q.options[1].text, { size: 24 })
          ]
        }),
        new Paragraph({
          spacing: { after: 60 },
          indent: { left: 360 },
          children: [
            txt('C. ', { size: 24, bold: true }),
            txt(`${q.options[2].text}          `, { size: 24 }),
            txt('D. ', { size: 24, bold: true }),
            txt(q.options[3].text, { size: 24 })
          ]
        })
      );
    } else {
      q.options.forEach((opt, oIdx) => {
        const letter = String.fromCharCode(65 + oIdx);
        questionParagraphs.push(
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
  });

  // 4. Kết thúc đề thi
  questionParagraphs.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 260, after: 80 },
      children: [txt('----------- HẾT -----------', { size: 24, bold: true })]
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        txt('(Thí sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.)', {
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
            margin: { top: 900, right: 900, bottom: 900, left: 1100 }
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
        children: [
          headerTable,
          new Paragraph({ spacing: { before: 80, after: 80 }, children: [] }),
          studentAndCodeTable,
          ...questionParagraphs
        ]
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
          `Môn: ${meta.subject || meta.quizTitle} | Năm học: ${meta.academicYear || '2026 - 2027'} | Tổng: ${variants.length} mã đề (${totalQ} câu/đề)`,
          { size: 22, italics: true }
        )
      ]
    })
  ];

  // Chia bảng thành từng nhóm tối đa 6 mã đề / bảng để in vừa khổ giấy A4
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

/**
 * Tạo file Excel Bảng Đáp Án Tổng Hợp (.xlsx)
 */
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
 * Sinh trọn bộ N mã đề chuẩn Việt Nam (.docx) + Bảng đáp án tổng hợp -> nén vào 1 file .zip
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

  const normalizedQuestions = rawQuestions.map((q, idx) => {
    const qId = q.id || `q_${idx + 1}`;
    const opts = normalizeQuestionOptions(q.options, q.correctIndex, qId);
    return {
      questionId: qId,
      question: q.question,
      options: opts
    };
  });

  const zip = new JSZip();
  const variantsSummary = [];
  const baseSeed = `export_${quiz.id}_${Date.now()}`;

  for (let vIdx = 0; vIdx < variantCount; vIdx += 1) {
    const examCode = String(startCode + vIdx);
    const shuffledQs = shuffleWithSeed(
      normalizedQuestions,
      `${baseSeed}_code_${examCode}_questions`
    ).map((q) => {
      const shuffledOpts = shuffleOptions(
        q.options,
        `${baseSeed}_code_${examCode}_${q.questionId}`
      );
      return {
        questionId: q.questionId,
        question: q.question,
        options: shuffledOpts
      };
    });

    const answers = shuffledQs.map((q) => {
      const cIdx = q.options.findIndex((o) => o.isCorrect);
      return cIdx >= 0 ? String.fromCharCode(65 + cIdx) : '?';
    });

    const docxBuffer = await buildSingleExamDocx(meta, examCode, shuffledQs);
    zip.file(`De_Thi_Ma_${examCode}.docx`, docxBuffer);
    variantsSummary.push({ examCode, answers });
  }

  if (includeAnswerKey) {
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
