import React from 'react';

const tones = {
  neutral: 'bg-slate-100 text-slate-700',
  brand: 'bg-blue-50 text-[#006666]',
  accent: 'bg-orange-50 text-orange-800',
  success: 'bg-emerald-50 text-emerald-800',
  warning: 'bg-amber-50 text-amber-900',
  danger: 'bg-rose-50 text-rose-800'
};

export default function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${tones[tone] || tones.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
