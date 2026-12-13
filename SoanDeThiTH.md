# Kiến trúc Thiết kế: Hệ thống Soạn Đề Thi Tiểu Học Chuẩn (Toán & Tiếng Việt — Lớp 1 đến Lớp 5)

> **File đặc tả kỹ thuật chính thức (`SoanDeThiTH.md` — v2.0)** — Dùng làm tài liệu tuân thủ bắt buộc cho các bước triển khai mã nguồn trên nền tảng `dat-secc-quiz-server` (Node.js + Express + SQLite + `@google/genai` + `docx` + `jszip` + React/Vite/Tailwind), đáp ứng trọn vẹn chương trình **CTGDPT 2018 & Thông tư 27/2020/TT-BGDĐT** từ **Lớp 1 đến Lớp 5**.

---

## 1. Phân tích Chuyên sâu Cấu trúc Đề Mẫu & Ma trận Chuẩn (Lớp 1 – Lớp 5)

Qua phân tích bộ đề mẫu Lớp 1 và chuẩn đánh giá định kì Tiểu học (Thông tư 27 / CTGDPT 2018), đề thi Tiểu học từ Lớp 1 đến Lớp 5 khác căn bản với bộ câu hỏi trắc nghiệm thông thường ở **5 đặc điểm cốt lõi**:
1. **Cấu trúc cố định nhiều phần & đa dạng tương tác**: Trắc nghiệm 3 hoặc 4 đáp án, điền khuyết, đặt tính dọc, nối cột, tính giá trị biểu thức, viết phép tính vào thanh 5 ô vuông (Lớp 1), giải toán có lời văn (Lớp 2–5), nhìn–viết / nghe–viết, luyện từ và câu, tập làm văn.
2. **Phân tầng rõ theo 3 Mức độ nhận thức (Thông tư 27)**:
   - **Mức 1 (Nhận biết, nhắc lại)**: ~40–50% điểm số.
   - **Mức 2 (Kết nối, sắp xếp, vận dụng cơ bản)**: ~30–40% điểm số.
   - **Mức 3 (Vận dụng giải quyết vấn đề mới)**: ~10–20% điểm số.
3. **Trực quan hóa chính xác tuyệt đối**: Đếm vật thể/hình khối (Lớp 1), đồng hồ kim & đường gấp khúc (Lớp 2–3), hình học 2D/3D ghi kích thước & đường cao nét đứt, sơ đồ đoạn thẳng, biểu đồ tranh/cột/quạt tròn (Lớp 2–5), tranh minh họa bài đọc.
4. **Định dạng in ấn A4 chuẩn mực theo từng khối lớp**:
   - Khung *Điểm | Nhận xét của giáo viên* (Toán) và *Điểm Đọc | Điểm Viết | Điểm chung | Nhận xét* (Tiếng Việt).
   - Loại giấy kẻ thay đổi theo lớp: **Ô ly 4 ô** (Lớp 1, tùy chọn Lớp 2) → **Dòng kẻ ngang chấm / dòng kẻ mờ** (Lớp 2–5).
5. **Bộ tài liệu đi kèm cho Giáo viên (Teacher Pack)**:
   - Đáp án & Hướng dẫn chấm chi tiết theo biểu điểm + **Ma trận đề Thông tư 27**.
   - **Phiếu Đọc thành tiếng riêng cho GV** (Lớp 1–5, không phát trước cho HS).
   - **Phiếu Chính tả Nghe–viết riêng cho GV** (Lớp 2–3, không in đoạn chính tả lên đề HS).
   - **Bảng Rubric chấm Tập làm văn** (Lớp 2–5).

### 1.1. Tóm tắt Khác biệt Kiến trúc giữa Lớp 1 và Lớp 2–5

| Tiêu chí | Lớp 1 (Nền tảng v1) | Lớp 2 – Lớp 3 | Lớp 4 – Lớp 5 |
| :--- | :--- | :--- | :--- |
| **Toán — Biểu thức & Số học** | Số tự nhiên 0–10 / 0–100 không nhớ; phép tính ngang | Phạm vi 100–100.000; **Đặt tính dọc**, nhân/chia (có dư), biểu thức có ngoặc, số La Mã | Số đến lớp triệu, **Phân số** (L4), **Số thập phân & %** (L5), tính thuận tiện |
| **Toán — Hình học & Thống kê** | Đếm hình 2D, khối 3D đơn giản, quy luật, vị trí | Đồng hồ kim, đường gấp khúc, góc vuông, chu vi/diện tích HV–HCN, **Biểu đồ tranh** | Song song/vuông góc, diện tích tam giác/thang/tròn, thể tích HHCN/HLP, **Biểu đồ cột & Quạt tròn** |
| **Toán — Lời văn** | 1 bước rất ngắn hoặc viết phép tính theo tranh | 1–2 bước (nhiều/ít hơn, gấp/giảm, rút về đơn vị) | 2–3 bước điển hình (Tổng–Hiệu, Tổng–Tỉ, Hiệu–Tỉ, Tỉ số %, Chuyển động đều) |
| **Tiếng Việt — Tỷ trọng Đọc** | Đọc thành tiếng **7đ** + Đọc hiểu **3đ** (30–50 tiếng) | Đọc thành tiếng **3–4đ** + Đọc hiểu & LTVC **6–7đ** (120–250 tiếng) | Đọc thành tiếng **2–3đ** + Đọc hiểu & LTVC **7–8đ** (250–400 tiếng) |
| **Tiếng Việt — Tỷ trọng Viết** | Nhìn–viết **7đ** + Bài tập chính tả **3đ** | Chính tả Nghe–viết **4đ** + Viết đoạn văn **6đ** (4–9 câu) | **100% Viết bài văn hoàn chỉnh (10đ)** (Mở – Thân – Kết) + Rubric chấm |
| **Giấy kẻ & Độ dài A4** | Ô ly 4 ô; **2 trang A4/đề** | Ô ly (L2) hoặc Dòng kẻ ngang (L2–3); **2–3 trang A4/đề** | Dòng kẻ ngang; Toán **2 trang**, Tiếng Việt **3–4 trang A4/đề** |

---

### 1.2. Giải phẫu Ma trận Môn Toán (Lớp 1 → Lớp 5)

#### A. Môn Toán – Lớp 1 (2 trang A4, 40 phút — giữ chuẩn bộ đề mẫu)

