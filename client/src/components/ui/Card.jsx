import React from 'react';

function cx(...values) {
  return values.filter(Boolean).join(' ');
}

export default function Card({ as: Element = 'section', className, interactive = false, children, ...props }) {
  return (
    <Element
      className={cx(
        'rounded-[var(--radius-card)] border border-slate-200 bg-white shadow-[var(--shadow-card)]',
        interactive && 'ui-motion hover:-translate-y-0.5 hover:shadow-[var(--shadow-panel)]',
        className
      )}
      {...props}
    >
      {children}
    </Element>
  );
}
