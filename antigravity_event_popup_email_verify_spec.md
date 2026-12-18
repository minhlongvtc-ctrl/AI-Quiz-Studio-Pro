# Đặc tả Kiến trúc & Triển khai Module Sự kiện (Event), Popup Đăng ký & Xác thực Email Chống Tài khoản Ảo — AI Quiz Studio Pro

> **Tài liệu kỹ thuật dành cho Antigravity** để triển khai trọn vẹn hệ thống **Quản trị Sự kiện (Event & Promo Popup)**, **Tự động thưởng ví khi đăng ký**, và **Xác thực Email thật chống lạm dụng tài khoản ảo** trên dự án **AI Quiz Studio Pro** (`Node.js + Express + PostgreSQL + React 19/Vite + Tailwind CSS 4`).

---

## 1. Phạm vi & Nguyên tắc Tuân thủ Chuẩn Dự án

Khi triển khai module này, Antigravity **bắt buộc tuân thủ đồng thời** toàn bộ các tệp đặc tả hiện có ở thư mục gốc của dự án:

1. **Chuẩn Cơ sở dữ liệu (`server/db/database.js` & `billingService.js`):**
   - Toàn bộ lưu trữ dùng **PostgreSQL** (`pg` pool, parameterized queries `$1, $2...`).
   - Mọi thao tác cộng tiền ví phải chạy trong `withTransaction` với khóa dòng `FOR UPDATE`, ghi đầy đủ vào bảng **`wallet_ledger`** hiện có (`type = 'event_bonus'`, `reference_type = 'promotional_event'`, `note = event.ledger_note`) để hiển thị đồng bộ trên trang quản trị ví của Admin và lịch sử ví của người dùng.
   - Giữ nguyên cơ chế **3 lượt miễn phí** (`MAX_FREE_TRIALS = 3`, `free_trials_used = 0`) cho mọi tài khoản mới; tiền thưởng sự kiện (mặc định `50.000đ`) là phần **cộng thêm độc lập** vào `users.wallet_balance`.
2. **Chuẩn Typography & UI (`antigravity_typography_adminfont_spec.md`):**
   - Dùng biến CSS `--font-app-body` (`IBM Plex Sans`) và `--font-app-heading` (`IBM Plex Sans` / `Be Vietnam Pro`), không phụ thuộc Google Fonts CDN.
   - Trọng lượng chữ chuẩn (`600` cho tiêu đề, `500` cho nhãn/nút, `400` cho mô tả), dùng lớp `.tabular-num` cho số tiền VNĐ, bộ đếm suất và thời gian; **không** dùng emoji lấp lánh (`✨`) trong tiêu đề/nút điều hướng chính.
   - Không ghi đè CSS lên vùng đề thi (`.exam-paper`, `.katex`).
3. **Chuẩn Bảo mật Production (`SECURITY_PRODUCTION_HARDENING.md` & `security_audit_expert_ai_quiz_studio_pro.md`):**
   - Mọi API quản trị bắt buộc đi qua `requireAdmin` (đã có 2FA + `ADMIN_ALLOWED_IPS`), `csrfProtection` và ghi nhật ký vào bảng **`admin_audit_logs`** hiện có.
   - Validate mọi đầu vào bằng **Zod**.
   - **Tuyệt đối không** dùng `dangerouslySetInnerHTML` trực tiếp trên DOM chính cho mã HTML/CSS tùy biến của Admin để loại bỏ hoàn toàn nguy cơ Stored XSS (chi tiết cơ chế cô lập Sandbox ở Mục 6).
   - Mọi mã kích hoạt email/OTP lưu trong DB dưới dạng **SHA-256 hash**, không lưu plaintext.

---

## 2. Kịch bản Nghiệp vụ Chi tiết (End-to-End User & Admin Flows)

