# Kiến trúc Thiết kế: Hệ thống Soạn Đề Thi AI Cấp THCS (Lớp 6 – Lớp 9)

> **File đặc tả kỹ thuật (`SoanDeThiTHCS.md` — v1.0)** — Thiết kế tích hợp trực tiếp vào nền tảng **AI Quiz Studio Pro** (`Node.js + Express + SQLite + @google/genai + docx + jszip + @resvg/resvg-js + React/Vite/Tailwind`), tuân thủ **CTGDPT 2018**, **Thông tư 22/2021/TT-BGDĐT**, **Công văn 7991/BGDĐT-GDTrH (17/12/2024)**, **Thông tư 30/2024/TT-BGDĐT** và chuẩn bảo mật **OWASP ASVS L2/L3** theo `SECURITY_PRODUCTION_HARDENING.md`.

---

## 1. Quy chuẩn Bộ GD&ĐT được mã hóa thành Rule Engine

Mọi đề thi sinh ra phải đi qua `server/secondary/policyEngine.js` (không phụ thuộc vào việc AI "nhớ" quy định):

### 1.1. Phân loại Môn học & Thời lượng (Thông tư 22/2021/TT-BGDĐT — Điều 5, Điều 7)

| Nhóm đánh giá | Môn học (Lớp 6–9) | Thời lượng định kì | Hình thức xuất mặc định |
| :--- | :--- | :---: | :--- |
| **Điểm số + Nhận xét (Thang 10, làm tròn 0,1)** | **Toán**, **Ngữ văn**, **Tiếng Anh**, **Khoa học tự nhiên (KHTN)** *(Lí + Hóa + Sinh)*, **Lịch sử & Địa lí (LS&ĐL)** *(Sử + Địa)* | **60 – 90 phút** *(> 70 tiết/năm)* | Đề thi A4 + Đáp án + Ma trận + Bản đặc tả |
| **Điểm số + Nhận xét (Thang 10, làm tròn 0,1)** | **Tin học**, **Công nghệ**, **Giáo dục công dân (GDCD)** | **45 phút** *(≤ 70 tiết/năm)* | Đề thi A4 + Đáp án + Ma trận + Bản đặc tả |
| **Nhận xét (Đạt / Chưa đạt)** | **GDTC**, **Nghệ thuật (Âm nhạc, Mĩ thuật)**, **GD Địa phương**, **HĐTN-HN** | Linh hoạt *(Thực hành / Dự án / Viết)* | Phiếu nhiệm vụ + Bảng kiểm / Rubric Đạt–Chưa đạt |
| **Luyện thi vào Lớp 10 (Lớp 9 — TT 30/2024)** | **Toán**, **Ngữ văn**, **Tiếng Anh** (hoặc môn thứ 3) | **90 – 120 phút** | Preset theo cấu trúc thi tuyển sinh địa phương |

### 1.2. Cấu trúc Đề & Thang điểm (Công văn 7991/BGDĐT-GDTrH & CV 3175)

- **3 mức độ nhận thức bắt buộc:** **Biết (40% = 4,0đ) – Hiểu (30% = 3,0đ) – Vận dụng (30% = 3,0đ)** (tổng cứng = `10,00đ`; cho phép giáo viên tùy chỉnh tỷ lệ trong biên độ hợp lệ nhưng validator luôn khóa tổng = 10,00đ).
- **Cấu trúc 4 Phần chuẩn (Toán, KHTN, Tiếng Anh, LS&ĐL, Tin học, Công nghệ, GDCD):**
  1. **Phần I — Trắc nghiệm nhiều lựa chọn (`mcq4`):** `3,0đ` (12 câu × 0,25đ, 4 đáp án A/B/C/D).
  2. **Phần II — Trắc nghiệm Đúng/Sai (`tf4`):** `2,0đ` (2 câu × 1,0đ; mỗi câu có 4 ý `a, b, c, d`). **Quy tắc chấm phân tầng bắt buộc:** Đúng 1 ý = `0,1đ`, 2 ý = `0,25đ`, 3 ý = `0,5đ`, 4 ý = `1,0đ` (không trừ điểm ý sai).
  3. **Phần III — Trắc nghiệm Trả lời ngắn (`short_answer`):** `2,0đ` (4 câu × 0,5đ; môn không dùng dạng này tự động cộng điểm sang Phần II).
  4. **Phần IV — Tự luận (`essay`):** `3,0đ` (chấm theo từng bước nhỏ `0,25đ`).
