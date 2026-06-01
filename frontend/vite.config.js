import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Geliştirme sırasında /api isteklerini Flask backend'e yönlendir.
// Üretimde (Docker) bunu Nginx proxy yapar.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  build: {
    outDir: 'dist',
  },
})
