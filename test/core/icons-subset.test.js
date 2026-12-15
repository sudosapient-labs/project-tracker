import { describe, expect, it } from 'vitest';
import { lucideSubset } from '../../vite.config.js';
import { PROJECT_ICONS } from '../../packages/client/values.js';

/* What the build bundles as `virtual:icons` (src/core/icons.js reads it for ic()). */
const bundled = () => {
  const plugin = lucideSubset();
  const id = plugin.resolveId('virtual:icons');
  const code = plugin.load(id);
  return JSON.parse(code.replace(/^export const ICONS = /, '').replace(/;$/, ''));
};

describe('virtual:icons', () => {
  const icons = bundled();

  it('bundles every project icon a person can pick, though they are named outside src/', () => {
    for (const name of PROJECT_ICONS) expect(icons[name], name).toMatch(/^<(path|circle|rect|line|polyline|polygon|ellipse) /);
    // These three are named only in packages/client/values.js.
    for (const name of ['rocket', 'briefcase', 'zap']) expect(icons[name], name).toBeTruthy();
  });

  it('keeps names Lucide renamed (kept as aliases) working', () => {
    for (const name of ['circle-alert', 'trash-2', 'building-2', 'home', 'filter']) expect(icons[name], name).toBeTruthy();
  });

  it('renders the svg children only, without the <svg> wrapper or React keys', () => {
    expect(icons.check).toBe('<path d="M20 6 9 17l-5-5"/>');
    for (const markup of Object.values(icons)) {
      expect(markup).not.toMatch(/<svg|key=/);
    }
  });
});
