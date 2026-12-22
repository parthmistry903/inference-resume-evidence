import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = process.env.API_URL ?? 'http://localhost:3000'

// The browser sees one address, so the API needs no CORS.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': api, '/health': api },
    // Docker in a virtual machine does not report file changes, so Vite has to look for them
    watch: { usePolling: true, interval: 500 },
  },
})