| Phần | Cấu phần | Biểu điểm | Các dạng bài chuẩn hóa (Patterns) | Thành phần trực quan / Layout |
| :--- | :--- | :---: | :--- | :--- |
| **Header** | Đầu đề & Khung chấm | — | `ĐỀ SỐ N`, `PHIẾU KIỂM TRA ĐỊNH KÌ...`, `Họ tên / Lớp / Trường` | Bảng 2 cột: `Điểm` \| `Nhận xét của giáo viên` |
| **Phần I** | **Trắc nghiệm (6 câu)** | **3,0 đ** (`0,5đ/câu`) | 1. Đếm vật thể (`cá`, `bóng bay`, `táo`...)<br>2. Số học (`liền trước/sau`, `tách-gộp`, `dãy số`, `sắp xếp`)<br>3. Phép tính / Điền dấu `>, <, =` phạm vi 10 (HK1) hoặc 100 (HK2)<br>4. Quy luật hình (`ABAB`, `AAB`, `ABB`) → 4 đáp án là **hình vẽ**<br>5. Nhận diện hình 2D / đếm hình trong lưới<br>6. Khối 3D (`khối lập phương`, `khối hộp chữ nhật`, đếm khối xếp chồng)<br>7. Vị trí không gian (`trên/dưới/trái/phải`) hoặc Xem giờ/đo cm (HK2)<br>8. Toán lời văn 1 bước | • Vector đếm vật thể<br>• Vector dãy quy luật + 4 option hình<br>• Vector khối 3D isometric<br>• Vector tranh bàn–bóng–hộp / 3 hình ngang<br>• 4 đáp án A/B/C/D tự dàn 1 hàng hoặc 2×2 |
| **Phần II** | **Bài 1 — Tính nhẩm / Đặt tính** | **2,0 đ** (`0,25đ × 8`) | HK1: 6 phép tính 1 bước + 2 phép tính 2 bước (phạm vi 10)<br>HK2: Cộng/trừ không nhớ phạm vi 100 | Bảng không viền **2 cột × 4 hàng** |
| **Phần II** | **Bài 2 — Số học & Tư duy** | **2,0 đ** | Xoay vòng 5 mẫu: `number_strip`, `compare_expr`, `match_calc`, `missing_operand`, `sort_numbers` | Bảng 11 ô / 2×2 / 2 hàng thẻ màu nối / Dòng chấm |
| **Phần II** | **Bài 3 — Hình học / Cấu tạo số** | **1,5 đ** | Xoay vòng 5 mẫu: `count_shapes_grid`, `number_bond`, `spatial_fill`, `fact_family`, `count_solids` | Lưới hình 2D / Tranh không gian / 3 thanh 5 ô vuông / 6 khối 3D |
| **Phần II** | **Bài 4 — Viết phép tính theo tranh** | **1,5 đ** | Phép cộng 2 nhóm màu hoặc phép trừ có **gạch chéo `X`** | Vector vật thể + câu dẫn + **1 thanh 5 ô vuông** `[ ][ ][ ][ ][ ]` |

#### B. Môn Toán – Lớp 2 đến Lớp 5 (2 trang A4, 40 phút — Chuẩn Thông tư 27)

Cấu trúc chung ổn định cho **Lớp 2–5**: **Phần I: Trắc nghiệm (3,0–4,0đ, 6–8 câu, 4 đáp án A/B/C/D)** + **Phần II: Tự luận (6,0–7,0đ, 4–5 bài)**, phân bổ rõ Mức 1 (40–50%) / Mức 2 (30–40%) / Mức 3 (10–20%).

