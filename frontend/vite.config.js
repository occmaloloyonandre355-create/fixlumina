import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// For local development, run `vercel dev` in the project root (API on port 3000)
// and `npm run dev` in this folder. Vite forwards /api calls to it.
export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
