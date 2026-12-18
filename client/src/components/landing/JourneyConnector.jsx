import React, { useEffect, useId, useState } from 'react';

/**
 * Tính đường dẫn SVG nét đứt và danh sách nút tròn chuyển góc 90 độ.
 * Trả về { pathD, nodes: [{ id, x, y, triggerAt }] } với triggerAt tính chính xác
 * theo tỷ lệ chiều dài cộng dồn trên toàn bộ đường vẽ.
 */
function buildGeometryFromPoints(polylines) {
  const segments = [];
  let totalLength = 0;

  for (let sIdx = 0; sIdx < polylines.length; sIdx += 1) {
    const pts = polylines[sIdx];
    if (!pts || pts.length < 2) continue;

    let polyLen = 0;
    const cumulativeAtVertex = [0];
    for (let i = 1; i < pts.length; i += 1) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      polyLen += Math.hypot(dx, dy);
      cumulativeAtVertex.push(polyLen);
    }

    segments.push({
      pts,
      startOffset: totalLength,
      polyLen,
      cumulativeAtVertex
    });
    totalLength += polyLen;
  }

  if (totalLength <= 1) {
    return { pathD: '', nodes: [] };
  }

  const dParts = [];
  const nodes = [];

  segments.forEach((seg, sIdx) => {
    const { pts, startOffset, cumulativeAtVertex } = seg;
    const cmds = pts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
    dParts.push(cmds.join(' '));

    pts.forEach((pt, idx) => {
      if (pt.isCorner) {
        const dist = startOffset + cumulativeAtVertex[idx];
        nodes.push({
          id: `node-${sIdx}-${idx}`,
          x: pt.x,
          y: pt.y,
          triggerAt: Math.min(0.99, Math.max(0.01, dist / totalLength))
        });
      }
    });
  });

  return {
    pathD: dParts.join(' '),
    nodes
  };
}

/**
 * Component vẽ đường dẫn nét đứt (• • •) + các nút tròn góc vuông 90° (o)
 * bằng kỹ thuật SVG <mask> để giữ khoảng cách nét đứt (6 6) đều tuyệt đối khi cuộn.
 * - Desktop (>= 768px): Đường Zig-Zag bẻ góc vuông 90° giữa 01 -> 02 -> 03 -> 04 -> Pull-Quote.
 * - Mobile (< 768px): Trục thẳng đứng gọn bên trái nối xuyên tâm các huy hiệu 01 -> 04.
 */
