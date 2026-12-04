import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev proxy: the browser talks to /api on the Vite origin and Vite forwards it to the Express + MongoDB API.
// Same origin means the httpOnly login cookie works from localhost, a LAN IP or a phone without any CORS setup.
// Set VITE_API_BASE_URL=/api in .env to use it. API_TARGET overrides where the API runs.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: { proxy: { '/api': { target: process.env.API_TARGET || 'http://localhost:4100', changeOrigin: false } } },
}))
