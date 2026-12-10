import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../vite.config.js';
import { PROJECT_ICONS } from '../../packages/client/values.js';

/* The app draws icons from `virtual:icons`, which the lucide-subset plugin in vite.config.js builds
   from the installed Lucide. A name it leaves out (a Lucide rename, a list kept outside src/) draws
   as a blank square, so check the module the build really gets. */
const plugin = config.plugins.find(p => p.name === 'lucide-subset');
const source = plugin.load('\0virtual:icons');
const ICONS = JSON.parse(source.replace(/^export const ICONS = /, '').replace(/;$/, ''));

const walk = dir =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.js$/.test(e.name) ? [p] : [];
  });

describe('bundled Lucide icons', () => {
  it('include every project and team icon people can pick, so saved icons still draw', () => {
    expect(PROJECT_ICONS.filter(n => !ICONS[n])).toEqual([]);
  });

  it('include every icon the app names with ic(...)', () => {
    const text = walk(path.resolve('src'))
      .map(f => fs.readFileSync(f, 'utf8'))
      .join('\n');
    const named = [...new Set([...text.matchAll(/\bic\(\s*['"`]([a-z0-9-]+)['"`]/g)].map(m => m[1]))];
    expect(named.length).toBeGreaterThan(50);
    expect(named.filter(n => !ICONS[n])).toEqual([]);
  });

  it('are svg children markup', () => {
    expect(ICONS.globe).toMatch(/^<circle [^>]*\/>/);
    expect(ICONS.globe).not.toContain('<svg');
  });
});
