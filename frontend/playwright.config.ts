// Browser tests. They use the real stack, so run `make up` and `make seed` first, then `make e2e`.
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  workers: 1, // Docker and the browser share one small computer
  use: { actionTimeout: 10_000, baseURL: 'http://localhost:5173', viewport: { width: 1280, height: 800 }, trace: 'retain-on-failure' },
})
