# Đặc tả Thiết kế lại Trang chủ Dạng Kể chuyện Theo Cuộn Trang (Scroll-Driven Storytelling Landing Page) — AI Quiz Studio Pro

> **Tài liệu kỹ thuật dành cho Antigravity** để thiết kế lại `client/src/pages/HomeLandingPage.jsx` theo phong cách trực quan trong ảnh tham khảo (sạch, ấm áp, thoáng mắt, đường dẫn nét đứt `• • •` có nút tròn chuyển góc từ bước **`01` → `04` → CTA cuối**), giữ nguyên toàn bộ liên kết xác thực, `LegalPolicyModal`, sự kiện đăng ký nhận thưởng và chuẩn Typography tự host của dự án.

---

## 1. Phân tích Chi tiết Thiết kế Tham khảo (Visual Breakdown)

Từ hình ảnh mẫu đính kèm, có **6 đặc trưng thẩm mỹ & trải nghiệm cốt lõi** cần tái hiện chính xác cho **AI Quiz Studio Pro**:

1. **Thanh điều hướng (Navbar) tối giản, thoáng sáng:**
   - Trái: Logo + tên thương hiệu `AI Quiz Studio Pro`.
   - Giữa: 4 liên kết ngắn gọn cuộn mượt tới các mục (`Cách hoạt động`, `Cấp học`, `Chống gian lận`, `Hỏi đáp`).
   - Phải: Nút chữ `Đăng nhập` + nút chính nổi bật **`Dùng thử miễn phí`** (màu xanh dương/xanh ngọc đậm `#0F766E` hoặc `#2563EB`, bo góc `rounded-xl`, mở form Đăng ký gắn ưu đãi sự kiện nếu đang bật).
2. **Hero Section trên nền trắng tinh sạch:**
   - Cột trái: Tiêu đề lớn 3 dòng đậm nét, **nhấn 1 cụm từ khóa bằng màu vàng cam ấm (`#F59E0B`)** (VD: *"Soạn đề & thi trực tuyến cho **giáo viên Việt**"*) + 1 dòng phụ đề ngắn + 2 nút hành động cạnh nhau:
     - Nút chính (nền màu đặc): **`Dùng thử miễn phí`**
     - Nút phụ (viền mảnh nền trắng): **`Xem cách hoạt động`** (cuộn mượt xuống bước `01`)
   - Cột phải: Khối minh họa trung tâm (3D/SVG vector hiện đại mô phỏng giáo viên/tờ đề thi A4/mã QR Live đang "lơ lửng" trên các mảng màu pastel tròn nhẹ).
3. **Đường chuyển nền lượn sóng (Cloud / Wave Divider):**
   - Ngăn cách giữa Hero nền trắng `#FFFFFF` và khu vực kể chuyện nền **kem ấm dịu mắt `#FFFBF3` (hoặc `#FDF9F0`)** bằng một dải SVG sóng mềm liền mạch (`fill="#FFFBF3"`).
4. **Khu vực "Cách hoạt động" dạng Zig-Zag nối bằng Đường Nét đứt `01 → 04`:**
   - Tiêu đề giữa trang: **`Cách hoạt động`** + 1 dòng mô tả ngắn.
   - Bố cục so le trái–phải tạo nhịp thị giác sinh động:
     - **Bước `01`** — Minh họa bên **Trái** | Nội dung & nút dùng thử bên **Phải**.
     - **Bước `02`** — Nội dung bên **Trái** | Minh họa bên **Phải**.
     - **Bước `03`** — Minh họa bên **Trái** | Nội dung bên **Phải**.
     - **Bước `04`** — Nội dung bên **Trái** | Minh họa bên **Phải**.
   - **Đặc trưng chữ số `01`, `02`, `03`, `04`:** Vòng tròn nhỏ viền cung trăng/huyết nguyệt (`crescent arc` màu xanh đen `#0F2440`), chữ số đặt bằng font chính (`tabular-nums`, `font-semibold`).
   - **Đường dẫn nét đứt (Dashed Connector Path):** Đường thẳng nét đứt dọc (`stroke-dasharray: 6 6`, màu `#1E3A5F`), bẻ góc vuông 90° ngang qua màn hình với **2 nút tròn rỗng (`circle` nền kem, viền xanh đen)** tại hai điểm cua, sau đó lại rẽ dọc xuống bước tiếp theo.
   - **Họa tiết viền trang trí (Floating Accents):** Một vài hình vuông nhỏ bo góc, viền mảnh nghiêng nhẹ (`rotate`) kèm vệt bóng pastel vàng/xanh lá/tím nhạt lơ lửng ở các khoảng trống, giúp trang sống động như tranh vẽ tay hiện đại.
