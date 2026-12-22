import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorker } from './pwa/vite-plugin'

export default defineConfig({ plugins: [react(), serviceWorker()] })
