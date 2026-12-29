import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.js', 'packages/*/test/**/*.test.js'],
    environment: 'node',
    globalSetup: 'test/tmp-dir.js',
    // scrypt hashing makes auth tests a little slower than the default budget.
    testTimeout: 15000,
  },
});
