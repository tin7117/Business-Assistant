import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/knowledge-tools-phase1.test.ts'],
  },
});
