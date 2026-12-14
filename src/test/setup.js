// Global test setup: extends Vitest's expect with jest-dom matchers
// and provides browser API stubs that jsdom does not implement.
import '@testing-library/jest-dom';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// Unmount React trees and clear the DOM after every test.
afterEach(() => {
  cleanup();
});

// jsdom does not implement matchMedia — many components query it. Re-install a
// fresh stub before every test so a prior test's vi.restoreAllMocks() can never
// leave it returning undefined (which crashes matchMedia-dependent components).
const installMatchMedia = () => {
  if (typeof window === 'undefined') return;
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
};
installMatchMedia();
beforeEach(() => {
  installMatchMedia();
});

// Mock framer-motion across all tests: render `motion.*`/`m.*` elements as plain DOM
// nodes and make AnimatePresence render children immediately (its real exit
// animations keep nodes mounted, which breaks removal assertions). Real hooks
// such as useScroll/useSpring are preserved via importOriginal.
vi.mock('framer-motion', async (importOriginal) => {
  const React = await import('react');
  const original = await importOriginal();
  const components = new Map();
  const motion = new Proxy(
    {},
    {
      get: (_target, tag) => {
        if (components.has(tag)) return components.get(tag);
        const Component = React.forwardRef(function MotionMock(props, ref) {
          const {
            children,
            initial,
            animate,
            exit,
            transition,
            variants,
            whileHover,
            whileInView,
            whileTap,
            whileFocus,
            whileDrag,
            onHoverStart,
            onHoverEnd,
            viewport,
            layout,
            layoutId,
            drag,
            dragConstraints,
            ...rest
          } = props;
          const type = typeof tag === 'string' ? tag : 'div';
          return React.createElement(type, { ...rest, ref }, children);
        });
        components.set(tag, Component);
        return Component;
      },
    }
  );
  return {
    ...original,
    motion,
    m: motion,
    AnimatePresence: ({ children }) => children,
    LazyMotion: ({ children }) => children,
  };
});

// jsdom does not implement IntersectionObserver — framer-motion whileInView uses it.
if (typeof window !== 'undefined' && !window.IntersectionObserver) {
  class IntersectionObserver {
    constructor(callback) {
      this.callback = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  window.IntersectionObserver = IntersectionObserver;
  globalThis.IntersectionObserver = IntersectionObserver;
}

// jsdom does not implement ResizeObserver.
if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  globalThis.ResizeObserver = ResizeObserver;
}

// jsdom does not implement scrollIntoView / scrollTo; smooth-scroll helpers and
// route transitions rely on these browser APIs during tests.
if (typeof window !== 'undefined') {
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
}
