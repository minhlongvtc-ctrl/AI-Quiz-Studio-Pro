const DEFAULT_TEMPLATE_QUIZ = {
  title: 'DAT Group Smart Factory Quiz (Bộ đề mẫu PTIT HCM)',
  description:
    'Bộ đề mẫu 10 câu về Tự động hóa công nghiệp, ISA-95, OT-IT & Nhà máy tự hành — sẵn sàng mở phòng thi thử ngay.',
  goalType: 'minigame',
  questions: [
    {
      section: 'Phần 01 • Về DAT Group',
      sourceRef: 'Slide 6',
      difficulty: 'easy',
      timeLimitSec: 15,
      revealDurationSec: 5,
      question: 'Tầm nhìn đến năm 2035 của Tập đoàn DAT Group là gì?',
      options: [
        'Trở thành thương hiệu số 1 Đông Nam Á về hệ sinh thái giải pháp toàn diện trong tự động hóa công nghiệp và năng lượng xanh.',
        'Tập trung sản xuất độc quyền phần mềm kế toán ERP cho doanh nghiệp vừa và nhỏ tại Việt Nam.',
        'Chuyển đổi hoàn toàn sang lĩnh vực thương mại điện tử và dịch vụ giao nhận bán lẻ.',
        'Cung cấp duy nhất thiết bị thang máy dân dụng tại thị trường TP.HCM và Hà Nội.'
      ],
      correctIndex: 0,
      explanation:
        'Slide 6 (Tầm nhìn 2035): DAT Group đặt mục tiêu trở thành thương hiệu số 1 Đông Nam Á về hệ sinh thái giải pháp toàn diện trong tự động hóa công nghiệp và năng lượng xanh.'
    },
    {
      section: 'Phần 01 • Về DAT Group',
      sourceRef: 'Slide 7',
      difficulty: 'easy',
      timeLimitSec: 15,
      revealDurationSec: 5,
      question:
        'Theo số liệu năng lực giai đoạn 2006–2026, DAT Group đã cung cấp ra thị trường bao nhiêu sản phẩm biến tần, tự động hóa, thang máy và năng lượng?',
      options: [
        'Hơn 200.000 sản phẩm',
        'Hơn 2.000.000 sản phẩm',
        'Hơn 20.000.000 sản phẩm',
        'Hơn 50.000.000 sản phẩm'
      ],
      correctIndex: 2,
      explanation:
        'Slide 7: DAT Group đã bán ra hơn 20.000.000+ sản phẩm, đồng hành cùng 18.000+ khách hàng doanh nghiệp và 3.000+ đối tác trên toàn quốc.'
    },
    {
      section: 'Phần 02 • Hiện trạng sản xuất VN',
      sourceRef: 'Slide 9',
      difficulty: 'medium',
      timeLimitSec: 20,
      revealDurationSec: 5,
      question:
        'Theo số liệu thị trường Việt Nam giai đoạn 2025–2031, tốc độ tăng trưởng kép (CAGR) và số lượng Robot công nghiệp lắp đặt mới mỗi năm là bao nhiêu?',
      options: [
        'CAGR 8,5%/năm và khoảng 1.200 Robot/năm',
        'CAGR 12,88%/năm và hơn 3.200 Robot/năm',
        'CAGR 20,5%/năm và hơn 10.000 Robot/năm',
        'CAGR 5,2%/năm và khoảng 500 Robot/năm'
      ],
      correctIndex: 1,
      explanation:
        'Slide 9: Thị trường Robot công nghiệp Việt Nam tăng trưởng CAGR +12,88%/năm với hơn 3.200+ Robot lắp đặt mới hàng năm.'
    },
    {
      section: 'Phần 02 • Hiện trạng sản xuất VN',
      sourceRef: 'Slide 10',
      difficulty: 'medium',
      timeLimitSec: 20,
      revealDurationSec: 5,
      question:
        'Nghịch lý "Ốc đảo tự động hóa" (Automation Islands) tại đa số nhà máy SME Việt Nam hiện nay được hiểu là gì?',
      options: [
        'Nhà máy chưa đầu tư bất kỳ thiết bị điện công nghiệp hay cảm biến nào.',
        'Nhà máy đã có PLC, biến tần, Robot hiện đại nhưng hoạt động cô lập, không kết nối mạng chung và báo cáo Excel trễ 12–24 giờ.',
        'Nhà máy đặt tại khu vực hải đảo xa đất liền nên khó tiếp cận nguồn điện lưới.',
        'Nhà máy chỉ sử dụng công nhân thủ công và không có kế hoạch mở rộng sản xuất.'
      ],
      correctIndex: 1,
      explanation:
        'Slide 10: Điểm nghẽn lớn nhất của nhà máy SME (Level 1.5–2.0) là thiết bị hoạt động cô lập, không kết nối mạng chung và báo cáo Excel trễ 12–24 giờ.'
    },
    {
      section: 'Phần 03 • Xu hướng & Nhà máy tự hành',
      sourceRef: 'Slide 12',
      difficulty: 'medium',
      timeLimitSec: 20,
      revealDurationSec: 5,
      question:
        'Trong lộ trình 3 cấp độ tiến tới Nhà máy tự hành (2026–2031), thứ tự phát triển đúng từ thấp đến cao là gì?',
      options: [
        'Smart Factory → Automated → Autonomous',
        'Autonomous → Smart Factory → Automated',
        'Automated (Tự động hóa cục bộ) → Smart Factory (Kết nối OT–IT) → Autonomous (Nhà máy Tự hành AI)',
        'Manual → ERP → Edge AI'
      ],
      correctIndex: 2,
      explanation:
        'Slide 12: Lộ trình 3 cấp độ gồm Automated (Cấp 1) → Smart Factory (Cấp 2) → Autonomous (Cấp 3).'
    },
    {
      section: 'Phần 03 • Công nghệ trụ cột',
      sourceRef: 'Slide 13',
      difficulty: 'medium',
      timeLimitSec: 20,
      revealDurationSec: 5,
      question:
        'Đặc điểm nổi bật nào của Robot cộng tác (Cobots) giúp tối ưu cho bài toán đổi mã hàng liên tục (High-Mix Low-Volume)?',
      options: [
        'Làm việc chung không gian an toàn với công nhân và hỗ trợ dạy việc nhanh (Lead-through) trong vài phút.',
        'Yêu cầu xây dựng hàng rào bảo vệ cố định và lập trình lại bằng mã máy mất nhiều tuần.',
        'Chỉ hoạt động ở tốc độ cực cao trong môi trường cách ly hoàn toàn con người.',
        'Tự động kết nối thẳng với phần mềm kế toán mà không cần bộ điều khiển.'
      ],
      correctIndex: 0,
      explanation:
        'Slide 13: Cobots làm việc chung không gian an toàn với công nhân và hỗ trợ dạy việc nhanh (Lead-through) trong vài phút.'
    },
    {
      section: 'Phần 04 • Kiến trúc chuẩn ISA-95',
      sourceRef: 'Slide 16',
      difficulty: 'hard',
      timeLimitSec: 25,
      revealDurationSec: 5,
      question:
        'Trong kiến trúc chuẩn quốc tế ISA-95 (IEC/ISO 62264), tầng nào đảm nhiệm Điều hành sản xuất (MES/MOM) gồm quản lý lệnh sản xuất, tính toán OEE, QMS và bảo trì CMMS?',
      options: [
        'Level 0 – Physical Process',
        'Level 1 – Sensing & Manipulation',
        'Level 2 – Supervisory & Control',
        'Level 3 – MES / MOM'
      ],
      correctIndex: 3,
      explanation:
        'Slide 16: Level 3 (MES / MOM) phụ trách quản lý lệnh sản xuất tại xưởng, tính toán OEE, chất lượng QMS và bảo trì CMMS.'
    },
    {
      section: 'Phần 04 • Hội tụ OT–IT & UNS',
      sourceRef: 'Slide 17',
      difficulty: 'hard',
      timeLimitSec: 25,
      revealDurationSec: 5,
      question:
        'Trong kiến trúc hiện đại hóa ISA-95 với IIoT, Unified Namespace (UNS) kết hợp giao thức mở OPC UA & MQTT đóng vai trò gì?',
      options: [
        'Thay thế hoàn toàn phần cứng PLC, biến tần và cảm biến dưới hiện trường.',
        'Đóng vai trò "Nguồn sự thật duy nhất" cập nhật tức thì mọi trạng thái máy, sản lượng, mã lỗi và điện năng cho Historian & AI.',
        'Chỉ dùng để lưu trữ hóa đơn tài chính và quản lý chấm công nhân sự văn phòng.',
        'Tăng chu kỳ quét của PLC lên gấp 10 lần để tiết kiệm băng thông mạng.'
      ],
      correctIndex: 1,
      explanation:
        'Slide 17: UNS chuẩn hóa dữ liệu qua OPC UA & MQTT, đóng vai trò "Nguồn sự thật duy nhất" cho Historian và AI Copilot.'
    },
    {
      section: 'Phần 05 • Giải pháp thực chiến tại xưởng',
      sourceRef: 'Slide 19',
      difficulty: 'medium',
      timeLimitSec: 20,
      revealDurationSec: 5,
      question:
        'Khi kết hợp đội xe tự hành AGV/AMR với hệ thống MES/WMS để tự động cấp phôi lên chuyền, doanh nghiệp có thể giảm bao nhiêu phần trăm nhân sự kéo hàng?',
      options: [
        'Giảm 10–15% nhân sự kéo hàng',
        'Giảm 20–30% nhân sự kéo hàng',
        'Giảm 40–60% nhân sự kéo hàng',
        'Giảm 90–100% toàn bộ nhân sự nhà máy'
      ],
      correctIndex: 2,
      explanation:
        'Slide 19: Đội xe AGV/AMR kết nối MES/WMS tự động cấp phôi lên chuyền giúp giảm 40–60% nhân sự kéo hàng.'
    },
    {
      section: 'Phần 06 • Trợ lý AI & Định hướng nghề nghiệp',
      sourceRef: 'Slide 23 & 25',
      difficulty: 'easy',
      timeLimitSec: 15,
      revealDurationSec: 5,
      question:
        'Theo thông điệp dành cho sinh viên Tự động hóa, yếu tố nào tạo nên "vị thế dẫn đầu khi ra trường" trong kỷ nguyên AI?',
      options: [
        'Chỉ cần học viết câu lệnh AI, không cần hiểu phần cứng điện công nghiệp.',
        'Nắm chắc nền tảng phần cứng (Biến tần, PLC, Servo) kết hợp hiểu dữ liệu OT–IT (Modbus, OPC UA, SCADA) và AI.',
        'Chỉ tập trung vào công việc đấu tủ điện đơn lẻ mà không cần kết nối mạng công nghiệp.',
        'Chờ đến khi tốt nghiệp mới bắt đầu tìm hiểu về thiết bị thực tế tại xưởng.'
      ],
      correctIndex: 1,
      explanation:
        'Slide 23 & 25: Nắm chắc phần cứng (Biến tần, PLC, Servo) kết hợp hiểu dữ liệu OT–IT & AI sẽ tạo vị thế dẫn đầu khi ra trường.'
    }
  ]
};

module.exports = { DEFAULT_TEMPLATE_QUIZ };
