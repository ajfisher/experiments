const fs = require('node:fs');
const path = require('node:path');
const portable = process.argv.includes('--portable');
const dir = portable ? '../../exports' : process.env.EXPERIMENT_OUTPUT || 'dist';
const read = (file) => fs.readFileSync(file, 'utf8');
const font = (name) =>
  fs.readFileSync('../../gallery/fonts/' + name + '-latin-wght-normal.woff2').toString('base64');
const fields = {
  favicon: encodeURIComponent(read('src/favicon.svg').trim()),
  style: read('src/style.css')
    .replace(/@art\(([a-z-]+)\)/g, (_, name) =>
      'url("data:image/svg+xml,' + encodeURIComponent(read('src/' + name + '.svg').trim()) + '")')
    .replace('@bitter', font('bitter'))
    .replace('@schibsted', font('schibsted-grotesk')),
  three: read('../evergreen/vendor/three.min.js'),
  script: ['land', 'village', 'share', 'models', 'wildlife', 'landscape', 'watercolour', 'view', 'chronicle', 'app']
    .map((id) => read('src/' + id + '.js'))
    .join('\n'),
  licences: [
    '../evergreen/vendor/LICENSE',
    '../../gallery/fonts/bitter-OFL.txt',
    '../../gallery/fonts/schibsted-grotesk-OFL.txt',
  ]
    .map(read)
    .join('\n')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;'),
};
new Function(fields.script);
const html = read('src/index.html').replace(/@@(\w+)/g, (_, name) => fields[name]);
const output = path.join(dir, portable ? 'Hearthvale.html' : 'index.html');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(output, html);
console.log('Built', output);
