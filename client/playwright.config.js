import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    actionTimeout: 12000,
    baseURL: 'http://127.0.0.1:5174',
    channel: 'chrome',
    reducedMotion: 'reduce',
  },
  globalSetup: './tests/preview.js',
})
