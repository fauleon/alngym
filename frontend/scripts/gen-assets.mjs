// Gera ícones, favicon e telas de abertura do iOS a partir da marca (src/components/Logo.tsx).
// Uso: node scripts/gen-assets.mjs
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const grad = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#18230f"/><stop offset="0.55" stop-color="#111914"/><stop offset="1" stop-color="#26351a"/>
</linearGradient>`
const glyph = `<path d="M28 76 L50 22 L72 76" fill="none" stroke="#d6ff62" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
<line x1="34" y1="58" x2="66" y2="58" stroke="#d6ff62" stroke-width="6" stroke-linecap="round"/>
<rect x="24" y="49" width="9" height="18" rx="3" fill="#d6ff62"/>
<rect x="67" y="49" width="9" height="18" rx="3" fill="#d6ff62"/>`

/** rx: cantos arredondados (favicon/ícone comum); 0 para ícone que o sistema recorta. */
const logo = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${grad}</defs><rect width="100" height="100" rx="${rx}" fill="url(#g)"/>${glyph}</svg>`

const splash = (w, h) => {
  const s = Math.round(Math.min(w, h) * 0.26)
  const x = Math.round((w - s) / 2)
  const y = Math.round((h - s) / 2 - h * 0.04)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#090b0c"/><stop offset="0.55" stop-color="#151a1b"/><stop offset="1" stop-color="#18230f"/>
    </linearGradient>
    <radialGradient id="glow1" cx="1" cy="0" r="0.75"><stop offset="0" stop-color="#26351a" stop-opacity="0.32"/><stop offset="1" stop-color="#26351a" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow2" cx="0" cy="1" r="0.7"><stop offset="0" stop-color="#d6ff62" stop-opacity="0.55"/><stop offset="1" stop-color="#d6ff62" stop-opacity="0"/></radialGradient>
    ${grad}
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#glow1)"/>
  <rect width="${w}" height="${h}" fill="url(#glow2)"/>
  <g transform="translate(${x} ${y}) scale(${s / 100})"><rect width="100" height="100" rx="24" fill="url(#g)"/>${glyph}</g>
</svg>`
}

async function png(svg, size, file) {
  const out = join(root, file)
  await mkdir(dirname(out), { recursive: true })
  await sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out)
  console.log('ok', file)
}

await mkdir(root, { recursive: true })
await writeFile(join(root, 'favicon.svg'), logo(24))
await png(logo(24), 192, 'icons/icon-192.png')
await png(logo(24), 512, 'icons/icon-512.png')
await png(logo(0), 512, 'icons/maskable-512.png')
await png(logo(0), 180, 'apple-touch-icon.png')

const sizes = ['1320x2868', '1206x2622', '1290x2796', '1179x2556', '1170x2532', '1284x2778', '1125x2436', '1242x2688', '828x1792', '750x1334']
for (const sz of sizes) {
  const [w, h] = sz.split('x').map(Number)
  const out = join(root, 'splash', `${sz}.png`)
  await mkdir(dirname(out), { recursive: true })
  await sharp(Buffer.from(splash(w, h))).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(out)
  console.log('ok', `splash/${sz}.png`)
}

await writeFile(join(root, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
console.log('ok robots.txt')
