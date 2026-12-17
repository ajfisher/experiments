const fs = require('node:fs');
const path = require('node:path');
const instrument = require('./renderer.cjs');
const { description, slug, thumbnail } = require('./experiment.json');
const read = file => fs.readFileSync(file, 'utf8');
const game = file => read(path.join('../redshift/src', file));
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const logo = game('logo.svg');

// Build dependencies only. Neither hosted nor portable playback fetches the game.
function engine() {
  return [
    "'use strict';",
    ...[
      'centreline',
      'legs',
      'race',
      'art',
      'coupe',
      'scenery',
      'drive',
      'melbourne',
      'skyline',
      'architecture',
      'westgate',
      'essendon',
      'junctions',
      'highway',
    ].map(name => game(name + '.js')),
    instrument(game('webgl.js'), read('src/mesh.glsl')),
    read('src/replay.js'),
    read('src/viewer.js'),
    read('src/tour.js'),
  ].join('\n');
}

function fonts(dest) {
  let css = '',
    licences = '';
  for (const [family, name, filename, style] of [
    ['Race', 'Barlow', 'barlow-condensed-800-italic.woff2', 'font-weight:800;font-style:italic;'],
    ['Plex', 'Plex', 'plex-mono-500.woff2', 'font-weight:500;'],
  ]) {
    const folder = '../wrongwave/src/assets/fonts/';
    const data = fs.readFileSync(folder + filename);
    const url = dest ? '/' + slug + '/' + filename : 'data:font/woff2;base64,' + data.toString('base64');
    if (dest) fs.writeFileSync(path.join(dest, filename), data);
    css += '@font-face{font-family:' + family + ';src:url(' + url + ') format("woff2");' + style + '}\n';
    licences += '\n' + name + '\n' + escape(read(folder + 'LICENSE-' + name + '.txt'));
  }
  return { css, licences: '<template id="font-licences">' + licences + '</template>' };
}

function page(dest) {
  const { css, licences } = fonts(dest);
  const script = engine() + '\n' + read('src/ui.js');
  new Function(script);
  const values = { css: css + read('src/style.css'), logo, script, licences, description: escape(description) };
  return read('src/index.html').replace(/@@([a-z]+)/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw Error('Unknown template value ' + name);
    return values[name];
  });
}
if (require.main === module) {
  const portable = process.argv.includes('--portable');
  const dir = portable ? '../../exports' : process.env.EXPERIMENT_OUTPUT || 'dist';
  fs.mkdirSync(dir, { recursive: true });
  if (!portable) fs.copyFileSync(path.join('src', thumbnail), path.join(dir, thumbnail));
  const output = path.join(dir, portable ? 'Redshift in 3D.html' : 'index.html');
  fs.writeFileSync(output, page(portable ? null : dir));
  console.log('Built', output);
}
module.exports = { engine, fonts, logo, page };
