const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const icon = require('./src/icons.js');
const { preset } = require('./src/model.js');
const read = (name) => readFileSync(join('src', name), 'utf8');
const output = process.env.EXPERIMENT_OUTPUT || 'dist';
const write = (name, body) => writeFileSync(join(output, name), body);
const sky = read('sky.svg');
const template = read('index.html')
  .replace('ICON_DATA', 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64'))
  .replace(/@([a-z]+)/g, (_, name) => icon(name))
  .replace('<!-- sky -->', sky)
  .replace('/* styles */', () => read('style.css'));
const code = ['icons', 'model', 'audio', 'panel', 'app'].map((file) => read(file + '.js')).join('\n');
function page(hosted) {
  const script = `'use strict';\nconst CLOCK_SOURCE=${hosted ? 'null' : JSON.stringify(read('clock.js'))};\n${code}\n${hosted ? read('offline.js') : ''}`;
  new Function(script); // Validate the combined script without starting the instrument.
  return template
    .replace('<!-- hosted -->', hosted ? '<link rel="manifest" href="/cabin-loops/manifest.json">' : '')
    .replace('/* scripts */', () => script);
}
const portable = page(false);
if (process.argv.includes('--portable')) {
  mkdirSync('../../exports', { recursive: true });
  writeFileSync('../../exports/Cabin Loops.html', portable);
  console.log('Wrote exports/Cabin Loops.html');
} else {
  mkdirSync(output, { recursive: true });
  // Include the hosted tag in the service worker's cache revision.
  const html = require('node:child_process').execFileSync('python3', ['../../tools/site_analytics.py'], {
    input: page(true), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  write('index.html', html);
  write('offline.html', portable);
  const hash = createHash('sha256').update(html).update(portable);
  for (const file of ['clock.js', 'icon.svg', 'manifest.json']) {
    const data = read(file);
    write(file, data);
    hash.update(data);
  }
  write('sw.js', read('sw.js').replace('REVISION', hash.digest('hex').slice(0, 16)));
  write('cover.svg', cover());
  console.log('Built /cabin-loops/');
}

// The gallery artwork uses the same panorama and the actual opening groove.
function cover() {
  const palette = ['#ff8456', '#fb819f', '#ffc968', '#60d7ba', '#7bb9ff', '#bd96ff'];
  const rows = preset('orbit')
    .tracks.map((t, i) =>
      t.pattern
        .map(
          (v, j) =>
            `<rect x="${65 + j * 67 + Math.floor(j / 4) * 4}" y="${290 + 50 * i}" width="58" height="40" rx="7" fill="${v ? palette[i] : '#393942'}"/>`,
        )
        .join(''),
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
 <rect width="1200" height="630" fill="#191921"/>
 ${sky.replace('viewBox="0 0 1200 144"', 'width="1200" height="248" viewBox="230 0 700 144"')}
 <text x="93" y="159" fill="#fff4df" font-family="Helvetica,Arial,sans-serif" font-weight="900" font-size="106" letter-spacing="-6" transform="skewX(-10)">Cabin Loops</text>
 ${rows}</svg>`;
}