| Khối | Phạm vi Số & Phép tính (HK1 → HK2) | Đo lường, Hình học & Thống kê | Các dạng Tự luận chủ đạo (Phần II) | Thành phần trực quan (SVG) |
| :--- | :--- | :--- | :--- | :--- |
| **Lớp 2** | • HK1: Cộng/trừ có nhớ phạm vi 100<br>• HK2: Số đến 1.000; bảng nhân/chia 2 và 5; tìm thành phần chưa biết | • `cm, dm, m, km`, `kg, lít`, ngày–giờ, xem đồng hồ (giờ đúng, rưỡi, 15 phút), xem lịch<br>• Đường thẳng, đường gấp khúc, hình tứ giác, khối trụ, khối cầu<br>• Bảng kiểm đếm, **Biểu đồ tranh**, chắc chắn/có thể/không thể | • **Bài 1 (2,0đ)**: Đặt tính rồi tính (4 phép cộng/trừ có nhớ)<br>• **Bài 2 (1,5đ)**: Tính / Tìm số chưa biết / So sánh / Đổi đơn vị (`dm→cm`, `kg`, `lít`)<br>• **Bài 3 (1,5đ)**: Giải toán lời văn 1 bước (*nhiều hơn / ít hơn / nhân chia đơn giản*)<br>• **Bài 4 (1,0–1,5đ)**: Tính độ dài đường gấp khúc hoặc Đọc biểu đồ tranh / Xem đồng hồ<br>• **Bài 5 (0,5–1,0đ — M3)**: Đếm hình tứ giác/tam giác nâng cao hoặc điền chữ số ẩn | • `analog_clock` (đồng hồ kim)<br>• `polyline_measure` (đường gấp khúc ghi cm)<br>• `stat_chart` (`pictogram` — biểu đồ tranh)<br>• `solid_row` (thêm khối trụ, khối cầu)<br>• Khung kẻ ô cho `math_vertical_calc` |
| **Lớp 3** | • HK1: Nhân/chia bảng 2–9; nhân/chia số 2–3 chữ số với số 1 chữ số (có dư); **biểu thức có ngoặc**<br>• HK2: Số đến 10.000 & 100.000; cộng/trừ/nhân/chia 4–5 chữ số với 1 chữ số; làm tròn số; **số La Mã (I–XX)** | • `mm, cm, dm, m, km`, `g, kg`, `ml, l`, nhiệt độ `°C`, đồng hồ chính xác từng phút, tiền Việt Nam<br>• Góc vuông/không vuông, trung điểm, hình tròn (tâm, bán kính, đường kính), **chu vi & diện tích hình vuông, hình chữ nhật**<br>• Bảng số liệu thống kê, khả năng xảy ra | • **Bài 1 (2,0đ)**: Đặt tính rồi tính (4 phép `+ − × ÷` có nhớ/có dư)<br>• **Bài 2 (1,5đ)**: Tính giá trị biểu thức (có ngoặc / 2 phép tính) hoặc Tìm thành phần chưa biết<br>• **Bài 3 (2,0đ)**: Giải toán lời văn **2 bước** (*rút về đơn vị, gấp lên/giảm đi một số lần, tính tổng*)<br>• **Bài 4 (1,0đ)**: Tính chu vi/diện tích hình chữ nhật, hình vuông (hoặc bài toán thực tế)<br>• **Bài 5 (0,5đ — M3)**: Tính nhanh hoặc toán suy luận logic / đếm góc vuông | • `analog_clock` (từng phút)<br>• `geometry_2d_labeled` (hình vuông, chữ nhật, hình tròn tâm O, góc vuông)<br>• `tape_diagram` (sơ đồ gấp số lần) |
| **Lớp 4** | • HK1: Số đến lớp triệu; cộng/trừ đa chữ số; nhân với số có 2 chữ số; chia cho số có 2 chữ số; tính chất giao hoán/kết hợp/phân phối<br>• HK2: **Phân số** (rút gọn, quy đồng, so sánh, `+ − × ÷` phân số); tìm phân số của một số | • `yến, tạ, tấn`, `giây, thế kỉ`, **`mm², cm², dm², m²`**<br>• Góc nhọn/vuông/tù/bẹt; hai đường thẳng song song/vuông góc; **hình bình hành, hình thoi**; diện tích hình ghép<br>• **Biểu đồ cột**, dãy số liệu, **Trung bình cộng**, số lần lặp lại sự kiện | • **Bài 1 (2,0đ)**: Đặt tính rồi tính (HK1) hoặc Tính phép tính **Phân số** (HK2)<br>• **Bài 2 (1,5đ)**: **Tính bằng cách thuận tiện nhất** + Đổi đơn vị đo diện tích/khối lượng/thời gian<br>• **Bài 3 (2,0đ)**: Toán lời văn điển hình: **Tìm hai số khi biết Tổng và Hiệu** / Trung bình cộng / Phân số của một số<br>• **Bài 4 (1,0đ)**: Phân tích **Biểu đồ cột** hoặc Hình học (chu vi/diện tích đất, nhận biết song song/vuông góc)<br>• **Bài 5 (0,5đ — M3)**: Tính nhanh dãy phân số / bài toán diện tích ghép | • `stat_chart` (`bar` — biểu đồ cột có trục giá trị)<br>• `geometry_2d_labeled` (hình bình hành, hình thoi, hình ghép chữ L, góc nhọn/tù/bẹt)<br>• `tape_diagram` (sơ đồ Tổng–Hiệu)<br>• Render phân số chuẩn (`MathExpr`) |
| **Lớp 5** | • HK1: **Số thập phân** (đọc/viết, so sánh, `+ − × ÷` số thập phân); tỉ số; **tỉ số phần trăm (%)**<br>• HK2: Cộng/trừ/nhân/chia **số đo thời gian**; ôn tập tổng hợp phân số + số thập phân + % | • `ha`, **`km²`**, **`cm³, dm³, m³`** (thể tích)<br>• **Diện tích hình tam giác, hình thang, hình tròn** (chu vi & diện tích)<br>• **Diện tích xung quanh, toàn phần & thể tích hình hộp chữ nhật, hình lập phương**<br>• **Biểu đồ hình quạt tròn**, tỉ số mô tả sự kiện | • **Bài 1 (2,0đ)**: Đặt tính rồi tính (Số thập phân / Số đo thời gian)<br>• **Bài 2 (1,5đ)**: Tính giá trị biểu thức / Tính thuận tiện (thập phân, %) + Đổi đơn vị (`ha, m², dm³, giờ-phút`)<br>• **Bài 3 (2,0đ)**: Toán lời văn điển hình: **Tổng–Tỉ, Hiệu–Tỉ**, **Tỉ số phần trăm**, hoặc **Toán chuyển động đều** ($v, s, t$ cùng chiều/ngược chiều)<br>• **Bài 4 (1,5đ)**: Bài toán Hình học thực tế (tam giác/thang/tròn hoặc bể nước HHCN/HLP) hoặc **Biểu đồ quạt tròn**<br>• **Bài 5 (0,5–1,0đ — M3)**: Tính nhanh nâng cao hoặc tính diện tích phần tô đậm | • `geometry_2d_labeled` (tam giác có đường cao nét đứt, hình thang, hình tròn, phần tô đậm)<br>• `geometry_3d_labeled` (HHCN/HLP có nét khuất & kích thước $a,b,h$)<br>• `stat_chart` (`pie` — biểu đồ quạt tròn ghi `%`)<br>• `motion_diagram` (sơ đồ chuyển động $A \leftrightarrow B$)<br>• `tape_diagram` (sơ đồ Tổng–Tỉ / Hiệu–Tỉ) |

---

### 1.3. Giải phẫu Ma trận Môn Tiếng Việt (Lớp 1 → Lớp 5)

Công thức chung toàn cấp Tiểu học (Thông tư 27):
`Điểm chung Tiếng Việt = (Điểm Đọc + Điểm Viết) / 2` *(làm tròn 0,5 lên 1; giữ thang 10 điểm riêng cho phần Đọc và 10 điểm riêng cho phần Viết)*.

#### A. Môn Tiếng Việt – Lớp 1 (2 trang A4 + Phiếu đọc GV — giữ chuẩn bộ đề mẫu)

| Phần | Cấu phần | Biểu điểm | Cấu trúc chi tiết | Thành phần trực quan / Layout |
| :--- | :--- | :---: | :--- | :--- |
| **Header** | Đầu đề & Khung chấm | — | `ĐỀ SỐ N`, `PHIẾU KIỂM TRA ĐỊNH KÌ...`, `Môn Tiếng Việt – Lớp 1` | Bảng **4 cột**: `Điểm Đọc` \| `Điểm Viết` \| `Điểm chung` \| `Nhận xét` |
| **A.I** | **Đọc thành tiếng** | **7,0 đ** | **Phiếu Đọc GV** (tách riêng): 8 vần (`2đ`) + 4 từ (`2đ`) + đoạn 25–35 tiếng (`3đ`) | Xuất riêng `Phieu_Doc_Thanh_Tieng_GV.docx` |
| **A.II** | **Đọc hiểu** (20p) | **3,0 đ** | Đoạn văn 3–4 câu + tranh nhỏ; 3 câu trắc nghiệm **3 đáp án A/B/C** (`0,5 + 0,5 + 1,0đ`) + Câu 4 mở (`1,0đ`) | 2 cột không viền (Văn bản 72% \| Tranh 28%) + **2 dòng ô ly 4 ô** |
| **B.I** | **Nhìn – viết** (15p) | **7,0 đ** | 2 câu ngắn (14–18 tiếng) | Hộp nền kem viền đen + **5 dòng ô ly 4 ô** |
| **B.II** | **Bài tập chính tả & câu** (15p) | **3,0 đ** | Câu 1: `c/k, g/gh, ng/ngh` (`1đ`); Câu 2: Chọn vần trong ngoặc (`1,5đ`); Câu 3: Nối 2 cặp câu (`0,5đ`) | Bảng 3×3 + Bảng 3×2 + 2 cột thẻ vàng–xanh nối `●` |

#### B. Môn Tiếng Việt – Lớp 2 đến Lớp 5 (Chuẩn CTGDPT 2018 & Thông tư 27)

