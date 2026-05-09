import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/ui',
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
  },
  webServer: [
    {
      command: 'npx tsx packages/api/src/server.ts',
      port: 3001,
      reuseExistingServer: true,
      env: { DB_PATH: './test-ui.db', NODE_ENV: 'development' },
    },
    {
      command: 'pnpm --filter @slowbooks/web dev',
      port: 5173,
      reuseExistingServer: true,
    },
  ],
})
