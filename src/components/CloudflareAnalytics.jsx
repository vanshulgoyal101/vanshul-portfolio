import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { parseRuntimeConfig } from '../lib/runtimeConfig';

export const CLOUDFLARE_BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
const SCRIPT_ID = 'cf-beacon';

const optedOut = () => navigator.globalPrivacyControl === true ||
  navigator.doNotTrack === '1' || window.doNotTrack === '1';

const isPrivate = (pathname) => /^\/dashboard(?:\/|$)/i.test(pathname);

// Cloudflare Web Analytics: cookieless, and in SPA mode it follows
// history.pushState itself, so the beacon is injected once and never re-added.
// It waits for an idle moment so it never competes with the first paint.
const CloudflareAnalytics = () => {
  const { pathname } = useLocation();
  const token = parseRuntimeConfig(import.meta.env).cloudflareBeaconToken;
  const skip = !token || optedOut() || isPrivate(pathname);

  useEffect(() => {
    if (skip || document.getElementById(SCRIPT_ID)) return undefined;
    const inject = () => {
      if (document.getElementById(SCRIPT_ID) || isPrivate(window.location.pathname)) return;
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.defer = true;
      script.src = CLOUDFLARE_BEACON_SRC;
      script.dataset.cfBeacon = JSON.stringify({ token, spa: true });
      document.body.appendChild(script);
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(inject, { timeout: 4000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(inject, 1500);
    return () => window.clearTimeout(id);
  }, [skip, token]);

  return null;
};

export default CloudflareAnalytics;
