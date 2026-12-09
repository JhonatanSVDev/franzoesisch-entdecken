import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Several tests run whole content builds (episodes 1–6, fake Azure); in parallel they need more than 5 s.
    testTimeout: 30_000,
  },
});