| Khối | A.I Đọc thành tiếng (Phiếu GV) | A.II Đọc hiểu & Luyện từ và câu (Trên đề HS) | B. Kiểm tra Viết (10,0 điểm) | Giấy kẻ & Số trang A4 |
| :--- | :--- | :--- | :--- | :--- |
| **Lớp 2** | **4,0 đ**<br>• Đọc đoạn 50–60 tiếng (`~40–60 tiếng/phút`)<br>• Trả lời 1 câu hỏi về nội dung vừa đọc | **6,0 đ** (Văn bản 120–180 tiếng + 1 tranh nhỏ)<br>• 4–5 câu trắc nghiệm (3–4 đáp án A/B/C/D): nhận biết chi tiết, ý nghĩa bài đọc<br>• 2–3 câu tự luận & LTVC: từ chỉ sự vật/hoạt động/đặc điểm, câu kiểu *Ai là gì / Ai làm gì / Ai thế nào*, dấu chấm/chấm hỏi/chấm than, nối cặp từ | • **B.I Chính tả Nghe–viết (4,0 đ — 15p)**: Đoạn 45–55 chữ *(in ở **Phiếu Chính tả GV**, trên đề HS chỉ in khung kẻ)* + 1 bài tập chính tả nhỏ (`l/n`, `s/x`, `tr/ch`, `c/k, g/gh, ng/ngh` — tùy chọn lồng `1đ`)<br>• **B.II Viết đoạn văn (6,0 đ — 25p)**: Viết 4–5 câu (kể về việc làm/người thân, tả đồ vật, viết bưu thiếp/tin nhắn) kèm 3 câu hỏi gợi ý ngắn | • Ô ly 4 ô *(mặc định HK1)* hoặc Dòng kẻ ngang *(mặc định HK2)*<br>• **2–3 trang A4/đề** |
| **Lớp 3** | **3,0 đ**<br>• Đọc đoạn 65–75 tiếng (`~60–70 tiếng/phút`)<br>• Trả lời 1 câu hỏi hiểu nội dung | **7,0 đ** (Văn bản 180–250 tiếng + 1 tranh nhỏ)<br>• 5–6 câu trắc nghiệm + 3–4 câu tự luận/LTVC:<br>• Trọng tâm LTVC: Từ có nghĩa giống nhau/trái ngược nhau, **biện pháp so sánh**, dấu phẩy/dấu hai chấm/ngoặc kép, câu kể/hỏi/cảm/khiến | • **B.I Chính tả Nghe–viết (4,0 đ — 15p)**: Đoạn 60–70 chữ *(in ở **Phiếu Chính tả GV**)* + bài tập phân biệt âm/vần/thanh (`r/d/gi`, `s/x`, `tr/ch`, `dấu hỏi/ngã`)<br>• **B.II Viết đoạn văn (6,0 đ — 25p)**: Viết 7–9 câu (tả đồ vật, kể lại một sự việc/câu chuyện, nêu tình cảm cảm xúc, viết thư) | • **Dòng kẻ ngang** (8 dòng chính tả + 12 dòng viết đoạn)<br>• **3 trang A4/đề** |
| **Lớp 4** | **3,0 đ** *(cấu hình linh hoạt 2–3đ)*<br>• Đọc đoạn 80–90 tiếng (`~80–90 tiếng/phút`)<br>• Trả lời 1 câu hỏi mở rộng | **7,0 đ** *(hoặc 8đ)* (Văn bản 250–350 tiếng — truyện ngắn/văn miêu tả/văn bản thông tin)<br>• 5–6 câu trắc nghiệm + 4–5 câu tự luận & LTVC:<br>• Trọng tâm LTVC: **Danh từ, Động từ, Tính từ**; **Chủ ngữ – Vị ngữ**, **Trạng ngữ**; **biện pháp nhân hóa**; dấu gạch ngang, dấu ngoặc đơn/ngoặc kép; câu hỏi Mức 3 liên hệ bản thân | • **Viết bài văn hoàn chỉnh (10,0 đ — 35–40p)** *(không còn Chính tả Nghe–viết theo chuẩn CTGDPT 2018)*:<br>• Dạng bài: Kể lại câu chuyện đã đọc/nghe; Miêu tả cây cối / con vật; Nêu ý kiến về một hiện tượng; Viết thư / báo cáo<br>• Kèm 2–3 đề lựa chọn hoặc 1 đề trọng tâm + gợi ý bố cục 3 phần + **Bảng Rubric chấm 4 tiêu chí** | • **Dòng kẻ ngang** (18–22 dòng cho bài văn)<br>• **3–4 trang A4/đề** |
| **Lớp 5** | **3,0 đ** *(cấu hình linh hoạt 2–3đ)*<br>• Đọc đoạn 95–110 tiếng (`~90–100 tiếng/phút`)<br>• Trả lời 1 câu hỏi cảm nhận | **7,0 đ** *(hoặc 8đ)* (Văn bản 300–400 tiếng — văn học / nghị luận ngắn / văn bản thông tin)<br>• 5–6 câu trắc nghiệm + 4–5 câu tự luận & LTVC:<br>• Trọng tâm LTVC: **Từ đồng nghĩa, Từ đa nghĩa** (nghĩa gốc/chuyển), **Đại từ, Kết từ**; **Điệp từ/điệp ngữ**; **Câu đơn & Câu ghép**; **Liên kết câu** (lặp từ, thay thế, từ nối); câu hỏi Mức 3 bày tỏ quan điểm | • **Viết bài văn hoàn chỉnh (10,0 đ — 40p)**:<br>• Dạng bài: Tả phong cảnh; Tả người; Kể chuyện sáng tạo; Viết bài văn thể hiện tình cảm, cảm xúc; Báo cáo công việc / Chương trình hoạt động<br>• Kèm gợi ý ngắn + **Bảng Rubric chấm chi tiết (10đ)** trong Hướng dẫn chấm | • **Dòng kẻ ngang** (22–26 dòng cho bài văn)<br>• **3–4 trang A4/đề** |

---

## 2. Tư duy Kiến trúc Cốt lõi v2.0: "Curriculum-Driven Hybrid Pipeline"

### 2.1. Tại sao KHÔNG cho AI sinh trực tiếp toàn bộ đề, HTML/SVG/Word XML hay tự tính toán?
- **Tốn gấp 8–15 lần token**: Sinh trọn 1 đề Lớp 4–5 kèm SVG/HTML tốn 4.000–8.000 output tokens; tạo bộ 5–10 đề sẽ tốn 30.000–70.000 tokens và dễ bị đứt JSON.
- **Dễ sai toán nghiêm trọng ở Lớp 2–5**: LLM thường tính sai phép chia có dư, tính nhầm biểu thức nhiều ngoặc, ra số thập phân vô hạn tuần hoàn (`10 : 3 = 3,333...`) hoặc vẽ hình chữ nhật ghi chiều dài 4cm nhưng diện tích lại tính theo 6cm.
- **Dễ sai cấu trúc Thông tư 27**: Không tự cân đối tổng 10 điểm hoặc không tách đúng Phiếu Đọc / Phiếu Chính tả cho GV.

