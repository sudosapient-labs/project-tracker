/* What the URL hash says to open: a page, the task open over it, or a copied link. */
import { describe, expect, it } from 'vitest';
import { TOKEN_ROUTES, hideLinkTokens, isTokenHash, parseHash, tokenHash, withTask } from '../../src/core/links.js';

describe('parseHash', () => {
  it('reads a page', () => {
    expect(parseHash('#project/web/list')).toEqual({ page: 'project/web/list', task: null, file: null });
    expect(parseHash('')).toEqual({ page: '', task: null, file: null });
  });
  it('reads the task open over a page', () => {
    expect(parseHash('#project/web/list?task=WEB-12')).toEqual({ page: 'project/web/list', task: 'WEB-12', file: null });
    expect(parseHash('settings?task=WEB-1')).toEqual({ page: 'settings', task: 'WEB-1', file: null });
  });
  it('reads a copied task or file link, which names no page', () => {
    expect(parseHash('#task/WEB-12')).toEqual({ page: '', task: 'WEB-12', file: null });
    expect(parseHash('#file/f_1')).toEqual({ page: '', task: null, file: 'f_1' });
  });
  it('drops what cannot be decoded, and an empty key', () => {
    expect(parseHash('#task/%E0%A4%A')).toEqual({ page: '', task: null, file: null });
    expect(parseHash('#home?task=')).toEqual({ page: 'home', task: null, file: null });
  });
  it('is undone by withTask', () => {
    for (const [page, key] of [
      ['project/web/board', 'WEB-12'],
      ['home', 'A B&C?'],
      ['mytasks', null],
    ])
      expect(parseHash('#' + withTask(page, key))).toEqual({ page, task: key, file: null });
    expect(withTask('home', null)).toBe('home');
  });
});

describe('links with a one-time token', () => {
  it('have the token hidden and the route kept', () => {
    for (const route of TOKEN_ROUTES) {
      const hash = tokenHash(route, 'S3cret_tok-en');
      expect(isTokenHash(hash)).toBe(true);
      expect(hideLinkTokens(`https://app.test/${hash}`)).toBe(`https://app.test/#${route}/hidden`);
      expect(hideLinkTokens(`at https://app.test/${encodeURIComponent(hash)} (x)`)).toBe(`at https://app.test/%23${route}%2Fhidden (x)`);
      expect(hideLinkTokens(`/api/auth/${route}/S3cret_tok-en`)).toBe(`/api/auth/${route}/hidden`);
    }
  });
  it('are the only ones changed', () => {
    for (const url of [
      'https://app.test/#project/web/list?task=WEB-12',
      'https://app.test/#settings/password',
      'https://app.test/#inbox',
      '/api/auth/session',
    ]) {
      expect(hideLinkTokens(url)).toBe(url);
      expect(isTokenHash(url.slice(url.indexOf('#')))).toBe(false);
    }
  });
  it('cannot be made for a route that is not listed, which analytics would send', () => {
    expect(() => tokenHash('magic', 'x')).toThrow('Not a token route');
  });
});
