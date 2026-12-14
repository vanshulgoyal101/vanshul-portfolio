import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import CloudflareAnalytics, { CLOUDFLARE_BEACON_SRC } from './CloudflareAnalytics';

const TOKEN = '8a5ad043e80546b28456fffb21a69696';
const beacon = () => document.getElementById('cf-beacon');

describe('CloudflareAnalytics', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('VITE_CF_BEACON_TOKEN', '');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    beacon()?.remove();
    delete window.doNotTrack;
    delete navigator.globalPrivacyControl;
  });

  const Go = ({ to }) => {
    const navigate = useNavigate();
    return <button onClick={() => navigate(to)}>{to}</button>;
  };
  const mount = (path = '/', token = TOKEN) => {
    vi.stubEnv('VITE_CF_BEACON_TOKEN', token);
    const view = render(<MemoryRouter initialEntries={[path]}><CloudflareAnalytics /><Go to="/" /><Go to="/blog" /></MemoryRouter>);
    act(() => vi.advanceTimersByTime(5000));
    return view;
  };

  it('injects nothing when no token is configured', () => {
    const { container } = mount('/', '');
    expect(container.querySelector('script')).toBeNull();
    expect(beacon()).toBeNull();
  });

  it('injects the beacon once, after the first paint, in SPA mode', () => {
    vi.stubEnv('VITE_CF_BEACON_TOKEN', TOKEN);
    render(<MemoryRouter><CloudflareAnalytics /><Go to="/blog" /></MemoryRouter>);
    expect(beacon()).toBeNull();
    act(() => vi.advanceTimersByTime(5000));
    expect(beacon().src).toBe(CLOUDFLARE_BEACON_SRC);
    expect(JSON.parse(beacon().dataset.cfBeacon)).toEqual({ token: TOKEN, spa: true });
    fireEvent.click(screen.getByText('/blog'));
    act(() => vi.advanceTimersByTime(5000));
    expect(document.querySelectorAll('#cf-beacon')).toHaveLength(1);
  });

  it('stays off the private dashboard until a public page is visited', () => {
    mount('/dashboard');
    expect(beacon()).toBeNull();
    fireEvent.click(screen.getByText('/'));
    act(() => vi.advanceTimersByTime(5000));
    expect(beacon()).not.toBeNull();
  });

  it('respects Global Privacy Control and Do Not Track', () => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: true });
    mount();
    expect(beacon()).toBeNull();
    delete navigator.globalPrivacyControl;
    window.doNotTrack = '1';
    mount();
    expect(beacon()).toBeNull();
  });
});
