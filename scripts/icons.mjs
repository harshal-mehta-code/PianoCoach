// Renders the PNG icons from public/icon.svg. Needs Playwright.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch()
const svg = readFileSync('public/icon.svg', 'utf8')
for (const [f, s] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const p = await b.newPage({ viewport: { width: s, height: s } })
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`)
  await p.screenshot({ path: `public/${f}.png` })
}
await b.close()
