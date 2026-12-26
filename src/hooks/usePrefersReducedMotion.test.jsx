import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const mockMedia = (initial) => {
  const listeners = new Set();
  const media = {
    matches: initial,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener: vi.fn((_type, listener) => listeners.add(listener)),
    removeEventListener: vi.fn((_type, listener) => listeners.delete(listener)),
  };
  window.matchMedia = vi.fn(() => media);
  return {
    media,
    listeners,
    change: (matches) => {
      media.matches = matches;
      listeners.forEach(listener => listener());
    },
  };
};

describe('usePrefersReducedMotion', () => {
  it('reads the current setting on first render', () => {
    mockMedia(true);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(true);
  });

  it('follows changes made while the page is open and stops listening on unmount', () => {
    const control = mockMedia(false);
    const { result, unmount } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);

    act(() => control.change(true));
    expect(result.current).toBe(true);
    act(() => control.change(false));
    expect(result.current).toBe(false);

    unmount();
    expect(control.listeners.size).toBe(0);
  });
});
