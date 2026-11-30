import { useEffect } from 'react';

/**
 * Observes all elements with class `scroll-animate` and adds the
 * `visible` class when they enter the viewport. Call this hook once
 * in a page component that contains scroll-animated elements.
 * Each element is revealed once and then unobserved; the observer is
 * disconnected on unmount.
 * @returns {void}
 */
export default function useScrollAnimate() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 },
    );

    document.querySelectorAll('.scroll-animate').forEach((el) => {
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);
}