### 2.2. Giải pháp Đề xuất: Kiến trúc Lai 3 Tầng + Hồ sơ Chương trình (`Curriculum Matrix`)

```mermaid
flowchart LR
    Prompt["Prompt + Bộ lọc Lớp 1-5 & Kỳ thi"] --> Matrix

    subgraph Matrix["Tầng 0: Curriculum Matrix Registry (0 Token)"]
        Profile["Hồ sơ (Subject, Grade 1-5, Term)<br/>Biểu điểm TT27, Mức 1-2-3, Phạm vi số, Giấy kẻ"]
    end

    Matrix --> Layer1

    subgraph Layer1["Tầng 1: AI Micro-JSON (Gemini Flash)"]
        MathSpec["Toán:<br/>• Parse Prompt -> MathExamSpec (~150 tok)<br/>• Tùy chọn Micro-Skinning lời văn (~120 tok)"]
        VietContent["Tiếng Việt:<br/>• Shared-Passage Micro-JSON<br/>(~500 tok L1 -> ~1.100 tok L5)"]
    end

    subgraph Layer2["Tầng 2: Deterministic & Exact Math Engine (0 Token, <80ms)"]
        ExactMath["Exact Math Core (Phân số / Thập phân / Thời gian)"]
        MathGen["Math Procedural Engine (Lớp 1-5) + Word Templates"]
        Validators["Math & Vietnamese Validators (TT27 + Chính tả + Số học)"]
        VecEngine["Procedural Vector Engine (18 hàm SVG -> PNG 2x)"]
    end

    subgraph Layer3["Tầng 3: Unified Output & Adaptive Preview"]
        WebPreview["React Live A4 Preview + Ma trận TT27 + 1-Click Reroll"]
        DocxZip["Word .docx (Đề HS + Phiếu Đọc/Chính tả GV + Đáp án/Rubric) -> .zip"]
        LiveQuiz["(Tùy chọn) Đẩy Trắc nghiệm sang Live Quiz QR"]
    end

    MathSpec --> ExactMath --> MathGen --> Validators
    VietContent --> Validators
    Validators --> VecEngine
    VecEngine --> WebPreview
    VecEngine --> DocxZip
    VecEngine --> LiveQuiz
```

#### Đột phá kiến trúc mới dành riêng cho Lớp 2–5:
1. **Exact Math Core (`exactMath.js`)**: Mọi phép toán phân số (Lớp 4) và số thập phân/phần trăm (Lớp 5) đều tính trên **số nguyên tỷ lệ (`BigInt` / phân số rút gọn `{ n, d }`)** — triệt tiêu hoàn toàn lỗi dấu phẩy động JS (`0.1 + 0.2 = 0.30000000000000004`) và tự động format dấu phẩy thập phân chuẩn Việt Nam (`3,25`, `12 500`).
2. **Toán Lời văn 2 Chế độ (Dual-Mode Word Problem Generation)**:
   - **Chế độ Tiết kiệm tối đa (Mặc định — 0 token)**: Sinh từ kho `mathWordProblemTemplates.js` được tham số hóa theo từng dạng điển hình (Lớp 2–5), đảm bảo số đẹp, chia hết, ngữ cảnh gần gũi học sinh.
   - **Chế độ Sáng tạo theo Prompt (Micro-Skinning — ~120 tokens/đề)**: Khi GV nhập prompt yêu cầu chủ đề riêng (VD: *"đề Toán lớp 5 gắn với chủ đề du lịch biển hoặc nông sản"*), Engine **tạo sẵn khung số học đã giải đúng 100%** (VD: `{ pattern: "motion_opposite", s: 180, v1: 42, v2: 48, answerTime: "2 giờ" }`), rồi chỉ gọi AI viết lại 2–3 câu đề bài bọc quanh đúng các con số đó. `mathValidator.js` đối chiếu lại các hằng số trong câu văn AI trả về → **Văn hay theo prompt nhưng độ chính xác toán học đạt 100%**.
3. **Shared-Passage Micro-JSON cho Tiếng Việt (Lớp 2–5)**:
   - Thay vì sinh nhiều ngữ liệu rời rạc tốn token, các câu hỏi **Luyện từ và câu** (tìm danh/động/tính từ, phân tích Chủ ngữ–Vị ngữ, tìm biện pháp so sánh/nhân hóa/điệp ngữ, xác định câu ghép/từ nối) được **trích trực tiếp từ bài Đọc hiểu** (theo đúng chuẩn đề thi thực tế tại các trường Tiểu học), giúp giảm ~35% output tokens và tăng tính mạch lạc của đề.

### 2.3. Ước tính Tiết kiệm Token & Hiệu năng (Lớp 1 – Lớp 5)

| Kịch bản | Gọi AI thuần (Naive) | Kiến trúc Hybrid v2.0 | Hiệu quả |
| :--- | :---: | :---: | :--- |
| **1 đề Toán Lớp 1–5 (chế độ Chuẩn)** | 3.500 – 5.500 tokens | **0 – 180 tokens** (chỉ parse prompt → spec) | **Giảm 95–100% token**, đúng toán & hình **100%** |
| **10 đề Toán Lớp 4–5 (chế độ Chuẩn)** | 45.000 – 60.000 tokens | **~180 tokens** + 10 seed (~120ms) | **Giảm >99% token**, phản hồi tức thì |
| **1 đề Toán Lớp 4–5 (Micro-Skinning theo chủ đề)** | 5.500 tokens | **~300 tokens** (Spec + Skinning lời văn) | **Giảm ~94% token**, vẫn đúng toán **100%** |
| **1 đề Tiếng Việt Lớp 1** | ~3.200 tokens | **~500 tokens** (Micro-JSON + Validator) | **Giảm ~84% token**, 0 lỗi luật chính tả |
| **1 đề Tiếng Việt Lớp 2–3** | ~4.500 tokens | **~750 tokens** (Đọc + LTVC + Chính tả GV + Đoạn văn) | **Giảm ~83% token**, đủ trọn bộ 2 phiếu GV |
| **1 đề Tiếng Việt Lớp 4–5** | ~6.500 tokens | **~1.100 tokens** (Văn bản 350 tiếng + LTVC trích bài + Đề TLV) | **Giảm ~83% token**, tự động gắn Rubric 10đ |
| **Đổi nhanh 1 bài Toán / Đổi số** | ~1.200 tokens | **0 token** (`🎲 Đổi bài này` bằng seed mới) | Miễn phí, phản hồi `<10ms` |

---

## 3. Thiết kế Schema Dữ liệu Thống nhất (`PrimaryExamDocument` v2)

