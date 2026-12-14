// CloudFront resolves /overclock internally, leaving the browser on the
// slashless URL. Prefix resource URLs without changing local SVG #references.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const read = path => readFileSync(path, 'utf8')
const prefix = '/overclock/'
const scripts = []
const css = read('style.css')
const html = read('index.html')
  .replace(/<script src="(src\/[\w.-]+\.js)"><\/script>\s*/g, (_, path) => {
    scripts.push(read(path))
    return ''
  })
  .replace('</body>', '<script src="' + prefix + 'overclock.js"></script>\n</body>')
  .replace(/(href|src)="(style\.css|assets\/[^"]+)"/g, '$1="' + prefix + '$2"')

if (!scripts.length || html.includes('src="src/')) throw Error('Check script tags in index.html')

// Keep the music and fonts as same-origin files for the site content policy.
// Include the share card without making the player download it.
const assets = [
  'boot.png', 'overclock-card.jpg', 'overclock.mp3', 'plex-mono-500.woff2', 'LICENSE-Plex.txt',
  'schibsted-grotesk-latin-wght-normal.woff2', 'schibsted-grotesk-OFL.txt'
]
mkdirSync('dist/assets', { recursive: true })
for (const file of assets) copyFileSync('assets/' + file, 'dist/assets/' + file)
writeFileSync('dist/style.css', css)
writeFileSync('dist/overclock.js', scripts.join('\n;\n'))
writeFileSync('dist/index.html', html)
console.log('Built dist/index.html for ' + prefix + ' with ' + scripts.length + ' scripts in overclock.js')
