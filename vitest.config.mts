import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    // The unit tests cover rules and timing, which need no browser. The screens are tested in e2e/.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
