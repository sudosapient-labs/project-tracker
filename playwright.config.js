import { defineConfig, devices } from '@playwright/test';

const port = process.env.E2E_PORT || '8790';

/* CI runs the suite as these groups in parallel, each on its own server and database (E2E_GROUP, see
   .github/workflows/ci.yml). `rest` is every journey no other group names, so a new spec always runs.
   Each group starts with 01-auth and 05-settings: they make the workspace and set the owner's final
   password. Without E2E_GROUP everything runs, in order. */
const SETUP = ['01-auth', '05-settings'];
const GROUPS = {
  // 10-bots reads the owner's name as 08-xss leaves it.
  pwa: ['06-', '08-', '09-', '10-'],
  audit: ['12-'],
  sync: ['11-', '13-', '14-', '15-', '16-', '17-'],
};
const group = process.env.E2E_GROUP;
if (group && !GROUPS[group] && !['rest', 'phone'].includes(group)) throw new Error(`Unknown E2E_GROUP "${group}".`);
const specs = prefixes => prefixes.map(p => `**/e2e/${p}*.spec.js`);
const journeys = GROUPS[group]
  ? { testMatch: specs([...SETUP, ...GROUPS[group]]) }
  : group === 'rest'
    ? { testIgnore: ['phone/**', ...specs(Object.values(GROUPS).flat())] }
    : group === 'phone'
      ? { testMatch: specs(['01-auth']) }
      : { testIgnore: 'phone/**' };

export default defineConfig({
  testDir: 'e2e',
  // The journeys share one workspace (the first account owns it), so they run in order.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // Journeys are long and multi-step; leave headroom for slow or busy CI machines.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'node e2e/serve.js', url: `http://127.0.0.1:${port}/api/health`, reuseExistingServer: false, stdout: 'pipe' },
  projects: [
    // The journeys, on a desktop browser.
    { name: 'chromium', ...journeys, use: { ...devices['Desktop Chrome'] } },
    // Phone checks (e2e/phone/): touch, the Back button, layouts at phone widths. They sign in to the
    // workspace the journeys made, so they run after them (`--no-deps` with 01-auth to run them alone).
    ...(!group || group === 'phone' ? [{ name: 'phone', testDir: 'e2e/phone', dependencies: ['chromium'], use: { ...devices['Pixel 7'] } }] : []),
  ],
});
