import { describe, expect, it } from 'vitest';
import './dom-stub.js';
import { initials } from '../../src/core/utils.js';

describe('avatar initials', () => {
  it('takes the first letter of the first two words', () => {
    expect(initials('Janith N Reddy')).toBe('JN');
    expect(initials('gokul krishnan')).toBe('gk');
  });
  it('skips words that start with a bracket or other symbol', () => {
    expect(initials('S (Ops)')).toBe('S');
    expect(initials('Sam (Design) Lee')).toBe('SL');
  });
  it('copes with extra spaces and no name', () => {
    expect(initials('  Ada   Lovelace ')).toBe('AL');
    expect(initials('')).toBe('');
    expect(initials(undefined)).toBe('');
  });
});
