# Tài liệu Kỹ thuật: Cơ chế Đảo Câu hỏi & Đáp án Chống Gian lận (Anti-Cheat Quiz Shuffle)

## 1. Mục tiêu
Ngăn chặn tình trạng thí sinh đọc mã đáp án cho nhau (ví dụ: *"Câu 1 chọn A"*) khi tham gia cùng một phòng thi qua mã QR, đồng thời ngăn chặn việc xem trộm đáp án qua trình duyệt (DevTools / Network tab) và đảm bảo tính nhất quán dữ liệu khi thí sinh tải lại trang (`F5`).

---

## 2. Yêu cầu Kiến trúc & Bảo mật Cốt lõi

1. **Định danh cố định (`ID-based`):** Tuyệt đối không lưu hay chấm điểm dựa trên ký tự hiển thị (`A, B, C, D`) hoặc chỉ số mảng (`0, 1, 2, 3`). Mọi câu hỏi và lựa chọn phải có `id` duy nhất.
2. **Xử lý hoàn toàn tại Backend (Server-side):** Việc xáo trộn thứ tự câu hỏi và đáp án phải được thực hiện trên server trước khi trả dữ liệu về client.
3. **Loại bỏ dữ liệu nhạy cảm:** Payload API trả về cho thí sinh làm bài **bắt buộc phải loại bỏ** trường `isCorrect` (hoặc `correctOptionId`) để chống soi qua DevTools (F12).
4. **Tính nhất quán theo phiên (`Deterministic Seed`):** Sử dụng thuật toán xáo trộn có hạt giống (`Seeded Fisher-Yates`) dựa trên `roomId` và `studentId` (hoặc lưu snapshot thứ tự vào database) để thí sinh không bị đổi vị trí câu hỏi/đáp án nếu vô tình `F5` hoặc rớt mạng kết nối lại.
5. **Hỗ trợ ghim đáp án đặc biệt:** Các lựa chọn mang tính tổng hợp (như *"Cả A và B đều đúng"*, *"Tất cả các phương án trên"*) cần có cờ `pinToBottom: true` để không bị đảo lên trên làm sai ngữ nghĩa câu hỏi.

---

## 3. Thiết kế Cấu trúc Dữ liệu (Data Schema)

### 3.1. Dữ liệu Câu hỏi gốc trong Database (`Question`)
```json
{
  "questionId": "q_101",
  "content": "Giao thức nào hoạt động ở tầng Transport của mô hình OSI?",
  "options": [
    { "id": "opt_a1", "text": "TCP", "isCorrect": true, "pinToBottom": false },
    { "id": "opt_b2", "text": "HTTP", "isCorrect": false, "pinToBottom": false },
    { "id": "opt_c3", "text": "IP", "isCorrect": false, "pinToBottom": false },
    { "id": "opt_d4", "text": "Tất cả đều sai", "isCorrect": false, "pinToBottom": true }
  ]
}
```

### 3.2. Dữ liệu trả về cho Client khi vào phòng thi (`StudentExamPayload`)
*Lưu ý: Đã xáo trộn thứ tự `questions`, xáo trộn thứ tự `options` và cắt bỏ trường `isCorrect`, `pinToBottom`.*
```json
{
  "attemptId": "att_999",
  "roomId": "room_555",
  "studentId": "stu_001",
  "questions": [
    {
      "questionId": "q_101",
      "content": "Giao thức nào hoạt động ở tầng Transport của mô hình OSI?",
      "options": [
        { "id": "opt_c3", "text": "IP" },
        { "id": "opt_a1", "text": "TCP" },
        { "id": "opt_b2", "text": "HTTP" },
        { "id": "opt_d4", "text": "Tất cả đều sai" }
      ]
    }
  ]
}
```

### 3.3. Dữ liệu nộp bài từ Client (`SubmissionPayload`)
```json
{
  "attemptId": "att_999",
  "answers": {
    "q_101": "opt_a1",
    "q_102": "opt_x9"
  }
}
```

---

## 4. Thuật toán Triển khai Chuẩn (TypeScript / JavaScript)

