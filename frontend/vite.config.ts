import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = process.env.API_URL ?? 'http://localhost:3000'

// The browser sees one address, so the API needs no CORS.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': api, '/health': api } },
})
