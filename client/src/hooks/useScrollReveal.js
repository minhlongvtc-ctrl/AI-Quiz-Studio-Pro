import { useEffect, useRef, useState } from 'react';

function getPrefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hook IntersectionObserver kích hoạt hiệu ứng xuất hiện tuần tự khi cuộn tới từng khối.
 * Mặc định threshold = 0.22, rootMargin = '0px 0px -8% 0px', once = true.
 */
export function useScrollReveal(options = {}) {
  const {
    threshold = 0.22,
    rootMargin = '0px 0px -8% 0px',
    once = true
  } = options;

  const ref = useRef(null);
  const [visible, setVisible] = useState(getPrefersReducedMotion);

  useEffect(() => {
    if (getPrefersReducedMotion()) {
      setVisible(true);
      return undefined;
    }

    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          if (once) {
            observer.unobserve(el);
          }
        } else if (!once) {
          setVisible(false);
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, rootMargin, once]);

  return [ref, visible];
}

export default useScrollReveal;