export default function JourneyConnector({
  containerRef,
  stepAnchors = [],
  progress = 0
}) {
  const maskId = useId().replace(/:/g, '');
  const [geometry, setGeometry] = useState({
    width: 0,
    height: 0,
    pathD: '',
    nodes: []
  });

  useEffect(() => {
    const containerEl = containerRef?.current;
    if (!containerEl) return undefined;

    let rafId = null;

    const measure = () => {
      const container = containerRef?.current;
      if (!container) return;

      const cRect = container.getBoundingClientRect();
      const width = Math.round(cRect.width);
      const height = Math.round(cRect.height);
      if (width <= 0 || height <= 0) return;

      const isMobile = window.innerWidth < 768;

      const anchorBoxes = stepAnchors
        .map((anchor) => {
          const badgeEl = anchor?.badgeRef?.current;
          const blockEl = anchor?.contentRef?.current;
          if (!badgeEl || !blockEl) return null;
          const bRect = badgeEl.getBoundingClientRect();
          const kRect = blockEl.getBoundingClientRect();
          return {
            badgeCenterX: bRect.left - cRect.left + bRect.width / 2,
            badgeTop: bRect.top - cRect.top,
            badgeBottom: bRect.bottom - cRect.top,
            blockBottom: kRect.bottom - cRect.top
          };
        })
        .filter(Boolean);

      if (anchorBoxes.length < 2) return;

      const polylines = [];

      if (isMobile) {
        // Trục dọc cố định qua tâm các huy hiệu 01..04 bên lề trái
        const railX = anchorBoxes[0].badgeCenterX;
        for (let i = 0; i < anchorBoxes.length - 1; i += 1) {
          const curr = anchorBoxes[i];
          const next = anchorBoxes[i + 1];
          const startY = curr.badgeBottom + 10;
          const endY = next.badgeTop - 10;
          if (endY > startY + 16) {
            const midY = startY + (endY - startY) * 0.52;
            polylines.push([
              { x: railX, y: startY },
              { x: railX, y: midY, isCorner: true },
              { x: railX, y: endY }
            ]);
          }
        }

        const last = anchorBoxes[anchorBoxes.length - 1];
        const tailStartY = last.badgeBottom + 10;
        const tailEndY = Math.max(tailStartY + 32, height - 10);
        if (tailEndY > tailStartY + 12) {
          polylines.push([
            { x: railX, y: tailStartY },
            { x: railX, y: (tailStartY + tailEndY) / 2, isCorner: true },
            { x: railX, y: tailEndY }
          ]);
        }
      } else {
        // Desktop Zig-Zag: Đi dọc từ dưới khối chữ bước i -> cua 90° ngang -> cua 90° dọc xuống đầu huy hiệu bước i+1
        for (let i = 0; i < anchorBoxes.length - 1; i += 1) {
          const curr = anchorBoxes[i];
          const next = anchorBoxes[i + 1];

          const startX = curr.badgeCenterX;
          const endX = next.badgeCenterX;
          const startY = curr.blockBottom + 18;
          const endY = next.badgeTop - 18;

          if (endY > startY + 24) {
            const turnY = startY + (endY - startY) * 0.5;
            polylines.push([
              { x: startX, y: startY },
              { x: startX, y: turnY, isCorner: true },
              { x: endX, y: turnY, isCorner: true },
              { x: endX, y: endY }
            ]);
          }
        }

        // Đoạn kết nối từ dưới Bước 04 rẽ về chính giữa dẫn xuống Pull-Quote & Thẻ CTA cuối
        const last = anchorBoxes[anchorBoxes.length - 1];
        const startX = last.badgeCenterX;
        const centerX = width / 2;
        const startY = last.blockBottom + 18;
        const endY = height - 6;

        if (endY > startY + 28) {
          const turnY = startY + (endY - startY) * 0.48;
          polylines.push([
            { x: startX, y: startY },
            { x: startX, y: turnY, isCorner: true },
            { x: centerX, y: turnY, isCorner: true },
            { x: centerX, y: endY }
          ]);
        }
      }

      const { pathD, nodes } = buildGeometryFromPoints(polylines);
      setGeometry({ width, height, pathD, nodes });
    };

    const scheduleMeasure = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    scheduleMeasure();

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleMeasure);
      ro.observe(containerEl);
      stepAnchors.forEach((a) => {
        if (a?.contentRef?.current) ro.observe(a.contentRef.current);
      });
    }

    window.addEventListener('resize', scheduleMeasure, { passive: true });

    // Đo lại sau khi font tự host ổn định kích thước dòng
    const fontReadyTimer = setTimeout(scheduleMeasure, 180);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(fontReadyTimer);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [containerRef, stepAnchors]);

  if (!geometry.pathD || geometry.width <= 0 || geometry.height <= 0) {
    return null;
  }

  const clampedProgress = Math.min(1, Math.max(0, progress));
  const dashOffset = Math.max(0, 1 - clampedProgress);

  return (
    <svg
      aria-hidden="true"
      width={geometry.width}
      height={geometry.height}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
      fill="none"
    >
      <defs>
        <mask
          id={`journey-mask-${maskId}`}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={geometry.width}
          height={geometry.height}
        >
          <path
            d={geometry.pathD}
            stroke="#FFFFFF"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            pathLength="1"
            strokeDasharray="1"
            strokeDashoffset={dashOffset}
          />
        </mask>
      </defs>

      {/* 1. Lớp đường nền mờ (guide layer) giữ nhịp chấm đứt cố định */}
      <path
        d={geometry.pathD}
        stroke="rgba(30, 58, 95, 0.14)"
        strokeWidth="1.75"
        strokeDasharray="6 6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 2. Lớp đường hoạt ảnh đậm (active layer) lộ dần qua SVG mask */}
      <path
        d={geometry.pathD}
        stroke="#1E3A5F"
        strokeWidth="1.85"
        strokeDasharray="6 6"
        strokeLinecap="round"
        strokeLinejoin="round"
        mask={`url(#journey-mask-${maskId})`}
      />

      {/* 3. Các nút tròn rỗng (circle nền kem #FFFBF3, viền xanh đen) tại điểm cua 90° */}
      {geometry.nodes.map((node) => {
        const active = clampedProgress >= node.triggerAt;
        return (
          <g key={node.id}>
            <circle
              cx={node.x}
              cy={node.y}
              r={active ? 5.75 : 5}
              fill="#FFFBF3"
              stroke={active ? '#0F2440' : 'rgba(30, 58, 95, 0.24)'}
              strokeWidth={active ? '2' : '1.5'}
              className={`journey-node-circle ${active ? 'is-active' : ''}`}
            />
          </g>
        );
      })}
    </svg>
  );
}
