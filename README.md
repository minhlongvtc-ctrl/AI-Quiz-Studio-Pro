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
