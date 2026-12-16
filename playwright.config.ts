import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:4177/zabuton/'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    baseURL: url,
    locale: 'en-US',
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.ZABUTON_CHROMIUM,
    },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4177 --strictPort --base /zabuton/',
    url,
    timeout: 20_000,
  },
})
