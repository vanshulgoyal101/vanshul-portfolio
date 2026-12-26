import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { BOOKS, ESSAYS } from '../src/constants/books.js';
import { FEATURED_PROJECTS, PROJECT_DIRECTORY } from '../src/constants/projects.js';

const visit = async (page, url) => {
  const response = await page.goto(url);
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator('main h1')).toBeVisible();
  return response;
};

test.beforeEach(async ({ page }, testInfo) => {
  if (!testInfo.title.startsWith('footer keeps')) {
    await page.addInitScript(() => localStorage.setItem('vg.ambient', 'off'));
  }
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
});

test('published writing, shelf and project stories remain readable without JavaScript', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Static document contract');
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    const origin = testInfo.project.use.baseURL || 'http://127.0.0.1:4327';
    await page.goto(`${origin}/`);
    await expect(page.getByRole('heading', { name: 'Vanshul Goyal', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'The New Leverage', exact: true }).click();
    await expect(page.locator('article p').first()).toBeVisible();
    expect(await page.locator('article').innerText()).toContain('The New Leverage');
    expect((await page.locator('article').innerText()).length).toBeGreaterThan(1000);
    await page.getByRole('link', { name: 'Reading List', exact: true }).click();
    await expect(page.locator('#books li')).toHaveCount(BOOKS.length);
    await expect(page.locator('#essays li')).toHaveCount(ESSAYS.length);
    await page.goto(`${origin}/`);
    await page.locator('#projects a[href="/projects/nasa-herc/"]').click();
    await expect(page.getByRole('heading', { level: 1, name: 'NASA Human Exploration Rover Challenge' })).toBeVisible();
    expect(await page.locator('main').innerText()).toContain('Top 20');
  } finally {
    await context.close();
  }
});

test('hero actions and social links center on small screens and align left on large screens', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Checks all viewport widths in one run');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/');
  const hero = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Vanshul Goyal', exact: true }) });
  for (const width of [390, 600, 768, 769, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const primary = await hero.getByRole('link', { name: 'Explore My Work' }).boundingBox();
    const secondary = await hero.getByRole('link', { name: 'Get In Touch' }).boundingBox();
    const firstSocial = await hero.getByRole('link', { name: 'Twitter', exact: true }).boundingBox();
    const lastSocial = await hero.getByRole('link', { name: 'Games', exact: true }).boundingBox();
    const heading = await hero.getByRole('heading', { level: 1 }).boundingBox();
    if (width <= 768) {
      const buttonCenter = width <= 480 ? primary.x + primary.width / 2 : (primary.x + secondary.x + secondary.width) / 2;
      expect(Math.abs(buttonCenter - width / 2)).toBeLessThan(1);
      expect(Math.abs((firstSocial.x + lastSocial.x + lastSocial.width) / 2 - width / 2)).toBeLessThan(1);
      if (width <= 480) expect(Math.abs(secondary.x + secondary.width / 2 - width / 2)).toBeLessThan(1);
    } else {
      expect(Math.abs(primary.x - heading.x)).toBeLessThan(1);
      expect(Math.abs(firstSocial.x - heading.x)).toBeLessThan(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 600 || width === 1440) await hero.screenshot({ path: testInfo.outputPath(`hero-alignment-${width}.png`), animations: 'disabled' });
  }
});

test('content after greeting, aligned targets, visible media, and desktop-only 3D', async ({ page }, testInfo) => {
  const requests = [];
  const errors = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', error => errors.push(error.message));
  await visit(page, '/');
  await expect(page.getByRole('heading', { name: 'Vanshul Goyal', exact: true })).toBeVisible();
  await expect(page.getByText('Engineer & independent builder')).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const heading = document.querySelector('#projects h2').getBoundingClientRect();
    return heading.top < innerHeight;
  })).toBe(true);
  const ids = await page.locator('[id]').evaluateAll(elements => elements.map(element => element.id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('homepage.png'), animations: 'disabled' });
  await page.locator('#projects img').first().scrollIntoViewIfNeeded();
  for (const image of await page.locator('#projects img').all()) {
    await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true);
  }
  expect(requests.some(url => /RandomTelemetry|InteractiveSpaceBackground/.test(url))).toBe(false);
  if (testInfo.project.name === 'mobile') expect(requests.some(url => /three-core|three-react|HeroScene/.test(url))).toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('selected-work.png') });
});

