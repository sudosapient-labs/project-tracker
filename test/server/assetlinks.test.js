/* /.well-known/assetlinks.json for the Android app, apple-app-site-association for the iOS app,
   and every other /.well-known path a 404 rather than the app's HTML, with and without static serving. */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../server/config.js';
import { setup } from './helpers.js';

const A = Array.from({ length: 32 }, (_, i) => (i * 7 + 16).toString(16).toUpperCase().padStart(2, '0')).join(':');
const B = Array.from({ length: 32 }, () => 'AB').join(':');
const ANDROID = { ANDROID_PACKAGE_NAME: 'dev.sudosapient.app', ANDROID_CERT_FINGERPRINTS: A };
const IOS = { IOS_BUNDLE_ID: 'dev.sudosapient.app', IOS_TEAM_ID: 'A1B2C3D4E5' };

/* A built client to serve: what `pnpm build` leaves in dist/, reduced to what the fallback needs. */
function staticDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-static-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Sudo Sapient</title>');
  fs.writeFileSync(path.join(dir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  return { SERVE_STATIC: 'true', STATIC_DIR: dir };
}
const get = (t, url, method = 'GET') => t.app.request(url, { method });
const statement = (pkg, fps) => [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fps },
  },
];

describe('assetlinks.json', () => {
  for (const [name, env] of [
    ['without static serving', {}],
    ['with static serving', staticDir()],
  ])
    describe(name, () => {
      it('is a 404, not the app, while the Android app is not configured', async () => {
        for (const partial of [{}, { ANDROID_PACKAGE_NAME: 'dev.sudosapient.app' }, { ANDROID_CERT_FINGERPRINTS: A }]) {
          const res = await get(setup({ ...env, ...partial }), '/.well-known/assetlinks.json');
          expect(res.status).toBe(404);
          expect(res.headers.get('content-type')).toMatch(/^application\/json/);
          expect(await res.json()).toEqual({ error: 'Not found.' });
        }
      });

      it('lists the package and its signing certificate, without a session, redirect or long cache', async () => {
        const res = await get(setup({ ...env, ...ANDROID }), '/.well-known/assetlinks.json');
        expect(res.status).toBe(200);
        expect(res.headers.get('location')).toBeNull();
        expect(res.headers.get('content-type')).toMatch(/^application\/json/);
        expect(res.headers.get('cache-control')).toBe('no-cache');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(await res.json()).toEqual(statement('dev.sudosapient.app', [A]));
      });

      it('answers HEAD like GET', async () => {
        const t = setup({ ...env, ...ANDROID });
        const res = await get(t, '/.well-known/assetlinks.json', 'HEAD');
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toMatch(/^application\/json/);
        expect((await get(t, '/.well-known/other', 'HEAD')).status).toBe(404);
      });

      it('every other /.well-known path is a 404, never index.html', async () => {
        const t = setup({ ...env, ...ANDROID });
        for (const url of [
          '/.well-known',
          '/.well-known/',
          '/.well-known/x',
          '/.well-known/apple-app-site-association',
          '/.well-known/assetlinks.json/',
          '/.well-known/a/b.json',
        ])
          for (const method of ['GET', 'HEAD']) {
            const res = await get(t, url, method);
            expect(res.status, `${method} ${url}`).toBe(404);
            expect(res.headers.get('content-type'), `${method} ${url}`).not.toMatch(/html/);
          }
        expect((await t.app.request('/.well-known/assetlinks.json', { method: 'POST' })).status).toBe(404);
      });
    });

  it('serves several fingerprints, upper case, trimmed and without repeats', async () => {
    const t = setup({ ANDROID_PACKAGE_NAME: ' dev.sudosapient.app ', ANDROID_CERT_FINGERPRINTS: ` ${A.toLowerCase()} ,${B}, ${A} ,` });
    const res = await get(t, '/.well-known/assetlinks.json');
    expect(await res.json()).toEqual(statement('dev.sudosapient.app', [A, B]));
  });

  it('a malformed package name or fingerprint stops the server from starting', () => {
    const bad = [
      { ANDROID_PACKAGE_NAME: 'sudosapient' },
      { ANDROID_PACKAGE_NAME: 'dev.sudosapient.app/' },
      { ANDROID_PACKAGE_NAME: 'dev.1app' },
      { ANDROID_PACKAGE_NAME: 'dev sudosapient.app' },
      { ANDROID_CERT_FINGERPRINTS: A.slice(3) },
      { ANDROID_CERT_FINGERPRINTS: `${A}:00` },
      { ANDROID_CERT_FINGERPRINTS: A.replace(/:/g, '') },
      { ANDROID_CERT_FINGERPRINTS: A.replace('1', 'G') },
      { ANDROID_CERT_FINGERPRINTS: `${A},nope` },
      { ANDROID_CERT_FINGERPRINTS: ' , ' },
    ];
    for (const env of bad) expect(() => setup({ ...ANDROID, ...env }), JSON.stringify(env)).toThrow(/ANDROID_(PACKAGE_NAME|CERT_FINGERPRINTS) must be/);
    expect(loadConfig({ NODE_ENV: 'test' }).android).toEqual({ packageName: '', fingerprints: [] });
  });
});

