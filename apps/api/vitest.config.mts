import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

// SWC emits decorator metadata that NestJS needs; vitest's default transform does not.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    globalSetup: ['./test/global-setup.ts'],
    include: ['src/**/*.spec.ts', 'test/**/*.e2e.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    env: {
      DATABASE_URL: 'postgresql://komus:komus-dev-password@localhost:5544/komus_test?schema=public',
      JWT_SECRET: 'test-secret-change-me-test-secret-32b',
    },
  },
});