for (const viewport of [{ width: 1025, height: 800 }, { width: 1440, height: 1000 }, { width: 1920, height: 1080 }]) {
test(`desktop sculpture renders, moves, responds to dragging, and pauses off-screen at ${viewport.width}px`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop-only sculpture');
  test.setTimeout(60000);
  await page.setViewportSize(viewport);
  const response = await visit(page, '/');
  expect(await response.text()).not.toMatch(/three-core|three-react|HeroScene/);
  await expect(page.locator('[data-boot-loader]')).toHaveCount(0);
  const canvas = page.locator('[data-hero-scene] canvas');
  await expect(canvas).toBeVisible({ timeout: 15000 });
  await expect(page.locator('[data-scene-active]')).toHaveAttribute('data-scene-active', 'true');
  await expect.poll(() => canvas.evaluate(element => {
    const reserved = element.closest('[data-hero-scene]').getBoundingClientRect();
    const rendered = element.getBoundingClientRect();
    return Math.abs(rendered.width - reserved.width) < 1 &&
      Math.abs(rendered.height - reserved.height) < 1 &&
      element.width >= Math.floor(reserved.width) && element.height >= Math.floor(reserved.height);
  })).toBe(true);
  const readPixels = async () => sharp(await page.screenshot({ clip: await canvas.boundingBox() })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let first;
  await expect.poll(async () => {
    first = await readPixels();
    let colored = 0;
    for (let index = 0; index < first.data.length; index += 3) {
      if (first.data[index + 2] > first.data[index] + 20 && first.data[index + 2] > first.data[index + 1] + 5) colored++;
    }
    return colored / (first.info.width * first.info.height);
  }, { timeout: 15000 }).toBeGreaterThan(0.01);
  const occupied = [];
  for (let index = 0; index < first.data.length; index += 3) {
    if (first.data[index + 2] > first.data[index] + 20 && first.data[index + 2] > first.data[index + 1] + 5) occupied.push(index / 3);
  }
  const horizontal = occupied.map(pixel => pixel % first.info.width);
  const vertical = occupied.map(pixel => Math.floor(pixel / first.info.width));
  expect(Math.min(...horizontal)).toBeGreaterThan(4);
  expect(Math.max(...horizontal)).toBeLessThan(first.info.width - 4);
  expect(Math.min(...vertical)).toBeGreaterThan(4);
  expect(Math.max(...vertical)).toBeLessThan(first.info.height - 4);
  const changedPixels = async () => {
    const next = await readPixels();
    let changed = 0;
    for (let index = 0; index < first.data.length; index += 3) {
      if (Math.abs(next.data[index] - first.data[index]) + Math.abs(next.data[index + 1] - first.data[index + 1]) + Math.abs(next.data[index + 2] - first.data[index + 2]) > 30) changed++;
    }
    return changed;
  };
  await expect.poll(changedPixels).toBeGreaterThan(200);
  const bounds = await canvas.boundingBox();
  first = await readPixels();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.6, { steps: 12 });
  await page.mouse.up();
  expect(await changedPixels()).toBeGreaterThan(500);
  await page.screenshot({ path: testInfo.outputPath('desktop-hero.png'), animations: 'disabled' });
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-scene-active]')).toHaveAttribute('data-scene-active', 'false');
});
}