### 4.1. Bộ sinh số ngẫu nhiên theo Seed (Mulberry32) & Fisher-Yates Shuffle
```typescript
export interface QuizOption {
  id: string;
  text: string;
  isCorrect: boolean;
  pinToBottom?: boolean;
}

export interface QuizQuestion {
  questionId: string;
  content: string;
  options: QuizOption[];
}

// Tạo hàm random cố định dựa trên chuỗi seed
function createSeededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function () {
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return (h >>> 0) / 4294967296;
  };
}

// Thuật toán Fisher-Yates Shuffle theo seed
export function shuffleWithSeed<T>(array: T[], seedStr: string): T[] {
  const result = [...array];
  const random = createSeededRandom(seedStr);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Xáo trộn đáp án nhưng giữ nguyên các đáp án ghim cuối (pinToBottom)
export function shuffleOptions(options: QuizOption[], seedStr: string): QuizOption[] {
  const normalOptions = options.filter((opt) => !opt.pinToBottom);
  const pinnedOptions = options.filter((opt) => opt.pinToBottom);

  const shuffledNormal = shuffleWithSeed(normalOptions, seedStr);
  return [...shuffledNormal, ...pinnedOptions];
}
```

### 4.2. Tạo đề thi cá nhân hóa & Loại bỏ `isCorrect`
```typescript
export function generateStudentExam(
  rawQuestions: QuizQuestion[],
  roomId: string,
  studentId: string
) {
  // 1. Đảo thứ tự câu hỏi riêng cho thí sinh này
  const shuffledQuestions = shuffleWithSeed(rawQuestions, `${roomId}_${studentId}_questions`);

  // 2. Đảo thứ tự đáp án từng câu & sanitize dữ liệu
  return shuffledQuestions.map((q) => {
    const shuffledOpts = shuffleOptions(q.options, `${roomId}_${studentId}_${q.questionId}`);
    return {
      questionId: q.questionId,
      content: q.content,
      options: shuffledOpts.map(({ id, text }) => ({ id, text })), // Tuyệt đối không trả isCorrect
    };
  });
}
```

### 4.3. Chấm điểm tự động theo `optionId`
```typescript
export function gradeExamSubmission(
  rawQuestions: QuizQuestion[],
  studentAnswers: Record<string, string> // Map<questionId, selectedOptionId>
) {
  let correctCount = 0;
  const totalQuestions = rawQuestions.length;

  for (const question of rawQuestions) {
    const correctOption = question.options.find((opt) => opt.isCorrect);
    const selectedOptionId = studentAnswers[question.questionId];

    if (correctOption && selectedOptionId === correctOption.id) {
      correctCount++;
    }
  }

  return {
    correctCount,
    totalQuestions,
    score: totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 10).toFixed(2)) : 0,
  };
}
```

---

## 5. Checklist Tích hợp vào Dự án (Dành cho AI Agent)

Khi thực hiện refactor codebase hiện tại, hãy kiểm tra và cập nhật lần lượt các phần sau:

- [ ] **Database / Model:** Kiểm tra schema lưu trữ câu hỏi và lựa chọn. Đảm bảo mỗi `option` đều có trường `id` duy nhất (UUID hoặc nanoid) và cờ `isCorrect` (boolean). Nếu hệ thống cũ đang lưu đáp án đúng dạng chữ cái `"A" | "B" | "C" | "D"`, viết script/hàm migration chuyển đổi sang cấu trúc mảng `options` có `id`.
- [ ] **API Tạo đề / Sửa đề:** Tự động sinh `id` cho từng lựa chọn khi người dùng tạo hoặc cập nhật câu hỏi. Hỗ trợ tùy chọn `pinToBottom` cho các đáp án đặc biệt.
- [ ] **API Vào phòng thi (Join Room / Start Attempt):**
  - Đảm bảo mỗi `studentId` trong một `roomId` chỉ có một phiên làm bài (`attempt`) hợp lệ.
  - Gọi hàm `generateStudentExam(rawQuestions, roomId, studentId)` tại Backend trước khi trả response về Frontend.
  - Xác nhận response JSON gửi xuống client **không chứa** thông tin đáp án đúng.
- [ ] **Frontend Giao diện làm bài:**
  - Render danh sách câu hỏi và danh sách `options` đúng theo thứ tự mảng server trả về.
  - Tự động sinh nhãn hiển thị `A, B, C, D...` dựa trên chỉ số index hiện tại (`String.fromCharCode(65 + optionIndex)`).
  - Lưu trạng thái lựa chọn của thí sinh theo cặp `{ [questionId]: option.id }` thay vì lưu index hay ký tự `A, B, C, D`.
- [ ] **API Nộp bài & Chấm điểm (Submit Exam):**
  - Nhận payload dạng `{ [questionId]: selectedOptionId }`.
  - Đối chiếu `selectedOptionId` với dữ liệu gốc trong Database thông qua hàm `gradeExamSubmission`.