5. **Câu trích dẫn nổi bật (Centered Pull-Quote):**
   - Dòng chữ lớn căn giữa, kẹp giữa 2 dấu ngoặc kép pastel vàng nhạt: ***“Dễ dùng, chuẩn xác và tiết kiệm hàng giờ soạn đề!”***
6. **Thẻ CTA Cuối trang dạng Gradient Pastel ấm áp:**
   - Khung bo tròn lớn (`rounded-[28px]`), nền chuyển sắc mượt từ hồng đào nhạt → vàng kem → xanh bạc hà nhạt (`linear-gradient(110deg, #FFE4E6 0%, #FEF3C7 55%, #DCFCE7 100%)`).
   - Bên trái: Tiêu đề ***"Đăng ký ngay và nhận 50.000đ ví miễn phí!"*** (tự động lấy số tiền từ `/api/events/active` nếu có sự kiện đang chạy, nếu không hiển thị *"Đăng ký ngay và nhận 3 lượt tạo đề miễn phí!"*), mô tả ngắn và nút **`Dùng thử miễn phí`**.
   - Bên phải: Hình minh họa đặt hơi nổi/vượt nhẹ mép trên của khung gradient (overlapping effect).

---

## 2. Tuân thủ Chuẩn Dự án Hiện có

Khi viết lại `HomeLandingPage.jsx`, Antigravity bắt buộc tuân thủ:
- **Typography (`antigravity_typography_adminfont_spec.md`):**
  - Toàn bộ chữ dùng biến `--font-app-heading` / `--font-app-body` (tự host **IBM Plex Sans** & **Be Vietnam Pro**, tuyệt đối không nhúng Google Fonts CDN).
  - Không lạm dụng `font-black` hay emoji `✨` trong tiêu đề/nút điều hướng chính.
  - Dùng `.tabular-num` cho các số `01`, `02`, `03`, `04` và số tiền VNĐ.
- **Tích hợp sẵn có của `HomeLandingPage.jsx`:**
  - Giữ nguyên logic `useAuth()` (nếu người dùng đã đăng nhập, nút CTA chính đổi thành **`Vào Thư viện`** trỏ về `/dashboard`).
  - Giữ nguyên `LegalPolicyModal` ở Footer (`LEGAL_CONTACT`) và kết nối nút **`Dùng thử miễn phí`** / **`Đăng ký`** với Modal Đăng ký (và ngữ cảnh Event nhận 50.000đ nếu có).
  - Không xóa hay đổi đường dẫn các route hiện có (`/primary-studio`, `/secondary-studio`, `/highschool-studio`, `/studio`, `/import`, `/dashboard`).

---

## 3. Nội dung 4 Bước Kể chuyện (`01` → `04`) cho AI Quiz Studio Pro

| Bước | Vị trí | Tiêu đề | Mô tả ngắn (tối đa 2–3 dòng) | Nút hành động nhỏ (`Dùng thử`) |
| :---: | :--- | :--- | :--- | :--- |
| **01** | Hình Trái · Chữ Phải | **Tải tài liệu hoặc ảnh đề** | Đưa file PDF, Word, Excel, Slide hoặc ảnh chụp đề giấy lên. AI tự đọc hiểu cấu trúc, công thức và ý trọng tâm trong vài giây. | `Thử tạo từ tài liệu →` (`/studio`) |
| **02** | Chữ Trái · Hình Phải | **Soạn đề chuẩn 3 cấp** | Tự động lập ma trận, bảng đặc tả và đề thi Tiểu học (TT 27), THCS (CV 7991), THPT (QĐ 764) kèm hình vẽ SVG sắc nét. | `Mở Studio 3 cấp →` (`/primary-studio` hoặc dropdown chọn cấp) |
| **03** | Hình Trái · Chữ Phải | **Tổ chức thi Live QR** | Mở phòng thi đồng bộ, học sinh quét QR bằng 4G/Wi-Fi. Hệ thống đảo đề phía máy chủ, ẩn đáp án chống gian lận và giữ tiến độ khi F5. | `Tạo bộ đề & Thi thử →` (`/import`) |
| **04** | Chữ Trái · Hình Phải | **Xuất Word & Bảng điểm** | Tải tệp `.docx` giữ nguyên công thức Toán gốc (OMML), ma trận in A4 chuẩn và bảng xếp hạng `.CSV` mở ngay bằng Excel. | `Dùng thử miễn phí →` (Mở Đăng ký) |

---

## 4. Kiến trúc Hiệu ứng Chuyển động Theo Cuộn (Scroll-Driven Animation)

Không cần cài thư viện nặng (không cần GSAP/Framer Motion); toàn bộ hiệu ứng chạy mượt 60fps bằng **SVG + `requestAnimationFrame` + `IntersectionObserver` + CSS GPU (`transform`, `opacity`)**.

