import React from 'react';

const BADGE_TINTS = {
  '01': '#FEF3C7', // Vàng kem ấm
  '02': '#DCFCE7', // Xanh bạc hà nhạt
  '03': '#E0F2FE', // Xanh da trời pastel
  '04': '#FFE4E6'  // Hồng đào nhạt
};

/**
 * Huy hiệu số bước 01..04 với viền cung trăng (crescent arc) màu xanh đen #0F2440
 * và chữ số tabular-nums theo chuẩn Typography tự host.
 */
export default function StepNumberBadge({
  number = '01',
  visible = true,
  size = 'md',
  className = '',
  badgeRef = null
}) {
  const tint = BADGE_TINTS[number] || '#FEF3C7';
  const dimClass = size === 'sm' ? 'h-11 w-11 text-[15px]' : 'h-13 w-13 text-[17px]';

  return (
    <div
      ref={badgeRef}
      className={`story-badge-reveal relative inline-flex shrink-0 select-none items-center justify-center ${dimClass} ${
        visible ? 'is-visible' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 56 56"
        className="absolute inset-0 h-full w-full overflow-visible"
        fill="none"
      >
        {/* Vệt nền pastel lệch nhẹ tạo chiều sâu vẽ tay hiện đại */}
        <circle cx="30" cy="29.5" r="21.5" fill={tint} opacity="0.88" />
        {/* Đĩa nền kem sáng bên trong */}
        <circle cx="27.5" cy="27.5" r="21.5" fill="#FFFDF9" />
        {/* Viền mảnh hoàn chỉnh tạo khung tròn thanh thoát */}
        <circle
          cx="28"
          cy="28"
          r="23"
          stroke="#1E3A5F"
          strokeWidth="1.1"
          strokeOpacity="0.32"
        />
        {/* Vòng cung trăng / huyết nguyệt (crescent arc) dày bên trái - vuốt mảnh sang phải */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          fill="#0F2440"
          d="M28 3.5C14.469 3.5 3.5 14.469 3.5 28C3.5 41.531 14.469 52.5 28 52.5C41.531 52.5 52.5 41.531 52.5 28C52.5 14.469 41.531 3.5 28 3.5ZM29.85 6.15C17.286 6.15 7.1 16.02 7.1 28.2C7.1 40.38 17.286 50.25 29.85 50.25C41.52 50.25 51.14 41.48 52.12 30.15C52.27 28.45 52.27 27.1 52.05 25.4C50.74 14.54 41.31 6.15 29.85 6.15Z"
        />
      </svg>

      <span className="tabular-num relative z-10 font-heading font-semibold tracking-tight text-[#0F2440]">
        {number}
      </span>
    </div>
  );
}
