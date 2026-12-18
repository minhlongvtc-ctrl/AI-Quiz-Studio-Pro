import { useEffect, useRef, useState } from 'react';

function getPrefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Theo dõi tiến trình cuộn (0..1) của một container bằng requestAnimationFrame + { passive: true }.
 * Tự động trả về progress = 1 nếu người dùng bật prefers-reduced-motion.
 */
export function useScrollProgress(containerRef, options = {}) {
  const { viewportAnchor = 0.62, lerpFactor = 0.24 } = options;
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion);
  const [progress, setProgress] = useState(() => (getPrefersReducedMotion() ? 1 : 0));

  const targetRef = useRef(reducedMotion ? 1 : 0);
  const currentRef = useRef(reducedMotion ? 1 : 0);
  const rafRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event) => {
      const matches = Boolean(event.matches);
      setReducedMotion(matches);
      if (matches) {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        targetRef.current = 1;
        currentRef.current = 1;
        setProgress(1);
      }
    };

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setProgress(1);
      return undefined;
    }

    const computeTarget = () => {
      const el = containerRef?.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const containerTop = rect.top + window.scrollY;
      const containerHeight = Math.max(1, rect.height);
      const readingLine = window.scrollY + window.innerHeight * viewportAnchor;
      const raw = (readingLine - containerTop) / containerHeight;
      return Math.min(1, Math.max(0, raw));
    };

    const tick = () => {
      const target = targetRef.current;
      const current = currentRef.current;
      const diff = target - current;

      if (Math.abs(diff) < 0.0015) {
        currentRef.current = target;
        setProgress(target);
        rafRef.current = null;
        return;
      }

      const next = current + diff * lerpFactor;
      currentRef.current = next;
      setProgress(next);
      rafRef.current = requestAnimationFrame(tick);
    };

    const scheduleUpdate = () => {
      targetRef.current = computeTarget();
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    // Khởi tạo ngay lần đầu
    const initial = computeTarget();
    targetRef.current = initial;
    currentRef.current = initial;
    setProgress(initial);

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [containerRef, viewportAnchor, lerpFactor, reducedMotion]);

  return { progress, reducedMotion };
}

export default useScrollProgress;
