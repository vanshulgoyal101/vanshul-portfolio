import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

const currentPreference = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;

/**
 * Whether the visitor asks for reduced motion, kept live: unlike Framer's
 * `useReducedMotion`, which reads the setting once, this follows changes made
 * while the page is open.
 *
 * @returns {boolean}
 */
export const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(currentPreference);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(QUERY);
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  return reduced;
};
