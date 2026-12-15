import { useEffect, useRef, useState, createRef, useMemo } from "react";

/**
 * Intersection Observer hook for scroll reveal animations
 * @param {object} options - threshold, rootMargin
 */
const defaults = {};
export function useScrollReveal(options = defaults) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(el); // fire once
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px", ...options },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [options]);

  return [ref, visible];
}

/**
 * Staggered reveal for a list of items
 * Returns array of [ref, visible] pairs
 */
export function useStaggerReveal(count, baseDelay = 80) {
  const refs = useMemo(() => Array.from({ length: count }, () => createRef()), [count]);
  const [visibles, setVisibles] = useState(Array(count).fill(false));

  useEffect(() => {
    const timers = [];
    const observers = refs.map((ref, i) => {
      const el = ref.current;
      if (!el) return null;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            timers.push(
              setTimeout(() => {
                setVisibles((prev) => {
                  const next = [...prev];
                  next[i] = true;
                  return next;
                });
              }, i * baseDelay),
            );
            observer.unobserve(el);
          }
        },
        { threshold: 0.1 },
      );
      observer.observe(el);
      return observer;
    });

    return () => {
      observers.forEach((o) => o?.disconnect());
      timers.forEach(clearTimeout);
    };
  }, [refs, baseDelay]);

  return refs.map((ref, i) => [ref, !!visibles[i]]);
}
