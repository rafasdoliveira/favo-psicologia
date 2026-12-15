import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  // Same as the <meta name="referrer"> of index.html, for the dev server and the preview (SPEC-003, AC-10)
  server: {
    headers: { 'Referrer-Policy': 'no-referrer' },
    proxy: {
      '/api': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
  preview: {
    headers: { 'Referrer-Policy': 'no-referrer' },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // The form tests type every field key by key; with the files running in parallel some take over the default 5 s
    testTimeout: 15_000,
  },
})