test('hero keeps one grid and avoids 3D on mobile and reduced-motion visits', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Viewport matrix');
  for (const viewport of [
    { width: 1280, height: 800 }, { width: 1920, height: 1080 },
    { width: 1024, height: 768 }, { width: 768, height: 1024 },
    { width: 390, height: 844 }, { width: 320, height: 740 },
  ]) {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests = [];
    const collect = request => requests.push(request.url());
    page.on('request', collect);
    await visit(page, '/');
    await expect(page.locator('#home h1')).toBeVisible();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const layout = await page.evaluate(() => {
      const title = document.querySelector('#home h1').getBoundingClientRect();
      const logo = document.querySelector('[data-site-header] a').getBoundingClientRect();
      const project = document.querySelector('#projects img').parentElement.getBoundingClientRect();
      const heading = document.querySelector('#projects h2').getBoundingClientRect();
      const socials = [...document.querySelectorAll('#home a[aria-label]')].map(element => element.getBoundingClientRect());
      const subtitle = document.querySelector('#projects h2 + p').getBoundingClientRect();
      return { titleLeft: title.left, titleRight: title.right, logoLeft: logo.left, projectLeft: project.left, headingAlign: getComputedStyle(document.querySelector('#projects h2')).textAlign, subtitleCenter: subtitle.left + subtitle.width / 2, width: innerWidth, headingTop: heading.top, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth, socialsInside: socials.every(rect => rect.left >= 0 && rect.right <= innerWidth) };
    });
    if (viewport.width > 768) {
      expect(Math.abs(layout.titleLeft - layout.logoLeft)).toBeLessThan(2);
      expect(Math.abs(layout.titleLeft - layout.projectLeft)).toBeLessThan(2);
    } else {
      expect(Math.abs((layout.titleLeft + layout.titleRight) / 2 - layout.width / 2)).toBeLessThan(2);
    }
    expect(layout.headingAlign).toBe('center');
    expect(Math.abs(layout.subtitleCenter - layout.width / 2)).toBeLessThan(2);
    expect(layout.headingTop).toBeLessThan(layout.height);
    expect(layout.overflow).toBe(false);
    expect(layout.socialsInside).toBe(true);
    await expect(page.locator('[data-hero-scene] canvas')).toHaveCount(0);
    expect(requests.some(url => /three-core|three-react|HeroScene/.test(url))).toBe(false);
    await page.screenshot({ path: testInfo.outputPath(`hero-${viewport.width}.png`), animations: 'disabled' });
    page.off('request', collect);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await visit(page, '/');
  await page.locator('#projects').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-hero-scene] canvas')).toHaveCount(0);
  expect(requests.some(url => /three-core|three-react|HeroScene/.test(url))).toBe(false);
});

test('featured images fill consistent frames without changing on hover', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/#projects');
  const images = page.locator('#projects img[alt]:not([alt=""])');
  // Counts come from the data, so adding a project never fails this test.
  await expect(images).toHaveCount(FEATURED_PROJECTS.filter(project => project.image).length);
  const frames = [];
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true);
    const measure = () => image.evaluate(element => {
      const frame = element.parentElement.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      return { width: frame.width, height: frame.height, left: bounds.left - frame.left, top: bounds.top - frame.top, widthDelta: bounds.width - frame.width, heightDelta: bounds.height - frame.height };
    });
    const frame = await measure();
    expect(frame.width / frame.height).toBeCloseTo(8 / 5, 2);
    for (const delta of [frame.left, frame.top, frame.widthDelta, frame.heightDelta]) expect(Math.abs(delta)).toBeLessThan(1);
    await expect(image).toHaveCSS('object-fit', 'cover');
    await expect(image).toHaveCSS('object-position', '50% 100%');
    if (testInfo.project.name === 'desktop') {
      await image.hover();
      await expect(image).toHaveCSS('transform', 'none');
    }
    frames.push(frame);
    await image.locator('..').screenshot({ path: testInfo.outputPath(`${await image.getAttribute('alt')}.png`), animations: 'disabled' });
  }
  for (const frame of frames) expect(Math.abs(frame.height - frames[0].height)).toBeLessThan(1);
  const mark = page.getByRole('heading', { name: 'AdBrain', exact: true }).locator('img');
  await expect(mark).toHaveAttribute('src', '/images/projects/adbrain-icon.svg');
  await expect.poll(() => mark.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  await expect(mark).toHaveCSS('object-fit', 'contain');
});