### 2.1. Kịch bản 1 — Người dùng lần đầu vào Web App & Nhận thưởng 50.000đ
1. **Khách chưa đăng nhập** truy cập vào trang chủ hoặc bất kỳ trang public nào của AI Quiz Studio Pro.
2. Frontend gọi `GET /api/events/active` (và lắng nghe SSE `/api/events/active/stream`). Nếu có sự kiện đang hoạt động (đang bật thủ công HOẶC nằm trong khoảng `start_at <= NOW() <= end_at`, và chưa hết `max_claims`) và khách chưa tắt popup theo quy tắc `show_frequency`, hệ thống hiển thị **Popup Sự kiện** (bố cục thẻ 2 cột hiện đại).
3. Khách bấm nút **Đăng ký nhận 50.000đ →** trên Popup:
   - Popup đóng lại và mở ngay **Cửa sổ / Form Đăng ký tài khoản** kèm ngữ cảnh `eventId` / `eventSlug` (lưu tạm ở state & `sessionStorage`).
   - Khách nhập: **Họ và tên**, **Email thật**, **Mật khẩu** (tối thiểu 8 ký tự), xác nhận mật khẩu.
4. Khi khách bấm **Đăng ký**, Backend (`POST /api/auth/register`) thực hiện **kiểm tra chống tài khoản ảo 5 lớp** (xem Mục 4):
   - Chuẩn hóa email (`email_normalized`) → kiểm tra trùng tuyệt đối (chặn Gmail `+alias` và dấu chấm).
   - Chặn tên miền email rác/tạm thời (disposable email blocklist).
   - Kiểm tra bản ghi DNS **MX** của tên miền email có tồn tại máy chủ nhận thư thật hay không.
   - Kiểm tra Rate Limit theo IP và giới hạn suất nhận thưởng theo IP của sự kiện.
   - Tạo tài khoản với trạng thái `email_verified = 0`, `wallet_balance = 0`, `free_trials_used = 0` (chưa cộng 50.000đ ngay ở bước này để chống tạo tài khoản ảo).
   - Sinh **Token kích hoạt + Mã OTP 6 số** (hết hạn sau 15 phút) và gửi email xác thực đến hộp thư người dùng.
   - Tạo bản ghi `event_claims` ở trạng thái `pending_verification` gắn với sự kiện đang chạy.
5. **Kích hoạt Email & Tự động cộng thưởng:**
   - Người dùng bấm **Link kích hoạt trong email** HOẶC nhập **Mã OTP 6 số** trên màn hình xác thực (`POST /api/auth/verify-email` / `GET /api/auth/verify-email`).
   - Trong **1 Transaction PostgreSQL nguyên tử (`withTransaction`)**:
     - Cập nhật `users.email_verified = 1`, `email_verified_at = NOW()`.
     - Khóa dòng sự kiện (`SELECT ... FROM promotional_events WHERE id = $1 FOR UPDATE`) và dòng người dùng (`SELECT ... FROM users WHERE id = $1 FOR UPDATE`).
     - Kiểm tra lại điều kiện: sự kiện vẫn hợp lệ, chưa vượt `max_claims`, user chưa từng nhận sự kiện này (`UNIQUE(event_id, user_id)`).
     - Cộng `event.reward_vnd` (VD: `50000`) vào `users.wallet_balance`.
     - Ghi 1 dòng vào **`wallet_ledger`**:
       - `type = 'event_bonus'`
       - `amount_vnd = 50000`
       - `balance_before = 0`, `balance_after = 50000`
       - `reference_type = 'promotional_event'`, `reference_id = event.id`
       - `note = event.ledger_note` (mặc định: **`"Tặng chương trình testing app"`**)
       - `actor_id = 'system'`
     - Cập nhật `event_claims.status = 'credited'`, `credited_at = NOW()` và tăng `promotional_events.claimed_count = claimed_count + 1`.
   - Người dùng tự động được đăng nhập (hoặc cập nhật phiên hiện tại), thấy ngay **Ví: 50.000đ** và **3 lượt miễn phí**, kèm thông báo chúc mừng kích hoạt thành công.
   - Trong trang **Quản trị Admin → Lịch sử ví & Quản trị Sự kiện**, giao dịch `+50.000đ` với nội dung `"Tặng chương trình testing app"` xuất hiện ngay lập tức.

