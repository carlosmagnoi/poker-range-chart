// Gera os PNGs de public/icons a partir de public/favicon.svg. Requer Playwright instalado.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const path = (file) => fileURLToPath(new URL(`../public/${file}`, import.meta.url))
const svg = readFileSync(path('favicon.svg'), 'utf8')

// Nos ícones recortados pelo sistema, o fundo vai até a borda e o desenho cabe na área segura.
const ICONS = [
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  { file: 'maskable-512.png', size: 512, scale: 0.8, background: '#0c0e0d' },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.92, background: '#0c0e0d' },
]

const browser = await chromium.launch()
for (const { file, size, scale, background = 'transparent' } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(
    `<style>body{margin:0;height:100vh;display:grid;place-items:center;background:${background}}svg{width:${scale * 100}vw}</style>${svg}`,
  )
  await page.screenshot({ path: path(`icons/${file}`), omitBackground: true })
  await page.close()
}
await browser.close()
