// Gera os ícones PNG da PWA a partir de public/favicon.svg (requer Playwright/Chromium).
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
let pw
try { pw = require('playwright') } catch { pw = require('/opt/node-tools/node_modules/playwright') }

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')
const browser = await pw.chromium.launch()
const page = await browser.newPage()
const targets = [
  { file: 'pwa-192.png', size: 192, pad: 0, round: true },
  { file: 'pwa-512.png', size: 512, pad: 0, round: true },
  { file: 'pwa-maskable-512.png', size: 512, pad: 0, round: false },
  { file: 'apple-touch-icon.png', size: 180, pad: 0, round: false },
]
for (const t of targets) {
  const body = t.round ? svg : svg.replace('rx="112"', 'rx="0"')
  await page.setViewportSize({ width: t.size, height: t.size })
  await page.setContent(`<html><body style="margin:0;background:transparent">${body.replace('<svg ', `<svg width="${t.size}" height="${t.size}" `)}</body></html>`)
  await page.screenshot({ path: new URL(`../public/${t.file}`, import.meta.url).pathname, omitBackground: true })
}
await browser.close()
console.log('Ícones gerados.')