Mở rộng từ `schemaVersion: 1` (tương thích ngược hoàn toàn với đề Lớp 1 hiện có) lên **`schemaVersion: 2`** dùng chung cho Backend Generator, SQLite, React A4 Preview/Editor và Word `.docx` Exporter.

### 3.1. Schema Tổng quát
```json
{
  "schemaVersion": 2,
  "subject": "math | vietnamese",
  "grade": 1,
  "term": "gk1 | ck1 | gk2 | ck2",
  "examNumber": 1,
  "meta": {
    "title": "PHIẾU KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I",
    "academicYear": "2026 – 2027",
    "durationMinutes": 40,
    "schoolName": "",
    "authorHeader": ""
  },
  "paperConfig": {
    "lineStyle": "oly_4 | ruled | dotted",
    "targetPages": 2,
    "includeMatrix": true
  },
  "cognitiveMatrix": {
    "levels": { "m1": 4.5, "m2": 3.5, "m3": 2.0 },
    "strands": [
      { "name": "Số và phép tính", "m1": 3.0, "m2": 2.0, "m3": 1.0 },
      { "name": "Hình học và Đo lường", "m1": 1.0, "m2": 1.5, "m3": 1.0 },
      { "name": "Thống kê và Xác suất", "m1": 0.5, "m2": 0, "m3": 0 }
    ]
  },
  "sections": [ /* Các khối bài chuẩn hóa theo BlockType, mỗi item gắn level: 1|2|3 và strand */ ],
  "teacherPack": {
    "readingSlip": {
      "mode": "grade1_phonics | grade2_5_passage",
      "rhymes": [],
      "words": [],
      "passage": "",
      "comprehensionQuestion": "",
      "suggestedAnswer": "",
      "points": 3.0
    },
    "dictationSlip": {
      "title": "",
      "passage": "",
      "wordCount": 65,
      "points": 4.0
    },
    "essayRubric": [
      { "criterion": "Bố cục đủ 3 phần (Mở – Thân – Kết)", "maxPoints": 2.0 },
      { "criterion": "Nội dung đúng yêu cầu, có chi tiết/cảm xúc", "maxPoints": 4.0 },
      { "criterion": "Dùng từ, đặt câu, liên kết mạch lạc", "maxPoints": 2.5 },
      { "criterion": "Chính tả, chữ viết, trình bày sạch đẹp", "maxPoints": 1.5 }
    ]
  },
  "answerKey": { /* Tự sinh đồng bộ 100% cùng đề */ }
}
```

### 3.2. Chuẩn hóa Biểu thức Toán học (`MathExpr`) cho Lớp 2–5

Để tránh vỡ bố cục khi hiển thị phân số, hỗn số hoặc đơn vị lũy thừa trên cả Web và Word `.docx`, mọi chuỗi toán học trong JSON dùng quy ước micro-markup siêu gọn (chỉ 1 parser nhỏ < 80 dòng dùng chung cho React và `docx`):
- **Phân số**: `[[frac:3/4]]` → hiển thị $\frac{3}{4}$ (React: flex dọc có gạch ngang; Word: OMML `MathFraction` hoặc superscript/subscript chuẩn).
- **Hỗn số**: `[[mixed:2|3/5]]` → hiển thị $2\frac{3}{5}$.
- **Lũy thừa đơn vị**: `cm^2`, `dm^2`, `m^2`, `km^2`, `cm^3`, `dm^3`, `m^3` → tự động chuyển thành `cm²`, `m³` (superscript chuẩn).
- **Dấu toán & số VN**: Dấu nhân dùng `×`, dấu chia dùng `:`, dấu phẩy thập phân dùng `,` (VD: `12,5 × 4,8`), dấu cách hàng nghìn (`15 400`).

### 3.3. Danh mục Block chuẩn hóa (`BlockType`) — Đầy đủ Lớp 1 đến Lớp 5

#### A. Nhóm Block Môn Toán (`subject: "math"`)
*Nhóm 1–13: Giữ nguyên cho Lớp 1 (và tái sử dụng ở Lớp 2–5 cho trắc nghiệm, tính nhẩm, so sánh, tìm số, nối cột)*:
1. `math_mcq` *(L1–L5)*: Trắc nghiệm 4 đáp án A/B/C/D, hỗ trợ `visual` ở câu hỏi hoặc ở từng đáp án, gắn nhãn `level: 1|2|3` và `strand`.
2. `math_calc_grid` *(L1–L3)*: Bảng tính nhẩm 2 cột × 4 hàng.
3. `math_number_strip` *(L1–L2)*: Băng dãy số có ô khuyết.
4. `math_compare` *(L1–L5)*: Điền dấu `>, <, =` (hỗ trợ số tự nhiên, phân số, số thập phân, biểu thức, đơn vị đo).
5. `math_matching` *(L1–L5)*: Nối 2 cột thẻ màu (phép tính ↔ kết quả, hình ↔ công thức, phân số ↔ số thập phân).
6. `math_missing_operand` *(L1–L4)*: Tìm số / tìm $x$ trong biểu thức khuyết.
7. `math_sort_numbers` *(L1–L5)*: Sắp xếp dãy số (tự nhiên, phân số, số thập phân) bé→lớn / lớn→bé.
8. `math_count_shapes` *(L1–L2)*: Đếm hình trong lưới hoặc hình ghép.
9. `math_number_bond` *(L1)*: Tách–gộp số kèm chấm tròn.
10. `math_spatial_fill` *(L1)*: Quan sát tranh điền vị trí không gian.
11. `math_fact_family` *(L1–L2)*: Từ 3 số viết 3–4 phép tính đúng.
12. `math_count_solids` *(L1–L2)*: Đếm khối lập phương, hộp chữ nhật, trụ, cầu.
13. `math_picture_equation` *(L1)*: Viết phép tính theo tranh vào thanh 5 ô vuông.

*Nhóm 14–19: Bổ sung mới chuyên biệt cho Lớp 2–5*:
14. `math_vertical_calc` *(L2–L5)*: **Đặt tính rồi tính** — `items: [{ a, op, b, answer, remainder?, unitType?: "number"|"decimal"|"time" }]`. Trên giấy in tự chừa khung trắng 4 dòng/cột (2×2) để HS đặt tính; trong Đáp án tự căn cột thẳng hàng!
15. `math_expression_value` *(L3–L5)*: **Tính giá trị biểu thức / Tính bằng cách thuận tiện nhất** — `mode: "standard" | "convenient"`, `items: [{ expr, steps: string[], answer }]`, chừa 3 dòng kẻ chấm dưới mỗi ý.
16. `math_unit_convert` *(L2–L5)*: **Điền số thích hợp vào chỗ chấm (Đổi đơn vị đo)** — `items: [{ leftExpr, targetUnit, answer }]` (VD: `3 m^2 45 dm^2 = ... dm^2`, `2 giờ 15 phút = ... phút`), dàn bảng 2 cột × 2 hàng.
17. `math_word_problem` *(L2–L5)*: **Giải toán có lời văn (1–3 bước)** — `{ prompt, pattern, visual?: tape_diagram|motion_diagram, solutionLines: 6..10, solutionSteps: [{ statement, calculation, unit }], finalAnswer }`. Trên đề in khung *"Bài giải"* + dòng chấm; Đáp án hiện đầy đủ lời giải, phép tính, đáp số và biểu điểm từng bước (`0,5đ / 0,5đ / 0,25đ`).
18. `math_geometry_problem` *(L2–L5)*: **Bài toán Hình học có hình vẽ** — `{ prompt, visual: polyline_measure|geometry_2d_labeled|geometry_3d_labeled, solutionLines, solutionSteps, finalAnswer }`.
19. `math_chart_analysis` *(L2–L5)*: **Đọc và phân tích Biểu đồ** — `{ prompt, visual: stat_chart (pictogram|bar|pie), subQuestions: [{ label, question, answer, points, lineCount }] }`.

