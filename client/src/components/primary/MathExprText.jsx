import React from 'react';

const TOKEN_RE = /(\[\[mixed:[^|\]]+\|[^/\]]+\/[^\]]+\]\]|\[\[frac:[^/\]]+\/[^\]]+\]\]|\b(?:km|hm|dam|dm|cm|mm|m)\^[23]\b)/g;

/**
 * Hiển thị chuỗi MathExpr chuẩn Toán Tiểu học (phân số xếp tầng, hỗn số, đơn vị m²/cm³)
 */
export default function MathExprText({ text, className = '' }) {
  const raw = String(text ?? '');
  if (!raw) return null;

  const parts = raw.split(TOKEN_RE);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;

        const mixed = part.match(/^\[\[mixed:([^|\]]+)\|([^/\]]+)\/([^\]]+)\]\]$/);
        if (mixed) {
          return (
            <span key={idx} className="inline-flex items-center gap-0.5 align-middle mx-0.5">
              <span className="font-semibold">{mixed[1]}</span>
              <span className="inline-flex flex-col items-center leading-none text-[0.82em] align-middle">
                <span className="px-0.5 border-b border-current">{mixed[2]}</span>
                <span className="px-0.5 pt-0.5">{mixed[3]}</span>
              </span>
            </span>
          );
        }

        const frac = part.match(/^\[\[frac:([^/\]]+)\/([^\]]+)\]\]$/);
        if (frac) {
          return (
            <span
              key={idx}
              className="inline-flex flex-col items-center leading-none text-[0.84em] align-middle mx-0.5"
            >
              <span className="px-0.5 border-b border-current">{frac[1]}</span>
              <span className="px-0.5 pt-0.5">{frac[2]}</span>
            </span>
          );
        }

        const unit = part.match(/^(km|hm|dam|dm|cm|mm|m)\^([23])$/);
        if (unit) {
          return (
            <span key={idx}>
              {unit[1]}
              <sup className="text-[0.72em]">{unit[2]}</sup>
            </span>
          );
        }

        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}
