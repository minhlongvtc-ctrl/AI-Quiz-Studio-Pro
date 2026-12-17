import React from 'react';
import AiStatusPill from '../AiStatusPill';

export default function LoadingState({
  label = 'Đang tải...',
  contextKey = 'default',
  size = 'sm',
  className = ''
}) {
  return (
    <div
      className={`flex items-center justify-center py-12 ${className}`}
      role="status"
      aria-live="polite"
    >
      <AiStatusPill contextKey={contextKey} text={label} size={size} />
    </div>
  );
}
