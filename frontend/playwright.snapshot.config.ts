// Tests of the public site, as Cloudflare will serve it: static files, with no backend anywhere. Run `make e2e-snapshot`.
import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e-snapshot',
  workers: 1,
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173' },
  use: { actionTimeout: 10_000, baseURL: 'http://localhost:4173', viewport: { width: 1280, height: 800 }, trace: 'retain-on-failure' },
})
