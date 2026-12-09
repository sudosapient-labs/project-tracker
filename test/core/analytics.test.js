/* Analytics run only on the live site: dev, staging and tests send nothing to PostHog. */
import { describe, expect, it } from 'vitest';
import { startAnalytics } from '../../src/core/analytics.js';

describe('analytics', () => {
  it('stay off anywhere but the live site', async () => {
    for (const hostname of ['localhost', '127.0.0.1', 'dev.tracker.sudosapient.dev', 'sudo-daemon'])
      expect(await startAnalytics({ hostname })).toBeNull();
  });
});
