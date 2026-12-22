import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = process.env.API_URL ?? 'http://localhost:3000'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // The public site has no server: these three files are swapped for the ones in lib/snapshot, and nothing else is.
  resolve: { alias: mode === 'snapshot' ? [{ find: /^.*\/(server|auth|progress)\.ts$/, replacement: `${import.meta.dirname}/src/lib/snapshot/$1.ts` }] : [] },
  worker: { format: 'es' }, // the X-ray loads MuPDF only when somebody chooses a file
  optimizeDeps: { exclude: ['mupdf'] }, // it finds its .wasm file by its own address
  server: {
    // The browser sees one address, so the API needs no CORS.
    proxy: { '/api': api, '/health': api },
    // Docker in a virtual machine does not report file changes, so Vite has to look for them
    watch: { usePolling: true, interval: 500 },
  },
}))