test('project cards open their full stories from the keyboard', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/');
  for (const project of FEATURED_PROJECTS) {
    await expect(page.getByRole('link', { name: `Read the full story: ${project.title}`, exact: true })).toHaveAttribute('href', `/projects/${project.id}/`);
  }
  await page.getByRole('link', { name: 'Read the full story: AdBrain', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/adbrain\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'AdBrain' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'In short' }).getByText('Engineering decision')).toBeVisible();
  if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Toggle mobile menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Projects', exact: true })).toHaveAttribute('aria-current', 'true');
  if (testInfo.project.name === 'mobile') await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('navigation', { name: 'More projects' }).getByRole('link', { name: /NASA Human Exploration Rover Challenge/ }).click();
  await expect(page).toHaveURL(/\/projects\/nasa-herc\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'NASA Human Exploration Rover Challenge' })).toBeVisible();
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await expect(page).toHaveURL(/\/#projects$/);
  await expect(page.locator('#projects h2')).toBeFocused();
});

test('the project directory supports pointer and keyboard disclosure', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/');
  const directory = page.getByRole('region', { name: "More things I've built" });
  const summary = directory.locator('summary');
  await expect(directory).not.toHaveAttribute('open');
  await expect(directory.getByRole('link')).toHaveCount(0);
  await summary.click();
  await expect(directory).toHaveAttribute('open', '');
  await expect(directory.getByRole('heading', { level: 5 })).toHaveCount(PROJECT_DIRECTORY.flatMap(group => group.items).length);
  for (const heading of await directory.getByRole('heading', { level: 5 }).all()) {
    await expect(heading).toBeVisible();
  }
  for (const link of await directory.getByRole('link').all()) {
    await expect(link).toHaveAttribute('title', /.+/);
    const bounds = await link.boundingBox();
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
  }
  await directory.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await directory.screenshot({ path: testInfo.outputPath('project-directory.png'), animations: 'disabled', style: '[data-site-header] { visibility: hidden; }' });
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(directory).not.toHaveAttribute('open');
  await page.keyboard.press('Tab');
  expect(await directory.evaluate(element => element.contains(document.activeElement))).toBe(false);
  await summary.focus();
  await page.keyboard.press('Space');
  await expect(directory).toHaveAttribute('open', '');
  await page.keyboard.press('Tab');
  await expect(directory.getByRole('link').first()).toBeFocused();
});

test('section titles match without focus boxes and links keep keyboard outlines', async ({ page }, testInfo) => {
  await visit(page, '/#work');
  const work = page.locator('#work h2');
  await expect(work).toBeFocused();
  await expect(work).toHaveCSS('outline-style', 'none');
  // Every homepage section shares one title size, Work included.
  const titleSizes = await page.locator('#projects h2, #about h2, #work h2, #blog h2, #contact h2').evaluateAll(headings => headings.map(heading => getComputedStyle(heading).fontSize));
  expect(new Set(titleSizes).size).toBe(1);
  expect(titleSizes[0]).toBe(testInfo.project.name === 'mobile' ? '32px' : '40px');
  if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Toggle mobile menu' }).click();
  const nav = page.getByRole('navigation', { name: 'Primary navigation' });
  await nav.getByRole('link', { name: 'Home', exact: true }).focus();
  await page.keyboard.press('Tab');
  const projects = nav.getByRole('link', { name: 'Projects', exact: true });
  await expect(projects).toBeFocused();
  await expect(projects).toHaveCSS('outline-style', 'solid');
});

