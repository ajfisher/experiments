const fs = require('node:fs');
const path = require('node:path');
const portable = process.argv.includes('--portable');
const dir = portable ? '../../exports' : process.env.EXPERIMENT_OUTPUT || 'dist';
const read = (file) => fs.readFileSync(file, 'utf8');
const { slug, title, description, thumbnail } = require('./experiment.json');
const url = 'https://experiments.ajf.io/' + slug + '/';
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const font = (name) =>
  fs.readFileSync('../../gallery/fonts/' + name + '-latin-wght-normal.woff2').toString('base64');
const fields = {
  title: escape(title) + ' · A living medieval village',
  description: escape(description),
  url,
  image: url + thumbnail,
  alt: 'Hearthvale. Three villagers walk past a stream towards timber cottages and a windmill in a sunlit valley.',
  favicon: encodeURIComponent(read('src/favicon.svg').trim()),
  style: read('src/style.css')
    .replace(/@art\(([a-z-]+)\)/g, (_, name) =>
      'url("data:image/svg+xml,' + encodeURIComponent(read('src/' + name + '.svg').trim()) + '")')
    .replace('@bitter', font('bitter'))
    .replace('@schibsted', font('schibsted-grotesk')),
  three: read('../evergreen/vendor/three.min.js'),
  script: ['land', 'activities', 'village', 'share', 'models', 'trades', 'wildlife', 'landscape', 'watercolour', 'interiors', 'rooms', 'view', 'chronicle', 'app']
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
if (!portable) fs.copyFileSync(path.join('src', thumbnail), path.join(dir, thumbnail));
fs.writeFileSync(output, html);
console.log('Built', output);