describe('apple-app-site-association', () => {
  for (const [name, env] of [
    ['without static serving', {}],
    ['with static serving', staticDir()],
  ])
    describe(name, () => {
      it('is a 404, not the app, while the iOS app is not configured', async () => {
        for (const partial of [{}, { IOS_BUNDLE_ID: 'dev.sudosapient.app' }, { IOS_TEAM_ID: 'A1B2C3D4E5' }]) {
          const res = await get(setup({ ...env, ...partial }), '/.well-known/apple-app-site-association');
          expect(res.status).toBe(404);
          expect(res.headers.get('content-type')).toMatch(/^application\/json/);
          expect(await res.json()).toEqual({ error: 'Not found.' });
        }
      });

      it('lists the Team ID and bundle id, without a session, redirect or long cache', async () => {
        const res = await get(setup({ ...env, ...IOS }), '/.well-known/apple-app-site-association');
        expect(res.status).toBe(200);
        expect(res.headers.get('location')).toBeNull();
        expect(res.headers.get('content-type')).toMatch(/^application\/json/);
        expect(res.headers.get('cache-control')).toBe('no-cache');
        expect(res.headers.get('set-cookie')).toBeNull();
        expect(await res.json()).toEqual({
          applinks: { apps: [], details: [{ appIDs: ['A1B2C3D4E5.dev.sudosapient.app'], components: [{ '/': '/*' }] }] },
          webcredentials: { apps: ['A1B2C3D4E5.dev.sudosapient.app'] },
        });
      });

      it('answers HEAD like GET', async () => {
        const t = setup({ ...env, ...IOS });
        const res = await get(t, '/.well-known/apple-app-site-association', 'HEAD');
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toMatch(/^application\/json/);
      });
    });

  it('serves the Team ID in upper case, trimmed', async () => {
    const t = setup({ IOS_BUNDLE_ID: ' dev.sudosapient.app ', IOS_TEAM_ID: ' a1b2c3d4e5 ' });
    const res = await get(t, '/.well-known/apple-app-site-association');
    expect((await res.json()).webcredentials.apps).toEqual(['A1B2C3D4E5.dev.sudosapient.app']);
  });

  it('a malformed bundle id or Team ID stops the server from starting', () => {
    const bad = [
      { IOS_BUNDLE_ID: 'sudosapient' },
      { IOS_BUNDLE_ID: 'dev.sudosapient.app/' },
      { IOS_BUNDLE_ID: 'dev.sudo_sapient.app' },
      { IOS_TEAM_ID: 'SHORT' },
      { IOS_TEAM_ID: 'A1B2C3D4E5X' },
      { IOS_TEAM_ID: 'A1B2-C3D4E' },
    ];
    for (const env of bad) expect(() => setup({ ...IOS, ...env }), JSON.stringify(env)).toThrow(/IOS_(BUNDLE_ID|TEAM_ID) must be/);
    expect(loadConfig({ NODE_ENV: 'test' }).ios).toEqual({ bundleId: '', teamId: '' });
    expect(loadConfig({ NODE_ENV: 'test', IOS_BUNDLE_ID: 'dev.sudosapient.app-test', IOS_TEAM_ID: 'A1B2C3D4E5' }).ios).toEqual({
      bundleId: 'dev.sudosapient.app-test',
      teamId: 'A1B2C3D4E5',
    });
  });
});

describe('static serving around /.well-known', () => {
  it('real files and client-side routes still get the app', async () => {
    const t = setup({ ...staticDir(), ...ANDROID });
    const page = await get(t, '/');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<title>Sudo Sapient</title>');
    const route = await get(t, '/projects/abc');
    expect(route.status).toBe(200);
    expect(route.headers.get('content-type')).toMatch(/^text\/html/);
    // A path that only starts like .well-known is an ordinary client-side route.
    expect((await get(t, '/.well-knownx')).headers.get('content-type')).toMatch(/^text\/html/);
    const file = await get(t, '/favicon.svg');
    expect(file.status).toBe(200);
    expect(await file.text()).toContain('<svg');
  });
});