- **Môn Ngữ văn (CV 3175/BGDĐT-GDTrH):** 100% Tự luận gồm **Đọc hiểu (4,0–6,0đ)** sử dụng **ngữ liệu ngoài SGK** + **Viết (4,0–6,0đ)** kèm Rubric chấm chi tiết.
- **Môn tích hợp KHTN & LS&ĐL:** Rule Engine phân bổ tỷ trọng điểm theo đúng phân môn (Vật lí / Hóa học / Sinh học; Lịch sử / Địa lí) theo học kì của từng khối 6–9.
- **Bộ tài liệu xuất chuẩn (Teacher Pack 7991):** Đề học sinh + Hướng dẫn chấm & Đáp án + **Ma trận đề kiểm tra** + **Bản đặc tả đề kiểm tra**.

---

## 2. Kiến trúc Xử lý Công thức STEM & Hình vẽ (Single Source of Truth)

Nguyên tắc cốt lõi: **AI không bao giờ sinh HTML, CSS hay Word XML.** AI chỉ sinh **Canonical Exam JSON** (validate bằng Zod). Toàn bộ Web, `.docx` và `.pdf` đều render từ đúng 1 JSON này để đảm bảo đồng nhất 100%.

### 2.1. Quy ước Ngôn ngữ Biểu diễn trong JSON

| Loại nội dung | Quy ước lưu trữ trong JSON | Ví dụ |
| :--- | :--- | :--- |
| **Toán & Vật lí** | LaTeX chuẩn (`$...$` inline, `$$...$$` display) | `$$\begin{cases} 2x - y = 3 \\ \frac{x+1}{2} + \sqrt{y} = 4 \end{cases}$$`, `$P = U \cdot I = I^2 R$` |
| **Hóa học** | LaTeX + **`mhchem`** (`$\ce{...}$`) | `$\ce{2Fe(OH)3 ->[t^\circ] Fe2O3 + 3H2O}$`, `$\ce{SO4^{2-}}$`, `$\ce{BaSO4 v}$` |
| **Hình vẽ / Sơ đồ** | Structured `diagramSpec` JSON *(không sinh SVG thô từ AI)* | `{ type: "circuit_dc", components: [...] }`, `{ type: "coord_graph", fn: "2*x - 1" }` |
| **Bảng số liệu** | Structured `tableSpec` JSON (`headers`, `rows`, `align`) | Bảng thống kê Toán/Địa lí, bảng kết quả thí nghiệm Lí/Hóa |

### 2.2. Pipeline Render 3 Đích Không Lỗi (Web / DOCX / PDF)

```mermaid
flowchart LR
    A[Canonical Exam JSON] --> B[Web React Preview]
    A --> C[DOCX Exporter]
    A --> D[PDF Print Engine]
    B --> B1["KaTeX + mhchem (trust:false)"]
    B --> B2["SVG Engine (Allow-list)"]
    C --> C1["Temml (LaTeX/mhchem -> MathML)"]
    C1 --> C2["mathml2omml -> Native Word OMML"]
    C --> C3["@resvg/resvg-js (SVG -> 300 DPI PNG)"]
    D --> D1["Tier 1: A4 Print CSS (@page + KaTeX)"]
    D --> D2["Tier 2 (Optional VPS): Typst Worker"]
```

1. **Web Preview (Client — React):**
   - Dùng `katex` + `katex/contrib/mhchem` render đồng bộ, tốc độ < 10ms/đề, không nháy layout.
   - Bảng A4 Preview dùng đúng tỷ lệ `210mm × 297mm` (có nút bật/tắt ranh giới trang A4 để giáo viên kiểm soát ngắt trang trước khi tải).
