import { test, expect } from '@playwright/test';

const ARTICLE = '/blog/will-money-become-obsolete/';
const localOnly = route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort();

const clearOfHeader = async (page, selector) => {
  const headerBottom = await page.locator('[data-site-header]').evaluate(element => element.getBoundingClientRect().bottom);
  const headingTop = await page.locator(selector).evaluate(element => element.getBoundingClientRect().top);
  expect(headingTop).toBeGreaterThanOrEqual(headerBottom);
};

test('article sections are reachable from the table of contents and by URL', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', localOnly);
  await page.goto(ARTICLE);
  const contents = page.getByRole('navigation', { name: 'Table of contents' });
  await expect(contents.getByRole('link')).toHaveCount(5);

  await contents.getByRole('link', { name: 'The counter-force' }).click();
  await expect(page).toHaveURL(/#the-counter-force$/);
  await expect(page.locator('#the-counter-force')).toBeInViewport();
  await clearOfHeader(page, '#the-counter-force');

  await page.goto(`${ARTICLE}#the-allocation-problem`);
  await expect(page.locator('#the-allocation-problem')).toBeInViewport();
  await clearOfHeader(page, '#the-allocation-problem');
});

test('section permalinks work with a keyboard and survive reloading', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', localOnly);
  await page.goto(ARTICLE);
  const permalink = page.getByRole('link', { name: 'Link to The counter-force', exact: true });
  await permalink.scrollIntoViewIfNeeded();
  await permalink.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(permalink).toBeFocused();
  expect(await permalink.evaluate(element => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return rect.width >= 44 && rect.height >= 44 && style.outlineStyle !== 'none';
  })).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#the-counter-force$/);
  await clearOfHeader(page, '#the-counter-force');
  await page.reload();
  const heading = page.getByRole('heading', { name: 'The counter-force', exact: true });
  await expect(heading).toBeInViewport();
  await clearOfHeader(page, '#the-counter-force');
  await page.screenshot({ path: testInfo.outputPath('article-permalink.png') });
});

test('sharing recovers from a failed share sheet with a clean link', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', localOnly);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new Error('Share unavailable')) });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => { window.__copiedPostLink = text; },
    } });
  });
  await page.goto(`${ARTICLE}?utm_source=test`);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByText('Link copied', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__copiedPostLink)).toBe(`https://vanshul.com${ARTICLE}`);
});

test('reduced-motion readers never see an article opacity reveal', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', localOnly);
  await page.addInitScript(() => {
    window.__fadedArticle = false;
    new MutationObserver(() => {
      const article = document.querySelector('#main-content article');
      if (article && getComputedStyle(article).opacity !== '1') window.__fadedArticle = true;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
  });
  await page.goto(ARTICLE);
  await expect(page.locator('#main-content article')).toBeVisible();
  expect(await page.evaluate(() => window.__fadedArticle)).toBe(false);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the prerendered article keeps its table of contents and section anchors', async ({ page }) => {
    await page.route('**/*', localOnly);
    await page.goto(ARTICLE);
    const contents = page.getByRole('navigation', { name: 'Table of contents' });
    await expect(contents.getByRole('link')).toHaveCount(5);
    await contents.getByRole('link', { name: 'Three questions people merge into one' }).click();
    await expect(page.locator('#three-questions-people-merge-into-one')).toBeInViewport();
  });
});
