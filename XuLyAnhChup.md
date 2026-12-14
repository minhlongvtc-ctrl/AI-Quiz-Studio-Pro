# MASTER_PROMPT.md — ExamSnap Studio (Image-to-Exam & Document-to-Quiz Web App)

## 1. ROLE & EXECUTION RULES FOR ANTIGRAVITY
Bạn là Senior Full-Stack Architect & AI Systems Engineer. Hãy xây dựng hoàn chỉnh ứng dụng web **ExamSnap Studio** theo đúng đặc tả kỹ thuật dưới đây.

**Quy tắc thực thi bắt buộc:**
1. Thực hiện tuần tự theo từng **Phase** ở Mục 9. Sau mỗi Phase, chạy `npm run build` / `tsc --noEmit` để đảm bảo không lỗi biên dịch trước khi sang Phase tiếp theo.
2. Không tạo dữ liệu giả (mock data) cho các luồng xử lý AI chính; tích hợp trực tiếp Gemini Multimodal API qua SDK chính thức `@google/genai`.
3. Mọi cấu hình API Key, Model ID và Database URL phải đọc từ `.env.local` (tạo kèm file `.env.example`).
4. Ưu tiên giao diện sạch, hiện đại, hỗ trợ tiếng Việt đầy đủ (font chữ hiển thị tốt dấu tiếng Việt và công thức Toán học KaTeX khi xem web lẫn xuất PDF/DOCX).

---

## 2. PRODUCT OVERVIEW & CORE WORKFLOWS

Ứng dụng cho phép người dùng tải lên **1 hoặc nhiều hình ảnh** (chụp đề thi hoặc trang sách/tài liệu), sau đó rẽ nhánh theo 2 luồng nghiệp vụ chính:

### Luồng A: Hình chụp là Đề thi (`EXAM_MODE`)
1. **Upload & Pre-processing:** Người dùng upload nhiều ảnh đề thi, kéo thả sắp xếp lại thứ tự trang, xoay ảnh (`90°`), hoặc xóa trang lỗi.
2. **Layout-Aware Vision Parsing:** AI phân tích toàn bộ các trang ảnh theo thứ tự, trích xuất thành cấu trúc dữ liệu chuẩn **`DocumentLayoutAST`** gồm:
   - Bố cục tiêu đề (Header 2 cột kiểu Việt Nam: Sở/Trường bên trái — Quốc hiệu/Mã đề bên phải, khung thông tin thí sinh).
   - Bố cục thân trang (1 cột hoặc 2 cột song song).
   - Danh sách câu hỏi (Trắc nghiệm 1 đáp án, Đúng/Sai, Điền khuyết, Tự luận) kèm **kiểu trình bày đáp án gốc** (`horizontal_4`, `grid_2x2`, `vertical_4`).
   - Công thức Toán/Lý/Hóa chuẩn LaTeX (`$...$`, `$$...$$`).
   - Bảng biểu (`table`).
   - **Hình vẽ/đồ thị minh họa:** AI trả về tọa độ chuẩn hóa `box_2d: [ymin, xmin, ymax, xmax]` (thang `0–1000`) kèm `pageIndex` để Backend dùng `sharp` cắt (crop) trực tiếp hình gốc và gắn vào đúng vị trí câu hỏi.
3. **Interactive Review & Split-Screen Editor:** Người dùng đối chiếu ảnh gốc (trái) với bản dựng đề thi (phải), chỉnh sửa nhanh text/LaTeX/đáp án đúng/bố cục nếu cần.
4. **Online Exam Runner:** Chuyển đề thi thành phòng thi online tương tác (đồng hồ đếm ngược, bảng điều hướng câu hỏi, đánh dấu cờ, tự động chấm điểm trắc nghiệm, hiển thị đáp án & lời giải).
5. **Layout-Preserving Export (PDF & DOCX):** Xuất file `.pdf` và `.docx` giữ nguyên cấu trúc Header, chia cột, bảng biểu, lưới đáp án, công thức và hình vẽ minh họa như bản chụp gốc.

