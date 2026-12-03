import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Only used when VITE_API_MODE=live. Forwards /api to Django so the app and
    // the API share one origin (session cookie + CSRF work as in production).
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  build: {
    // Screens are code-split; the charting library only loads on the owner-only Reports page.
    chunkSizeWarningLimit: 1000,
  },
})
