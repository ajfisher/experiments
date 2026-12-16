const fs = require('node:fs');
const path = require('node:path');
const { description, thumbnail } = require('./experiment.json');
const read = (name) => fs.readFileSync(path.join('src', name), 'utf8');
const portable = process.argv.includes('--portable');
const out = portable ? '../../exports' : process.env.EXPERIMENT_OUTPUT || 'dist';
fs.mkdirSync(out, { recursive: true });

let css = read('style.css');
let credits = '';
for (const [id, family, file] of [
  ['BARLOW', 'Barlow', 'barlow-condensed-800-italic.woff2'],
  ['PLEX', 'Plex', 'plex-mono-500.woff2'],
]) {
  const fonts = '../wrongwave/src/assets/fonts';
  const data = fs.readFileSync(path.join(fonts, file));
  const licence = fs.readFileSync(path.join(fonts, 'LICENSE-' + family + '.txt'), 'utf8');
  credits += '\n' + family + '\n' + licence;
  if (!portable) fs.writeFileSync(path.join(out, file), data);
  css = css.replace(id, portable ? 'data:font/woff2;base64,' + data.toString('base64') : '/redshift/' + file);
}
if (!portable) {
  const { svg, share } = require('./card.cjs');
  fs.writeFileSync(path.join(out, thumbnail), svg);
  fs.copyFileSync(path.join('src', share), path.join(out, share));
}
const script =
  "'use strict';\n" +
  [
    'centreline',
    'legs',
    'race',
    'input',
    'audio',
    'art',
    'coupe',
    'cover',
    'scenery',
    'drive',
    'melbourne',
    'skyline',
    'architecture',
    'westgate',
    'essendon',
    'junctions',
    'highway',
    'webgl',
    'app',
  ]
    .map((name) => read(name + '.js'))
    .join('\n');
new Function(script);
const html = read('index.html')
  .replace(/@([a-z]+)/g, '<svg aria-hidden="true"><use href="#$1"/></svg>')
  .replaceAll('{{description}}', () => description.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'))
  .replace('<!-- logo -->', () => read('logo.svg'))
  .replace('/* style */', () => css)
  .replace('/* game */', () => script)
  .replace(
    '</body>',
    () => '<template id="font-licences">' + credits.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</template>\n</body>',
  );
const file = path.join(out, portable ? 'Redshift.html' : 'index.html');
fs.writeFileSync(file, html);
console.log('Built', file);