### Luồng B: Hình chụp là Tài liệu / Trang sách (`DOCUMENT_MODE`)
1. **Upload & Pre-processing:** Upload nhiều ảnh trang tài liệu, sắp xếp thứ tự trang.
2. **Image-to-Markdown Conversion:** AI thực hiện OCR toàn bộ các trang ảnh thành **1 văn bản Markdown hoàn chỉnh** (giữ nguyên hệ thống Heading `#/##/###`, danh sách, bảng Markdown, công thức LaTeX, và chèn ảnh hình vẽ đã crop từ `box_2d`).
3. **Markdown Studio (Split-Screen):** Người dùng xem song song ảnh gốc và trình soạn thảo Markdown (có Live Preview render KaTeX + hình ảnh), cho phép chỉnh sửa nội dung và tải xuống file `.md`, `.pdf`, hoặc `.docx` của tài liệu (giữ bố cục).
4. **Exam Generation from Markdown:** Từ nội dung Markdown đã duyệt, người dùng mở panel cấu hình tạo đề thi:
   - Số lượng câu hỏi (ví dụ: 10, 20, 40 câu).
   - Loại câu hỏi (Trắc nghiệm, Đúng/Sai, Tự luận, Hỗn hợp).
   - Mức độ nhận thức (Nhận biết / Thông hiểu / Vận dụng / Vận dụng cao).
   - Tùy chọn tạo kèm đáp án và lời giải chi tiết.
5. **Online Exam & Export:** Bộ đề vừa tạo tự động nạp vào **Online Exam Runner** và **Export Engine (PDF / DOCX)** giống hệt Luồng A.

---

## 3. TECH STACK

- **Framework:** Next.js 15+ (App Router, TypeScript, Server Actions / Route Handlers)
- **Styling & UI:** Tailwind CSS v4, `shadcn/ui`, `lucide-react`
- **Drag & Drop (sắp xếp ảnh):** `@dnd-kit/core`, `@dnd-kit/sortable`
- **Markdown & Math Rendering:** `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `katex`
- **AI Multimodal SDK:** `@google/genai` (Model mặc định đọc từ `process.env.GEMINI_MODEL`, mặc định `gemini-3.8-flash`)
- **Image Processing:** `sharp` (xoay ảnh, tối ưu kích thước, crop hình minh họa theo `box_2d`)
- **PDF Generation (WYSIWYG Layout):** `playwright` (render HTML/CSS chuẩn khổ A4 + KaTeX thành PDF vector sắc nét)
- **DOCX Generation (Layout-Preserving OOXML):** `docx` (v9+), kết hợp `temml` hoặc `mathjax-full` + `mml2omml` (chuyển LaTeX sang Word Native Equation OMML; có cơ chế fallback sang ảnh PNG độ phân giải cao 300 DPI nếu công thức không tương thích OMML)
- **Database & Storage (MVP cục bộ dễ mở rộng):**
  - ORM: `prisma` với SQLite (`file:./dev.db`) cho môi trường dev/MVP, dễ chuyển sang PostgreSQL chỉ bằng đổi `DATABASE_URL`.
  - File Storage: Lưu cục bộ tại `./storage/uploads/[projectId]/` và `./storage/crops/[projectId]/`, phục vụ qua API route an toàn `/api/files/[...path]`.
- **Validation:** `zod`

---

## 4. ARCHITECTURE & DATA MODELS

### 4.1. Prisma Schema (`prisma/schema.prisma`)
Thiết kế tối thiểu các bảng sau:
- `Project`: `id`, `title`, `mode` (`"EXAM" | "DOCUMENT"`), `status` (`"UPLOADED" | "PROCESSING" | "READY" | "ERROR"`), `createdAt`, `updatedAt`.
- `UploadedPage`: `id`, `projectId`, `pageOrder`, `originalPath`, `processedPath`, `rotation` (0/90/180/270), `width`, `height`.
- `DocumentMarkdown` (dành cho `DOCUMENT_MODE`): `id`, `projectId`, `rawMarkdown`, `editedMarkdown`, `layoutAstJson` (lưu cấu trúc trang để xuất PDF/DOCX giữ bố cục), `updatedAt`.
- `Exam`: `id`, `projectId`, `title`, `durationMinutes`, `layoutAstJson` (JSON chuẩn `DocumentLayoutAST`), `questionsJson` (JSON chuẩn `ExamQuestion[]`), `sourceType` (`"SCANNED_EXAM" | "GENERATED_FROM_DOC"`), `createdAt`.
- `ExamAttempt`: `id`, `examId`, `studentName`, `answersJson`, `score`, `totalScore`, `startedAt`, `submittedAt`.

### 4.2. Core JSON Schema: `DocumentLayoutAST` (`src/types/layout-ast.ts`)
Đây là "xương sống" giúp đồng bộ hiển thị Web, PDF và Word DOCX giữ nguyên bố cục gốc:

```ts
export type PageColumns = 1 | 2;