#### B. Nhóm Block Môn Tiếng Việt (`subject: "vietnamese"`)
*Nhóm 1–5: Kế thừa từ Lớp 1 và mở rộng linh hoạt cho Lớp 2–5*:
1. `viet_reading_passage` *(L1–L5)*: `{ title, author?, paragraphs: string[], illustrationId?, wordCount }` + mảng `questions[]` hỗ trợ đồng thời `mcq3` (Lớp 1), `mcq4` (Lớp 2–5), và `open_lined` (câu tự luận cảm nhận/liên hệ thực tế với `gridRows` theo `paperConfig.lineStyle`).
2. `viet_copy_writing` *(L1)*: Hộp Nhìn–viết nền kem + khung 5 dòng ô ly.
3. `viet_orthography_table` *(L1–L3)*: Bảng điền âm đầu/vần/thanh (`c/k, g/gh, ng/ngh`, `l/n`, `s/x`, `tr/ch`, `r/d/gi`, `hỏi/ngã`).
4. `viet_rhyme_table` *(L1–L2)*: Bảng chọn vần/từ trong ngoặc.
5. `viet_sentence_match` *(L1–L3)*: Nối 2 cột thẻ màu (chủ ngữ ↔ vị ngữ, từ ↔ nghĩa, 2 vế câu ghép).

*Nhóm 6–8: Bổ sung mới chuyên biệt cho Lớp 2–5*:
6. `viet_dictation_blank` *(L2–L3)*: Khung giấy **Chính tả (Nghe – viết)** trên đề HS (`title`, `lineCount: 6..8`, `lineStyle: "oly_4"|"ruled"`). Văn bản thực tế nằm ở `teacherPack.dictationSlip` để tuyệt đối không lộ trên đề học sinh!
7. `viet_grammar_exercise` *(L2–L5)*: **Bài tập Luyện từ và câu** đa dạng kiểu tương tác — `subType`:
   - `classify_words`: Xếp từ vào nhóm (Danh từ / Động từ / Tính từ; hoặc Từ đồng nghĩa / Trái nghĩa) → render bảng phân cột.
   - `parse_sentence`: Xác định **Chủ ngữ – Vị ngữ – Trạng ngữ** hoặc phân tách vế **Câu ghép** (kèm mẫu câu trích từ bài đọc).
   - `fill_punctuation_or_connective`: Điền dấu câu (`,`, `.`, `?`, `!`, `:`, `–`) hoặc **Kết từ / Đại từ** vào đoạn ngắn.
   - `rhetorical_device`: Nhận diện & nêu tác dụng biện pháp **So sánh / Nhân hóa / Điệp ngữ** + đặt 1 câu tương tự.
   - `write_sentence`: Đặt 1–2 câu theo yêu cầu ngữ pháp (kèm 2–3 dòng kẻ).
8. `viet_essay_prompt` *(L2–L5)*: **Tập làm văn (Viết đoạn văn L2–3 / Bài văn hoàn chỉnh L4–5)** — `{ mode: "paragraph" | "full_essay", prompt, options?: string[], hints: string[], lineCount: 10..24, points: 6.0 | 10.0 }`.

---

## 4. Kiến trúc Backend (`server/primary/`)

Để mã nguồn gọn sạch, dễ bảo trì và để AI có thể triển khai/nâng cấp từng khối lớp độc lập mà không bị phình file, tổ chức thư mục `server/primary/` theo mô hình **Plugin theo khối lớp**:

```text
server/
├── db/database.js                            # Bảng primary_exam_sets (thêm cột exam_term_code, schema_version)
├── primary/
│   ├── curriculumMatrix.js                   # Single Source of Truth: Hồ sơ chuẩn Lớp 1-5 × 4 kỳ thi (Thông tư 27)
│   ├── exactMath.js                          # Thư viện tính toán chính xác (Phân số, Số thập phân, Số đo thời gian, Format VN)
│   ├── promptParser.js                       # Gemini Flash: Parse Prompt -> Spec (Toán), Micro-Skinning, Micro-JSON (Tiếng Việt)
│   ├── mathWordProblemTemplates.js           # Kho mẫu toán lời văn tham số hóa Lớp 2-5 (0 token, 100% số đẹp)
│   ├── mathGenerators/
│   │   ├── index.js                          # Bộ điều phối chung + lắp ráp Ma trận Thông tư 27
│   │   ├── grade1.js                         # Engine Toán Lớp 1 (giữ nguyên toàn bộ dạng đề mẫu)
│   │   ├── grade2.js                         # Engine Toán Lớp 2 (phạm vi 100-1000, nhân chia 2/5, đồng hồ, đường gấp khúc)
│   │   ├── grade3.js                         # Engine Toán Lớp 3 (phạm vi 100k, biểu thức ngoặc, La Mã, chu vi/diện tích HV-HCN)
│   │   ├── grade4.js                         # Engine Toán Lớp 4 (lớp triệu, phân số, tổng-hiệu, TBC, biểu đồ cột, HBH/thoi)
│   │   └── grade5.js                         # Engine Toán Lớp 5 (thập phân, %, chuyển động đều, tam giác/thang/tròn, HHCN/HLP, quạt tròn)
│   ├── mathValidator.js                      # Kiểm tra tổng điểm 10, khớp số sau Micro-Skinning, cân bằng Mức 1-2-3
│   ├── vietnameseValidator.js                # Kiểm duyệt chính tả (L1-3), phân bổ điểm TT27 (L1-5), cấu trúc Đọc/Viết/Rubric
│   ├── vectorRenderer.js                     # Procedural SVG Engine (18 hàm Toán/Tiếng Việt/Giấy kẻ)
│   ├── svgToPngConverter.js                  # Chuyển SVG -> PNG 2x bằng @resvg/resvg-js (có LRU cache)
│   └── primaryDocxExporter.js                # Xuất .docx chuẩn A4 (Đề HS + Ma trận TT27 + Phiếu Đọc/Chính tả GV + Đáp án/Rubric)
└── routes/
    └── primaryExams.routes.js                # REST API phân hệ Soạn Đề Tiểu Học
```

