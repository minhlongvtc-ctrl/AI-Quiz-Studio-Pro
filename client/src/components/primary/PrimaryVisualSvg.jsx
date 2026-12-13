import React, { useMemo } from 'react';
import { renderVisualSvg } from '../../lib/primaryVectorRenderer';

export default function PrimaryVisualSvg({ visual, className = '', maxWidth = 520 }) {
  const svgHtml = useMemo(() => {
    if (!visual || !visual.type) return '';
    try {
      return renderVisualSvg(visual) || '';
    } catch {
      return '';
    }
  }, [visual]);

  if (!svgHtml) return null;

  return (
    <div
      className={`primary-svg-wrap flex justify-center items-center overflow-x-auto ${className}`}
      style={{ maxWidth: '100%' }}
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
}
