import React from 'react';

export default function EmptyState({ icon, title, description, action }) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      {icon && <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#008080]">{icon}</div>}
      <h2 className="text-lg font-black text-slate-900">{title}</h2>
      {description && <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
