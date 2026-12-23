import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    globalSetup: ['test/globalSetup.js'],
    setupFiles: ['test/setupEnv.js'],
    fileParallelism: false,
    pool: 'forks',
    testTimeout: 20000,
    hookTimeout: 60000,
    env: {
      NODE_ENV: 'test',
      DB_USER: 'postgres',
      DB_PASSWORD: '',
      DB_HOST: '127.0.0.1',
      DB_PORT: '54329',
      DB_NAME: 'bookingo_test',
    },
  },
});