export interface DocumentLayoutAST {
  meta: {
    pageSize: "A4" | "Letter";
    orientation: "portrait" | "landscape";
    columns: PageColumns;
    fontFamily: "Times New Roman" | "Arial";
    fontSizePt: number; // mặc định 12 hoặc 13
    marginsMm: { top: number; right: number; bottom: number; left: number };
  };
  header?: {
    layout: "single_center" | "two_column_vn_exam";
    leftLines: string[];   // VD: ["SỞ GD&ĐT TP. HỒ CHÍ MINH", "TRƯỜNG THPT ..."]
    rightLines: string[];  // VD: ["ĐỀ KIỂM TRA HỌC KỲ I", "Môn: Toán - Thời gian: 90 phút"]
    examCode?: string;     // VD: "Mã đề: 101" (render đóng khung)
    studentInfoBox?: boolean; // Hiển thị dòng Họ tên / SBD / Lớp
  };
  blocks: LayoutBlock[];
  footerNote?: string;     // VD: "--- HẾT ---"
}

export type LayoutBlock =
  | {
      type: "section_heading";
      id: string;
      text: string;
      align: "left" | "center";
      bold: boolean;
    }
  | {
      type: "paragraph";
      id: string;
      contentMarkdown: string; // hỗ trợ LaTeX $...$ và $$...$$
      align: "left" | "center" | "right" | "justify";
    }
  | {
      type: "table";
      id: string;
      headers: string[];
      rows: string[][];
      bordered: boolean;
    }
  | {
      type: "figure";
      id: string;
      pageIndex: number; // 0-based index của trang ảnh nguồn
      box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] thang 0-1000
      croppedImageUrl?: string; // Được điền sau khi sharp crop xong
      caption?: string;
      align: "left" | "center" | "right";
      widthPercent?: number; // % bề rộng cột/trang
    }
  | {
      type: "question";
      id: string;
      questionNumber: string; // VD: "Câu 1."
      questionType: "multiple_choice" | "true_false" | "short_answer" | "essay";
      stemMarkdown: string;   // Nội dung câu hỏi (có thể chứa LaTeX)
      inlineFigures?: Array<{
        pageIndex: number;
        box_2d: [number, number, number, number];
        croppedImageUrl?: string;
        caption?: string;
      }>;
      options?: Array<{
        label: string; // "A", "B", "C", "D" hoặc "a", "b", "c", "d"
        contentMarkdown: string;
      }>;
      optionsLayout?: "horizontal_4" | "grid_2x2" | "vertical_4";
      correctAnswer?: string | string[]; // AI suy luận hoặc trích xuất nếu đề có gạch chân/đáp án
      explanationMarkdown?: string;
      points?: number;
    };
