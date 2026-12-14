import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('a stalled contact request preserves the draft and allows an explicit retry', async ({ page }, testInfo) => {
  test.setTimeout(45000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let submissions = 0;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'formspree.io') {
      submissions++;
      if (submissions === 1) return;
      return route.fulfill({ json: { ok: true } });
    }
    return route.abort();
  });
  await page.goto('/#contact');
  const form = page.locator('#contact form');
  await expect(page.getByRole('button', { name: 'Send Message' })).toBeVisible();
  await form.scrollIntoViewIfNeeded();
  await expect.poll(() => form.evaluate(element => getComputedStyle(element.parentElement).opacity)).toBe('1');
  await page.getByLabel('Your Name').fill('Ada Lovelace');
  await page.getByLabel('Email Address').fill('ada@example.com');
  await page.getByLabel('Message').fill('A test message that must not leave the browser.');
  const request = page.waitForRequest('https://formspree.io/**');
  await page.getByRole('button', { name: 'Send Message' }).click();
  await request;
  await expect(form).toHaveAttribute('aria-busy', 'true');

  const feedback = form.getByRole('note');
  await expect(feedback).toContainText('may already have reached my inbox', { timeout: 20000 });
  await expect(form).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByLabel('Message')).toBeEnabled();
  await expect(page.getByLabel('Message')).toHaveValue('A test message that must not leave the browser.');
  await expect(page.getByRole('button', { name: 'Close notification' })).toHaveCount(0, { timeout: 7000 });
  await expect(feedback).toBeVisible();
  expect(submissions).toBe(1);
  await feedback.scrollIntoViewIfNeeded();
  await form.screenshot({ path: testInfo.outputPath('contact-timeout.png') });
  const results = await new AxeBuilder({ page }).include('#contact form').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations).toEqual([]);

  await page.getByRole('button', { name: 'Send Message' }).click();
  await expect(feedback).toContainText('Message launched');
  await expect(page.getByLabel('Message')).toHaveValue('');
  expect(submissions).toBe(2);
  await expect(page.getByRole('button', { name: 'Close notification' })).toHaveCount(0, { timeout: 7000 });
  await expect(feedback).toBeVisible();
  await page.getByLabel('Message').fill('A fresh draft');
  await expect(feedback).toHaveCount(0);
});
