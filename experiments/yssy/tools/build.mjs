import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const output = path.resolve(root, process.env.EXPERIMENT_OUTPUT || 'dist');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const { slug, title, description, thumbnail } = JSON.parse(read('experiment.json'));
const { version } = JSON.parse(read('assets.json'));
if (!/^[a-f0-9]{16}$/.test(version)) throw new Error('Invalid asset version');
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const url = 'https://experiments.ajf.io/' + slug + '/';
const fields = {
  slug,
  title: escape(title),
  description: escape(description),
  url,
  image: url + thumbnail,
  alt: 'YSSY. An airliner climbs above the Sydney Opera House and Harbour Bridge at sunset.',
  assets: '/static/' + slug + '/' + version + '/',
};
const render = (name) =>
  read('src/' + name).replace(/@@([a-z]+)/g, (_, key) => {
    if (!Object.hasOwn(fields, key)) throw new Error('Unknown template key ' + key);
    return fields[key];
  });

// The collection gives us an empty staging directory. Only clean our own
// default dist when rebuilding locally, never delete an arbitrary output path.
if (output === path.join(root, 'dist')) fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'src'), { recursive: true });
fs.cpSync(path.join(root, 'vendor'), path.join(output, 'vendor'), {
  recursive: true,
  filter: (f) => !path.basename(f).startsWith('.'),
});
for (const file of fs.readdirSync(path.join(root, 'src'))) {
  if (file.endsWith('.js') || file === 'style.css') {
    const name = file.endsWith('.js') ? 'src/' + file : file;
    fs.copyFileSync(path.join(root, 'src', file), path.join(output, name));
  }
}
fs.copyFileSync(path.join(root, 'assets.json'), path.join(output, 'assets.json'));
fs.copyFileSync(path.join(root, 'src', thumbnail), path.join(output, thumbnail));
fs.copyFileSync(path.join(root, 'src/turbofan.mp3'), path.join(output, 'src/turbofan.mp3'));
for (const page of ['index.html', 'credits.html']) fs.writeFileSync(path.join(output, page), render(page));
console.log('Built ' + fields.url + ' with asset prefix ' + fields.assets);
