import React, { useEffect, useRef } from 'react';

/**
 * Bảng màu 4 phân vùng não bộ tinh chỉnh cho nền sáng theo chủ đạo Xanh cổ vịt (#008080)
 * Giữ sự hài hòa trong dải Teal – Ngọc trầm – Xanh lục lam, sắc nét và dịu mắt.
 */
export const NEURAL_REGIONS = {
  prefrontal: {
    id: 'prefrontal',
    color: '#008080', // Core Teal
    core: '#2dd4bf',
    glow: 'rgba(0, 128, 128, 0.36)',
  },
  semantic: {
    id: 'semantic',
    color: '#0f766e', // Deep Teal
    core: '#5eead4',
    glow: 'rgba(15, 118, 110, 0.34)',
  },
  vector: {
    id: 'vector',
    color: '#0d9488', // Seafoam Teal
    core: '#99f6e4',
    glow: 'rgba(13, 148, 136, 0.36)',
  },
  synthesis: {
    id: 'synthesis',
    color: '#0e7490', // Muted Cyan-Teal
    core: '#67e8f9',
    glow: 'rgba(14, 116, 144, 0.34)',
  },
};

const DEFAULT_REGION = NEURAL_REGIONS.prefrontal;

/**
 * Khởi tạo đám mây điểm 3D mô phỏng hai bán cầu đại não (Cerebral Hemispheres)
 * kèm mạng lưới khớp thần kinh (Synapses) và cầu nối thể chai (Corpus Callosum).
 */
function generateBrainGeometry(nodeCount = 220) {
  const nodes = [];

  for (let i = 0; i < nodeCount; i++) {
    const hemisphere = i % 2 === 0 ? -1 : 1;

    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);

    const shell = 0.72 + Math.pow(Math.random(), 0.45) * 0.28;

    const nx = Math.sin(phi) * Math.cos(theta) * shell;
    const ny = Math.sin(phi) * Math.sin(theta) * shell;
    const nz = Math.cos(phi) * shell;

    // Rãnh liên bán cầu (Longitudinal fissure)
    const xOffset = hemisphere * (0.14 + Math.abs(nx) * 0.82);

    // Hình thái thùy trán, thùy đỉnh, thùy chẩm, thùy thái dương
    const zScaled = nz * 1.38;
    const yCompressed = ny * 0.88 - (zScaled < -0.2 ? 0.08 : 0);

    // Nếp nhăn vỏ não (Gyri & Sulci ripples)
    const wrinkle =
      1 +
      0.07 * Math.sin(xOffset * 9 + zScaled * 7) * Math.cos(yCompressed * 8);

    const x = xOffset * wrinkle;
    const y = yCompressed * wrinkle;
    const z = zScaled * wrinkle;

    let regionId = 'semantic';
    if (z > 0.42) {
      regionId = 'prefrontal';
    } else if (z < -0.45) {
      regionId = 'synthesis';
    } else if (y < -0.15) {
      regionId = 'vector';
    }

    nodes.push({
      id: i,
      x,
      y,
      z,
      hemisphere,
      regionId,
      size: 1.55 + Math.random() * 2.05,
      phase: Math.random() * Math.PI * 2,
      isHub: Math.random() > 0.84,
    });
  }

  const edges = [];
  const maxDist = 0.44;
  for (let i = 0; i < nodes.length; i++) {
    let connections = 0;
    for (let j = i + 1; j < nodes.length; j++) {
      if (connections >= 5) break;
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dz = nodes[i].z - nodes[j].z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      const sameHemi = nodes[i].hemisphere === nodes[j].hemisphere;
      const isCorpusCallosum =
        !sameHemi && Math.abs(nodes[i].y) < 0.25 && dist < 0.48;

      if ((sameHemi && dist < maxDist) || isCorpusCallosum) {
        edges.push({
          from: i,
          to: j,
          dist,
          isBridge: !sameHemi,
        });
        connections++;
      }
    }
  }

  return { nodes, edges };
}

/**
 * Component Canvas 3D vẽ bộ não mạng nơ-ron tương tác 60fps
 * Tách riêng hiệu ứng chuyển động từ Cortex Cognition, tối ưu cho nền sáng.
 */
