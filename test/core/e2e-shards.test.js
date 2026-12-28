import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHARDS, shardConfig } from '../../e2e/shards.js';

const specs = fs
  .readdirSync('e2e')
  .filter(f => f.endsWith('.spec.js'))
  .map(f => f.replace('.spec.js', ''));
const names = globs => (globs || []).map(g => g.replace('**/', '').replace('.spec.js', ''));
const runs = name => {
  const { testMatch, testIgnore } = shardConfig(name);
  return testMatch ? names(testMatch) : specs.filter(s => !names(testIgnore).includes(s));
};

describe('the parts CI runs the e2e suite in', () => {
  it('names only specs that exist', () => {
    for (const s of Object.values(SHARDS)) for (const n of [...s.first, ...(s.specs || [])]) expect(specs).toContain(n);
  });

  it('runs every spec, and only the shared first journeys more than once', () => {
    const all = Object.keys(SHARDS).flatMap(runs);
    expect([...new Set(all)].sort()).toEqual([...specs].sort());
    const shared = new Set(Object.values(SHARDS).flatMap(s => s.first));
    expect(all.filter((n, i) => all.indexOf(n) !== i && !shared.has(n))).toEqual([]);
  });

  it('runs the phone checks in one part, and everything when no part is named', () => {
    expect(Object.keys(SHARDS).filter(n => shardConfig(n).phone)).toEqual(['phone']);
    expect(shardConfig(undefined)).toEqual({ phone: true });
    expect(() => shardConfig('nope')).toThrow(/Unknown E2E_SHARD/);
  });

  it('has a CI job for each part', () => {
    const matrix = fs.readFileSync('.github/workflows/ci.yml', 'utf8').match(/shard: \[(.+)\]/)[1];
    expect(matrix.split(', ')).toEqual(Object.keys(SHARDS));
  });
});
