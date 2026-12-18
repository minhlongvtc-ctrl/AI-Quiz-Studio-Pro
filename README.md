# AI Quiz Studio Pro

Nền tảng tạo đề thi chuẩn chương trình giáo dục Việt Nam bằng AI, số hóa đề thi từ tài liệu/ảnh chụp và tổ chức thi trắc nghiệm trực tuyến đồng bộ qua mã QR có cơ chế chống gian lận phía máy chủ.

---

## Tính năng nổi bật

### 1. Hệ thống Studio Soạn đề thi theo chuẩn Bộ GD&ĐT (MOET)
- **Studio Tiểu học (Lớp 1–5):** Soạn đề, ma trận và bảng đặc tả bám sát Thông tư 27 và định hướng đổi mới đánh giá tiểu học.
- **Studio THCS (Lớp 6–9):** Sinh đề thi theo cấu trúc Thông tư 22 & Công văn 7991.
- **Studio THPT (Lớp 10–12):** Hỗ trợ cấu trúc đề thi theo CTGDPT 2018 & Quyết định 764 (trắc nghiệm nhiều lựa chọn, đúng/sai, trả lời ngắn).
- **Hiển thị & Xuất công thức Toán học chuẩn:** Render giao diện bằng **KaTeX** (`temml`) và xuất tệp Microsoft Word (`.docx`) giữ nguyên công thức **OMML (`<m:oMath>`)** qua `mathml2omml` & `docx`.

### 2. Số hóa Tài liệu & Ảnh chụp Đề thi bằng AI
- **Tạo Quiz từ tài liệu:** Tải lên tệp `.pdf`, `.docx`, `.xlsx` để trích xuất nội dung, tóm tắt dàn ý và tự động đề xuất bộ câu hỏi.
- **Số hóa ảnh chụp đề (`Image Exams`):** Nhận diện nội dung, công thức và cấu trúc câu hỏi trực tiếp từ ảnh chụp đề thi giấy.
- **Đa nhà cung cấp AI & Fallback tự động:** Tích hợp chính thức **Google Gemini** (`@google/genai`), hỗ trợ cấu hình chuyển đổi dự phòng sang **OpenAI-compatible** (OpenAI / GitHub Models / OpenRouter) hoặc **Groq**.

### 3. Live QR Arena (Thi trực tuyến đồng bộ & Chống gian lận)
- **Tham gia tức thì qua QR:** Tự động tạo mã QR theo domain public (Render/HTTPS) hoặc IP LAN; thí sinh dùng 4G/5G hoặc Wi-Fi bất kỳ đều vào được phòng chờ.
- **Chống gian lận phía máy chủ:** Trộn thứ tự câu hỏi và phương án riêng cho từng thí sinh bằng thuật toán **Seeded Fisher-Yates**, loại bỏ hoàn toàn đáp án đúng khỏi payload gửi xuống trình duyệt.
- **Bền vững phiên thi:** Tự động khôi phục tiến độ nếu thí sinh tải lại trang (F5) hoặc chập chờn mạng; tự động xếp hạng theo Điểm số → Số câu đúng → Tốc độ và hỗ trợ xuất bảng điểm `.CSV`.

### 4. Quản trị Hệ thống, Thanh toán & Giao diện Real-time
- **Quản trị bảo mật cao:** Chỉ cấp quyền Admin qua CLI nội bộ (`npm run admin:manage`), hỗ trợ xác thực 2FA và giới hạn dải IP quản trị (`ADMIN_ALLOWED_IPS`).
- **Tùy biến giao diện đồng bộ SSE:** Thay đổi bộ chữ tự host (**IBM Plex Sans** & **Be Vietnam Pro** qua `@fontsource`) và hiệu ứng **Liquid Orb** áp dụng tức thời tới toàn bộ người dùng.
- **Thanh toán tự động:** Tích hợp **VietQR & SePay Webhook** kèm cơ chế tự động hoàn các lệnh tạm giữ ví bị treo khi máy chủ khởi động lại.

---

## Công nghệ sử dụng

