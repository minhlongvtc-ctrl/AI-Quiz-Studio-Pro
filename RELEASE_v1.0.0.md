# AI Quiz Studio Pro — Release v1.0.0

**Tag đề xuất:** `v1.0.0`  
**Ngày phát hành:** 18/12/2026  
**Trạng thái:** Bản phát hành hoàn chỉnh đầu tiên (sẵn sàng triển khai Internet & kiểm thử thực tế trên Render + PostgreSQL)

---

## Tổng quan phiên bản

**AI Quiz Studio Pro v1.0.0** đánh dấu cột mốc hoàn thiện nền tảng tạo đề thi chuẩn chương trình giáo dục Việt Nam bằng AI, số hóa tài liệu/ảnh chụp đề thi và tổ chức thi trắc nghiệm trực tuyến đồng bộ qua mã QR có cơ chế chống gian lận phía máy chủ. Hệ thống đã hoàn tất chuyển đổi cơ sở dữ liệu sang **PostgreSQL**, chuẩn hóa cấu hình triển khai một bước qua **Render Blueprint** (`render.yaml`) và tích hợp các lớp bảo mật cốt lõi cho môi trường Production.

---

## Các tính năng chính đã hoàn thiện

### 1. Hệ thống 3 Studio Soạn đề thi theo chuẩn Bộ GD&ĐT (MOET)
- **Studio Tiểu học (Lớp 1–5):** Soạn đề thi, ma trận và bảng đặc tả bám sát Thông tư 27 và định hướng đánh giá học sinh tiểu học (`PrimaryExamStudioPage`).
- **Studio THCS (Lớp 6–9):** Tạo đề thi chuẩn Thông tư 22 & Công văn 7991 (`SecondaryExamStudioPage`).
- **Studio THPT (Lớp 10–12):** Hỗ trợ cấu trúc đề thi theo CTGDPT 2018 & Quyết định 764 (trắc nghiệm nhiều lựa chọn, đúng/sai, trả lời ngắn) (`HighSchoolExamStudioPage`).
- **Chuẩn hóa công thức Toán học & Xuất tệp Word (`.docx`):** Hiển thị công thức sắc nét trên web bằng **KaTeX** (`temml`) và xuất tệp Word giữ nguyên công thức gốc **OMML (`<m:oMath>`)** qua `mathml2omml` & `docx`.

### 2. Số hóa Tài liệu, Ảnh chụp Đề thi & Trình biên tập Quiz
- **AI Studio từ tài liệu (`StudioPage`):** Hỗ trợ tải lên tệp `.pdf`, `.docx`, `.xlsx`, tự động trích xuất nội dung, lập dàn ý và sinh bộ câu hỏi trắc nghiệm bằng AI.
- **Nhập đề & Số hóa ảnh chụp (`ImportQuizPage` / `imageExams`):** Hỗ trợ chuyển đổi đề thi từ tệp có sẵn hoặc ảnh chụp đề giấy sang bộ câu hỏi số hóa.
- **Trình biên tập câu hỏi (`QuizEditorPage` & `DashboardPage`):** Quản lý thư viện bộ đề, chỉnh sửa câu hỏi, đáp án, giải thích và thời gian làm bài trực quan.
- **Đa nhà cung cấp AI & Fallback tự động:** Tích hợp **Google Gemini** (`@google/genai`, mặc định `gemini-3.5-flash`) cùng cơ chế chuyển đổi dự phòng sang **OpenAI-compatible** (OpenAI / GitHub Models / OpenRouter) và **Groq**.

### 3. Live QR Arena — Thi trực tuyến đồng bộ & Chống gian lận
- **Phòng điều khiển Host (`HostRoomPage`):** Tự động sinh mã QR theo domain công khai hoặc IP LAN, theo dõi danh sách phòng chờ, điều khiển bắt đầu/chuyển câu và xem bảng xếp hạng trực tiếp.
- **Phòng thi thí sinh (`PlayRoomPage`):** Quét QR tham gia ngay trên điện thoại (4G/5G hoặc Wi-Fi) không cần cài app.
- **Chống gian lận phía máy chủ:**
  - Trộn thứ tự câu hỏi và đáp án riêng cho từng thí sinh bằng thuật toán **Seeded Fisher-Yates**.
  - Loại bỏ hoàn toàn đáp án đúng khỏi payload trả về trình duyệt.
  - Khôi phục phiên làm bài liền mạch khi thí sinh bấm F5 hoặc chập chờn kết nối.
