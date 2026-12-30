import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**', 'src/refresh/**', 'src/server/**', 'src/web/**'],
      // main.ts only starts a server. chart-png.ts needs a real canvas, which
      // jsdom does not have; it is checked by hand in a browser.
      exclude: ['src/server/main.ts', 'src/web/chart-png.ts', '**/*.d.ts'],
      thresholds: {lines: 90, functions: 90, branches: 85, statements: 90},
    },
  },
});
