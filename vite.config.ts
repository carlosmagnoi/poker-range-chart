import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorker } from './pwa/vite-plugin'

export default defineConfig({
  // Caminhos relativos: o mesmo build serve na raiz (Vercel) e em uma subpasta (GitHub Pages).
  base: './',
  plugins: [react(), serviceWorker()],
  server: { watch: { ignored: ['**/engine/target/**'] } },
})
