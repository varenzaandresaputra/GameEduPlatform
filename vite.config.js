import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || (process.env.VERCEL ? '/' : '/GameEduPlatform/'),
  server: {
    host: true,
    port: 5173,
  },
})