test('work typography keeps section headings above role and supporting text', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Checks desktop and mobile widths in one run');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/#work');
  for (const width of [320, 390, 600, 768, 769, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const work = page.locator('#work');
    await work.scrollIntoViewIfNeeded();
    const typography = await work.evaluate(section => {
      const size = element => parseFloat(getComputedStyle(element).fontSize);
      const heading = size(section.querySelector('h2'));
      const roles = [...section.querySelectorAll('h3')].map(size);
      const companies = [...section.querySelectorAll('h4')].map(size);
      const paragraphs = [...section.querySelectorAll('p')].map(size);
      const description = section.querySelector('h3').parentElement.parentElement.nextElementSibling;
      const descriptionStyle = getComputedStyle(description);
      const lineHeight = parseFloat(descriptionStyle.lineHeight) / size(description);
      const contentGap = parseFloat(descriptionStyle.marginBottom);
      const fits = [...section.querySelectorAll('h2, h3, h4, p')].every(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth && element.scrollWidth <= element.clientWidth + 1;
      });
      return { heading, roles, companies, paragraphs, fits, lineHeight, contentGap };
    });
    expect(typography.heading).toBe(width <= 768 ? 32 : 40);
    expect(typography.roles).toEqual([width <= 768 ? 18 : 20, width <= 768 ? 18 : 20]);
    expect(typography.companies).toEqual([16, 16]);
    expect(typography.heading / Math.max(...typography.roles)).toBeGreaterThanOrEqual(1.75);
    expect(typography.lineHeight).toBeCloseTo(width <= 768 ? 1.6 : 1.8);
    if (width <= 768) expect(typography.contentGap).toBe(12);
    expect(Math.max(...typography.roles)).toBeLessThan(typography.heading);
    expect(Math.max(...typography.companies, ...typography.paragraphs)).toBeLessThan(Math.min(...typography.roles));
    expect(Math.min(...typography.paragraphs)).toBeGreaterThanOrEqual(16);
    expect(typography.fits).toBe(true);
    if (width === 390 || width === 1440) await work.screenshot({ path: testInfo.outputPath(`work-typography-${width}.png`), animations: 'disabled', style: '[data-site-header] { visibility: hidden; }' });
  }
});

test('direct reading-list response and sitemap agree', async ({ request, page }) => {
  const response = await request.get('/reading-list/');
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('Reading List');
  const sitemap = await request.get('/sitemap.xml');
  expect(await sitemap.text()).toContain('<loc>https://vanshul.com/reading-list/</loc>');
  await visit(page, '/reading-list');
  await expect(page.getByRole('heading', { name: 'From My Shelf' })).toBeVisible();
  await page.getByRole('link', { name: 'Skip to content' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page.locator('#main-content')).toHaveCSS('outline-style', 'none');
});

test('malformed fragments remain usable and direct subpage metadata follows navigation', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await visit(page, '/#%E0%A4%A');
  await expect(page.locator('#home h1')).toBeVisible();
  expect(errors).toEqual([]);
  for (const path of ['/reading-list/', '/blog/the-new-leverage/']) {
    await visit(page, path);
    await expect(page.locator('script[data-route-seo]')).toHaveCount(1);
    if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Toggle mobile menu' }).click();
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page).toHaveTitle('Vanshul Goyal');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://vanshul.com/');
    await expect(page.locator('meta[name="twitter:url"]')).toHaveAttribute('content', 'https://vanshul.com/');
    await expect(page.locator('meta[property^="article:"]')).toHaveCount(0);
    // Only the homepage graph remains; the subpage's structured data is gone.
    await expect(page.locator('script[data-route-seo]')).toHaveCount(1);
    const types = await page.locator('script[data-route-seo]').evaluate(script => {
      const data = JSON.parse(script.textContent);
      return (data['@graph'] ?? [data].flat()).map(node => node['@type']);
    });
    expect(types).toEqual(['WebSite', 'Person', 'ProfilePage']);
  }
  expect(errors).toEqual([]);
});

