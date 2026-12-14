// CloudFront rewrites the origin request for /godbelly, but the address in
// the browser stays slashless. Qualify the page's resources, leaving SVG
// fragment links alone. Font URLs are relative to the stylesheet itself.
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, writeFileSync
} from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const rootHosted = process.argv.includes('--site');
const output = rootHosted ? 'build' : (process.env.EXPERIMENT_OUTPUT || 'dist');
const prefix = rootHosted ? '' : '/godbelly/';
const canonical = 'https://experiments.ajf.io/godbelly';
const card = 'assets/godbelly-card.jpg';
const assets = new Set(['assets/barlow-license.txt', 'assets/space-mono-license.txt']);
const read = file => readFileSync('src/' + file, 'utf8');

const scripts = [];
let html = read('index.html')
  .replace(/<script defer src="([\w.-]+\.js)"><\/script>\s*/g, (_, name) => {
    scripts.push(read(name));
    return '';
  })
  .replace(/(href|src)="(style\.css|assets\/[\w.-]+)"/g, (_, attribute, name) => {
    if (name.startsWith('assets/')) assets.add(name);
    return attribute + '="' + prefix + name + '"';
  });
if (!scripts.length || html.includes('<script ')) {
  throw new Error('Expected local deferred scripts in src/index.html');
}
html = html.replace('</head>', '<script defer src="' + prefix + 'godbelly.js"></script>\n</head>');

const css = read('style.css');
for (const [, file] of css.matchAll(/url\(['"]?(assets\/[\w.-]+)['"]?\)/g)) assets.add(file);

if (!rootHosted) {
  assets.add(card);
  const image = canonical + '/' + card;
  const title = 'GODBELLY — Lunar Salvage Arcade';
  const description = 'A god ate the moon. Fly into its gut, rewind time to team up with your past self, and steal it back.';
  const alt = 'GODBELLY beside a tiny orange ship flying into the jaws of a moon-eating space god.';
  const tags = `  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonical}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${alt}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${image}">
  <meta name="twitter:image:alt" content="${alt}">`;
  html = html.replace('</title>', '</title>\n' + tags);
}

// Assemble the whole tree first. A missing file leaves the previous build
// usable, and removed assets cannot linger in the next upload.
const stage = mkdtempSync('.godbelly-stage-');
const next = stage + '/next';
const previous = stage + '/previous';
try {
  mkdirSync(next + '/assets', { recursive: true });
  for (const file of assets) copyFileSync('src/' + file, next + '/' + file);
  writeFileSync(next + '/style.css', css);
  writeFileSync(next + '/godbelly.js', scripts.join('\n;\n'));
  writeFileSync(next + '/index.html', html);
  if (existsSync(output)) renameSync(output, previous);
  try {
    renameSync(next, output);
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, output);
    throw error;
  }
  console.log(`Built ${output}/ for ${rootHosted ? 'the site root' : canonical} (${assets.size + 3} files).`);
} finally {
  if (!existsSync(previous) || !existsSync(next)) rmSync(stage, {recursive: true, force: true});
}
