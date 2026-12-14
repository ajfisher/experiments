import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const prefix = '/wrongwave/';
const read = file => readFileSync('src/' + file, 'utf8');

// Use the source page's script order. Explicit URLs work even at /wrongwave
// and leave the SVG icons' local fragment references intact.
const scripts = [];
const html = read('index.html')
  .replace(/<script src="([\w.-]+\.js)"><\/script>\s*/g, (_, file) => {
    scripts.push(read(file));
    return '';
  })
  .replace('<!-- OFFLINE_ASSETS -->', '<script src="' + prefix + 'wrongwave.js"></script>')
  .replace('href="receiver.css"', 'href="' + prefix + 'receiver.css"');
if (!scripts.length || !html.includes('src="' + prefix + 'wrongwave.js"') ||
    !html.includes('href="' + prefix + 'receiver.css"') || /<script src="[^/]/.test(html)) {
  throw new Error('Check the stylesheet and script tags in src/index.html');
}

// Serve the recorder module separately so AudioWorklet can load it from this origin.
const stations = ['tram', 'tide', 'ibis', 'return'];
const files = [
  'receiver.css', 'tape-worklet.js', 'assets/wrongwave-fm.jpg',
  'assets/fonts/barlow-condensed-800-italic.woff2', 'assets/fonts/plex-mono-500.woff2',
  'assets/fonts/LICENSE-Barlow.txt', 'assets/fonts/LICENSE-Plex.txt',
  ...stations.flatMap(id => ['assets/art/' + id + '.webp', 'assets/voice/' + id + '.mp3'])
];
for (const file of files) {
  mkdirSync(dirname('dist/' + file), { recursive: true });
  copyFileSync('src/' + file, 'dist/' + file);
}
writeFileSync('dist/wrongwave.js', scripts.join('\n;\n'));
writeFileSync('dist/index.html', html);
console.log('Built dist/ for ' + prefix + ' with ' + scripts.length + ' scripts in wrongwave.js and ' + files.length + ' supporting files.');