| Thành phần | Công nghệ / Thư viện chính |
| :--- | :--- |
| **Backend** | Node.js (`>= 22.5.0`), Express 4, Zod, JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser` |
| **Cơ sở dữ liệu** | PostgreSQL (`pg` Connection Pool, hỗ trợ SSL) |
| **Frontend** | React 19, Vite 6, React Router 7, Tailwind CSS 4, KaTeX, Lucide React |
| **AI & Xử lý tài liệu** | `@google/genai`, `docx`, `temml`, `mathml2omml`, `pdf-parse`, `mammoth`, `xlsx`, `@resvg/resvg-js`, `qrcode` |
| **Triển khai** | GitHub + Render Blueprint (`render.yaml` kèm Managed PostgreSQL) |

---

## Cấu trúc thư mục

```text
AI Quiz Studio Pro/
├── client/                  # Frontend React 19 + Vite + Tailwind CSS
├── server/
│   ├── config/              # Quản lý biến môi trường (env.js)
│   ├── db/                  # Kết nối PostgreSQL, khởi tạo schema & seed data
│   ├── middleware/          # Auth, CSRF, Rate Limit, Security Headers, Upload
│   ├── routes/              # 16 nhóm REST API & SSE (auth, ai, rooms, exams, billing, admin...)
│   ├── services/            # Logic AI, chống gian lận, quản lý phòng thi, xuất Word, billing
│   ├── primary/             # Nghiệp vụ đề thi Tiểu học
│   ├── secondary/           # Nghiệp vụ đề thi THCS
│   ├── highschool/          # Nghiệp vụ đề thi THPT
│   └── scripts/             # CLI quản trị Admin & di trú dữ liệu từ SQLite sang PostgreSQL
├── render.yaml              # Cấu hình triển khai tự động trên Render (Web + PostgreSQL)
├── server.js                # Entry point khởi chạy server
└── package.json             # Scripts & dependencies backend
```

---

## Hướng dẫn cài đặt & Chạy trên máy cục bộ (Local)

### Yêu cầu môi trường
- **Node.js** phiên bản `>= 22.5.0`
- **PostgreSQL** phiên bản `>= 15` (cục bộ hoặc cloud như Render / Neon / Supabase)

### Bước 1: Cài đặt thư viện
```bash
git clone <url-repository-cua-ban>
cd "AI Quiz Studio Pro"
npm run install:all
```

### Bước 2: Cấu hình biến môi trường
Sao chép tệp mẫu `.env.example` thành `.env` và điền thông tin kết nối:

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL từ máy chủ cục bộ hoặc cloud |
| `DATABASE_SSL` | Khuyên dùng | Đặt `true` khi kết nối PostgreSQL cloud (Render/Neon/Supabase) |
| `JWT_SECRET` | Có (Prod) | Chuỗi bí mật ký JWT, **bắt buộc tối thiểu 32 ký tự** ở chế độ `production` |
| `GEMINI_API_KEY` | Khuyên dùng | API Key của Google Gemini (mặc định dùng model `gemini-3.5-flash`) |
| `GEMINI_MODEL` | Không | Model chính (mặc định: `gemini-3.5-flash`) |
| `GEMINI_THINKING_LEVEL` | Không | Mức suy luận của Gemini (`LOW`, `MEDIUM`, `HIGH`) |
| `MAX_UPLOAD_MB` | Không | Giới hạn dung lượng tệp tải lên mỗi file (khuyên dùng `20` trên Production) |
| `PUBLIC_URL` | Không | Domain công khai của ứng dụng để sinh mã QR chính xác |
| `SEPAY_WEBHOOK_SECRET` | Khi bật thanh toán | Khóa xác thực webhook từ SePay |
| `ADMIN_ALLOWED_IPS` | Không | Danh sách IP được phép vào cổng Admin (phân cách bằng dấu phẩy) |

*(Tùy chọn dự phòng AI: hỗ trợ cấu hình thêm `AI_PRIMARY_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`.)*

### Bước 3: Khởi chạy ứng dụng

**Chế độ phát triển (Development):**
```bash
# Terminal 1: Chạy backend (tự động reload)
npm run dev:server