- **Xuất báo cáo kết quả:** Tự động xếp hạng theo Điểm số → Số câu đúng → Tốc độ và hỗ trợ tải bảng điểm `.CSV`.

### 4. Tài khoản, Thanh toán VietQR & Quản trị Real-time
- **Quản lý tài khoản & Ví (`AccountPage`):** Tích hợp nạp ví tự động qua **VietQR & SePay Webhook**, kèm cơ chế tự động hoàn các lệnh tạm giữ ví bị treo khi máy chủ khởi động lại.
- **Cổng Quản trị Admin (`AdminDashboardPage`):**
  - Cấp quyền Admin bảo mật qua CLI nội bộ (`npm run admin:manage`), hỗ trợ xác thực 2FA và giới hạn IP (`ADMIN_ALLOWED_IPS`).
  - Cấu hình **Typography** (tự host **IBM Plex Sans** & **Be Vietnam Pro** qua `@fontsource`) và hiệu ứng **Liquid Orb** đồng bộ tức thời đến toàn bộ trình duyệt qua **SSE (Server-Sent Events)**.

### 5. Hạ tầng Production & Gia cố Bảo mật
- **Nâng cấp PostgreSQL:** Chuyển toàn bộ lưu trữ sang **PostgreSQL** (`pg` Connection Pool, hỗ trợ SSL) kèm công cụ di trú từ dữ liệu SQLite cũ (`npm run db:migrate-from-sqlite`).
- **Triển khai tự động trên Render:** Tích hợp `render.yaml` tự động khởi tạo đồng bộ Web Service (`Node.js >= 22.5.0`) + Managed PostgreSQL (`ai-quiz-studio-db`), giới hạn tải tệp `20MB` và endpoint kiểm tra sức khỏe `/healthz`.
- **Bảo vệ ứng dụng:** Fail-fast nếu thiếu `JWT_SECRET` (`>= 32` ký tự) ở production, tích hợp `securityHeaders`, `csrfProtection`, `rateLimit` cho `/api/auth` & `/api/rooms`, cùng `X-Robots-Tag: noindex` và `/robots.txt` chặn bot lập chỉ mục.

---

## Ngăn xếp Công nghệ (Tech Stack)

- **Backend:** Node.js (`>= 22.5.0`), Express 4, PostgreSQL (`pg`), Zod, JWT, `bcryptjs`, `@google/genai`, `docx`, `temml`, `mathml2omml`, `pdf-parse`, `mammoth`, `xlsx`, `qrcode`.
- **Frontend:** React 19, Vite 6, React Router 7, Tailwind CSS 4, KaTeX, Lucide React.
- **Tài liệu đi kèm:** `README.md`, `SECURITY_PRODUCTION_HARDENING.md`, `security_audit_expert_ai_quiz_studio_pro.md`.

---

## Ghi chú triển khai nhanh trên GitHub Releases

1. Đẩy các thay đổi mới nhất lên nhánh `main` trên GitHub.
2. Vào mục **Releases** (cột phải trang repository) → chọn **Draft a new release**.
3. Chọn **Choose a tag** → nhập `v1.0.0` → chọn **Create new tag: v1.0.0 on publish**.
4. **Release title:** `AI Quiz Studio Pro v1.0.0 — Initial Production Release`.
5. Dán toàn bộ nội dung tóm tắt từ tệp này vào ô mô tả (có thể tích **Set as a pre-release** nếu muốn gắn mốc thử nghiệm 12 giáo viên trước, hoặc để mặc định là **Latest release**), sau đó nhấn **Publish release**.