2. **Xuất `.DOCX` chuẩn in ấn — Công thức Word Native (`OMML`) chỉnh sửa được:**
   - **Không dùng ảnh chụp cho công thức** (vì ảnh bị vỡ hạt khi in và giáo viên không sửa được số).
   - Luồng chuyển đổi trên Node.js thuần: `LaTeX / \ce{...}` → **`temml`** (hỗ trợ đầy đủ LaTeX + `mhchem`, xuất MathML chuẩn) → **`mathml2omml`** (chuyển sang Office Math Markup Language `<m:oMath>`) → chèn trực tiếp vào `docx` qua `ImportedXmlComponent`.
   - Hình vẽ từ `diagramSpec` → `server/secondary/diagramRenderer.js` dựng SVG chuẩn xác → `@resvg/resvg-js` (đã cài sẵn) xuất **PNG 300 DPI** chèn theo kích thước cm cố định.
   - **Quy chuẩn in ấn A4 (Word):** Khổ A4 (`11906 × 16838 twips`), lề Trên/Dưới `1.8 cm`, Trái `2.0 cm`, Phải `1.5 cm`; font **Times New Roman 12pt** (tiêu đề 13pt bold), giãn dòng `1.15`; bảng Header 2 cột (`UBND... / TRƯỜNG THCS...` | `ĐỀ KIỂM TRA...`); bật `keepNext` + `keepLines` cho từng câu hỏi và bảng để **không bao giờ bị cắt đôi câu hỏi sang trang sau**; đánh số trang `Trang X / Y`.
3. **Xuất `.PDF` chuẩn in ấn (Tối ưu RAM cho `render.yaml`):**
   - **Tier 1 (Mặc định — 0 MB RAM server, chạy mượt trên Render Free):** Component `SecondaryExamPrintView` dùng `@page { size: A4; margin: 18mm 15mm 18mm 20mm; }`, nhúng font Times/Liberation Serif + KaTeX vector, khóa `break-inside: avoid` trên từng block câu hỏi/bảng/hình vẽ → xuất PDF vector sắc nét 100% qua hộp thoại in/Save as PDF.
   - **Tier 2 (Khi cần tải file `.pdf` đóng gói chung trong `.zip` trên VPS / Render Standard ≥ 2GB RAM):** Worker độc lập gọi **Typst CLI** (biên dịch JSON → PDF vector trong ~80ms, tốn < 30MB RAM, không cần Chromium nặng 400MB+).

### 2.3. Hệ thống Dựng Hình Vector Xác định (`diagramRenderer.js`)

Tái sử dụng kiến trúc `server/primary/vectorRenderer.js` và mở rộng 6 bộ dựng hình cốt lõi cho THCS:
- `coord_graph`: Hệ trục $Oxy$, đồ thị hàm bậc nhất $y=ax+b$, parabol $y=ax^2$, điểm giao cắt.
- `geometry_2d`: Tam giác, đường cao, đường tròn, tiếp tuyến, góc ký hiệu cung (tính tọa độ bằng hình học giải tích, không để AI tự vẽ tọa độ pixel).
- `geometry_3d`: Hình chóp đều, hình trụ, hình nón, hình cầu (nét liền/nét khuất chuẩn kỹ thuật).
- `circuit_dc`: Sơ đồ mạch điện Vật lí (nguồn, khóa K, điện trở nối tiếp/song song, Ampe kế, Vôn kế).
- `optics_lens`: Thấu kính hội tụ/phân kì, trục chính, tiêu điểm $F, F'$, tia sáng tạo ảnh.
- `stat_chart`: Biểu đồ cột, cột ghép, đường, quạt tròn (Toán Thống kê & Địa lí 6–9).

---

## 3. Pipeline Sinh Đề 3 Tầng (Chống Ảo giác & Sai Công thức)

1. **Stage 1 — Deterministic Matrix Planner (`matrixPlanner.js`):**
   - Nhận `(subject, grade, term, examMode, customRatios, prompt)` → sinh khung Ma trận & Bản đặc tả cố định (tổng điểm = `10,00đ`, đủ 3 mức độ 40–30–30, đủ phân môn cho KHTN/LS&ĐL).
2. **Stage 2 — Structured AI Generator (`secondaryGenerator.js`):**
   - Gọi `@google/genai` với `responseMimeType: 'application/json'` và JSON Schema nghiêm ngặt.
   - Hỗ trợ **reroll 1 câu hỏi đơn lẻ** (`POST /api/secondary-exams/:id/reroll-question`) để giáo viên đổi câu chưa ưng mà không tốn token sinh lại cả đề.
