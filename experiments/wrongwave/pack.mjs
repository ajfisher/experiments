import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = dirname(fileURLToPath(import.meta.url));
const source = join(project, 'src');
const output = resolve(project, '../../exports/Wrongwave FM.html');
await mkdir(dirname(output), {recursive: true});
const read = name => readFile(join(source, name), 'utf8');
const uri = async (name, mime) => 'data:' + mime + ';base64,' + (await readFile(join(source, name))).toString('base64');

let html = await read('index.html');
let css = await read('receiver.css');
for (const match of [...css.matchAll(/url\("(assets\/fonts\/[^"]+\.woff2)"\)/g)]) {
  css = css.replace(match[0], 'url("' + await uri(match[1], 'font/woff2') + '")');
}
html = html.replace('<link rel="stylesheet" href="receiver.css">', () => '<style>\n' + css + '\n</style>');
const assets = { 'tape-worklet.js': await uri('tape-worklet.js', 'text/javascript') };
for (const [folder, mime] of [['art', 'image/webp'], ['voice', 'audio/mpeg']]) {
  for (const file of (await readdir(join(source, 'assets', folder))).sort()) {
    if (!file.endsWith(folder === 'art' ? '.webp' : '.mp3')) continue;
    const name = 'assets/' + folder + '/' + file;
    assets[name] = await uri(name, mime);
  }
}
const licences = await Promise.all(['Barlow', 'Plex'].map(name => read('assets/fonts/LICENSE-' + name + '.txt')));
html = html.replace('<!-- OFFLINE_ASSETS -->', () =>
  '<script type="text/plain" id="font-licences">' + licences.join('\n\n') + '</script>\n' +
  '<script>window.WrongwaveAssets=' + JSON.stringify(assets) + ';</script>');
for (const match of [...html.matchAll(/<script src="([^"]+)"><\/script>/g)]) {
  const code = (await read(match[1])).replace(/<\/script/gi, '<\\/script');
  html = html.replace(match[0], () => '<script>\n' + code + '\n</script>');
}
await writeFile(output, html);
console.log('Packed ' + Object.keys(assets).length + ' assets and two fonts into ' + output);
console.log((Buffer.byteLength(html)/1024/1024).toFixed(2) + ' MiB, self-contained.');
