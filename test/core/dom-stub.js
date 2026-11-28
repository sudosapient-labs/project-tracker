/* Enough of a browser for src/ modules that touch document at import time. */
const storage = new Map();
const doc = {
  querySelectorAll: () => [],
  querySelector: () => null,
  getElementById: () => null,
  documentElement: { dataset: {}, lang: 'en' },
  body: {},
  addEventListener() {},
};
const set = (obj, k, v) => {
  try {
    obj[k] = v;
  } catch {
    Object.defineProperty(obj, k, { configurable: true, get: () => v });
  }
};
set(globalThis, 'document', doc);
if (!globalThis.navigator) set(globalThis, 'navigator', { platform: 'Linux', userAgent: 'node', userActivation: { isActive: true } });
if (!globalThis.matchMedia) set(globalThis, 'matchMedia', q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
if (!globalThis.localStorage) {
  set(globalThis, 'localStorage', {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
  });
}
if (!globalThis.addEventListener) set(globalThis, 'addEventListener', () => {});
if (!globalThis.CSS) set(globalThis, 'CSS', { escape: s => String(s).replace(/"/g, '\\"') });
export { doc };