### 4.1. Cơ chế "Vẽ" Đường Nét đứt `• • •` Theo Vị trí Cuộn (`ScrollJourneyPath`)
Vì thẻ SVG `stroke-dashoffset` không tự tạo "đứt nét tiến dần" tốt khi vừa cần `stroke-dasharray: 6 6` vừa cần vẽ dần, hãy dùng **kỹ thuật SVG `<mask>` hoặc `<clipPath>`** (đảm bảo nét đứt luôn đều tăm tắp khi đang vẽ!):

1. **Lớp đường nền mờ (`guide layer`):** Vẽ toàn bộ đường nối từ `01 → 02 → 03 → 04` bằng `stroke="rgba(30, 58, 95, 0.14)"`, `strokeDasharray="6 6"`, `strokeWidth="1.75"`.
2. **Lớp đường hoạt ảnh đậm (`active layer`):** Vẽ cùng đường `d="..."` nhưng màu đậm `#1E3A5F`, bọc trong `<mask id="journey-mask">` chứa 1 đường đặc (`stroke="white"`, không đứt nét) có `pathLength="1"`, `strokeDasharray="1"`, và **`strokeDashoffset={1 - progress}`**.
3. **Tính toán `progress` (từ `0` đến `1`) mượt mà khi cuộn:**
   - Gắn `scroll` listener `{ passive: true }` bọc trong `requestAnimationFrame` để cập nhật giá trị `progress` nội suy (lerp nhẹ hoặc CSS `transition: stroke-dashoffset 140ms linear`) dựa trên vị trí tâm khung nhìn (`window.scrollY + window.innerHeight * 0.62`) so với `container.offsetTop` và `container.offsetHeight`.
   - Khi `progress` vượt qua ngưỡng của từng nút tròn góc (`node.triggerAt`, VD: `0.18`, `0.38`, `0.58`, `0.78`), nút tròn `o` tự động bật sáng viền đậm và nảy nhẹ (`scale(0.6) → scale(1.12) → scale(1)`).

### 4.2. Hiệu ứng Xuất hiện Tuần tự Từng Bước (`useScrollReveal`)
- Tạo hook dùng chung `client/src/hooks/useScrollReveal.js` dùng `IntersectionObserver` (`threshold: 0.22`, `rootMargin: '0px 0px -8% 0px'`, `once: true`).
- Khi từng bước `01 → 04` đi vào tầm mắt:
  - **Huy hiệu số (`01`..`04`):** Xoay nhẹ cung trăng + hiện rõ (`opacity: 0 → 1`, `scale: 0.85 → 1`, `450ms cubic-bezier(0.22, 1, 0.36, 1)`).
  - **Khối nội dung (tiêu đề, mô tả, nút dùng thử):** Trượt lên từ dưới (`translateY(22px) → 0`, trễ `90ms`).
  - **Hình minh họa:** Trượt nhẹ từ phía biên vào (`translateX(±24px) → 0`, trễ `150ms`), sau khi hiện xong tiếp tục chuyển động bồng bềnh cực nhẹ (`journey-float`: `translateY(0 → -7px → 0)` chu kỳ `6s ease-in-out infinite`).
- **Tôn trọng khả năng truy cập (`prefers-reduced-motion`):** Nếu hệ điều hành bật giảm chuyển động, hiển thị ngay `progress = 1` và tắt hoạt ảnh lơ lửng/trượt.

### 4.3. Responsive Mobile (`< 768px`)
- Không dùng đường bẻ góc ngang quá rộng trên màn hình điện thoại.
- Tự động chuyển sang bố cục **1 cột thẳng đứng**: một đường thẳng nét đứt chạy dọc sát lề trái (`left: 20px`), các huy hiệu `01`, `02`, `03`, `04` nằm thẳng hàng trên trục đường dẫn, nội dung và hình minh họa xếp gọn bên phải trục dọc.
- Vẫn giữ nguyên hiệu ứng **vẽ dần đường nét đứt từ trên xuống** theo đúng vị trí cuộn của ngón tay.

### 4.4. Thanh Điều hướng Nhỏ Theo Dõi Tiến trình (Tùy chọn tinh tế)
- Ở cạnh phải màn hình desktop (`hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2`), có thể thêm dãy 4 chấm nhỏ tương ứng `01`–`04` sáng lên khi người dùng cuộn tới từng bước, bấm vào để nhảy mượt tới bước đó.

---

## 5. Tổ chức Tệp Mã nguồn Đề xuất