### 2.2. Kịch bản 2 — Quản trị Sự kiện trong Trang Admin
Admin đăng nhập cổng `/admin` (đã qua 2FA) và mở tab mới **"Sự kiện & Popup"**:
- **Tạo nhiều sự kiện:** Tạo không giới hạn sự kiện (VD: *Testing App Tháng 12*, *Chào năm học mới*, *Ưu đãi Giáo viên THPT*), đặt độ ưu tiên (`priority`) để hệ thống chọn sự kiện hiển thị khi có nhiều sự kiện cùng chạy.
- **Hai chế độ Bật/Tắt linh hoạt:**
  - **Thủ công (`manual`):** Admin gạt nút Bật/Tắt trực tiếp, có hiệu lực tức thì qua SSE.
  - **Tự động theo lịch (`scheduled`):** Admin chọn `start_at` và `end_at` (hiển thị theo múi giờ Việt Nam `UTC+7`). Server tự động đánh giá trạng thái hoạt động dựa trên đồng hồ PostgreSQL `NOW()` mà không cần cron thủ công; khi hết hạn sẽ tự động tắt Popup và ngừng cộng thưởng.
- **Cấu hình tài chính & chống lạm dụng:** Thiết lập `reward_vnd` (VNĐ), nội dung ghi sổ ví (`ledger_note`), tổng số suất tối đa (`max_claims`, để trống = không giới hạn), giới hạn số tài khoản nhận thưởng trên cùng 1 IP (`max_claims_per_ip`, mặc định `3` để hỗ trợ mạng Wi-Fi trường học/gia đình nhưng chặn farm hàng loạt).
- **Thiết kế Popup trực quan & Chèn code tùy biến:** Chọn giữa **Mẫu 2 cột chuẩn (Visual Builder)** giống ảnh mẫu hoặc **Chèn mã HTML/CSS tùy biến (Sandboxed Custom Code)**, kèm nút **Xem trước Popup (Live Preview)** ngay trong Admin trước khi lưu.
- **Theo dõi & Kiểm soát:** Xem KPI tổng lượt đã nhận / tổng tiền đã tặng, bảng danh sách tài khoản đã nhận thưởng (lọc theo sự kiện, trạng thái xác thực email, IP), và xuất `.CSV` đối soát.

### 2.3. Kịch bản 3 — Tài khoản cũ & Lỗi biên (Edge Cases)
- **Tài khoản đã tồn tại trước khi nâng cấp:** Migration tự động đánh dấu `email_verified = 1` cho toàn bộ user hiện có để không làm gián đoạn Admin hay tài khoản đang sử dụng.
- **Người dùng đăng ký trực tiếp (không bấm qua Popup) trong thời gian có Sự kiện đang chạy:** Nếu sự kiện bật cờ `apply_to_direct_signup = true` (mặc định bật), người dùng vẫn được gắn `pending_event_id` của sự kiện ưu tiên cao nhất và nhận thưởng sau khi xác thực email.
- **Hết suất (`claimed_count >= max_claims`) trong lúc chờ kích hoạt email:** Email vẫn kích hoạt thành công để dùng 3 lượt miễn phí, `event_claims` chuyển sang `expired_quota` và hiển thị thông báo lịch sự rằng chương trình thưởng ví đã đủ suất.
- **Bấm link kích hoạt 2 lần hoặc gửi đồng thời nhiều request:** Khóa dòng `FOR UPDATE` + `UNIQUE(event_id, user_id)` đảm bảo tuyệt đối chỉ cộng tiền **đúng 1 lần**.

---

## 3. Kiến trúc Cơ sở dữ liệu PostgreSQL (`server/db/database.js`)

### 3.1. Bổ sung cột cho bảng `users` (Migration an toàn, không mất dữ liệu cũ)

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_normalized TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_ip TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_device_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_event_id TEXT;

-- Backfill email_normalized cho dữ liệu cũ trước khi tạo UNIQUE INDEX
UPDATE users
SET email_normalized = LOWER(TRIM(email))
WHERE email_normalized IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_normalized_unique
  ON users (email_normalized);
