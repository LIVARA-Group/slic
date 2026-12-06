import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    setupFiles: ['./test/setup-e2e.ts'],
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
  },
});
