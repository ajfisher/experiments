const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { film } = require('./src/edit.js');

const root = process.env.EXPERIMENT_OUTPUT || 'dist';
const base = '/year-million/';
const types = new Map([
  ['index.html', 'text/html; charset=utf-8'],
  ['poster.webp', 'image/webp'],
  ['transcript.txt', 'text/plain; charset=utf-8'],
  ['film.mp4', 'video/mp4'],
]);

// Match the hosted index rewrite. Let Chrome cancel a stream and request
// another byte range on seek without loading the whole film into memory.
function serve(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1').pathname;
  if (url === '/favicon.ico') return res.writeHead(204).end();
  const index = url === base || url === base.slice(0, -1);
  const file = index ? 'index.html' : url.startsWith(base) && url.slice(base.length);
  if (!types.has(file)) return res.writeHead(404).end();
  const source = path.join(root, file);
  const size = fs.statSync(source).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  res.writeHead(range ? 206 : 200, {
    'Content-Type': types.get(file),
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
  });
  const stream = fs.createReadStream(source, { start, end });
  res.on('close', () => stream.destroy());
  stream.on('error', error => res.destroy(error)).pipe(res);
}

async function check() {
  for (const file of types.keys()) assert.ok(fs.statSync(path.join(root, file)).size);
  const codec = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name', '-of', 'csv=p=0', path.join(root, 'film.mp4')], { encoding: 'utf8' });
  assert.equal(codec.trim(), 'h264');
  const server = http.createServer(serve);
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({
      channel: 'chrome', timeout: 8000,
      args: ['--year-million-worker', '--disable-background-networking'],
    });
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.setDefaultTimeout(4500);
    page.on('pageerror', error => errors.push(error.message));
    await page.context().route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      errors.push(route.request().url());
      return route.abort();
    });
    for (const [url, width, height] of [[base.slice(0, -1), 1440, 900], [base, 390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(origin + url);
      const video = page.locator('video[controls][playsinline]');
      await video.waitFor();
      assert.equal(await video.evaluate(v => v.poster), origin + base + 'poster.webp');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const transcript = await page.locator('footer a').evaluate(async a => {
        const response = await fetch(a.href);
        return [a.href, response.status, (await response.text()).includes('Damien Broderick')];
      });
      assert.deepEqual(transcript, [origin + base + 'transcript.txt', 200, true]);
      console.log('Loaded', url, width, height);
      if (width === 1440) {
        fs.mkdirSync('build', { recursive: true });
        await page.screenshot({ path: 'build/player.jpg', quality: 90 });
      }
      await video.evaluate(v => { v.muted = true; void v.play(); });
      await page.waitForFunction(() => document.querySelector('video').currentTime > 0.15);
      const info = await video.evaluate(v => [v.currentSrc, v.videoWidth, v.videoHeight, v.duration]);
      assert.deepEqual(info.slice(0, 3), [origin + base + 'film.mp4', film.width, film.height]);
      assert.ok(Math.abs(info[3] - film.duration) < 0.1, 'Unexpected duration ' + info[3]);
      for (const time of [70, 140, film.duration - 2]) {
        await video.evaluate((v, t) => { v.currentTime = t; }, time);
        await page.waitForFunction(t => {
          const v = document.querySelector('video');
          return !v.seeking && v.readyState >= 2 && v.currentTime > t + 0.15;
        }, time);
      }
      await video.evaluate(v => v.pause());
      assert.deepEqual(errors, []);
      console.log('Playback and seek passed', url, width, height, info);
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      server.close();
      server.closeAllConnections();
    }
  }
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