```

*(Lưu ý: Cột `email_verified` có `DEFAULT 1` khi `ALTER TABLE` để tài khoản cũ không bị khóa; khi đăng ký tài khoản mới trong `auth.routes.js`, câu lệnh `INSERT` sẽ ghi rõ `email_verified = 0`.)*

### 3.2. Ba bảng mới cho Module Sự kiện & Xác thực Email

```sql
-- 1. Bảng cấu hình các Sự kiện khuyến mãi & Popup
CREATE TABLE IF NOT EXISTS promotional_events (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_enabled INTEGER NOT NULL DEFAULT 0,
  schedule_mode TEXT NOT NULL DEFAULT 'manual',       -- 'manual' | 'scheduled'
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  priority INTEGER NOT NULL DEFAULT 10,               -- Số lớn hơn ưu tiên hiển thị trước
  reward_vnd BIGINT NOT NULL DEFAULT 50000,
  ledger_note TEXT NOT NULL DEFAULT 'Tặng chương trình testing app',
  max_claims INTEGER,                                 -- NULL = không giới hạn số suất
  claimed_count INTEGER NOT NULL DEFAULT 0,
  max_claims_per_ip INTEGER NOT NULL DEFAULT 3,
  apply_to_direct_signup INTEGER NOT NULL DEFAULT 1,
  show_frequency TEXT NOT NULL DEFAULT 'once_per_day', -- 'once_per_session' | 'once_per_day' | 'until_registered'
  popup_mode TEXT NOT NULL DEFAULT 'template',        -- 'template' | 'custom_code'
  popup_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  custom_html TEXT NOT NULL DEFAULT '',
  custom_css TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promo_events_active
  ON promotional_events (is_enabled, schedule_mode, priority DESC);

-- 2. Bảng lịch sử nhận thưởng sự kiện (Chống nhận trùng 100%)
CREATE TABLE IF NOT EXISTS event_claims (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES promotional_events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email_normalized TEXT NOT NULL,
  reward_vnd BIGINT NOT NULL DEFAULT 0,
  ledger_id TEXT REFERENCES wallet_ledger(id) ON DELETE SET NULL,
  signup_ip TEXT NOT NULL DEFAULT '',
  device_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_verification', -- 'pending_verification' | 'credited' | 'expired_quota' | 'rejected'
  reject_reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  credited_at TIMESTAMPTZ,
  UNIQUE (event_id, user_id),
  UNIQUE (event_id, email_normalized)
);

CREATE INDEX IF NOT EXISTS idx_event_claims_event_status
  ON event_claims (event_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_event_claims_event_ip
  ON event_claims (event_id, signup_ip);

-- 3. Bảng mã xác thực Email (Lưu SHA-256 hash, tự hết hạn)
CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  otp_hash TEXT NOT NULL,
  event_id TEXT REFERENCES promotional_events(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  sent_ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verify_user
  ON email_verification_tokens (user_id, created_at DESC);
```

---

## 4. Cơ chế Xác thực Email Thật & Chống Tài khoản Ảo (5 Lớp Bảo vệ)

Tạo service chuyên trách: `server/services/emailVerificationService.js` và `server/services/mailService.js`.

| Lớp | Cơ chế triển khai | Chặn được hành vi lạm dụng nào? |
| :--- | :--- | :--- |
| **Lớp 1: Chuẩn hóa Email (`normalizeEmail`)** | Chuyển chữ thường, cắt khoảng trắng; với `gmail.com` / `googlemail.com` loại bỏ dấu chấm `.` ở phần tên và mọi hậu tố `+...` (VD: `t.e.s.t+1@gmail.com` → `test@gmail.com`). Lưu vào `users.email_normalized` có `UNIQUE INDEX`. | Chặn thủ thuật dùng 1 hộp thư Gmail tạo hàng chục tài khoản ảo (`user+1`, `user+2`, `u.ser`). |
| **Lớp 2: Danh sách chặn Email rác** | Tệp `server/config/disposableDomains.js` chứa danh sách các tên miền email dùng 1 lần phổ biến (`mailinator.com`, `10minutemail.com`, `guerrillamail.com`, `yopmail.com`, `tempmail.com`, `temp-mail.org`, `sharklasers.com`, `trashmail.com`, `dispostable.com`, `getnada.com`, `mohmal.com`, `maildrop.cc`...). | Chặn dùng dịch vụ email 10 phút để nhận 50.000đ hàng loạt. |
| **Lớp 3: Kiểm tra DNS MX thật** | Dùng `dns.promises.resolveMx(domain)` (timeout 3 giây) khi đăng ký. Nếu tên miền không có bản ghi MX hợp lệ (`ENOTFOUND` / `ENODATA`) thì từ chối ngay. | Chặn nhập email bịa đặt (`abc@khongtontai123.vn`). |
| **Lớp 4: Kích hoạt qua Email (Link + OTP 6 số)** | Tạo `rawToken = crypto.randomBytes(32).toString('hex')` và `otp = crypto.randomInt(100000, 999999)`. Lưu SHA-256 hash vào `email_verification_tokens`, hết hạn sau **15 phút**, tối đa **5 lần nhập sai OTP**. **Chỉ cộng 50.000đ sau khi xác thực thành công.** | Đảm bảo 100% người dùng sở hữu hộp thư thật. |
| **Lớp 5: Giới hạn tốc độ & IP/Thiết bị** | Rate limit `/api/auth/register` (tối đa 5 lần / 15 phút / IP), `/api/auth/resend-verification` (cooldown 60 giây, tối đa 5 lần/ngày), và kiểm tra `COUNT(*) FROM event_claims WHERE event_id = $1 AND signup_ip = $2 AND status = 'credited' < event.max_claims_per_ip`. | Chặn bot/script đăng ký hàng loạt trên cùng một máy/IP. |

### Cấu hình Gửi Email (`server/services/mailService.js` & `server/config/env.js`)
Bổ sung các biến môi trường mới (hỗ trợ cả **Resend HTTP API** — khuyên dùng trên Render vì không bị chặn cổng SMTP — và **Nodemailer SMTP** dự phòng):

| Biến môi trường | Mô tả |
| :--- | :--- |
| `EMAIL_PROVIDER` | `'resend'` (khuyên dùng trên Render) \| `'smtp'` \| `'console'` (chỉ dùng cho môi trường dev local) |
| `EMAIL_FROM` | Địa chỉ người gửi, VD: `AI Quiz Studio Pro <no-reply@yourdomain.com>` |
| `RESEND_API_KEY` | API key của Resend (nếu dùng `EMAIL_PROVIDER=resend`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Cấu hình SMTP (nếu dùng Gmail App Password / Brevo / Mailgun SMTP) |

*(Ở chế độ `NODE_ENV=development` và `EMAIL_PROVIDER=console`, hệ thống in rõ Link kích hoạt & mã OTP ra terminal để dev kiểm thử nhanh mà không cần SMTP; ở `NODE_ENV=production` bắt buộc cấu hình `resend` hoặc `smtp`.)*

---

## 5. Thiết kế API Backend (Express + Zod + SSE)

Tạo 2 nhóm route chính và cập nhật `auth.routes.js`:

### 5.1. Cập nhật `server/routes/auth.routes.js`

| Method | Endpoint | Chức năng |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Nhận `{ email, password, fullName, eventSlug?, deviceHash? }`. Chạy 5 lớp chống tài khoản ảo, tạo user (`email_verified = 0`), gắn `event_claims (pending_verification)` nếu có event hợp lệ, gửi email kích hoạt. Trả về `{ ok: true, requiresVerification: true, emailMasked, eventPreview }`. |
| `POST` | `/api/auth/verify-email` | Nhận `{ email, otp }` HOẶC `{ token }`. Xác thực hash, kiểm tra hết hạn/số lần thử, chạy transaction kích hoạt tài khoản + cộng tiền sự kiện vào `users.wallet_balance` + ghi `wallet_ledger` (`"Tặng chương trình testing app"`) + tự động cấp JWT cookie đăng nhập. |
| `GET` | `/api/auth/verify-email` | Hỗ trợ người dùng bấm trực tiếp link kích hoạt từ email → xác thực xong chuyển hướng về `/dashboard?verified=1&bonus=50000` (hoặc trang thông báo kết quả). |
| `POST` | `/api/auth/resend-verification` | Gửi lại email kích hoạt (rate-limit 60 giây/lần, tối đa 5 lần/ngày), vô hiệu hóa token cũ. |
| `POST` | `/api/auth/login` | Nếu `row.email_verified === 0`, trả về `403` với `{ error: 'Vui lòng kích hoạt email trước khi đăng nhập.', code: 'EMAIL_NOT_VERIFIED', email }`, cho phép hiện nút gửi lại mã ngay trên màn hình đăng nhập. |

### 5.2. Module Sự kiện Public & Admin (`server/routes/events.routes.js`)

| Method | Endpoint | Phân quyền | Chức năng |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events/active` | Public | Trả về sự kiện đang hoạt động có `priority` cao nhất (kiểm tra tự động `manual` hoặc `scheduled` theo `NOW()`, và `max_claims IS NULL OR claimed_count < max_claims`), chỉ trả về trường hiển thị popup (`id, slug, name, rewardVnd, showFrequency, popupMode, popupConfig, sanitizedCustomHtml, sanitizedCustomCss, version`). |
| `GET` | `/api/events/active/stream` | Public | Kênh **SSE** đẩy sự kiện `events_updated` khi Admin bật/tắt/sửa sự kiện (giới hạn số kết nối SSE theo IP, heartbeat 25s). |
| `GET` | `/api/admin/events` | `requireAdmin` | Liệt kê tất cả sự kiện kèm thống kê (`claimed_count`, `pending_count`, `total_reward_vnd`, trạng thái thực tế `live/scheduled/ended/disabled`). |
| `POST` | `/api/admin/events` | `requireAdmin` | Tạo sự kiện mới (validate Zod, sanitize `custom_html`/`custom_css`), ghi `admin_audit_logs`, broadcast SSE. |
| `PUT` | `/api/admin/events/:id` | `requireAdmin` | Cập nhật thông số, lịch chạy, thiết kế Popup, tăng `version`, ghi `admin_audit_logs`, broadcast SSE. |
| `PATCH` | `/api/admin/events/:id/toggle` | `requireAdmin` | Bật/tắt nhanh sự kiện, ghi `admin_audit_logs`, broadcast SSE. |
| `DELETE` | `/api/admin/events/:id` | `requireAdmin` | Xóa sự kiện (chặn xóa cứng nếu đã có `claimed_count > 0`, chuyển sang tắt hoặc lưu trữ để bảo toàn lịch sử đối soát). |
| `GET` | `/api/admin/events/:id/claims` | `requireAdmin` | Danh sách chi tiết người dùng đã đăng ký/nhận thưởng từ sự kiện (phân trang, lọc theo status/email/IP) + hỗ trợ `?format=csv` (khử độc CSV Formula Injection `=,+,-,@`). |

---

## 6. Thiết kế Giao diện Popup (Chuẩn Mẫu Ảnh Đính Kèm) & Chế độ Chèn Code An toàn

### 6.1. Mẫu Popup Mặc định — Split-Card Hiện đại (`popup_mode = 'template'`)
Thiết kế bám sát tinh thần bố cục thẻ 2 cột thanh lịch trong ảnh tham khảo:
- **Khung Modal:** `max-w-[820px]`, `rounded-3xl`, nền trắng sáng kết hợp ánh tỏa pastel dịu nhẹ (`radial-gradient` tím/xanh ngọc mềm ở góc), viền mảnh `border-slate-200/80`, đổ bóng mềm `shadow-2xl`, lớp phủ nền `bg-slate-950/55 backdrop-blur-sm`.
- **Cột trái (52% chiều rộng trên desktop, xếp trên ở mobile):**
  - Nhãn thương hiệu nhỏ gọn góc trên: Logo `AI Quiz Studio Pro` + badge ngắn (VD: `Chương trình Trải nghiệm`).
  - Tiêu đề lớn 2–3 dòng (`font-semibold`, cỡ `28px–34px`, `leading-tight`, `tracking-tight`, màu `#0F172A`): VD ***"Nhận ngay 50.000đ Ví & 3 lượt tạo đề AI miễn phí"***.
  - Đoạn mô tả ngắn 2 dòng (`text-slate-600`, `14.5px`): giải thích rõ đăng ký bằng email thật, kích hoạt xong tự động cộng `50.000đ` vào ví + `3` lượt trải nghiệm.
  - Nút hành động chính (CTA): bo góc `rounded-xl`, màu nổi bật tùy chỉnh được trong Admin (mặc định tím indigo `#7C3AED` hoặc xanh ngọc thương hiệu `#0D9488`), chữ trắng kèm icon mũi tên phải (`Đăng ký nhận 50.000đ →`).
  - Hàng thông tin tin cậy nhỏ ở chân cột trái: 3 mục gọn (`Cộng ví tự động` • `3 cấp TH–THCS–THPT` • `Xuất Word chuẩn`).
- **Cột phải (48% chiều rộng trên desktop):**
  - Hiển thị hình minh họa 3D/vector hiện đại dạng thẻ nổi (Admin có thể chọn từ bộ minh họa SVG/PNG dựng sẵn trong dự án hoặc dán URL ảnh nội bộ `/api/media/...` hoặc ảnh hợp lệ) mô phỏng thẻ Ví `+50.000đ`, thẻ Đề thi AI và huy hiệu kích hoạt.
- **Tương tác & Đóng cửa sổ:** Nút đóng `×` góc trên phải, nhấn `Esc` hoặc click nền ngoài để đóng; lưu trạng thái đã đóng vào `localStorage` theo khóa `event_popup_dismissed:<eventId>:v<version>` tùy theo `show_frequency`.

### 6.2. Chế độ Chèn Code Popup Tùy biến (`popup_mode = 'custom_code'`) — Chống XSS Tuyệt đối
Cho phép Admin dán mã **HTML + CSS** riêng để tạo mọi kiểu Popup sự kiện mới mà không cần sửa code dự án, nhưng **bắt buộc qua 3 hàng rào bảo mật**:

1. **Sanitize ở Server trước khi lưu & trước khi trả về (`server/services/popupSanitizer.js`):**
   - Loại bỏ hoàn toàn mọi thẻ `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form action=...>`, `<meta>`, `<base>`, `<link>`.
   - Loại bỏ mọi thuộc tính sự kiện inline (`onclick`, `onerror`, `onload`, `onmouseover`...) và mọi URL bắt đầu bằng `javascript:`, `vbscript:`, `data:text/html`.
   - Kiểm tra `custom_css`: chặn `@import`, `expression()`, `behavior:`, `url(javascript:...)`.
2. **Cô lập hiển thị bằng Sandboxed `<iframe>` (`client/src/components/EventPopupModal.jsx`):**
   - Render nội dung custom trong `<iframe sandbox="allow-scripts" srcDoc={wrappedDoc} />` với thẻ `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; script-src 'unsafe-inline';" />`.
   - Nền tảng tự chèn **1 đoạn script cầu nối cố định 10 dòng** ở cuối `srcDoc` để bắt sự kiện click vào bất kỳ phần tử nào có thuộc tính `data-event-action="register"` (gửi `window.parent.postMessage({ type: 'EVENT_POPUP_ACTION', action: 'register', eventId }, '*')`) hoặc `data-event-action="close"`.
   - Component cha (`EventPopupModal`) chỉ chấp nhận đúng 2 lệnh `register` và `close` khớp `eventId` đang hiển thị, sau đó mở Form Đăng ký React gốc của ứng dụng.
3. **Hướng dẫn gắn nút ngay trong trình soạn thảo Admin:** Ghi chú rõ cho Admin chỉ cần gắn `data-event-action="register"` vào nút Đăng ký trong HTML tùy biến là nút tự động liên kết mượt với luồng đăng ký + nhận thưởng của hệ thống.

---

## 7. Kiến trúc Frontend (`client/src/`)

| Tệp tạo mới / cập nhật | Vai trò |
| :--- | :--- |
| `client/src/components/EventPopupModal.jsx` | Hiển thị Popup sự kiện toàn cục cho khách chưa đăng nhập (hỗ trợ cả `template` 2 cột chuẩn mẫu ảnh và `custom_code` sandboxed iframe). Lắng nghe `/api/events/active` + SSE. |
| `client/src/components/EmailVerificationModal.jsx` (hoặc trang `/verify-email`) | Màn hình nhập mã OTP 6 số, đếm ngược gửi lại mã 60s, và xử lý link kích hoạt `/verify-email?token=...`, hiển thị thông báo chúc mừng cộng `50.000đ` + `3 lượt miễn phí`. |
| `client/src/pages/HomeLandingPage.jsx` & `AuthModal` / trang đăng ký | Nhận tham số `eventSlug` từ Popup khi bấm **Đăng ký**, hiển thị badge ưu đãi *"Hoàn tất đăng ký & kích hoạt email để nhận ngay 50.000đ"* ngay trên form đăng ký. |
| `client/src/pages/admin/AdminEventsManager.jsx` | Module quản trị sự kiện gắn thành tab **"Sự kiện & Popup"** trong `AdminDashboardPage.jsx`: danh sách sự kiện, bật/tắt nhanh, form tạo/sửa (Thông số & Lịch chạy / Visual Builder / Custom Code + Live Preview), bảng lịch sử nhận thưởng (`event_claims`) & xuất CSV. |
| `client/src/pages/AdminDashboardPage.jsx` | Tích hợp tab **"Sự kiện & Popup"** và đảm bảo tab **Lịch sử ví / Giao dịch** hiển thị rõ nhãn loại `Thưởng sự kiện` cùng nội dung `"Tặng chương trình testing app"`. |

---

## 8. Cấu hình Sự kiện Mặc định Sẵn sàng Chạy (Seed Data)

Khi khởi chạy `initDatabase()`, tự động seed 1 sự kiện mẫu (chỉ chèn nếu chưa tồn tại slug `testing-app-welcome-50k`, mặc định `is_enabled = 0` để Admin chủ động bật):

- **Tên sự kiện:** `Chương trình Trải nghiệm & Testing AI Quiz Studio Pro`
- **Slug:** `testing-app-welcome-50k`
- **Chế độ lịch:** `manual` (có thể chuyển sang `scheduled` và chọn `start_at` – `end_at` bất kỳ lúc nào)
- **Thưởng ví (`reward_vnd`):** `50000` (50.000đ)
- **Nội dung ghi lịch sử ví (`ledger_note`):** `Tặng chương trình testing app`
- **Giới hạn suất (`max_claims`):** `50` (Admin chỉnh tùy ý)
- **Giới hạn theo IP (`max_claims_per_ip`):** `3`
- **Popup Mode:** `template` (bố cục 2 cột chuẩn mẫu ảnh với tiêu đề *"Nhận ngay 50.000đ Ví & 3 lượt tạo đề AI miễn phí"*, nút CTA *"Đăng ký nhận ưu đãi →"*).

---

## 9. Kế hoạch Triển khai Theo Thứ tự cho Antigravity

1. **Bước 1 — Database & Env:** Cập nhật `server/db/database.js` (migration `users` + 3 bảng mới + seed sự kiện mẫu) và `server/config/env.js` (cấu hình `EMAIL_PROVIDER`, `RESEND_API_KEY` / SMTP).
2. **Bước 2 — Services Backend:** Viết `disposableDomains.js`, `mailService.js`, `emailVerificationService.js`, `popupSanitizer.js`, và `eventService.js` (chứa logic kiểm tra lịch tự động + transaction cộng ví `wallet_ledger`).
3. **Bước 3 — API Routes:** Cập nhật `server/routes/auth.routes.js`, tạo `server/routes/events.routes.js` và gắn vào `server/index.js` kèm rate-limit phù hợp.
4. **Bước 4 — Frontend Người dùng:** Tạo `EventPopupModal.jsx`, màn hình/modal xác thực email (`OTP + Link`), nối luồng từ Popup → Đăng ký → Kích hoạt → Cộng ví `50.000đ`.
5. **Bước 5 — Frontend Quản trị Admin:** Tạo `AdminEventsManager.jsx` (Visual Builder + Custom Code Sandbox + Live Preview + Bảng lịch sử nhận thưởng + Xuất CSV) và tích hợp vào `AdminDashboardPage.jsx`.
6. **Bước 6 — Kiểm thử Nghiệm thu (Acceptance Checklist):**
   - [ ] Khách chưa đăng nhập thấy Popup mẫu 2 cột rõ nét trên cả Desktop & Mobile; bấm CTA mở đúng Form Đăng ký.
   - [ ] Đăng ký bằng email rác (`@mailinator.com`) hoặc domain không có MX bị chặn ngay.
   - [ ] Đăng ký `user+1@gmail.com` sau khi đã có `user@gmail.com` bị chặn trùng.
   - [ ] Tài khoản chưa kích hoạt email có `wallet_balance = 0` và chưa đăng nhập được cho đến khi kích hoạt.
   - [ ] Sau khi kích hoạt email (qua Link hoặc OTP 6 số), ví tự động tăng đúng `+50.000đ`, vẫn giữ `3` lượt miễn phí, và `wallet_ledger` + trang Admin hiển thị chính xác nội dung `"Tặng chương trình testing app"`.
   - [ ] Bấm xác thực lại lần 2 hoặc gửi 5 request xác thực đồng thời chỉ cộng tiền **đúng 1 lần**.
   - [ ] Admin tắt sự kiện hoặc đặt `end_at` trong quá khứ → Popup tự động ẩn qua SSE và không cộng thưởng mới.
   - [ ] Admin dán mã HTML có chứa `<script>alert(1)</script>` hoặc `onerror=...` trong chế độ Custom Code bị làm sạch hoàn toàn, không thực thi XSS.
   - [ ] `npm run build` hoàn thành không lỗi và không phá vỡ tính năng hiện tại.
