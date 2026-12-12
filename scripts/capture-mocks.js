/* Screenshots of the key screens, for design review (docs/redesign-mocks/).

   Seeds a throwaway demo workspace, serves the built app on 127.0.0.1 and photographs each screen on
   a desktop and a phone, in the light and dark themes.

   pnpm build && node scripts/capture-mocks.js <out-dir>                                  */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';

const out = path.resolve(process.argv[2] || 'docs/redesign-mocks/after');
const port = process.env.MOCKS_PORT || '8796';
const base = `http://127.0.0.1:${port}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'mocks-'));
const env = {
  ...process.env,
  NODE_ENV: 'development',
  SERVE_STATIC: 'true',
  HOST: '127.0.0.1',
  PORT: port,
  APP_URL: base,
  DATABASE_PATH: path.join(data, 'db.sqlite'),
  UPLOAD_DIR: path.join(data, 'uploads'),
  DISABLE_RATE_LIMIT: 'true',
  CLERK_SECRET_KEY: '',
  CLERK_PUBLISHABLE_KEY: '',
};

const run = (args, opts = {}) =>
  new Promise((resolve, reject) => {
    const p = spawn(process.execPath, args, { env, stdio: 'inherit', ...opts });
    p.on('exit', code => (code ? reject(new Error(`${args.join(' ')} exited ${code}`)) : resolve()));
  });

await run(['server/scripts/seed-demo.js']);
const server = spawn(process.execPath, ['server/index.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
for (let i = 0; ; i++) {
  try {
    if ((await fetch(`${base}/api/health`)).ok) break;
  } catch {
    /* not up yet */
  }
  if (i > 100) throw new Error('server did not start');
  await new Promise(r => setTimeout(r, 200));
}

const SCREENS = [
  { name: 'home', hash: 'home' },
  { name: 'projects', hash: 'projects' },
  { name: 'board', hash: 'project/web/board' },
  { name: 'list', hash: 'project/web/list' },
  { name: 'table', hash: 'project/web/table' },
  { name: 'task', hash: 'project/web/board', task: true },
  { name: 'inbox', hash: 'inbox' },
  { name: 'settings', hash: 'settings/appearance' },
];
const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const settle = page => page.waitForLoadState('networkidle').then(() => page.waitForTimeout(700));
try {
  for (const [dev, opts] of Object.entries(DEVICES))
    for (const scheme of ['dark', 'light']) {
      const ctx = await browser.newContext({ ...opts, colorScheme: scheme, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const shot = async name => {
        // Toasts (signed in, time zone set) come and go, and a resting pointer leaves a hover:
        // keep both out of the pictures.
        if (!opts.isMobile) await page.mouse.move(opts.viewport.width - 2, opts.viewport.height - 2);
        await page.evaluate(() => document.querySelectorAll('#toasts > *').forEach(t => t.remove()));
        await page.screenshot({ path: path.join(out, `${name}-${dev}-${scheme}.png`) });
      };
      await page.goto(base + '/');
      await page.waitForSelector('#l-email');
      await settle(page);
      await shot('signin');
      await page.fill('#l-email', 'hello@sudosapient.dev');
      await page.fill('#l-pw', process.env.DEMO_PASSWORD || 'sapient-demo-123');
      await page.click('#login-btn');
      await page.waitForSelector('.main, main', { timeout: 20000 });
      for (const s of SCREENS) {
        await page.evaluate(h => (location.hash = h), s.hash);
        await settle(page);
        if (s.task) {
          await page
            .locator('.kcard')
            .first()
            .click({ position: { x: 24, y: 14 } });
          await page.waitForSelector('.drawer');
          await settle(page);
        }
        await shot(s.name);
        if (s.task) await page.keyboard.press('Escape');
      }
      await ctx.close();
    }
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.info(`Saved screenshots to ${out}`);
