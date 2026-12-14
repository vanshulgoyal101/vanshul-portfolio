# Testing

The project uses **Vitest** with **React Testing Library** and a **jsdom**
environment. Configuration lives in `vite.config.js` (the `test` block); global
setup lives in [`src/test/setup.js`](../src/test/setup.js).

`npm run check` and CI enforce global coverage floors: 95% statements, 90%
branches, 95% functions and 95% lines. Coverage includes `src` and the
`scripts/lib/*.mjs` build helpers. `npm test` remains the no-coverage
development command. Build entry points are checked through their actual
generated output rather than excluded code being treated as covered.

Build-helper tests run in Vitest's Node environment; helpers needing DOM parsing
construct an explicit `JSDOM` instance. Browser globals are reserved for frontend
tests. The shared motion mock caches each `motion.*` component type, like the
real library: parent rerenders must not remount children, lose focus or reset
their local state. A regression test in `src/test/motionMock.test.jsx` protects
that test-harness invariant.

Dashboard fixtures render inside asynchronous `act`, flushing mocked session
and statistics promises before asserting the loaded view. Deliberately pending
promises remain controllable for loading, cancellation and race tests; no larger
global async timeout is needed to accommodate cold rendering.

Vitest and its V8 coverage adapter are upgraded together (currently 5.1.0).
Use Node 22.22.2+, 24.15+, or 26+; CI uses Node LTS.
jsdom 31 rejects focus on `display: none` elements. Mobile navigation unit
fixtures explicitly show the toggle because mocking `matchMedia` does not apply
CSS media queries. Playwright verifies the actual responsive CSS and focus flow.
The full dependency audit is `npm audit`; production-only is
`npm audit --omit=dev`. Do not expose test/dev servers to untrusted networks.

## Database and accessibility checks

`scripts/database.test.js` runs both checked-in SQL schemas in a fresh in-memory
PGlite PostgreSQL engine. It creates test-only auth roles and an `auth.uid()`
fixture, verifies owner-only aggregate reads (including NULL/non-owner rejection),
anonymous insert bounds, forbidden raw reads/mutations, server-owned timestamp
and identity columns, bounded blog RPCs, and non-destructive schema reapplication.
It makes no production connection. This is SQL behavior coverage, not a test of
Supabase hosting, deployed grants, OAuth configuration, quotas or rate limits.

`e2e/accessibility.spec.js` runs axe-core WCAG 2 A/AA and 2.1 AA checks on desktop
and mobile: home with expanded disclosures, blog index, article, shelf,
missing-route recovery and signed-out dashboard. An additional fabricated owner
session with intercepted API responses covers the year chart, 365 daily values,
scroll containment and owner-state contrast. No real authentication is used.
No rule exclusions are used.
Automated scans do not prove full accessibility; keep the keyboard, focus,
reduced-motion, geometry and screenshot checks alongside them.

Analytics tests isolate the beacon in a VM and capture fake fetch payloads;
database TLS tests use injected CA reads. No secrets or live submissions are
required. Dashboard tests cover promise rejections and out-of-order responses.

### November 2026 coverage baseline

Vitest 5.1: 827 tests in 90 files, 97.63% lines, 93.67% branches, 97.62%
functions and 96.94% statements (`npm run test:coverage`, including build helpers).
The prior 614-test snapshot had 97.02% lines and 92.56% branches. Earlier the same
month it was 487 tests, 85.95% lines and 79.70% branches; in September 2026,
401 tests, 64.93% lines and 65.51% branches. The latest baseline adds shared
publishing/revision contracts, deferred full-text archive search, project stories,
IndexNow, stable motion mocks and performance
regressions on top of the intro gate and deep links in `App`, the decorative
layers' timing, input and cleanup, navigation keyboard and viewport behaviour,
post sharing, dashboard states, the route error fallback and build-helper corner
cases. Two earlier tests
found real bugs (telemetry lifetimes and cursor pointer targets) and fail on
the earlier code.

What stays uncovered is deliberate: the three.js scene in
`Hero/FloatingShape.jsx` (end-to-end pixel checks cover it), animation
callbacks that only run inside real Framer Motion, per-frame canvas physics,
post-unmount guards and defensive branches for input the app never produces.
`scripts/*.mjs` entry points sit outside the coverage config; `verify:build`
checks their output, and the `scripts/lib` helpers are included in coverage.
Do not exclude files merely to inflate the percentage.