| Tệp tạo mới / cập nhật | Vai trò |
| :--- | :--- |
| `client/src/hooks/useScrollProgress.js` | Hook theo dõi tiến trình cuộn (`0..1`) bằng `requestAnimationFrame` + `{ passive: true }` và tự xử lý `prefers-reduced-motion`. |
| `client/src/hooks/useScrollReveal.js` | Hook `IntersectionObserver` kích hoạt hiệu ứng hiện tuần tự cho từng khối `01..04`, Pull-Quote và CTA Card. |
| `client/src/components/landing/JourneyConnector.jsx` | Component vẽ đường nét đứt `• • •` + nút tròn góc `o` dùng kỹ thuật SVG `<mask>` tiến theo cuộn trang (có 2 phiên bản: Zig-Zag Desktop & Vertical Mobile). |
| `client/src/components/landing/StepNumberBadge.jsx` | Huy hiệu số `01`, `02`, `03`, `04` có viền cung trăng xanh đen (`#0F2440`) sắc nét đúng như ảnh mẫu. |
| `client/src/components/landing/JourneyIllustrations.jsx` | Bộ 5 minh họa SVG/Layered-Card hiện đại, đồng bộ phong cách pastel ấm áp (Hero + 4 bước `01..04` + CTA cuối), không phụ thuộc ảnh ngoài CDN (tải tức thì cả mạng yếu). |
| `client/src/pages/HomeLandingPage.jsx` | Trang chủ mới kết nối Navbar, Hero, Wave Divider, khối `Cách hoạt động (01→04)`, dải 3 cấp học ngắn gọn, Pull-Quote, Gradient CTA Card và Footer (`LegalPolicyModal`). |
| `client/src/styles/motion.css` | Bổ sung keyframes nhẹ (`journey-float`, `node-pop`, `reveal-up`) và rule `@media (prefers-reduced-motion: reduce)`. |

---

## 6. Bảng Màu Đồng bộ Trang chủ (Warm Pastel + Trust Navy)

| Vai trò | Mã màu | Ghi chú sử dụng |
| :--- | :--- | :--- |
| Nền Hero | `#FFFFFF` | Trắng sạch, tạo khoảng thở lớn cho chữ và minh họa |
| Nền Hành trình (`Cách hoạt động`) | `#FFFBF3` | Kem ấm rất nhẹ giống ảnh tham khảo |
| Chữ tiêu đề chính | `#0F2440` | Xanh đen đậm, độ tương phản cao chuẩn WCAG |
| Chữ mô tả phụ | `#52627A` | Xám xanh dịu, dễ đọc dài |
| Điểm nhấn từ khóa Hero | `#F59E0B` | Vàng cam ấm (làm nổi 1 cụm từ trong H1) |
| Nút chính (Primary CTA) | `#0D9488` *(hover `#0F766E`)* | Giữ bản sắc xanh ngọc của **AI Quiz Studio Pro** |
| Đường nét đứt & Huy hiệu số | `#1E3A5F` | Xanh navy sắc nét, bản mờ nền `rgba(30, 58, 95, 0.14)` |
| Nền thẻ CTA cuối trang | `linear-gradient(110deg, #FFE4E6 0%, #FEF3C7 55%, #DCFCE7 100%)` | Chuyển sắc pastel đào – kem – bạc hà mềm mại |

---

## 7. Tiêu chí Nghiệm thu cho Antigravity (Acceptance Checklist)

- [ ] Trang chủ giữ cảm giác sáng, thoáng, đúng bố cục trong ảnh mẫu: Navbar gọn → Hero có từ khóa nổi bật & 2 nút → Dải sóng chuyển sang nền kem ấm `#FFFBF3` → Hành trình `01` → `04` nối đường nét đứt `• • •` có nút tròn góc `o` → Pull-Quote → Thẻ Gradient CTA cuối trang → Footer pháp lý.
- [ ] Khi cuộn trang xuống, đường nét đứt **vẽ dần mượt mà (60fps)** đúng tiến độ cuộn mà không bị giật lag hay đổi khoảng cách đứt nét (`stroke-dasharray`).
- [ ] Từng bước `01`, `02`, `03`, `04` hiện ra lần lượt kèm nút dùng thử hoạt động thật (trỏ đúng `/studio`, `/primary-studio`, `/import`, hoặc mở form Đăng ký).
- [ ] Trên màn hình điện thoại (`375px–430px`), đường nét đứt tự chuyển sang trục dọc gọn gàng bên trái, không bị tràn ngang (`overflow-x: hidden`).
- [ ] Toàn bộ font tuân thủ `antigravity_typography_adminfont_spec.md` (không gọi Google Fonts CDN, giữ chuẩn `IBM Plex Sans` / `Be Vietnam Pro` và `.tabular-num`).
- [ ] Giữ nguyên logic `useAuth()` (đổi CTA sang `Vào Thư viện` khi đã đăng nhập) và `LegalPolicyModal`.
- [ ] Bật chế độ giảm chuyển động (`prefers-reduced-motion`) vẫn hiển thị đầy đủ đường nối và toàn bộ nội dung ngay lập tức.
- [ ] `npm run build` trong thư mục dự án hoàn tất không lỗi, không cảnh báo cú pháp.
