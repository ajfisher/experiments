const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');

const root = process.env.EXPERIMENT_OUTPUT || 'dist';
const portable = path.resolve('../../exports/Cabin Loops.html');
const types = { html: 'text/html', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml' };
const load = async (name) =>
  (await import(pathToFileURL(path.resolve(process.env.AJF_HANDLERS, name + '.mjs')))).handler;
async function run() {
  const rewrite = process.env.AJF_HANDLERS && (await load('index_redirect'));
  const headers = process.env.AJF_HANDLERS && (await load('security_cache_headers'));
  const server = http.createServer(async (req, res) => {
    const request = { uri: new URL(req.url, 'http://localhost').pathname },
      response = { headers: {} };
    const event = { Records: [{ cf: { request, response } }] };
    if (rewrite) await rewrite(event);
    else if (['/cabin-loops', '/cabin-loops/'].includes(request.uri))
      request.uri = '/cabin-loops/index.html';
    if (headers) await headers(event);
    const file = request.uri.match(/^\/cabin-loops\/([\w-]+\.\w+)$/)?.[1];
    if (!file || !fs.existsSync(path.join(root, file))) return res.writeHead(404).end();
    for (const [name, values] of Object.entries(response.headers)) res.setHeader(name, values[0].value);
    res.setHeader('Content-Type', types[file.split('.').pop()] + '; charset=utf-8');
    res.end(fs.readFileSync(path.join(root, file)));
  });
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--cabin-loops-worker', '--disable-background-networking'],
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/cabin-loops';
    const context = await browser.newContext({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    context.setDefaultTimeout(4000);
    const errors = [];
    context.on('page', (page) => {
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
    });
    async function sustainedPlayback(player) {
      // One step lasts less than Playwright's selector polling interval. Wait for
      // the second bar to prove the clock kept going beyond the initial notes.
      try {
        await player.waitForFunction(() => document.getElementById('bar').textContent === '02');
        assert.ok(await player.locator('.pad.current:visible').count());
      } catch (error) {
        console.error(
          errors,
          await player.evaluate(() => ({
            tick,
            playing,
            audio: engine.ctx?.state,
            scheduled: engine.tick,
          })),
        );
        throw error;
      }
    }
    async function reopenOffline() {
      const reopened = await context.newPage();
      await reopened.goto(url + '/');
      await reopened.tap('#play');
      await sustainedPlayback(reopened);
      await reopened.tap('#play');
      await reopened.close();
      console.log('Reopened and played from the hosted cache offline');
    }
    async function standalone() {
      await context.setOffline(true);
      const file = await context.newPage();
      await file.setViewportSize({ width: 1280, height: 900 });
      await file.goto(pathToFileURL(portable).href);
      await file.click('[data-row="1"] .dial');
      await file.click('[data-size="32"]');
      assert.equal(await file.locator('[data-row="1"] .pad').count(), 32);
      await file.click('[data-row="0"] [data-step="0"]');
      await file.waitForSelector('[data-row="0"] .pad.v2');
      await file.click('#play');
      await sustainedPlayback(file);
      await file.click('#play');
      await file.close();
      assert.deepEqual(errors, []);
      console.log('Standalone file played without a network connection');
    }
    if (process.argv.includes('--file')) return await standalone();
    const page = await context.newPage();
    async function soundCheck() {
      const peaks = await page.evaluate(async () => {
        const peaks = {};
        for (const id of ['conga', 'tines', 'organ', 'marimba', 'strings', 'rubber']) {
          const mix = preset('lofi');
          mix.tracks = [track(id, 16, 1)];
          const wav = await engine.exportWav(mix, 1);
          const samples = new Int16Array(await wav.arrayBuffer(), 44);
          peaks[id] = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
        }
        return peaks;
      });
      for (const [id, peak] of Object.entries(peaks)) assert.ok(peak > 100 && peak < 32767, id);
      console.log('New voices render independently', peaks);
    }
    const tap = (sel) => page.locator(sel).tap();
    const shot = async (name) => {
      if (process.env.CABIN_CAPTURE) {
        fs.mkdirSync('build', { recursive: true });
        await page.screenshot({ path: 'build/' + name + '.png', fullPage: !name.startsWith('dialog') });
      }
    };
    const fits = async () => {
      const overflow = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'main, .transport, .toolbar, .row, #channel, .editbar, #controls, .control>div, dialog[open], footer, .voice, #pads',
          ),
        ]
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map((el) => [el.id || el.className, el.scrollWidth, el.clientWidth]),
      );
      assert.deepEqual(overflow, [], JSON.stringify(overflow) + ' at ' + page.viewportSize().width);
    };
    await page.goto(url);
    await page.waitForURL(url + '/');
    try {
      await page.waitForFunction(() => document.querySelector('#offline').textContent === 'Offline ready');
    } catch (error) {
      console.error(
        errors,
        await page.evaluate(async () => [
          document.querySelector('#offline')?.textContent,
          await caches.keys(),
          navigator.serviceWorker.controller?.scriptURL,
        ]),
      );
      throw error;
    }
    await soundCheck();
    if (process.argv.includes('--sounds')) return;
    if (process.argv.includes('--offline')) {
      await context.setOffline(true);
      await page.close();
      await reopenOffline();
      assert.deepEqual(errors, []);
      return;
    }
    assert.equal(page.url(), url + '/');
    console.log('Cached the slashless entry under the worker scope');
    await shot('phone');
    for (const [width, height] of [
      [1440, 990],
      [1024, 768],
      [844, 390],
      [768, 1024],
      [320, 568],
      [375, 667],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await shot('view-' + width);
      await fits();
    }
    console.log('Checked phone, landscape, tablet and desktop layouts');
    if (process.argv.includes('--layout')) return;
    await tap('#length-strip [data-action=length]');
    await shot('dialog-length');
    await tap('[data-size="32"]');
    assert.equal(await page.locator('#pads .pad').count(), 32);
    assert.equal(await page.locator('#pads .v1').count(), 8);
    await tap('[data-row="1"] .voice');
    assert.equal(await page.locator('#pads .pad').count(), 16);
    await tap('[data-row="0"] .voice');
    await tap('#length-strip [data-action=length]');
    await tap('[data-size="128"]');
    await tap('#length-strip [data-page="3"]');
    await tap('#pads [data-step="127"]');
    await tap('#undo');
    assert.equal(await page.locator('#pads [data-step="127"]').getAttribute('aria-pressed'), 'false');
    await tap('#pads [data-step="127"]');
    await fits();
    await shot('long');
    await tap('#length-strip [data-page="0"]');
    await page.reload();
    await tap('#length-strip [data-page="3"]');
    assert.equal(await page.locator('#pads [data-step="127"]').getAttribute('aria-pressed'), 'true');
    await tap('#length-strip [data-action=length]');
    await page.fill('#step-count', '7');
    await tap('#custom-length button');
    assert.equal(await page.locator('#pads .pad').count(), 7);
    await page.selectOption('#groove', 'orbit');
    console.log('Per-loop length, custom steps, 32 beats and saved edits on the last page passed');
    if (process.argv.includes('--length')) return;
    await page.selectOption('#groove', 'lofi');
    await tap('#harmony');
    await shot('dialog-chords');
    assert.equal(await page.locator('#ideas button').count(), 8);
    assert.equal(await page.locator('#key').inputValue(), '5');
    await tap('[data-prog=tide]');
    assert.equal(await page.locator('#key').inputValue(), '2');
    assert.equal(await page.locator('#mode').inputValue(), 'minor');
    assert.equal(await page.locator('#rate').inputValue(), '2');
    await page.waitForFunction(() => engine.active.size > 0 && !engine.playing);
    await tap('#chords .close');
    await page.selectOption('#groove', 'orbit');
    console.log('Key, scale, rate and piano audition passed');
    if (process.argv.includes('--harmony')) return;
    const touch = await context.newCDPSession(page);
    const sweep = async (from, to) => {
      const centre = async (i) => {
        const r = await page.locator('#pads [data-step="' + i + '"]').boundingBox();
        return [r.x + r.width / 2, r.y + r.height / 2];
      };
      const [start, y] = await centre(from);
      const [end] = await centre(to);
      const send = (type, x) =>
        touch.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] });
      await send('touchStart', start);
      for (let i = 1; i <= 6; i++) await send('touchMove', start + ((end - start) * i) / 6);
      await send('touchEnd');
    };
    await sweep(1, 3);
    assert.equal(await page.locator('#pads .v1').count(), 7);
    await sweep(3, 1);
    assert.equal(await page.locator('#pads .v1').count(), 4);
    await tap('#undo');
    assert.equal(await page.locator('#pads .v1').count(), 7);
    await tap('#undo');
    assert.equal(await page.locator('#pads .v1').count(), 4);
    console.log('Swiping adds or erases a range with a single undo');
    if (process.argv.includes('--swipe')) return;
    await tap('#play');
    await page.waitForSelector('#pads .current');
    await tap('#pads [data-step="1"]');
    await tap('#pads [data-step="1"]');
    assert.equal(await page.locator('#pads .v2').count(), 1);
    await tap('#controls .rotation [data-action=plus]');
    assert.equal(await page.locator('#pads .v2').getAttribute('data-step'), '2');
    await tap('#undo');
    assert.equal(await page.locator('#pads .v2').getAttribute('data-step'), '1');
    await tap('[data-open=mix]');
    await fits();
    await tap('#mix .master [data-action=minus]');
    await tap('#mix .close');
    await tap('[data-open=scenes]');
    await tap('[data-store="0"]');
    await tap('#scenes .close');
    await page.selectOption('#groove', 'drift');
    await tap('[data-row="2"] .voice');
    assert.equal(await page.locator('#pads .pad').count(), 32);
    await fits();
    await tap('#channel [data-action=solo]');
    await tap('#channel [data-action=mute]');
    await tap('#channel [data-action=mute]');
    await tap('[data-mode=sound]');
    await page.selectOption('#role', 'chord');
    await tap('.loop-tools [data-action=duplicate]');
    assert.equal(await page.locator('.row').count(), 7);
    await tap('.loop-tools [data-action=remove]');
    assert.equal(await page.locator('.row').count(), 6);
    await tap('#harmony');
    await tap('[data-prog=lift]');
    await fits();
    await tap('#chords .close');
    await tap('#play');
    assert.equal(await page.locator('.pad.current').count(), 0);
    await tap('[data-open=scenes]');
    await tap('[data-recall="0"]');
    await tap('#scenes .close');
    assert.equal(await page.locator('#pads .v2').count(), 1);
    console.log('Touch playback, accents, rotation, undo, scenes, 32 steps and harmony passed');
    await tap('.files [data-open=project]:first-child');
    await fits();
    async function download(selector) {
      const pending = page.waitForEvent('download');
      await tap(selector);
      return fs.readFileSync(await (await pending).path());
    }
    const json = await download('#save');
    assert.equal(JSON.parse(json).state.master, 0.69);
    assert.deepEqual(await download('#portable'), fs.readFileSync(portable));
    await page.selectOption('#bars', '4');
    const wav = await download('#wav');
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.ok(wav.subarray(44).some((v) => v !== 0));
    await page.setInputFiles('#file', { name: 'project.json', mimeType: 'application/json', buffer: json });
    await page.waitForSelector('#project', { state: 'hidden' });
    console.log('Project import, offline download and non-silent stereo WAV passed');
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('#pads .v2');
    await page.close();
    await reopenOffline();
    await standalone();
  } finally {
    server.close();
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