test('contact controls and blog content fit a 320px viewport', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/#contact', '/blog/the-new-leverage/']) {
    await visit(page, path);
    const surface = path.startsWith('/#') ? page.locator('#contact') : page.locator('article').first().locator('..');
    await expect(surface).toBeVisible();
    for (const target of await surface.locator('h2, h3, button[type="submit"]').all()) {
      await target.scrollIntoViewIfNeeded();
      await expect.poll(() => target.evaluate(element => {
        let opacity = 1;
        for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) opacity *= Number(getComputedStyle(ancestor).opacity);
        return opacity;
      })).toBe(1);
    }
    const outside = await surface.locator('a, button, input, textarea, h1, h2, h3, p').evaluateAll(elements => elements.filter(element => {
      const rect = element.getBoundingClientRect();
      return rect.width && (rect.left < -1 || rect.right > innerWidth + 1 || element.scrollWidth > element.clientWidth + 1);
    }).map(element => ({ tag: element.tagName, text: element.textContent?.slice(0, 70) })));
    expect(outside).toEqual([]);
    await surface.screenshot({ path: testInfo.outputPath(path.startsWith('/#') ? 'contact-320.png' : 'article-320.png') });
  }
});

test('home and skip navigation never outline entire page sections', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/#home');
  const home = page.locator('#home');
  const heading = home.locator('h1');
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'none');
  await expect(home).not.toHaveAttribute('tabindex');
  await expect(home).toHaveCSS('outline-style', 'none');

  await page.getByRole('link', { name: 'Explore My Work', exact: true }).click();
  await expect(page.locator('#projects h2')).toBeFocused();
  if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Toggle mobile menu' }).click();
  const homeLink = page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Home', exact: true });
  await page.keyboard.press('Tab');
  await homeLink.focus();
  await expect(homeLink).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'none');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

  await page.getByRole('contentinfo').getByRole('link', { name: 'Vanshul Goyal', exact: true }).click();
  await expect(heading).toBeFocused();
  await expect(home).toHaveCSS('outline-style', 'none');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await page.keyboard.press('Tab');
  await skip.focus();
  await expect(skip).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page.locator('#main-content')).toHaveCSS('outline-style', 'none');
  await page.screenshot({ path: testInfo.outputPath('home-focus.png'), animations: 'disabled' });
});

test('footer keeps preferences secondary and works at narrow widths', async ({ page }, testInfo) => {
  test.setTimeout(60000);
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 });
  await visit(page, '/');
  const footer = page.getByRole('contentinfo');
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByRole('navigation', { name: 'Footer links' }).getByRole('link')).toHaveCount(4);
  await expect(footer.getByRole('switch', { name: 'Ambient motion' })).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await footer.screenshot({ path: testInfo.outputPath('footer-closed.png') });
  await footer.locator('summary').click();
  const ambient = footer.getByRole('switch', { name: 'Ambient motion' });
  await expect(ambient).toBeVisible();
  await expect(ambient).toBeInViewport({ ratio: 1 });
  await expect(ambient).toBeChecked();
  const switchSize = await ambient.boundingBox();
  expect(switchSize.width).toBeGreaterThan(switchSize.height);
  expect(switchSize.height).toBeLessThanOrEqual(24);
  expect(await ambient.locator('..').evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await ambient.uncheck();
  if (testInfo.project.name === 'mobile') {
    await expect(footer.getByRole('switch', { name: 'Custom cursor' })).toHaveCount(0);
  } else {
    const cursor = footer.getByRole('switch', { name: 'Custom cursor' });
    await expect(cursor).toBeChecked();
    await cursor.uncheck();
  }
  await footer.screenshot({ path: testInfo.outputPath('footer-settings.png') });
  await page.reload();
  await footer.locator('summary').click();
  await expect(ambient).not.toBeChecked();
  if (testInfo.project.name === 'desktop') {
    const cursor = footer.getByRole('switch', { name: 'Custom cursor' });
    await expect(cursor).not.toBeChecked();
    await cursor.check();
  }
  await ambient.check();
  await footer.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(ambient).not.toBeVisible();
  await page.keyboard.press('Enter');
  await expect(ambient).toBeInViewport({ ratio: 1 });
  await page.reload();
  await footer.locator('summary').click();
  await expect(ambient).toBeChecked();
  if (testInfo.project.name === 'desktop') await expect(footer.getByRole('switch', { name: 'Custom cursor' })).toBeChecked();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await footer.locator('summary').click();
  await expect(footer.getByRole('switch', { name: 'Ambient motion' })).toBeDisabled();
  await expect(ambient).not.toBeChecked();
  if (testInfo.project.name === 'desktop') {
    await expect(footer.getByRole('switch', { name: 'Custom cursor' })).toBeDisabled();
    await expect(footer.getByRole('switch', { name: 'Custom cursor' })).not.toBeChecked();
  }
});

