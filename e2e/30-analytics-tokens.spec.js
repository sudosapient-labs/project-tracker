import zlib from 'node:zlib';
import { expect, test } from '@playwright/test';

/* The one-time tokens in emailed links never reach PostHog. Analytics run only on the live site, so
   the page is opened at its address, with every request answered here: the app's from the test
   server, PostHog's by a stand-in that turns on all it can record. Nothing goes out. */
const LIVE = 'https://tracker.sudosapient.dev';
const TOKEN = 'S3cretOneTimeToken_abc-123';

const unzip = buf => (buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf);
/* All text in a request body, with the compressed parts of a replay unpacked. */
function readable(v) {
  if (typeof v === 'string') return v.startsWith('\x1f\x8b') ? unzip(Buffer.from(v, 'latin1')).toString() : v;
  if (Array.isArray(v)) return v.map(readable);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, readable(x)]));
  return v;
}

async function liveSite(browser, baseURL, { sessionDelay = 0 } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  // PostHog drops what a driven browser sends.
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined });
  });
  const sent = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === LIVE) {
      if (url.pathname === '/api/auth/session') await new Promise(r => setTimeout(r, sessionDelay));
      const response = await route.fetch({ url: baseURL + url.pathname + url.search }).catch(() => null);
      return response ? route.fulfill({ response }).catch(() => {}) : route.abort().catch(() => {});
    }
    if (!url.hostname.endsWith('.posthog.com')) return route.abort();
    const raw = route.request().postDataBuffer();
    let body = null;
    if (raw) {
      const text = unzip(raw).toString();
      try {
        body = readable(JSON.parse(text));
      } catch {
        body = text;
      }
    }
    sent.push({ path: url.pathname, url: url.href, body });
    const json = url.pathname.endsWith('/config')
      ? {
          supportedCompression: ['gzip-js'],
          hasFeatureFlags: true,
          autocapture_opt_out: false,
          heatmaps: true,
          capturePerformance: { network_timing: true, web_vitals: true },
          sessionRecording: { endpoint: '/s/', consoleLogRecordingEnabled: true, networkPayloadCapture: { recordBody: true, recordHeaders: true } },
          logs: { captureConsoleLogs: true },
        }
      : { status: 1, flags: {}, featureFlags: {} };
    await route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await context.newPage();
  return { context, page, sent };
}

const events = sent => sent.flatMap(s => s.body?.batch || s.body || []).filter(e => e?.event);
const text = sent => JSON.stringify(sent);

/* Do what makes PostHog send each kind of thing, then wait until it has. */
async function useAndSend(page, sent, route) {
  await page.mouse.move(200, 200);
  await page.mouse.click(200, 200);
  await page.evaluate(() => console.warn('a line for the log at', location.href));
  await expect
    .poll(() => events(sent).some(e => e.event === '$pageview' && e.properties.$current_url.endsWith(`#${route}/hidden`)), { timeout: 20_000 })
    .toBe(true);
  await expect.poll(() => sent.map(s => s.path), { timeout: 20_000 }).toEqual(expect.arrayContaining(['/flags/', '/s/']));
  await expect.poll(() => events(sent).some(e => e.event === '$$heatmap'), { timeout: 20_000 }).toBe(true);
  await expect.poll(() => text(sent).includes('a line for the log'), { timeout: 20_000 }).toBe(true);
}

test('a link opened while the session is slow to answer: its token is not sent', async ({ browser, baseURL }) => {
  const { context, page, sent } = await liveSite(browser, baseURL, { sessionDelay: 4000 });
  await page.goto(`${LIVE}/#invite/${TOKEN}`);
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await useAndSend(page, sent, 'invite');
  expect(text(sent)).not.toContain(TOKEN);
  // The route is kept, also in what PostHog stored when the page opened.
  const flags = sent.find(s => s.path === '/flags/').body;
  expect(flags.person_properties.$initial_current_url).toBe(`${LIVE}/#invite/hidden`);
  expect(events(sent).find(e => e.event === '$pageview').properties.$session_entry_url).toBe(`${LIVE}/#invite/hidden`);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(TOKEN);
  await context.close();
});

test('an emailed link opened in a tab that has the app open: its token is not sent', async ({ browser, baseURL }) => {
  const { context, page, sent } = await liveSite(browser, baseURL);
  await page.goto(LIVE);
  await expect.poll(() => sent.some(s => s.path === '/flags/')).toBe(true);
  await page.evaluate(h => (location.hash = h), `reset/${TOKEN}`);
  await useAndSend(page, sent, 'reset');
  expect(text(sent)).not.toContain(TOKEN);
  await context.close();
});
