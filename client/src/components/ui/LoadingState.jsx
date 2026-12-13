import React from 'react';

export default function LoadingState({ label = 'Đang tải...', className = '' }) {
  return (
    <div className={`flex items-center justify-center gap-3 py-12 text-sm font-semibold text-slate-500 ${className}`} role="status" aria-live="polite">
      <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-[#1C79C0]/25 border-t-[#1C79C0]" />
      {label}
    </div>
  );
}
