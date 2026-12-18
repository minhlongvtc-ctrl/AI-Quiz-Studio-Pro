import React, { useEffect, useState } from 'react';
import { FileCheck2, Lock, Scale, ShieldCheck, UploadCloud } from 'lucide-react';
import Modal from './ui/Modal';

/**
 * Cấu hình đơn vị vận hành & đầu mối tiếp nhận yêu cầu pháp lý (dễ thay khi lên domain thật)
 */
export const LEGAL_CONTACT = {
  brandName: 'AI Quiz Studio Pro',
  operatorNote: 'Vận hành & lưu trữ phục vụ người dùng tại Việt Nam',
  email: 'support@aiquizstudio.vn',
  effectiveDate: '01/01/2026'
};

const POLICY_TABS = [
  { id: 'privacy', label: 'Bảo vệ dữ liệu cá nhân', icon: ShieldCheck },
  { id: 'documents', label: 'Tài liệu tải lên & Bản quyền', icon: UploadCloud },
  { id: 'terms', label: 'Điều khoản & Thanh toán', icon: Scale },
  { id: 'security', label: 'An toàn & Chống gian lận', icon: Lock }
];

export default function LegalPolicyModal({ open, initialTab = 'privacy', onClose }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Chính sách Pháp lý & Bảo mật"
      description={`Áp dụng cho nền tảng ${LEGAL_CONTACT.brandName} · Hiệu lực từ ${LEGAL_CONTACT.effectiveDate}`}
    >
      <div className="space-y-5">
        {/* Tab switcher */}
        <div
          className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1"
          role="tablist"
          aria-label="Chọn văn bản chính sách"
        >
          {POLICY_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${
                  active
                    ? 'bg-[#0F2440] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="panel-spring-enter space-y-4 text-sm leading-relaxed text-slate-700" key={activeTab}>
          {activeTab === 'privacy' && (
            <>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-900">
                <strong>Căn cứ pháp lý:</strong> Tuân thủ <strong>Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15</strong>{' '}
                (hiệu lực từ 01/01/2026) và <strong>Nghị định số 13/2023/NĐ-CP</strong> của Chính phủ về bảo vệ dữ liệu cá nhân.
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">1. Phạm vi dữ liệu cá nhân thu thập</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li><strong>Tài khoản giáo viên / đơn vị tổ chức:</strong> Họ tên, địa chỉ email, mật khẩu (được băm một chiều an toàn, không lưu dạng văn bản thuần) và lịch sử giao dịch ví.</li>
                  <li><strong>Thí sinh tham gia phòng thi QR:</strong> Họ tên hiển thị và mã số học sinh/sinh viên do thí sinh tự nhập khi vào phòng; mã số được ẩn bớt trên bảng xếp hạng công khai để hạn chế lộ thông tin định danh.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">2. Mục đích xử lý &amp; Cam kết không chia sẻ</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Dữ liệu chỉ được dùng để xác thực tài khoản, lưu trữ bộ đề riêng của chủ tài khoản, chấm điểm phòng thi và đối soát giao dịch nạp ví.</li>
                  <li>Chúng tôi <strong>không mua bán, trao đổi hoặc tiết lộ dữ liệu cá nhân</strong> cho bên thứ ba vì mục đích quảng cáo hay thương mại ngoài phạm vi vận hành kỹ thuật bắt buộc.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">3. Quyền của chủ thể dữ liệu (theo Luật 91/2025/QH15)</h3>
                <p className="text-xs sm:text-sm">
                  Bạn có đầy đủ quyền: <strong>được biết, đồng ý hoặc rút lại sự đồng ý, truy cập, chỉnh sửa, yêu cầu cung cấp bản sao và yêu cầu xóa vĩnh viễn dữ liệu cá nhân</strong>. Yêu cầu gửi tới{' '}
                  <a href={`mailto:${LEGAL_CONTACT.email}`} className="font-bold text-[#008080] underline">
                    {LEGAL_CONTACT.email}
                  </a>{' '}
                  sẽ được tiếp nhận và xử lý trong vòng <strong>72 giờ làm việc</strong>.
                </p>
              </div>
            </>
          )}

          {activeTab === 'documents' && (
            <>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
                <strong>Căn cứ pháp lý:</strong> Tuân thủ <strong>Luật Sở hữu trí tuệ</strong> (sửa đổi, bổ sung năm 2022) và{' '}
                <strong>Luật An ninh mạng số 24/2018/QH14</strong>.
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">1. Quyền sở hữu &amp; Cô lập dữ liệu tài liệu</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Mọi tệp bài giảng (PPTX, PDF, DOCX, XLSX), ngân hàng câu hỏi và đề thi được tạo ra <strong>thuộc quyền sở hữu hoàn toàn của tài khoản đã tải lên</strong>.</li>
                  <li>Dữ liệu được cô lập nghiêm ngặt theo mã tài khoản (<code>user_id</code>); tài khoản khác không thể tìm kiếm, xem hay tải xuống tài liệu của bạn.</li>
                  <li>Tài liệu chỉ được trích xuất nội dung tạm thời để AI tạo bộ đề theo yêu cầu của chính bạn; chúng tôi <strong>không sử dụng tài liệu riêng của giáo viên để huấn luyện mô hình AI công cộng</strong>.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">2. Trách nhiệm bản quyền &amp; Nội dung bị nghiêm cấm</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Người tải lên cam kết có quyền sử dụng hợp pháp đối với tài liệu, giáo án, đề thi đưa lên hệ thống.</li>
                  <li>Nghiêm cấm tải lên: đề thi thuộc danh mục <strong>bí mật nhà nước</strong> (đề thi chính thức chưa công bố), tài liệu vi phạm pháp luật Việt Nam, mã độc, file giả mạo định dạng hoặc nội dung xâm phạm quyền tác giả.</li>
                  <li>Mọi yêu cầu gỡ bỏ nội dung vi phạm bản quyền gửi về{' '}
                    <a href={`mailto:${LEGAL_CONTACT.email}`} className="font-bold text-[#008080] underline">
                      {LEGAL_CONTACT.email}
                    </a>{' '}
                    sẽ được xác minh và xử lý kịp thời.
                  </li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
                <strong>Căn cứ pháp lý:</strong> Tuân thủ <strong>Luật Giao dịch điện tử số 20/2023/QH15</strong> và{' '}
                <strong>Nghị định 52/2013/NĐ-CP</strong> (sửa đổi bởi Nghị định 85/2021/NĐ-CP) về thương mại điện tử.
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">1. Minh bạch biểu phí &amp; Lượt dùng thử</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Mỗi tài khoản mới được tặng <strong>3 lượt tạo 1 đề miễn phí</strong> (áp dụng chung cho Tiểu học, THCS và THPT).</li>
                  <li>Từ lượt thứ 4 hoặc gói 2–10 đề: <strong>5.000đ/đề</strong> (tối đa 50.000đ/gói 10 đề). Phí đổi từng câu THCS &amp; THPT: <strong>1.000đ/câu</strong>; AI viết lại Tiếng Việt Tiểu học: <strong>2.500đ/phần</strong>; Toán Tiểu học miễn phí 3 lượt đầu/đề, từ lượt 4 thu <strong>500đ/lượt</strong>.</li>
                  <li>Mọi giao dịch trừ ví và hoàn tiền đều được ghi sổ minh bạch trong lịch sử ví của tài khoản.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">2. Chính sách Hoàn tiền tự động &amp; Đối soát VietQR</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Nếu hệ thống AI gặp sự cố kỹ thuật không trả được đề sau khi đã trừ phí, hệ thống <strong>tự động hoàn lại 100% số tiền</strong> (hoặc hoàn lại lượt dùng thử) vào ví ngay lập tức.</li>
                  <li>Trường hợp chuyển khoản nạp ví VietQR sai nội dung hoặc chậm cập nhật, vui lòng gửi mã giao dịch về{' '}
                    <a href={`mailto:${LEGAL_CONTACT.email}`} className="font-bold text-[#008080] underline">
                      {LEGAL_CONTACT.email}
                    </a>{' '}
                    để được đối soát và cộng bù vào ví.
                  </li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'security' && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800">
                <strong>Tiêu chuẩn kỹ thuật:</strong> Kiến trúc kiểm soát truy cập và bảo vệ phiên thi định hướng theo chuẩn{' '}
                <strong>OWASP ASVS</strong>.
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">1. Bảo vệ tài khoản &amp; Dữ liệu</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Phiên đăng nhập sử dụng cookie bảo mật (<code>HttpOnly</code>, chống CSRF double-submit) kết hợp giới hạn tốc độ truy cập (Rate Limit) chống tấn công dò mật khẩu và lạm dụng AI.</li>
                  <li>Công thức Toán/Lí/Hóa (KaTeX) và hình vẽ vector SVG được khóa cơ chế kiểm duyệt chặt để ngăn chặn mã độc XSS.</li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-heading font-semibold text-[#0F2440]">2. Tính toàn vẹn của Phòng thi trực tuyến QR</h3>
                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
                  <li>Thứ tự câu hỏi và đáp án được xáo trộn riêng cho từng thí sinh ngay trên máy chủ (<code>Seeded Fisher-Yates</code>) và gắn với mã phiên dự thi duy nhất.</li>
                  <li>Đáp án đúng bị loại bỏ hoàn toàn khỏi dữ liệu gửi xuống trình duyệt thí sinh để ngăn chặn việc xem trộm đáp án qua công cụ nhà phát triển (DevTools F12).</li>
                </ul>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5 text-[#138A52]" />
            Đầu mối tiếp nhận yêu cầu pháp lý: <strong>{LEGAL_CONTACT.email}</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-slate-900 px-4 py-1.5 font-bold text-white hover:bg-slate-800"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </Modal>
  );
}
