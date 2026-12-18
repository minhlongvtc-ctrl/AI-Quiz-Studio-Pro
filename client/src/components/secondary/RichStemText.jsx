import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';

/**
 * Render văn bản trộn công thức LaTeX ($...$, $$...$$) và Hóa học (\ce{...}) bằng KaTeX.
 * Bảo mật:
 * - Văn bản thường render bằng React text node (không qua HTML).
 * - KaTeX khóa cứng trust: false, maxExpand: 100, maxSize: 20 (chặn XSS & macro bomb).
 */

const MATH_TOKEN_REGEX = /(\$\$[\s\S]+?\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;

export default function RichStemText({ text, className = '' }) {
  const parts = useMemo(() => {
    const src = String(text ?? '')
      .replace(/\[\[mixed:([^|\]]+)\|([^/\]]+)\/([^\]]+)\]\]/g, (_, w, n, d) => `$${w}\\dfrac{${n}}{${d}}$`)
      .replace(/\[\[frac:([^/\]]+)\/([^\]]+)\]\]/g, (_, n, d) => `$\\dfrac{${n}}{${d}}$`);
    if (!src) return [];

    const result = [];
    let lastIndex = 0;
    let match;
    MATH_TOKEN_REGEX.lastIndex = 0;

    while ((match = MATH_TOKEN_REGEX.exec(src)) !== null) {
      if (match.index > lastIndex) {
        result.push({ type: 'text', value: src.slice(lastIndex, match.index) });
      }
      const token = match[0];
      const displayMode = token.startsWith('$$');
      const rawExpr = displayMode ? token.slice(2, -2).trim() : token.slice(1, -1).trim();
      // Mục 5.1 & 5.2 TieuChuanDeThiTHPT.md: mũi tên vectơ trên đầu + phân số \dfrac + \displaystyle đầy đủ kích thước
      let expr = rawExpr
        .replace(/\\underrightarrow\{([^{}]+)\}/g, '\\overrightarrow{$1}')
        .replace(/\\vec\{([A-Za-z0-9']{2,})\}/g, '\\overrightarrow{$1}')
        .replace(/\\frac(?=\{)/g, '\\dfrac');
      if (!displayMode && !/\\(?:display|text|script)style\b/.test(expr)) {
        expr = `\\displaystyle ${expr}`;
      }
      let html = '';
      try {
        html = katex.renderToString(expr, {
          displayMode,
          throwOnError: false,
          trust: false,
          maxExpand: 100,
          maxSize: 20,
          strict: 'ignore'
        });
      } catch {
        html = '';
      }
      result.push({ type: 'math', displayMode, expr, html });
      lastIndex = match.index + token.length;
    }

    if (lastIndex < src.length) {
      result.push({ type: 'text', value: src.slice(lastIndex) });
    }
    return result;
  }, [text]);

  if (parts.length === 0) return null;

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.type === 'text') {
          const clean = String(part.value || '').replace(
            /\\n(?!(?:eq|u\b|abla|ot|eg|atural|ewline|less|gtr|i\b|mid|parallel|sim|subset|supset|vdash|warrow))/g,
            '\n'
          );
          if (!clean.includes('\n')) {
            return <React.Fragment key={idx}>{clean}</React.Fragment>;
          }
          const lines = clean.split('\n');
          return (
            <React.Fragment key={idx}>
              {lines.map((ln, li) => (
                <React.Fragment key={li}>
                  {li > 0 && <br />}
                  {ln}
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        }
        if (!part.html) {
          return (
            <code key={idx} className="rounded bg-slate-100 px-1 text-xs text-slate-800">
              {part.expr}
            </code>
          );
        }
        return part.displayMode ? (
          <span
            key={idx}
            className="my-2 block overflow-x-auto text-center"
            dangerouslySetInnerHTML={{ __html: part.html }}
          />
        ) : (
          <span
            key={idx}
            className="inline-block align-middle"
            dangerouslySetInnerHTML={{ __html: part.html }}
          />
        );
      })}
    </span>
  );
}
