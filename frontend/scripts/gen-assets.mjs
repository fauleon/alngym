// Reproduce brand assets from the supplied artwork. Run: npm run assets.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = join(project, 'public')
const source = join(project, 'assets', 'brand')
for (const dir of ['brand', 'icons', 'splash']) await mkdir(join(root, dir), { recursive: true })
const mark = await sharp(join(source, 'mark-transparent.png')).resize(1024).png().toBuffer()
const wordmark = await sharp(join(source, 'logo-transparent.png')).resize(1240).webp({ quality: 90, alphaQuality: 100 }).toBuffer()
await writeFile(join(root, 'brand/logo-v2.webp'), wordmark)
await sharp(mark).resize(512).webp({ quality: 90 }).toFile(join(root, 'brand/mark-v2.webp'))
async function icon(size, file, scale = 1, background = { r: 0, g: 0, b: 0, alpha: 0 }) {
  const art = await sharp(mark).resize(Math.round(size * scale)).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: art, gravity: 'centre' }]).png().toFile(join(root, file))
}
await icon(192, 'icons/icon-192-v2.png')
await icon(512, 'icons/icon-512-v2.png')
// Keep the artwork within the maskable icon safe circle.
await icon(512, 'icons/maskable-512-v2.png', .72, '#f1f3f2')
await icon(180, 'apple-touch-icon-v2.png', 1, '#f1f3f2')
await icon(48, 'favicon-v2.png', .94)
const favicon = await sharp(mark).resize(96).png().toBuffer()
await writeFile(join(root, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><image width="96" height="96" href="data:image/png;base64,${favicon.toString('base64')}"/></svg>`)
for (const size of ['1320x2868', '1206x2622', '1290x2796', '1179x2556', '1170x2532', '1284x2778', '1125x2436', '1242x2688', '828x1792', '750x1334']) {
  const [width, height] = size.split('x').map(Number)
  const art = await sharp(mark).resize(Math.round(width * .46)).png().toBuffer()
  await sharp({ create: { width, height, channels: 3, background: '#f1f3f2' } })
    .composite([{ input: art, gravity: 'centre' }]).png({ compressionLevel: 9 }).toFile(join(root, 'splash', `${size}.png`))
}
await writeFile(join(root, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
console.log('Brand assets, installation icons and iOS splash screens generated.')