for (const reducedMotion of ['reduce', 'no-preference']) {
  test(`section URLs land headings below the header with ${reducedMotion}`, async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.emulateMedia({ reducedMotion });
    for (const id of ['projects', 'about', 'work', 'blog', 'contact']) {
      await visit(page, `/#${id}`);
      await expect.poll(() => page.evaluate(sectionId => {
        const heading = document.querySelector(`#${sectionId} h2`);
        const nav = document.querySelector('[data-site-header]');
        return Math.round(heading.getBoundingClientRect().top - nav.getBoundingClientRect().bottom);
      }, id), { timeout: 10000 }).toBeGreaterThanOrEqual(16);
      await expect.poll(() => page.evaluate(sectionId => {
        return Math.round(document.querySelector(`#${sectionId} h2`).getBoundingClientRect().top - document.querySelector('[data-site-header]').getBoundingClientRect().bottom);
      }, id)).toBeLessThanOrEqual(24);
    }
    await visit(page, '/reading-list');
    if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Toggle mobile menu' }).click();
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Projects', exact: true }).click();
    await expect(page).toHaveURL(/\/#projects$/);
    await expect(page.locator('#projects h2')).toBeFocused();
  });
}

test('mobile menu has no hidden tab stops and supports Escape and focus wrapping', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Mobile menu contract');
  await visit(page, '/');
  const toggle = page.getByRole('button', { name: 'Toggle mobile menu' });
  await expect(page.locator('#primary-menu')).toHaveAttribute('inert', '');
  await page.getByRole('link', { name: 'Vanshul Goyal, home' }).focus();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  await toggle.click();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.locator('#primary-menu')).not.toHaveAttribute('inert');
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
});
test('mobile header floats inside the gutter, fades content above it and taps leave cards unhighlighted', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Phone header and touch contract');
  await visit(page, '/');
  const header = page.locator('[data-site-header]');
  const fade = () => header.evaluate(nav => getComputedStyle(nav, '::after').opacity);
  expect(await fade()).toBe('0');

  const card = page.locator('#work li').first();
  await card.scrollIntoViewIfNeeded();
  await expect.poll(fade).toBe('1');
  const layout = await header.evaluate(nav => {
    const bounds = nav.getBoundingClientRect();
    return {
      left: bounds.left,
      right: innerWidth - bounds.right,
      logoLeft: nav.querySelector('a').getBoundingClientRect().left,
      cardLeft: document.querySelector('#work li').getBoundingClientRect().left,
      fadeTop: bounds.top + parseFloat(getComputedStyle(nav, '::after').top),
    };
  });
  expect(layout.left).toBe(8);
  expect(layout.right).toBe(8);
  expect(Math.abs(layout.logoLeft - layout.cardLeft)).toBeLessThan(2);
  expect(layout.fadeTop).toBe(0);

  const restingBorder = await card.evaluate(element => getComputedStyle(element).borderColor);
  await card.tap({ position: { x: 24, y: 24 } });
  await page.waitForTimeout(300);
  expect(await card.evaluate(element => getComputedStyle(element).borderColor)).toBe(restingBorder);
});
