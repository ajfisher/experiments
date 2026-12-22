const fs = require('node:fs');
const path = require('node:path');
const { packLighting, width, height } = require('./bake.cjs');
const { slug, description, thumbnail } = require('./experiment.json');
const url = 'https://experiments.ajf.io/' + slug + '/';
const read = (file) => fs.readFileSync(file, 'utf8');
const portable = process.argv.includes('--portable');
const check = process.argv.includes('--check');
const dir = portable ? '../../exports' : process.env.EXPERIMENT_OUTPUT || 'dist';
if (!check) fs.mkdirSync(dir, { recursive: true });
function font(file, family, weight) {
  const source = file + '.woff2';
  const name = path.basename(source);
  const url = portable
    ? 'data:font/woff2;base64,' + fs.readFileSync(source).toString('base64')
    : '/evergreen/' + name;
  if (!check && !portable) fs.copyFileSync(source, path.join(dir, name));
  return (
    '@font-face{font-family:' +
    family +
    ';font-weight:' +
    weight +
    ';font-display:swap;src:url("' +
    url +
    '") format("woff2")}'
  );
}
const css =
  font('vendor/cormorant', 'Cormorant', '600') +
  font('../../gallery/fonts/schibsted-grotesk-latin-wght-normal', 'Schibsted', '400 900') +
  read('src/style.css');
const script = [
  'design',
  'fir',
  'layout',
  'bounce',
  'rooms',
  'decor',
  'glb',
  'ladder',
  'illumination',
  'lens',
  'world',
  'audio',
  'ui',
]
  .map((name) => read('src/' + name + '.js'))
  .join('\n');
const three = read('vendor/three.min.js');
new Function(three);
new Function(script);
const licences = [
  'vendor/media.txt',
  'vendor/LICENSE',
  'vendor/Cormorant-OFL.txt',
  '../../gallery/fonts/schibsted-grotesk-OFL.txt',
]
  .map(read)
  .join('\n')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;');
const media = (name) => fs.readFileSync('vendor/' + name).toString('base64');
const fields = {
  volumes: JSON.stringify({ width, height, rooms: check ? [] : [0, 1].map(packLighting) }),
  licences,
  css,
  three,
  script,
  description: description.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
  url,
  image: url + thumbnail,
  alt: 'Evergreen. A fir dressed in red and gold glows beside a stone fireplace in a snowy lodge.',
  wood: media('wood.webp'),
  snow: media('snow.webp'),
  hearth: media('hearth.mp3'),
};
const page = read('src/index.html').replace(/@@([a-z]+)/g, (_, key) => {
  if (!Object.hasOwn(fields, key)) throw Error('Unknown template key ' + key);
  return fields[key];
});
if (!check) {
  const output = path.join(dir, portable ? 'Evergreen.html' : 'index.html');
  if (!portable) fs.copyFileSync(path.join('src', thumbnail), path.join(dir, thumbnail));
  fs.writeFileSync(output, page);
  console.log('Built', output);
}
