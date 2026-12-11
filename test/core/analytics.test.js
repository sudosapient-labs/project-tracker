/* Analytics run only on the live site: dev, staging and tests send nothing to PostHog, and the
   router's and the page renderer's calls into it do nothing there. */
import { describe, expect, it } from 'vitest';
import { pageView, reportError, startAnalytics } from '../../src/core/analytics.js';

describe('analytics', () => {
  it('stay off anywhere but the live site', async () => {
    for (const hostname of ['localhost', '127.0.0.1', 'dev.tracker.sudosapient.dev', 'sudo-daemon']) expect(await startAnalytics({ hostname })).toBeNull();
  });

  it('page views and caught errors are no-ops while analytics are off', () => {
    globalThis.location ??= { hash: '#home' };
    expect(() => pageView()).not.toThrow();
    expect(() => reportError(new Error('boom'))).not.toThrow();
  });
});