export default function NeuralBrainCanvas({
  activeRegion = null,
  burstSignal = 0,
  speedMultiplier = 1.15,
  pulseRate = 0.075,
  compact = false,
  className = '',
  ariaLabel = 'Hệ thống AI đang xử lý',
}) {
  const canvasRef = useRef(null);
  const geometryRef = useRef(null);

  const interactionRef = useRef({
    targetMouseX: 0,
    targetMouseY: 0,
    smoothMouseX: 0,
    smoothMouseY: 0,
    rotY: 0.45,
    rotX: 0.14,
    isDragging: false,
    dragDistance: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    impulses: [],
    shockwaves: [],
  });

  // Khởi tạo hình học não bộ 1 lần duy nhất
  if (!geometryRef.current) {
    geometryRef.current = generateBrainGeometry(compact ? 170 : 230);
  }

  // Hàm nội bộ bắn một đợt xung thần kinh + sóng xung kích
  const fireBurst = (regionKey) => {
    const geom = geometryRef.current;
    if (!geom) return;
    const { edges, nodes } = geom;
    const state = interactionRef.current;
    const regionMeta = NEURAL_REGIONS[regionKey] || DEFAULT_REGION;

    state.shockwaves.push({
      radius: 0.14,
      alpha: 0.95,
      color: regionMeta.color,
    });

    const burstCount = compact ? 22 : 38;
    for (let k = 0; k < burstCount; k++) {
      const randomEdge = edges[Math.floor(Math.random() * edges.length)];
      if (!randomEdge) continue;
      const nodeRegion = nodes[randomEdge.from].regionId;
      const reg = NEURAL_REGIONS[nodeRegion] || DEFAULT_REGION;
      state.impulses.push({
        edge: randomEdge,
        progress: 0,
        speed: 0.024 + Math.random() * 0.028,
        color: reg.color,
        core: reg.core,
        reverse: Math.random() > 0.5,
      });
    }
  };

  // Kích hoạt đợt xung khi burstSignal thay đổi (chuyển giai đoạn tạo đề)
  useEffect(() => {
    if (burstSignal === 0) return;
    fireBurst(activeRegion);
  }, [burstSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const handleResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = parent.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('resize', handleResize);

    // Di chuột nhẹ toàn cửa sổ để nghiêng 3D tự nhiên
    const handleWindowMouseMove = (e) => {
      const state = interactionRef.current;
      const normX = (e.clientX / window.innerWidth) * 2 - 1;
      const normY = (e.clientY / window.innerHeight) * 2 - 1;
      state.targetMouseX = normX;
      state.targetMouseY = normY;

      if (state.isDragging) {
        const dx = e.clientX - state.lastPointerX;
        const dy = e.clientY - state.lastPointerY;
        state.dragDistance += Math.abs(dx) + Math.abs(dy);
        state.rotY += dx * 0.008;
        state.rotX = Math.max(-0.85, Math.min(0.85, state.rotX + dy * 0.008));
        state.lastPointerX = e.clientX;
        state.lastPointerY = e.clientY;
      }
    };

    const handlePointerUp = () => {
      interactionRef.current.isDragging = false;
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handlePointerUp);
    window.addEventListener('touchend', handlePointerUp);

    let lastTime = performance.now();

    const render = (now) => {
      const dt = Math.min((now - lastTime) / 16.67, 2.5);
      lastTime = now;

      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : 240;
      const height = parent ? parent.clientHeight : 200;

      ctx.clearRect(0, 0, width, height);

      const state = interactionRef.current;
      const { nodes, edges } = geometryRef.current;
      const motionFactor = prefersReducedMotion ? 0.25 : 1;

      // Nội suy mượt vị trí chuột
      state.smoothMouseX += (state.targetMouseX - state.smoothMouseX) * 0.06 * dt;
      state.smoothMouseY += (state.targetMouseY - state.smoothMouseY) * 0.06 * dt;

      // Tự động xoay mượt khi không kéo
      if (!state.isDragging) {
        state.rotY += 0.0042 * speedMultiplier * motionFactor * dt;
      }

      const angleY = state.rotY + state.smoothMouseX * 0.42 * motionFactor;
      const angleX = state.rotX + state.smoothMouseY * 0.3 * motionFactor;

      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);
      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);

      // Tỷ lệ phóng đại khớp gọn khung container
      const baseScale = Math.min(width, height) * 0.46;
      const centerX = width * 0.5 + state.smoothMouseX * 8 * motionFactor;
      const centerY = height * 0.5 + state.smoothMouseY * 6 * motionFactor;
      const fov = 3.2;

      const activeFocusMeta = activeRegion ? NEURAL_REGIONS[activeRegion] : null;

      // 1. Chiếu tọa độ 3D -> 2D
      const projected = new Array(nodes.length);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const pulse =
          1 + 0.024 * Math.sin(now * 0.0026 + n.phase) * motionFactor;
        const px = n.x * pulse;
        const py = n.y * pulse;
        const pz = n.z * pulse;

        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;

        const y2 = py * cosX - z1 * sinX;
        const z2 = z1 * cosX + py * sinX;

        const perspective = fov / (fov + z2 + 1.4);
        projected[i] = {
          x: centerX + x1 * baseScale * perspective,
          y: centerY + y2 * baseScale * perspective,
          z: z2,
          scale: perspective,
          node: n,
        };
      }

      // 2. Vòng hào quang quỹ đạo (Orbital Ring) sắc nét trên nền sáng
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angleY * 0.35);
      ctx.scale(1, 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, baseScale * 1.28, 0, Math.PI * 2);
      ctx.strokeStyle = activeFocusMeta
        ? `${activeFocusMeta.color}40`
        : 'rgba(0, 128, 128, 0.24)';
      ctx.lineWidth = compact ? 1.1 : 1.35;
      ctx.setLineDash([5, 8]);
      ctx.stroke();
      ctx.restore();

      // Sóng xung kích (Shockwave) khi chuyển giai đoạn hoặc click
      for (let s = state.shockwaves.length - 1; s >= 0; s--) {
        const sw = state.shockwaves[s];
        sw.radius += 0.042 * dt;
        sw.alpha -= 0.02 * dt;
        if (sw.alpha <= 0) {
          state.shockwaves.splice(s, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = sw.alpha * 0.45;
        ctx.beginPath();
        ctx.arc(centerX, centerY, sw.radius * baseScale * 1.35, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = compact ? 1.6 : 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Các sợi liên kết khớp thần kinh (Synaptic Connections)
      for (let e = 0; e < edges.length; e++) {
        const edge = edges[e];
        const p1 = projected[edge.from];
        const p2 = projected[edge.to];
        const avgZ = (p1.z + p2.z) * 0.5;

        // Độ rõ tăng hơn so với nền tối để nét mảnh hiển thị sắc trên nền trắng
        const depthAlpha = Math.max(0.08, Math.min(0.42, (1.25 - avgZ) * 0.25));

        const r1 = p1.node.regionId;
        const r2 = p2.node.regionId;
        const isHighlighted =
          activeRegion && (r1 === activeRegion || r2 === activeRegion);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);

        if (isHighlighted && activeFocusMeta) {
          ctx.strokeStyle = activeFocusMeta.color;
          ctx.globalAlpha = Math.min(0.72, depthAlpha * 2.0);
          ctx.lineWidth = compact ? 1.0 : 1.25;
        } else if (edge.isBridge) {
          ctx.strokeStyle = '#0d9488';
          ctx.globalAlpha = depthAlpha * 1.15;
          ctx.lineWidth = compact ? 0.75 : 0.9;
        } else {
          ctx.strokeStyle = '#008080';
          ctx.globalAlpha = activeRegion ? depthAlpha * 0.55 : depthAlpha;
          ctx.lineWidth = compact ? 0.65 : 0.8;
        }

        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 4. Sinh ngẫu nhiên xung điện thần kinh
      const maxImpulses = compact ? 36 : 64;
      if (
        !prefersReducedMotion &&
        Math.random() < pulseRate * dt &&
        state.impulses.length < maxImpulses
      ) {
        const randomEdge = edges[Math.floor(Math.random() * edges.length)];
        if (randomEdge) {
          const reg =
            NEURAL_REGIONS[nodes[randomEdge.from].regionId] || DEFAULT_REGION;
          state.impulses.push({
            edge: randomEdge,
            progress: 0,
            speed: (0.018 + Math.random() * 0.022) * speedMultiplier,
            color: reg.color,
            core: reg.core,
            reverse: Math.random() > 0.5,
          });
        }
      }

      // Vẽ các hạt xung điện chạy dọc sợi thần kinh (vầng sáng màu + lõi sáng rõ trên nền trắng)
      for (let i = state.impulses.length - 1; i >= 0; i--) {
        const imp = state.impulses[i];
        imp.progress += imp.speed * dt;
        if (imp.progress >= 1) {
          state.impulses.splice(i, 1);
          continue;
        }

        const pStart = projected[imp.reverse ? imp.edge.to : imp.edge.from];
        const pEnd = projected[imp.reverse ? imp.edge.from : imp.edge.to];
        const ix = pStart.x + (pEnd.x - pStart.x) * imp.progress;
        const iy = pStart.y + (pEnd.y - pStart.y) * imp.progress;
        const r = (compact ? 1.9 : 2.3) * pStart.scale;

        ctx.beginPath();
        ctx.arc(ix, iy, r * 1.9, 0, Math.PI * 2);
        ctx.fillStyle = `${imp.color}33`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ix, iy, r, 0, Math.PI * 2);
        ctx.fillStyle = imp.color;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ix, iy, r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      // 5. Vẽ các nút nơ-ron theo thứ tự xa -> gần (Painter's Algorithm)
      const sortedNodes = [...projected].sort((a, b) => b.z - a.z);

      for (let i = 0; i < sortedNodes.length; i++) {
        const item = sortedNodes[i];
        const n = item.node;
        const regionMeta = NEURAL_REGIONS[n.regionId] || DEFAULT_REGION;

        const isFocused = activeRegion === n.regionId;
        const isDimmed = Boolean(activeRegion) && !isFocused;

        const depthFactor = Math.max(0.28, Math.min(1, (1.32 - item.z) * 0.58));
        const finalAlpha = isDimmed ? depthFactor * 0.34 : depthFactor;

        const radius =
          n.size *
          item.scale *
          (compact ? 0.85 : 1) *
          (isFocused ? 1.38 : n.isHub ? 1.2 : 0.92);

        // Quầng sáng mềm quanh nút Hub hoặc vùng đang nổi bật
        if ((n.isHub || isFocused) && item.z < 0.5) {
          const glowRadius = radius * (isFocused ? 3.8 : 2.8);
          const grad = ctx.createRadialGradient(
            item.x,
            item.y,
            0,
            item.x,
            item.y,
            glowRadius
          );
          grad.addColorStop(0, regionMeta.glow);
          grad.addColorStop(1, 'transparent');

          ctx.globalAlpha = finalAlpha * (isFocused ? 0.85 : 0.55);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(item.x, item.y, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Lõi hạt nơ-ron đậm màu để nổi rõ trên nền sáng
        ctx.globalAlpha = finalAlpha;
        ctx.beginPath();
        ctx.arc(item.x, item.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = regionMeta.color;
        ctx.fill();

        // Điểm sáng tâm nhỏ trên các nút Hub / Focused
        if (isFocused || n.isHub) {
          ctx.beginPath();
          ctx.arc(item.x, item.y, radius * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handlePointerUp);
      window.removeEventListener('touchend', handlePointerUp);
    };
  }, [activeRegion, speedMultiplier, pulseRate, compact]);

  const handlePointerDown = (e) => {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    interactionRef.current.isDragging = true;
    interactionRef.current.dragDistance = 0;
    interactionRef.current.lastPointerX = clientX;
    interactionRef.current.lastPointerY = clientY;
  };

  const handleTouchMove = (e) => {
    if (!interactionRef.current.isDragging || !e.touches[0]) return;
    const clientX = e.touches[0].clientX;
    const clientY = e.touches[0].clientY;
    const dx = clientX - interactionRef.current.lastPointerX;
    const dy = clientY - interactionRef.current.lastPointerY;
    interactionRef.current.dragDistance += Math.abs(dx) + Math.abs(dy);
    interactionRef.current.rotY += dx * 0.008;
    interactionRef.current.rotX = Math.max(
      -0.85,
      Math.min(0.85, interactionRef.current.rotX + dy * 0.008)
    );
    interactionRef.current.lastPointerX = clientX;
    interactionRef.current.lastPointerY = clientY;
  };

  // Click nhanh (không kéo xoay) sẽ bắn thêm một đợt xung thần kinh
  const handleClick = () => {
    if (interactionRef.current.dragDistance < 8) {
      fireBurst(activeRegion);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={ariaLabel}
      title="Kéo để xoay 360° hoặc nhấp để kích hoạt xung thần kinh"
      onMouseDown={handlePointerDown}
      onTouchStart={handlePointerDown}
      onTouchMove={handleTouchMove}
      onClick={handleClick}
      className={`w-full h-full block cursor-grab active:cursor-grabbing select-none touch-none ${className}`}
    />
  );
}
