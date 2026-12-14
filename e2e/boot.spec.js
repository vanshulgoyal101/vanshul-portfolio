import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';

// Headless Chromium reads every WebGL frame back from the GPU, so the desktop
// sculpture slows every frame after the greeting. Under parallel load that
// starves these intro checks. The sculpture has its own desktop tests; here
// its error boundary leaves the reserved area empty, as on a failed load.
const SCULPTURE_CHUNK = /\/assets\/(?:HeroScene|three-[a-z]+)-[^/]+\.js$/;

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && !SCULPTURE_CHUNK.test(url.pathname) ? route.continue() : route.abort();
  });
});

test('multilingual greeting finishes and reveals centered projects', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem('vg.ambient', 'off');
    window.bootGreetings = [];
    const observer = new MutationObserver(() => {
      const word = document.querySelector('[data-greeting-word]');
      const language = document.querySelector('[data-greeting-language]');
      if (word && language && !window.bootGreetings.some(entry => entry.word === word.textContent)) {
        window.bootGreetings.push({ word: word.textContent, language: language.textContent });
      }
    });
    observer.observe(document, { subtree: true, childList: true, characterData: true });
    window.bootFrames = { locked: 0, visibleContent: 0, interactiveContent: 0, customCursor: 0, welcome: false };
    const sample = () => {
      const loader = document.querySelector('[data-boot-loader]');
      const content = document.querySelector('#main-content')?.parentElement;
      if (loader && content) {
        if (document.body.style.overflow === 'hidden') window.bootFrames.locked++;
        if (getComputedStyle(content).opacity !== '0') window.bootFrames.visibleContent++;
        if (!content.inert) window.bootFrames.interactiveContent++;
        if (document.body.classList.contains('has-custom-cursor')) window.bootFrames.customCursor++;
        if ([...document.querySelectorAll('[data-greeting-word]')].some(word =>
          word.textContent === 'Welcome' && Number(getComputedStyle(word.parentElement).opacity) > 0.9
        )) window.bootFrames.welcome = true;
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const loader = page.locator('[data-boot-loader]');
  // Capture the transient state in browser frames, not after serial tool round-trips.
  await page.waitForFunction(() => window.bootFrames.welcome);
  const capture = await page.context().newCDPSession(page);
  const { data } = await capture.send('Page.captureScreenshot');
  await writeFile(testInfo.outputPath('multilingual-greeting.png'), Buffer.from(data, 'base64'));
  await capture.detach();
  await expect(loader).toHaveCount(0, { timeout: 7000 });
  const { greetings, frames } = await page.evaluate(() => ({ greetings: window.bootGreetings, frames: window.bootFrames }));
  expect(greetings.length).toBeGreaterThanOrEqual(4);
  expect(greetings.at(-1)).toEqual({ word: 'Welcome', language: 'English' });
  expect(frames.locked).toBeGreaterThan(0);
  expect(frames.visibleContent).toBe(0);
  expect(frames.interactiveContent).toBe(0);
  expect(frames.customCursor).toBe(0);
  await expect.poll(() => page.locator('#main-content').locator('..').evaluate(element => element.inert)).toBe(false);
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
  await expect(page.locator('#projects h2')).toHaveCSS('text-align', 'center');
  await expect(page.locator('#projects h2 + p')).toHaveCSS('text-align', 'center');
  await page.screenshot({ path: testInfo.outputPath('centered-projects.png'), animations: 'disabled' });
  await page.getByRole('contentinfo').getByRole('link', { name: 'Blog', exact: true }).click();
  await expect(page).toHaveURL(/\/blog\/$/);
  await expect(loader).toHaveCount(0);
});

test('About deep links focus their destination after the greeting', async ({ page }) => {
  await page.goto('/#about');
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0, { timeout: 7000 });
  const heading = page.locator('#about h2');
  await expect(heading).toBeFocused();
  await expect.poll(() => heading.evaluate(element => Math.abs(element.getBoundingClientRect().top - document.querySelector('[data-site-header]').getBoundingClientRect().bottom - 20))).toBeLessThan(1);
});

test('loaded project photos stay hidden during the first greeting and reload without another delay', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('vg.ambient', 'off');
    window.bootVisibility = { frames: 0, loadedFrames: 0, leaks: 0 };
    const sample = () => {
      const loader = document.querySelector('[data-boot-loader]');
      const content = document.querySelector('#main-content')?.parentElement;
      if (loader && content) {
        const photos = [...document.querySelectorAll('#projects img')];
        photos.forEach(photo => { photo.loading = 'eager'; });
        window.bootVisibility.frames++;
        if (photos.some(photo => photo.complete && photo.naturalWidth > 0)) window.bootVisibility.loadedFrames++;
        if (getComputedStyle(content).opacity !== '0') window.bootVisibility.leaks++;
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/#projects');
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0, { timeout: 10000 });
  const evidence = await page.evaluate(() => window.bootVisibility);
  expect(evidence.frames).toBeGreaterThan(0);
  expect(evidence.loadedFrames).toBeGreaterThan(0);
  expect(evidence.leaks).toBe(0);

  await page.reload();
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0);
  await expect(page.locator('#main-content').locator('..')).toHaveCSS('opacity', '1');
  await expect(page.locator('#projects img').first()).toBeVisible();
  await expect(page.locator('#projects h2')).toBeFocused();
});

test('reduced-motion visitors bypass the greeting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Vanshul Goyal', exact: true })).toBeVisible();
  await expect(page.locator('#main-content').locator('..')).not.toHaveAttribute('inert');
});

test('native pointer remains available until the custom cursor has a current position', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Requires a fine pointer');
  await page.addInitScript(() => localStorage.setItem('vg.ambient', 'off'));
  await page.goto('/');
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator('body')).not.toHaveClass(/has-custom-cursor/);
  await page.mouse.move(300, 300);
  await expect(page.locator('body')).toHaveClass(/has-custom-cursor/);
  await page.evaluate(() => {
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 320, clientY: 320 }));
    window.dispatchEvent(new Event('blur'));
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.locator('body')).not.toHaveClass(/has-custom-cursor/);
  await page.mouse.move(340, 340);
  await expect(page.locator('body')).toHaveClass(/has-custom-cursor/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('body')).not.toHaveClass(/has-custom-cursor/);
});