### 4.1. `curriculumMatrix.js` — Single Source of Truth (Lớp 1–5)

Mỗi khóa `${subject}_g${grade}_${term}` (VD: `math_g5_ck1`, `vietnamese_g4_ck2`) khai báo:
- `grade`, `term`, `durationMinutes`, `paperConfig` (`lineStyle`, `targetPages`).
- `scoringRules`: Biểu điểm chính xác từng phần (VD: Tiếng Việt L1 `7+3 / 7+3`; L2 `4+6 / 4+6`; L3 `3+7 / 4+6`; L4–5 `3+7 / 10`).
- `allowedTopics`: Danh sách mạch kiến thức hợp lệ tại học kì đó (ngăn tuyệt đối việc ra đề **Giữa HK1 Lớp 5** lại dính **Toán chuyển động đều** vốn chỉ học ở HK2!).
- `cognitiveTargets`: Tỷ lệ chuẩn Mức 1 / Mức 2 / Mức 3 theo Thông tư 27.
- `promptHints`: Tóm tắt siêu ngắn (~100–150 tokens) nhúng tự động vào System Prompt khi gọi AI.

### 4.2. Procedural Vector Engine Mở rộng (`vectorRenderer.js` — 18 hàm, 0 Token)

Giữ nguyên **10 hàm của Lớp 1** (`count_items`, `shape_pattern`, `shape_grid`, `labeled_shapes`, `cube_stack_3d`, `solid_row`, `spatial_scene`, `dot_split`, `oly_grid`, `viet_illustrations` mở rộng lên 25 chủ đề) và bổ sung **8 hàm Vector chuyên dụng cho Lớp 2–5**:

11. **`analog_clock`** *(Lớp 2–3)*: Nhận `{ hour, minute, showMinuteTicks }` → vẽ mặt đồng hồ tròn rõ nét với kim giờ ngắn (màu đậm), kim phút dài (màu xanh/đỏ), vạch chia 12 số & 60 vạch phút.
12. **`polyline_measure`** *(Lớp 2)*: Nhận `{ points: ["A","B","C","D"], lengths: ["4 cm", "6 cm", "5 cm"] }` → vẽ đường gấp khúc rõ đỉnh, ghi số đo ngay giữa mỗi đoạn.
13. **`geometry_2d_labeled`** *(Lớp 3–5)*: Hỗ trợ `square`, `rectangle`, `triangle` (tự vẽ đường cao nét đứt `AH` + ký hiệu góc vuông), `trapezoid` (đáy lớn, đáy bé, chiều cao nét đứt), `parallelogram`, `rhombus`, `circle` (tâm `O`, bán kính `r` hoặc đường kính `d`), `composite_L` (hình ghép chữ L), và `shaded_region` (tô màu sọc nhẹ phần diện tích cần tính). Mọi nhãn đỉnh và số đo lấy trực tiếp từ dữ liệu bài toán → **khớp 100%**.
14. **`geometry_3d_labeled`** *(Lớp 5)*: Vẽ **Hình hộp chữ nhật** / **Hình lập phương** chuẩn hình học không gian (3 cạnh khuất vẽ nét đứt), ghi nhãn chiều dài `a`, chiều rộng `b`, chiều cao `h` trực tiếp cạnh hình.
15. **`tape_diagram`** *(Lớp 2–5)*: Vẽ sơ đồ đoạn thẳng tỷ lệ (dạng *nhiều hơn/ít hơn*, *Tổng–Hiệu*, *Tổng–Tỉ*, *Hiệu–Tỉ*) với móc ngoặc `{` ghi tổng/hiệu và chia phần đều nhau — cực kỳ trực quan cho cả Đề bài và Hướng dẫn chấm.
16. **`stat_chart`** *(Lớp 2–5)*:
    - `pictogram` (Lớp 2–3): Biểu đồ tranh dạng bảng kèm chú thích quy ước (VD: `1 biểu tượng = 2 quyển sách`).
    - `bar` (Lớp 4): Biểu đồ cột có trục tung chia vạch, cột màu hài hòa, ghi giá trị ngay đỉnh cột.
    - `pie` (Lớp 5): Biểu đồ hình quạt tròn chia góc chính xác từ mảng `%` (tổng = 100%), tự đặt nhãn `%` và hộp chú thích bên phải.
17. **`motion_diagram`** *(Lớp 5)*: Vẽ tuyến đường thẳng `A ────── B` ghi quãng đường $S$, hai mũi tên chuyển động cùng chiều / ngược chiều kèm vận tốc $v_1, v_2$ và thời điểm xuất phát.
18. **`ruled_writing_lines`** *(Lớp 2–5)*: Sinh khung dòng kẻ ngang chấm/mờ chuẩn giấy kiểm tra Tiểu học (`rows`, `showMarginLine`, `lineHeightMm: 8.5`) — cache sẵn buffer PNG theo số dòng chuẩn (`6, 8, 12, 18, 22` dòng) giúp xuất 10 đề cực nhanh.

### 4.3. Chiến lược Prompting Tự động & Tiết kiệm Token (`promptParser.js`)

#### A. Luồng Môn Toán (Lớp 1–5)
1. **Không nhập prompt tự do** (GV chỉ chọn Lớp, Kỳ thi, Số đề, Dạng bài trên UI) → **0 token**, gọi thẳng `mathGenerators.generateBatch(spec)`.
2. **Có nhập prompt tự nhiên** (VD: *"Tạo 3 đề Toán lớp 5 cuối HK1, nhấn mạnh chia số thập phân, bài toán tỉ số phần trăm về giảm giá siêu thị và 1 bài tính diện tích hình tam giác"*):
   - **Bước 1 — Intent Spec (~150 output tokens)**: Gọi `gemini-3.5-flash` (`thinkingLevel: 'LOW'`, `responseMimeType: 'application/json'`) trích xuất `MathExamSpec`:
     ```json
     {
       "grade": 5, "term": "ck1", "count": 3,
       "emphasisTopics": ["decimal_division", "percent_discount", "triangle_area"],
       "excludeTopics": [],
       "theme": "giảm giá siêu thị",
       "difficultyBias": "standard | challenge",
       "useStorySkinning": true
     }
     ```
   - **Bước 2 — Sinh bộ đề chuẩn toán học (0 token)**: `mathGenerators/grade5.js` chạy `3` seed độc lập để tạo toàn bộ câu hỏi, hình vẽ, biểu đồ và đáp án đúng 100%.
   - **Bước 3 — Micro-Skin