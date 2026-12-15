import files from './assets.cjs';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const prefix = '/wrongwave/';
const output = process.env.EXPERIMENT_OUTPUT || 'dist';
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
for (const file of files) {
  mkdirSync(dirname(output + '/' + file), { recursive: true });
  copyFileSync('src/' + file, output + '/' + file);
}
writeFileSync(output + '/wrongwave.js', scripts.join('\n;\n'));
writeFileSync(output + '/index.html', html);
console.log('Built hosted files for ' + prefix + ' with ' + scripts.length + ' scripts in wrongwave.js and ' + files.length + ' supporting files.');