3. **Stage 3 — Deterministic Validator & Auto-Repair (`secondaryValidator.js`):**
   - **Formula Dry-Run:** Chạy `temml` parse toàn bộ chuỗi `$...$` / `$\ce{...}$` trên server. Nếu có lỗi cú pháp LaTeX/mhchem → auto-fix các lỗi phổ biến (thiếu ngoặc, nhầm `\` kép) hoặc tự retry riêng câu đó (tối đa 2 lần).
   - **Chemistry Balance Check:** Với câu có phương trình hóa học trong đáp án, parser tách 2 vế phương trình để kiểm tra bảo toàn số nguyên tử từng nguyên tố.
   - **Scoring & Structural Check:** Xác minh tổng điểm = `10,00`, `mcq4` đủ 4 đáp án không trùng, `tf4` đủ 4 ý a/b/c/d và có cờ đáp án boolean rõ ràng, tự gắn `pinToBottom: true` cho đáp án tổng hợp (*"Cả A và B"*, *"Tất cả các phương án"*).
4. **Tích hợp Phòng thi Live QR:**
   - Nút **"Đưa sang Phòng thi QR"** chuyển Phần I (`mcq4`), Phần II (`tf4`) và Phần III (`short_answer`) thành `quiz_set` chuẩn, áp dụng nguyên cơ chế `antiCheatShuffle.js` (xáo trộn server-side, ẩn đáp án khỏi DevTools).

---

## 4. Kiến trúc Module & Cơ sở Dữ liệu

### 4.1. Bảng SQLite mới (`secondary_exam_sets`)

```sql
CREATE TABLE IF NOT EXISTS secondary_exam_sets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  subject TEXT NOT NULL,          -- math | literature | english | natural_science | history_geo | informatics | technology | civic_ed | comment_only
  grade INTEGER NOT NULL,         -- 6 | 7 | 8 | 9
  term TEXT NOT NULL,             -- gk1 | ck1 | gk2 | ck2 | grade10_prep
  exam_mode TEXT NOT NULL,        -- periodic_7991 | grade10_prep | rubric_comment
  duration_minutes INTEGER NOT NULL,
  school_name TEXT DEFAULT '',
  academic_year TEXT DEFAULT '2026 – 2027',
  title TEXT NOT NULL,
  prompt_used TEXT DEFAULT '',
  matrix_json TEXT NOT NULL,      -- Ma trận đề chuẩn 7991
  spec_json TEXT NOT NULL,        -- Bản đặc tả đề kiểm tra
  exams_json TEXT NOT NULL,       -- Danh sách 1–10 đề (Canonical Exam JSON)
  exam_count INTEGER NOT NULL DEFAULT 1,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  schema_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_secondary_exam_sets_user ON secondary_exam_sets(user_id, updated_at DESC);
```

### 4.2. Cấu trúc File tích hợp vào Repo hiện tại

- **Backend:**
  - `server/secondary/policyEngine.js` — Quy chuẩn TT 22, CV 7991, CV 3175, TT 30/2024, phân bổ môn tích hợp.
  - `server/secondary/matrixPlanner.js` — Sinh khung Ma trận & Bản đặc tả.
  - `server/secondary/secondaryGenerator.js` — Gọi Gemini với JSON Schema + reroll từng câu.
  - `server/secondary/secondaryValidator.js` — Validate Zod, dry-run LaTeX/mhchem, kiểm tra cân bằng hóa học & tổng điểm.
  - `server/secondary/formulaToOmml.js` — Chuyển LaTeX + mhchem → MathML (`temml`) → OMML (`mathml2omml`) an toàn XML.
  - `server/secondary/diagramRenderer.js` — Dựng SVG hình học, đồ thị, mạch điện, quang học, biểu đồ + xuất PNG 300 DPI qua `@resvg/resvg-js`.
  - `server/secondary/secondaryDocxExporter.js` — Xuất `.docx` / `.zip` chuẩn A4 (Đề + Đáp án + Ma trận + Bản đặc tả).
  - `server/routes/secondaryExams.routes.js` — CRUD, generate (tích hợp `billingService.chargeWalletAtomic` + auto-refund khi lỗi), reroll, export, convert-to-quiz.
- **Frontend:**
  - `client/src/pages/SecondaryExamStudioPage.jsx` — Studio soạn đề THCS (route `/secondary-studio`, gắn tab trên Navbar).
  - `client/src/components/secondary/RichStemText.jsx` — Render văn bản trộn `KaTeX + mhchem` an toàn (`trust: false`).
  - `client/src/components/secondary/SecondaryDiagramSvg.jsx` — Hiển thị SVG từ `diagramSpec` qua allow-list.
  - `client/src/components/secondary/SecondaryExamA4Sheet.jsx` — Xem trước & in PDF chuẩn A4 (Đề / Đáp án / Ma trận / Đặc tả).
- **Dependencies bổ sung tối thiểu (sạch lỗ hổng):**
  - Server: `temml`, `mathml2omml` (nhẹ, pure JS, không cần native binary ngoài `@resvg/resvg-js` đã có).
  - Client: `katex` (kèm `katex/contrib/mhchem` có sẵn trong gói `katex`).

---

## 5. Kiến trúc Bảo mật (Tuân thủ `SECURITY_PRODUCTION_HARDENING.md`)

| Mối đe dọa | Biện pháp bắt buộc trong kiến trúc THCS |
| :--- | :--- |
| **IDOR / Lộ đề giáo viên khác** | Mọi query `GET/PUT/DELETE/EXPORT/REROLL` bắt buộc `WHERE id = ? AND user_id = ?` sau `requireAuth`. Không dùng ID trần cho file tải về; export stream trực tiếp sau khi xác thực quyền sở hữu. |
| **CSRF & Abuse / Đốt token AI** | Mọi `POST/PUT/DELETE` đi qua CSRF double-submit + Origin/Referer allow-list; rate limit riêng cho `/generate` (VD: 5 req/phút/user) và `/export` (10 req/phút/user); trừ ví nguyên tử `chargeWalletAtomic` trước khi gọi AI và hoàn tiền tự động nếu AI thất bại. |
| **XSS qua Công thức LaTeX & SVG** | KaTeX khóa cứng `trust: false`, `maxExpand: 100`, `maxSize: 20` (chặn `\href{javascript:...}` và LaTeX macro bomb). `diagramRenderer.js` chỉ dựng SVG từ `diagramSpec` JSON qua Zod allow-list (chặn tuyệt đối `<script>`, `<foreignObject>`, `on*`, URL ngoài). |
| **Prompt Injection & Payload Bomb** | Tách biệt `systemInstruction` khỏi `prompt` người dùng; validate toàn bộ input bằng Zod (`prompt <= 1500` ký tự, `count` từ `1..10`, `schoolName <= 120` ký tự); giới hạn JSON body ở mức an toàn. |
| **XML Injection / Zip Bomb (DOCX)** | Escape toàn bộ ký tự đặc biệt XML trong `formulaToOmml.js` và text runs; giới hạn tối đa 10 đề/gói `.zip`, timeout export 30s; không dùng `xlsx` trong luồng THCS. |
| **Rò rỉ thông tin lỗi & Đáp án thi Live** | Client chỉ nhận `error` đã làm sạch + `code` + `requestId`, không lộ stack trace hay lỗi Gemini raw. Khi chuyển sang phòng thi QR, strip 100% `correctAnswer`, `tfAnswers`, `solutionSteps` ở server trước khi trả payload cho thí sinh. |

---

## 6. Lộ trình Triển khai Đề xuất (4 Phase gọn)

1. **Phase 1 (Core & Policy):** Migration bảng `secondary_exam_sets`, `policyEngine.js`, `matrixPlanner.js`, `secondaryValidator.js`, cài `temml` + `mathml2omml` + `katex`.
2. **Phase 2 (AI & Formula/Diagram):** `secondaryGenerator.js` (toàn bộ 8 môn điểm số + nhóm nhận xét + preset lớp 9 thi vào 10), `diagramRenderer.js`, `RichStemText.jsx`.
3. **Phase 3 (Print-Grade Export):** `formulaToOmml.js`, `secondaryDocxExporter.js` (Đề + Đáp án + Ma trận + Đặc tả chuẩn A4), `SecondaryExamA4Sheet.jsx` (Web preview + Print-to-PDF A4).
4. **Phase 4 (Integration & Security Test):** `secondaryExams.routes.js`, `SecondaryExamStudioPage.jsx`, nút chuyển sang Phòng thi QR, bộ test tự động (IDOR, CSRF, XSS KaTeX/SVG, OMML Word integrity, tổng điểm 10,00 và chấm TF4).