# Terminal 2: Chạy frontend Vite dev server
npm run dev:client
```

**Chế độ hoàn chỉnh (Production build trên Local):**
```bash
npm run build
npm start
```
Truy cập ứng dụng tại cổng `3000` trên `localhost` (kiểm tra trạng thái máy chủ và kết nối PostgreSQL tại endpoint `/healthz`).

### Lệnh quản trị hữu ích
- **Tạo hoặc cấp quyền Admin:**
  ```bash
  npm run admin:manage
  ```
- **Di trú dữ liệu cũ từ SQLite (`data/quiz.db`) sang PostgreSQL:**
  ```bash
  npm run db:migrate-from-sqlite
  ```

---

## Triển khai lên Internet với GitHub + Render

Dự án đã tích hợp sẵn tệp `render.yaml` (Render Blueprint) để tự động khởi tạo cả **Web Service (Node.js)** và **PostgreSQL Database (`ai-quiz-studio-db`)**.

1. Đẩy mã nguồn lên repository GitHub (khuyên dùng **Private Repository**; tệp `.gitignore` đã loại trừ sẵn `.env`, `data/`, `node_modules/` và `client/dist/`).
2. Đăng nhập **Render Dashboard** (`dashboard.render.com`) bằng tài khoản GitHub.
3. Chọn **New +** → **Blueprint** → chọn repository của dự án.
4. Nhập các biến môi trường bí mật (`sync: false`) trong giao diện Render:
   - `GEMINI_API_KEY`
   - `SEPAY_WEBHOOK_SECRET` *(nếu sử dụng tính năng nạp ví VietQR)*
5. Nhấn **Apply** để Render tự động cài đặt, build frontend (`client/dist`), kết nối PostgreSQL và khởi chạy server.
6. Kiểm tra sức khỏe hệ thống tại endpoint `/healthz` trên domain Render của bạn — phản hồi chuẩn:
   ```json
   { "ok": true, "service": "ai-quiz-studio", "database": "postgresql" }
   ```

> **Lưu ý khi vận hành gói Render Free:**
> - Web Service gói Free sẽ tự chuyển sang chế độ ngủ sau 15 phút không có lưu lượng truy cập (lần mở đầu tiên sau khi ngủ mất khoảng 30–50 giây để khởi động lại).
> - Dữ liệu tài khoản, bộ đề và cấu hình được lưu bền vững trên **PostgreSQL**, nhưng tệp tải lên tạm thời trong ổ đĩa cục bộ (`data/uploads`) sẽ không lưu vĩnh viễn sau khi redeploy nếu chưa gắn Persistent Disk hoặc Object Storage.

---

## Bảo mật tích hợp

- **Production Fail-Fast:** Server tự động từ chối khởi động ở `NODE_ENV=production` nếu thiếu `JWT_SECRET` đủ mạnh (`>= 32` ký tự).
- **Bảo vệ HTTP & API:** Thiết lập `trust proxy`, `securityHeaders`, `csrfProtection`, `rateLimit` riêng cho `/api/auth` và `/api/rooms`, cùng `Cache-Control: private, no-store` cho API.
- **Chống lập chỉ mục (Anti-Indexing):** Header `X-Robots-Tag: noindex, nofollow` và `/robots.txt` chặn bot tìm kiếm truy cập phòng thi, tài liệu và khu vực quản trị.
- **Kiểm tra trước khi đẩy code:** Tham khảo tài liệu `SECURITY_PRODUCTION_HARDENING.md` và `security_audit_expert_ai_quiz_studio_pro.md` trong kho mã nguồn.

---

## Giấy phép & Thành phần Mã nguồn mở (Open Source Licenses)

### 1. Bản quyền dự án
Mã nguồn ứng dụng, thiết kế nghiệp vụ và tài liệu thuộc dự án **AI Quiz Studio Pro** thuộc bản quyền của chủ sở hữu dự án (*All Rights Reserved*, trừ khi có thỏa thuận cấp phép riêng). Dự án sử dụng và tuân thủ đầy đủ điều khoản cấp phép của các thư viện, phông chữ và nền tảng mã nguồn mở bên thứ ba dưới đây.

### 2. Danh mục thư viện Backend (`package.json`)

| Gói thư viện | Giấy phép (SPDX) | Vai trò trong hệ thống |
| :--- | :---: | :--- |
| [`@google/genai`](https://github.com/googleapis/js-genai) | `Apache-2.0` | SDK chính thức tích hợp Google Gemini AI |
| [`@resvg/resvg-js`](https://github.com/yisibl/resvg-js) | `MPL-2.0` | Kết xuất đồ họa vector SVG sang ảnh PNG |
| [`bcryptjs`](https://github.com/dcodeIO/bcrypt.js) | `BSD-3-Clause` | Băm và xác thực mật khẩu người dùng |
| [`cookie-parser`](https://github.com/expressjs/cookie-parser) | `MIT` | Phân tích HTTP Cookie cho Express |
| [`docx`](https://github.com/dolanmiu/docx) | `MIT` | Khởi tạo và xuất đề thi định dạng Microsoft Word (`.docx`) |
| [`dotenv`](https://github.com/motdotla/dotenv) | `BSD-2-Clause` | Quản lý biến môi trường từ tệp `.env` |
| [`express`](https://github.com/expressjs/express) | `MIT` | Web framework xử lý REST API & Server-Sent Events (SSE) |
| [`fast-xml-parser`](https://github.com/NaturalIntelligence/fast-xml-parser) | `MIT` | Phân tích và xử lý cấu trúc XML / OOXML |
| [`jsonwebtoken`](https://github.com/auth0/node-jsonwebtoken) | `MIT` | Ký và xác thực phiên đăng nhập bằng JWT |
| [`jszip`](https://github.com/Stuk/jszip) | `MIT OR GPL-3.0-or-later` *(chọn `MIT`)* | Đọc/ghi tệp nén ZIP và cấu trúc gói tài liệu Office |
| [`mammoth`](https://github.com/mwilliamson/mammoth.js) | `BSD-2-Clause` | Trích xuất văn bản và cấu trúc từ tệp Word (`.docx`) |
| [`mathml2omml`](https://github.com/fiduswriter/mathml2omml) | `LGPL-3.0-or-later` | Chuyển đổi công thức MathML sang Office MathML (`<m:oMath>`) |
| [`multer`](https://github.com/expressjs/multer) | `MIT` | Middleware xử lý tải tệp `multipart/form-data` |
| [`nodemailer`](https://github.com/nodemailer/nodemailer) | `MIT-0` | Gửi email xác thực và thông báo hệ thống |
| [`pdf-parse`](https://github.com/mehmet-kozan/pdf-parse) | `Apache-2.0` | Trích xuất nội dung văn bản từ tài liệu PDF |
| [`pg`](https://github.com/brianc/node-postgres) | `MIT` | Trình kết nối và Connection Pool cho PostgreSQL |
| [`qrcode`](https://github.com/soldair/node-qrcode) | `MIT` | Sinh mã QR cho phòng thi trực tuyến và thanh toán |
| [`temml`](https://github.com/ronkok/Temml) | `MIT` | Biên dịch biểu thức Toán học LaTeX sang MathML |
| [`xlsx`](https://github.com/SheetJS/sheetjs) | `Apache-2.0` | Đọc và trích xuất dữ liệu bảng tính Excel (`.xlsx`, `.csv`) |
| [`zod`](https://github.com/colinhacks/zod) | `MIT` | Kiểm tra và xác thực lược đồ dữ liệu (Schema Validation) |

### 3. Danh mục thư viện Frontend, Phông chữ & Công cụ Build (`client/package.json`)

| Gói thư viện / Tài nguyên | Giấy phép (SPDX) | Vai trò trong hệ thống |
| :--- | :---: | :--- |
| [`react`](https://github.com/facebook/react) & [`react-dom`](https://github.com/facebook/react) | `MIT` | Thư viện lõi xây dựng giao diện người dùng (React 19) |
| [`react-router-dom`](https://github.com/remix-run/react-router) | `MIT` | Điều hướng định tuyến ứng dụng đơn trang (SPA) |
| [`katex`](https://github.com/KaTeX/KaTeX) | `MIT` | Hiển thị công thức Toán/Lý/Hóa tốc độ cao trên trình duyệt |
| [`lucide-react`](https://github.com/lucide-icons/lucide) | `ISC` | Bộ biểu tượng giao diện vector mã nguồn mở |
| [`@fontsource/be-vietnam-pro`](https://github.com/fontsource/font-files) | `OFL-1.1` | Phông chữ **Be Vietnam Pro** tự host (SIL Open Font License 1.1) |
| [`@fontsource/ibm-plex-sans`](https://github.com/fontsource/font-files) | `OFL-1.1` | Phông chữ **IBM Plex Sans** tự host (SIL Open Font License 1.1) |
| [`tailwindcss`](https://github.com/tailwindlabs/tailwindcss) & [`@tailwindcss/vite`](https://github.com/tailwindlabs/tailwindcss) | `MIT` | Hệ thống CSS utility-first cho giao diện |
| [`vite`](https://github.com/vitejs/vite) & [`@vitejs/plugin-react`](https://github.com/vitejs/vite-plugin-react) | `MIT` | Công cụ đóng gói và máy chủ phát triển Frontend |

### 4. Nền tảng vận hành & Ghi chú tuân thủ giấy phép
- **Hạ tầng nền tảng:** Dự án vận hành trên **Node.js** (`MIT` & các giấy phép thành phần upstream) và hệ quản trị cơ sở dữ liệu **PostgreSQL** (`PostgreSQL License`).
- **Lựa chọn giấy phép kép (`jszip`):** Gói `jszip` được phát hành theo giấy phép kép `MIT OR GPL-3.0-or-later`; dự án này lựa chọn sử dụng theo điều khoản **`MIT`**.
- **Thư viện Copyleft yếu (`LGPL-3.0-or-later` & `MPL-2.0`):** Hai thư viện `mathml2omml` (`LGPL-3.0-or-later`) và `@resvg/resvg-js` (`MPL-2.0`) được liên kết động nguyên bản qua trình quản lý gói `npm` (`node_modules`) mà không chỉnh sửa mã nguồn gốc của thư viện.
- **Phông chữ mở (`OFL-1.1`):** Các bộ chữ tự host theo giấy phép **SIL Open Font License 1.1** được nhúng phục vụ hiển thị giao diện web, không tách bán riêng tệp phông chữ độc lập.
- Toàn văn nội dung giấy phép gốc của từng gói đi kèm trực tiếp trong thư mục `node_modules/<tên-gói>/LICENSE` (hoặc `client/node_modules/<tên-gói>/LICENSE`) khi cài đặt dự án.