WebGL pixel tests wait until the canvas matches its reserved scene dimensions
before capturing. A visible canvas can still have its initial 300x150 dimensions
before renderer measurement. Framing, motion, dragging and offscreen pause remain
asserted, without retry-based success or relaxed pixel bounds.

Portfolio browser fixtures also wait for the route's visible main heading.
The absence of an intro overlay alone does not mean a reduced-motion visit has
finished loading the lazy homepage.

## Running tests

```bash
npm test               # run once
npm run test:watch     # watch mode
npm run test:ui        # Vitest UI (offers to install @vitest/ui, not a dependency)
npm run test:coverage  # coverage report (text + html in coverage/)
```

`coverage/` is git-ignored and excluded from linting.

## Production browser checks

```bash
npx playwright install chromium
npm run build
npm run verify:build
npm run test:e2e
```

`verify:build` parses the final sitemap and requires a matching HTML shell and
canonical URL for every listed route, including the reading list and every
featured project's story page. Each project page must have its exact title,
an `h1` equal to the project title, every story section, a `WebPage` for its
URL plus a `BreadcrumbList` (and no `ProfilePage`, `BlogPosting` or
`Article`), and links to the other stories and back to `/#projects`; the
static homepage must link to every story. It also
fails on an eagerly loaded lazy-only chunk, a fallback link to an unpublished
URL or a missing in-page anchor, and feed items that differ from the published
articles or lack full content. Fonts are checked too: every preloaded font and
every `@font-face` source in the built CSS must exist in `dist/`, and no page
may link a Google Fonts stylesheet. `dist/llms.txt` must exist, start with an
H1 and link the archive, every published article and every project page. Every published page
needs a non-empty title and description that no other page repeats, and an
article's JSON-LD `datePublished`/`dateModified` must equal its
`article:published_time`/`article:modified_time` (modified never before
published). Finally, the gzipped JS and CSS a page loads up front (entry
script, module preloads and stylesheets) must stay within
`FIRST_LOAD_BUDGET_KB` (205 KB; the heaviest page measured 159.8 KB after
the `LazyMotion`/`m.*` integration in December 2026),
so an accidental heavy import fails the build. It also requires the IndexNow
key file at the root of `dist/`. Playwright
starts a production preview on port 4327 and tests desktop and mobile Chromium.
One browser worker keeps WebGL readbacks from competing with canvas, timing
and pointer checks on a shared renderer. Two-worker traces showed multi-second
capture/selector stalls; focused sculpture checks passed with the original
pixel thresholds. This resource isolation changes neither site animation nor
assertions and adds no retries.
The suite covers unique section IDs, heading clearance under the fixed header,
reduced motion, cross-route links, skip-link focus, mobile menu focus and Escape,
project cards opening their story pages from the keyboard (and the story
pages' "More projects" and "All projects" links), image loading, and the absence of 3D requests on mobile
and reduced-motion visits. Hero checks measure shared gutters and first-viewport
project visibility across six viewport sizes. Desktop WebGL checks at 1025, 1440,
and 1920px sample screenshot pixels for a nonblank, contained sculpture, compare
frames during animation and dragging, and verify off-screen pausing.
External requests are blocked in browser tests; this does not verify live
analytics, contact submission, or authenticated services.

`e2e/archive.spec.js` exercises text/topic filtering, announced counts,
no-results recovery, keyboard order, clear/focus restoration, overflow,
axe checks and navigation to a result on both browser projects. A
JavaScript-disabled test verifies every authored post remains discoverable.
Unit tests cover literal punctuation, accent folding, matching every query
word and preservation of ordering. Publishing tests compare the build and
browser readers for every real post, reject malformed frontmatter and revision
dates, and preserve dollar-sign sequences in prerendered metadata.
Both archive browser projects additionally set and measure an exact 320px
viewport, check every filter control's bounds and exercise combined filtering
and article navigation at that width.

Footer checks exercise enabled defaults, saved on/off choices across reloads,
pointer and keyboard opening, settings fully inside the viewport, and reduced
motion overrides. Other browser checks explicitly save an ambient-motion opt-out
to isolate their layout and canvas measurements.

`e2e/rocket.spec.js` launches the real floating rocket twice using pointer
coordinates (the target intentionally never stops floating), samples canvas
pixels to verify colored smoke, checks About focus/header clearance, and waits
for the canvas to clear and the rocket to return. Smoke uses its original
frame-based fade; software rendering can take longer than a hardware browser.
Pixel readbacks stop after evidence is captured to avoid slowing every frame.
The rocket is a native button. Additional browser coverage activates it with Enter
and Space while 2D canvas contexts return null, requiring About focus without
uncaught errors. Unit tests interrupt the shake, takeoff, and pending reset to
verify all timers/frames are cancelled and late animation promises do no work.

Portfolio browser checks cover malformed hashes, direct generated-subpage entry
followed by Home navigation (canonical, title, Twitter URL, no stale route schema
or article tags), and 320px contact/article bounds. Screenshot checks wait for
scroll-reveal content to become fully opaque rather than equating DOM visibility
with painted content.

`e2e/boot.spec.js` checks visible multilingual greetings through Welcome, the
centered Projects text, inert content and scroll-lock release, About deep links
after the intro, no replay on internal navigation or reload, and reduced-motion
bypass.
It captures greeting and revealed-page screenshots on desktop and mobile.

`e2e/article.spec.js` opens a long article, follows its "On this page" links
and direct `#section` URLs, and requires each heading to land below the fixed
header. Without JavaScript, it checks that the prerendered article keeps the
same contents list and working anchors.
It also tests section permalink focus, 44px targets, keyboard activation and
reloads; mocked share-sheet failure with a canonical clipboard fallback; and
the absence of an article opacity reveal under reduced motion.

`e2e/contact.spec.js` stalls a mocked submission, waits for the real 15-second
timeout, checks draft preservation and persistent accessible
feedback, then explicitly retries. It does not send a real message. Hook tests
also deliver stale responses during a newer request and verify unmount cleanup.

`e2e/shelf.spec.js` covers the homepage shelf card, separate Books and Essays
collections, source link semantics and target sizes, collection hash navigation
and reloads, and the return to Writings. A 1440/768/390/320px matrix checks text
bounds and horizontal overflow and captures full-page screenshots. External essay
destinations are asserted from the curated data, not loaded by these tests.

Homepage and selected-work screenshots are written under `test-results/` for
visual inspection. Failures retain screenshots and traces. These are not pixel
baseline comparisons. CI runs the dependency audit, lint, unit tests, the
build, build verification, and browser tests before uploading the Pages
artifact.

## Layout & conventions

- Tests are colocated with the code they cover, named `*.test.js` / `*.test.jsx`.
- Pure functions and hooks are tested directly; components are rendered with
  Testing Library and asserted via accessible queries where practical.
- `globals: true` means `describe`/`it`/`expect`/`vi` are available without
  imports (they are still imported explicitly in most files for clarity). The
  ESLint test override provides the matching globals.

## Global setup (`src/test/setup.js`)

- Registers `@testing-library/jest-dom` matchers and runs `cleanup()` after each
  test.
- **Mocks `framer-motion`** globally: `motion.*` render as plain DOM elements and
  `AnimatePresence` renders children immediately. This removes animation timing
  from tests (real exit animations otherwise keep nodes mounted and make removal
  assertions flaky). Real hooks such as `useScroll`/`useSpring` are preserved via
  `importOriginal`.
- Stubs browser APIs jsdom lacks: `matchMedia`, `IntersectionObserver`,
  `ResizeObserver`, `Element.scrollIntoView`, and `window.scrollTo`.
- **`matchMedia` is re-installed before *every* test** (via a `beforeEach`), so a
  prior test's `vi.restoreAllMocks()` can never leave it returning `undefined` —
  which would otherwise crash `matchMedia`-dependent components such as
  `Magnetic` on the next render.

## Useful gotcha

Because `css: true` lets jsdom apply styled-components styles, an element that is
`display: none` at the current viewport (e.g. the mobile menu button on desktop)
can compute an **empty accessible name**, so `getByRole('button', { name })`
won't find it. Query such elements by attribute instead:

```javascript
container.querySelector('button[aria-label="Toggle mobile menu"]');
```

## What is covered

| Area | Files |
| ---- | ----- |
| App routing, redirects, footer on every route, lazy pages, a failed page replaced by `RouteError` and cleared by navigation | `src/App.test.jsx` |
| Homepage sections | `src/components/{Hero,Projects,About,Work,Contact}/*.test.jsx`, `src/components/Blog/{Blog,BlogCard,ReadingList}.test.jsx` |
| Shared primitives: section/page headers, page layout landmark, buttons and links | `src/components/ui/*.test.jsx` |
| Editorial post list (titles, dates, facts) | `src/components/Blog/PostList.test.jsx` |
| Pages: archive (year groups, feed link), article (byline, contents, author card, related, 404 state), shelf, project stories (every section, links, metadata, JSON-LD, unknown-id 404), 404, dashboard | `src/pages/*.test.jsx` |
| Navigation (scroll-spy, route-aware active item, mobile menu) and footer settings | `src/components/Navigation/Navigation.test.jsx`, `src/components/SiteFooter.test.jsx`, `src/components/CursorToggle.test.jsx` |
| Toasts (API, auto-dismiss, live region, close button) | `src/components/Toast/ToastProvider.test.jsx` |
| Contact form (validation, focus to first invalid field, submission) | `src/components/Contact/Contact.test.jsx`, `src/hooks/useContactForm.test.jsx` |
| Hooks: SEO tags, idle, view counts | `src/hooks/{useSeo,useIdle,useBlogViews}.test.jsx` |
| Blog data: loader, frontmatter, content integrity, sorting/related/date formatting/year grouping, headings and ids | `src/utils/{blogLoader,blogPostLoader,frontmatter,blogUtils,articleHeadings}.test.*`, `src/blogs/blogContent.test.js` |
| Dates and SEO values (timezone-independent) | `src/utils/seoValues.test.js`, `src/seo.test.js` |
| View counting (unconfigured and fake-client paths) | `src/utils/blogViews.test.js`, `src/utils/blogViews.configured.test.js` |
| Lazy Supabase client (unconfigured, created once and shared, retry after a failed load) | `src/lib/supabaseClient.test.js` |
| Analytics beacon and dashboard data shaping | `src/utils/analyticsBeacon.test.js`, `src/utils/dashboardData.test.js`, `src/components/Analytics.test.jsx` |
| Scrolling, cursor preference and magnetic maths | `src/utils/{scrollToSection,cursorPreference,magnetic}.test.js` |
| Decorative elements (boot greeting, rocket, smoke, starfield, cursor, magnetic) | `src/components/FunElements/*.test.jsx`, `src/components/BackgroundElements.test.jsx` |
| Constants (routes, site config, blog copy, motion variants, project stories: one page per featured project, unique titles/descriptions, HERC limits, no private terms) | `src/constants/*.test.js` |
| Error boundary (`resetKey` included), page-level `RouteError` and its once-a-minute reload guard | `src/components/ErrorBoundary.test.jsx`, `src/components/RouteError.test.jsx`, `src/utils/routeRetry.test.js` |
| Build pipeline: frontmatter/escaping, tags, update dates, sitemap and index, RSS, llms.txt, IndexNow change detection, structured data, prerendered content, database config | `scripts/lib/*.test.js` |
| SQL schema and authorization in PGlite | `scripts/database.test.js` |
| Browser contracts (layout, a11y, rocket, boot, article, shelf, project stories) | `e2e/*.spec.js` |

Hero unit tests cover idle and media-preference gates, including preference
changes and listener cleanup. Its real WebGL scene is covered by the production
browser checks above. Ambient canvases are covered for lifecycle and cleanup;
their visuals are verified in the browser.

## Adding tests

1. Create `*.test.jsx` next to the module.
2. For components that need routing, wrap them in `<MemoryRouter>`; for anything
   using toasts, wrap in `<ToastProvider>`.
3. Prefer accessible queries (`getByRole`, `getByText`, `getByLabelText`); fall
   back to attribute queries only when necessary (see the gotcha above).