```

---

## 5. AI PROCESSING PIPELINE (`src/lib/ai/`)

Sử dụng `@google/genai` với `responseMimeType: "application/json"` và `responseSchema` (Structured Outputs) để đảm bảo JSON hợp lệ 100%.

### 5.1. Pipeline 1: `parseExamImagesToAST(pages)` (Cho `EXAM_MODE`)
- Gửi toàn bộ danh sách ảnh đã xoay chuẩn theo đúng thứ tự trang trong 1 request (hoặc chia batch tối đa 5 trang/batch rồi gộp block theo thứ tự nếu vượt quá).
- **System Prompt bắt buộc quy định:**
  1. Nhận diện chính xác bố cục gốc: 1 cột hay 2 cột, header 2 bên, khung mã đề, dòng thông tin học sinh.
  2. Giữ nguyên cấu trúc câu hỏi và nhận diện `optionsLayout` (`horizontal_4` nếu 4 đáp án nằm trên 1 dòng; `grid_2x2` nếu 2 dòng x 2 cột; `vertical_4` nếu mỗi đáp án 1 dòng).
  3. Mọi công thức Toán/Lý/Hóa phải chuyển sang LaTeX chuẩn (`$...$` cho inline, `$$...$$` cho công thức đứng riêng). Không bỏ sót chỉ số trên/dưới, phân số, tích phân, vector.
  4. Mọi hình vẽ minh họa, đồ thị hàm số, mạch điện, hình học không gian: trả về `box_2d: [ymin, xmin, ymax, xmax]` chính xác trong hệ tọa độ `0-1000` kèm `pageIndex`.
  5. Nếu ảnh không có đáp án sẵn, cố gắng giải và điền `correctAnswer` + `explanationMarkdown` (đánh dấu cờ `aiInferred: true` để người dùng kiểm tra lại).
- **Post-Processing với `sharp`:** Quét toàn bộ `figure` và `inlineFigures` trong AST -> dùng `sharp` crop vùng ảnh tương ứng (thêm padding 1% để không cắt mất nhãn trục/điểm) -> lưu file PNG vào `./storage/crops/[projectId]/` -> gán `croppedImageUrl`.

### 5.2. Pipeline 2: `parseDocumentImagesToMarkdown(pages)` (Cho `DOCUMENT_MODE` — Bước 1)
- Chuyển đổi tất cả trang ảnh tài liệu thành **Markdown đầy đủ, mạch lạc**, ghép nối tự nhiên các đoạn văn bị ngắt qua trang.
- Trả về JSON gồm:
  - `markdown`: Toàn bộ nội dung tài liệu dạng Markdown chuẩn GFM + LaTeX, tại vị trí có hình minh họa đặt placeholder `![figure_caption](figure://fig_1)`.
  - `figures`: Mảng `{ id: "fig_1", pageIndex, box_2d, caption }`.
  - `layoutAst`: Bản `DocumentLayoutAST` tương ứng để hỗ trợ xuất PDF/DOCX giữ đúng bố cục gốc của tài liệu.
- **Post-Processing:** Crop toàn bộ `figures` bằng `sharp` và thay thế `figure://fig_1` trong Markdown bằng URL thật `/api/files/crops/...`.

### 5.3. Pipeline 3: `generateExamFromMarkdown(markdown, config)` (Cho `DOCUMENT_MODE` — Bước 2)
- Đầu vào: `editedMarkdown` (nội dung người dùng đã rà soát) + `config` (`questionCount`, `questionTypes`, `difficultyDistribution`, `title`, `durationMinutes`, `includeExplanations`).
- Đầu ra: JSON chuẩn `DocumentLayoutAST` với đầy đủ câu hỏi bám sát nội dung tài liệu, có đáp án và giải thích chi tiết (trích dẫn ý từ tài liệu gốc).

---

## 6. LAYOUT-PRESERVING EXPORT ENGINE (`src/lib/export/`)

### 6.1. PDF Export (`src/lib/export/pdf-exporter.ts`)
- Xây dựng hàm `renderAstToPrintHtml(ast: DocumentLayoutAST)` tạo trang HTML hoàn chỉnh:
  - Dùng CSS `@page { size: A4; margin: ... }`, font Times New Roman / Liberation Serif (nhúng sẵn CSS/font tiếng Việt để không lỗi dấu trên Linux/Windows).
  - Render công thức LaTeX phía server bằng `katex.renderToString(...)` và nhúng inline CSS của KaTeX.
  - Header 2 cột dùng CSS Grid (`grid-template-columns: 1fr 1fr`), khung Mã đề có viền đen (`border: 1px solid #000`).
  - Hỗ trợ CSS `column-count: 2; column-gap: 8mm;` nếu `ast.meta.columns === 2`, kèm `break-inside: avoid` trên từng block `question` để không bị cắt ngang câu hỏi qua trang mới.
  - Hỗ trợ lưới đáp án (`grid-cols-4` cho `horizontal_4`, `grid-cols-2` cho `grid_2x2`, `grid-cols-1` cho `vertical_4`).
  - Nhúng ảnh `croppedImageUrl` dạng base64 Data URI để Playwright không bị lỗi timeout mạng cục bộ.
- Chạy **Playwright Chromium headless** (`page.setContent(html)`, `page.pdf({ format: 'A4', printBackground: true })`) trả về `Buffer` với header `Content-Disposition: attachment; filename="..."`.
- Tùy chọn xuất: **Đề thi trắng (không đáp án)** hoặc **Đề thi kèm đáp án & lời giải**.

### 6.2. DOCX Export (`src/lib/export/docx-exporter.ts`)
- Dựng file `.docx` trực tiếp bằng thư viện `docx` từ `DocumentLayoutAST`:
  - **Page Setup:** Khổ A4 (`11906 x 16838 twips`), lề đúng `ast.meta.marginsMm`, cấu hình `properties.column` (`count: 1` hoặc `2`, `space: 450`) theo đúng `ast.meta.columns`.
  - **Header 2 cột:** Dùng `Table` 1 hàng 2 cột **không viền** (`BorderStyle.NONE`), căn giữa từng ô, dòng cuối bên trái có gạch chân ngắn chuẩn mẫu đề thi Việt Nam. Khung Mã đề dùng bảng nhỏ có viền `SINGLE`.
  - **Lưới đáp án:**
    - `horizontal_4`: Bảng không viền 1 hàng x 4 cột (mỗi cột 25%).
    - `grid_2x2`: Bảng không viền 2 hàng x 2 cột (mỗi cột 50%).
    - `vertical_4`: 4 `Paragraph` nối tiếp, có `keepNext: true` để tránh tách rời khỏi đề bài.
  - **Công thức Toán học (`$...$` / `$$...$$`):**
    - Viết parser tách đoạn text thành các token: `text`, `bold`, `italic`, `inline_math`, `block_math`.
    - Chuyển LaTeX -> MathML (`temml`) -> OMML (`mml2omml`) để nhúng vào Word dưới dạng công thức chỉnh sửa được.
    - Nếu chuyển đổi OMML lỗi cho 1 biểu thức bất kỳ, tự động fallback render công thức đó thành PNG sắc nét và nhúng bằng `ImageRun` (không bao giờ làm crash tiến trình xuất file).
  - **Hình ảnh (`figure` & `inlineFigures`):** Đọc file ảnh crop, lấy kích thước thật bằng `sharp().metadata()`, tính tỷ lệ co giãn vừa khung cột/trang và chèn bằng `ImageRun`.
  - **Bảng biểu (`table`):** Render `Table` Word có viền, padding đều, lặp lại header nếu ngắt trang.

---

## 7. API ENDPOINTS (`src/app/api/`)

| Method | Endpoint | Chức năng |
|---|---|---|
| `POST` | `/api/projects` | Tạo project mới (`mode: "EXAM" \| "DOCUMENT"`), nhận `multipart/form-data` nhiều ảnh, lưu file & metadata `UploadedPage`. |
| `GET` | `/api/projects` | Lấy danh sách lịch sử project đã tạo. |
| `GET` | `/api/projects/[id]` | Lấy chi tiết project, danh sách ảnh, Markdown (nếu có) và Exam (nếu có). |
| `PATCH` | `/api/projects/[id]/pages` | Cập nhật thứ tự trang (`pageOrder`), góc xoay (`rotation`) hoặc xóa trang trước khi chạy AI. |
| `POST` | `/api/projects/[id]/process` | Chạy AI Pipeline tương ứng (`EXAM_MODE` -> ra AST & Exam; `DOCUMENT_MODE` -> ra Markdown & Document AST). Trả về trạng thái tiến trình hoặc streaming progress (SSE). |
| `PATCH` | `/api/projects/[id]/markdown` | Lưu nội dung Markdown người dùng đã chỉnh sửa ở `DOCUMENT_MODE`. |
| `POST` | `/api/projects/[id]/generate-exam` | Sinh bộ đề thi từ `editedMarkdown` theo cấu hình người dùng. |
| `PATCH` | `/api/exams/[examId]` | Lưu chỉnh sửa câu hỏi / đáp án / bố cục AST của đề thi. |
| `POST` | `/api/exams/[examId]/attempts` | Nộp bài làm online, tự động chấm điểm trắc nghiệm và lưu kết quả. |
| `POST` | `/api/export/pdf` | Nhận `examId` hoặc `projectId` (chế độ tài liệu) + tùy chọn `includeAnswers`, trả về file `.pdf`. |
| `POST` | `/api/export/docx` | Nhận `examId` hoặc `projectId` (chế độ tài liệu) + tùy chọn `includeAnswers`, trả về file `.docx`. |
| `GET` | `/api/files/[...path]` | Phục vụ ảnh gốc và ảnh đã crop an toàn (kiểm tra chống Path Traversal). |

---

## 8. UI / UX SCREENS & COMPONENTS

1. **Trang chủ / Dashboard (`/`):**
   - Khu vực chọn chế độ rõ ràng dạng 2 Card nổi bật: **"Số hóa Đề thi"** vs **"Tài liệu -> Markdown -> Tạo đề thi"**.
   - Dropzone upload đa ảnh (hỗ trợ chọn nhiều file, kéo thả, hoặc dán ảnh trực tiếp `Ctrl+V`).
   - Danh sách các dự án gần đây (Projects History).
2. **Màn hình Sắp xếp trang (`/projects/[id]/prepare`):**
   - Lưới thumbnail các trang ảnh đã upload.
   - Kéo thả đổi thứ tự trang (`@dnd-kit`), nút xoay trái/phải 90°, nút phóng to xem rõ, nút thêm/xóa trang.
   - Nút CTA chính: **"Bắt đầu phân tích bằng AI"** kèm thanh tiến trình từng bước (Đang đọc bố cục -> Đang trích xuất hình vẽ -> Đang dựng cấu trúc).
3. **Màn hình Review Đề thi & Print Preview (`/projects/[id]/exam`):**
   - Chế độ **Đối chiếu 2 cột (Split View)**: Bên trái xem ảnh gốc (có zoom/pan và chuyển trang), bên phải xem bản dựng **A4 Print Preview** (hiển thị đúng Header 2 cột, lưới đáp án, KaTeX, hình vẽ).
   - Chế độ **Chỉnh sửa câu hỏi**: Cho phép sửa nội dung câu hỏi, đáp án đúng, giải thích, đổi kiểu bố cục đáp án (`1 hàng / 2x2 / dọc`), đổi số cột trang (`1 cột / 2 cột`).
   - Thanh công cụ phía trên: **"Làm bài thi Online"**, **"Xuất PDF"**, **"Xuất DOCX (.docx)"** (có công tắc bật/tắt *Kèm đáp án*).
4. **Màn hình Markdown Studio (`/projects/[id]/document` — chỉ cho `DOCUMENT_MODE`):**
   - Giao diện chia đôi: Trái là **Ảnh gốc** (hoặc **Markdown Editor**), Phải là **Live Markdown Preview** (render bảng, hình crop, công thức KaTeX). Có nút chuyển nhanh bố cục 2/3 khung.
   - Nút **"Tải Markdown (.md)"**, **"Xuất tài liệu PDF/DOCX (giữ bố cục)"**.
   - Panel/Modal **"Tạo bộ đề thi từ tài liệu này"** với thanh trượt chọn số câu, checkbox loại câu hỏi, tỷ lệ độ khó -> bấm tạo sẽ chuyển thẳng sang `/projects/[id]/exam`.
5. **Phòng thi Online (`/exams/[examId]/take`):**
   - Thanh header cố định: Tên đề thi, đồng hồ đếm ngược, nút **"Nộp bài"**.
   - Cột chính hiển thị từng câu hỏi sắc nét (hỗ trợ KaTeX và hình crop), chọn đáp án A/B/C/D, tích Đúng/Sai, hoặc nhập ô trả lời ngắn/tự luận.
   - Sidebar phải: Bảng lưới số câu hỏi (hiển thị màu trạng thái: Chưa làm / Đã làm / Đánh dấu xem lại).
   - Màn hình Kết quả sau khi nộp: Điểm số, thời gian làm, thống kê đúng/sai, xem lại từng câu kèm giải thích chi tiết của AI.

---

## 9. PHASED IMPLEMENTATION ROADMAP

Thực hiện đúng theo 6 Phase sau, kiểm tra build sạch sau mỗi Phase:

- **Phase 1 — Project Scaffold & Database:**
  - Khởi tạo Next.js + TypeScript + Tailwind + shadcn/ui + Prisma (SQLite).
  - Tạo đầy đủ `prisma/schema.prisma`, chạy migration, tạo helper lưu/đọc file cục bộ an toàn và API `/api/files/[...path]`.
  - Tạo bộ TypeScript interfaces & Zod schemas trong `src/types/layout-ast.ts`.
- **Phase 2 — Multi-Image Upload & Page Preparation UI:**
  - Xây dựng trang chủ, Dropzone multi-upload (hỗ trợ `Ctrl+V`), API tạo project & upload ảnh.
  - Xây dựng màn hình `/projects/[id]/prepare` với kéo thả sắp xếp (`@dnd-kit`), xoay ảnh (xử lý thật bằng `sharp`), thêm/xóa trang.
- **Phase 3 — Gemini Multimodal Vision Pipeline & Auto-Cropper:**
  - Cài `@google/genai`, viết `src/lib/ai/gemini-client.ts`, `exam-parser.ts`, `document-parser.ts`, `exam-generator.ts` dùng Structured Outputs.
  - Viết `src/lib/image/cropper.ts` dùng `sharp` cắt chính xác các `box_2d` từ ảnh nguồn.
  - Kết nối API `/api/projects/[id]/process` với UI hiển thị trạng thái xử lý rõ ràng và xử lý lỗi (retry/thong báo lỗi thân thiện).
- **Phase 4 — Markdown Studio & Exam Editor / Print Preview:**
  - Xây dựng `/projects/[id]/document` (Split-screen Ảnh gốc / Markdown Editor / KaTeX Preview + Modal sinh bộ đề thi).
  - Xây dựng `/projects/[id]/exam` (Split-screen Ảnh gốc / Bản dựng A4 Print Preview + Form chỉnh sửa câu hỏi & cấu hình layout).
- **Phase 5 — Layout-Preserving PDF & DOCX Export Engine:**
  - Xây dựng `pdf-exporter.ts` (HTML A4 + KaTeX + Playwright) và API `/api/export/pdf`.
  - Xây dựng `docx-exporter.ts` (`docx` OOXML + Header 2 cột + lưới đáp án + chuyển LaTeX sang OMML/PNG fallback + chèn ảnh crop) và API `/api/export/docx`.
  - Kiểm thử xuất cả 2 định dạng với đề thi có công thức Toán, bảng và hình vẽ.
- **Phase 6 — Online Exam Runner & Polish:**
  - Xây dựng `/exams/[examId]/take` (đếm ngược, bảng điều hướng câu hỏi, nộp bài, chấm điểm, xem lời giải).
  - Bổ sung loading skeletons, toast notifications, tối ưu responsive, viết `README.md` hướng dẫn cài đặt Playwright browsers (`npx playwright install chromium`) và chạy local.