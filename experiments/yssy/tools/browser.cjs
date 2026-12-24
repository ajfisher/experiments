// Hosted acceptance check. Chrome only sees the local build, the versioned world
// and satellite packs in .local, and synthetic responses for the live services.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { crc32, deflateSync } = require('node:zlib');
const { chromium } = require('playwright');
const { slug, title, thumbnail } = require('../experiment.json');

const root = path.resolve(__dirname, '..');
const dist = path.resolve(root, process.env.EXPERIMENT_OUTPUT || 'dist');
const input = path.resolve(root, '../../.local/yssy/input');
const origin = 'https://experiments.ajf.io';
const full = process.argv.includes('--full');
const captured = process.env.YSSY_CAPTURE;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

// A textured 256px tile exercises real bitmap decoding and texture uploads.
function tileFixture() {
  function chunk(tag, bytes) {
    const data = Buffer.concat([Buffer.from(tag), bytes]);
    const size = Buffer.alloc(4),
      checksum = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length);
    checksum.writeUInt32BE(crc32(data));
    return Buffer.concat([size, data, checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(256);
  header.writeUInt32BE(256, 4);
  header[8] = 8;
  header[9] = 2;
  const stride = 1 + 256 * 3;
  const rgb = Buffer.alloc(256 * stride);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const offset = stride * y + 1 + x * 3;
      rgb[offset] = 75 + (x % 32);
      rgb[offset + 1] = 90 + (y % 32);
      rgb[offset + 2] = 65 + ((x ^ y) % 32);
    }
  const tile = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rgb)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  assert.ok(tile.length > 900);
  return tile;
}
const tile = tileFixture();

function api(route, url, run) {
  const key = url.pathname.slice('/yssy/api/'.length);
  const name = key.split('/')[0];
  assert.equal(url.search, '');
  const count = (run.hits[name] = (run.hits[name] || 0) + 1);
  if (count === 1) console.log('Mocking', name);
  if (key === 'capabilities') {
    return run.extras ? route.fulfill({ json: { version: 1 } }) : route.fulfill({ status: 404 });
  }
  if (key === 'aircraft') {
    const now = Date.now();
    const elapsed = (now - run.start) / 1000;
    return route.fulfill({
      json: {
        now,
        ac: [
          {
            hex: '7c0001',
            flight: 'QFA123',
            t: 'B738',
            r: 'VH-TS1',
            lat: -33.9345 - elapsed * 0.0006,
            lon: 151.1712,
            alt_baro: 1500,
            gs: 130,
            track: 180,
            seen_pos: 0,
          },
          {
            hex: '7c0002',
            flight: 'QFA124',
            lat: -33.9365,
            lon: 151.1665,
            alt_baro: 'ground',
            gs: 0,
            true_heading: 90,
            seen_pos: 0,
          },
        ],
      },
    });
  }
  assert.ok(run.extras, 'Unexpected optional request after capabilities failed: ' + key);
  if (key === 'weather') {
    return route.fulfill({
      json: [
        {
          icaoId: 'YSSY',
          obsTime: Math.floor(Date.now() / 1000),
          temp: 24,
          dewp: 14,
          wdir: 40,
          wspd: 10,
          visib: '6+',
          altim: 1016,
          rawOb: 'YSSY TEST',
          clouds: [],
        },
      ],
    });
  }
  if (key === 'type/7c0002') {
    return route.fulfill({ json: { response: { aircraft: { icao_type: 'A333', registration: 'VH-TS2' } } } });
  }
  if (/^callsign\/QFA12[34]$/.test(key)) {
    return route.fulfill({
      json: {
        response: {
          flightroute: {
            origin: { iata_code: 'MEL', municipality: 'Melbourne' },
            destination: { iata_code: 'SYD', municipality: 'Sydney' },
          },
        },
      },
    });
  }
  if (/^tile\/1[5-9]\/\d+\/\d+$/.test(key)) {
    const [, z, y, x] = key.split('/').map(Number);
    run.firstTile ??= Date.now();
    assert.ok(count <= 2 + (Date.now() - run.firstTile) / 125, 'Excessive aerial tile requests');
    assert.ok(y < x && x < 2 ** z, 'Expected a Sydney tile in z/y/x order');
    return route.fulfill({ contentType: 'image/png', body: tile });
  }
  throw new Error('Unexpected API request ' + key);
}

async function serve(route, run, handlers) {
  const url = new URL(route.request().url());
  assert.equal(url.origin, origin, 'Unexpected external request ' + url.href);
  assert.equal(route.request().method(), 'GET');
  if (url.pathname.startsWith('/yssy/api/')) return api(route, url, run);

  const request = { uri: url.pathname },
    response = { headers: {} };
  const event = { Records: [{ cf: { request, response } }] };
  if (handlers) {
    await handlers.rewrite(event);
    await handlers.secure(event);
  } else if (request.uri === '/yssy' || request.uri === '/yssy/') {
    request.uri = '/yssy/index.html';
  }
  const headers = Object.fromEntries(Object.entries(response.headers).map(([key, [h]]) => [key, h.value]));
  const pack = /^\/static\/yssy\/([0-9a-f]{16})\/(world\/[\w-]+\.(?:bin|json)\.gz|base\/1[1-4]\.bin)$/.exec(
    request.uri,
  );
  let file;
  if (pack) {
    run.version ||= pack[1];
    assert.equal(pack[1], run.version, 'Mixed world versions');
    run.packs.add(pack[2]);
    file = path.join(input, pack[2]);
    if (run.packs.size % 4 === 0) console.log('Serving scene asset', run.packs.size, pack[2]);
  } else {
    assert.ok(request.uri.startsWith('/yssy/'), 'Unexpected static request ' + request.uri);
    file = path.resolve(dist, request.uri.slice('/yssy/'.length));
    assert.ok(file.startsWith(dist + path.sep));
  }
  assert.ok(fs.existsSync(file), 'Missing local file ' + file);
  return route.fulfill({
    path: file,
    contentType: mime[path.extname(file)] || 'application/octet-stream',
    headers,
  });
}

async function checkModelCleanup(page) {
  const counts = await page.evaluate(() => {
    const { eng, fleet, THREE } = window.SYD;
    const renderer = eng.renderer;
    const memory = () => ({ ...renderer.info.memory });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 1, 200);
    camera.position.z = 60;
    const previous = renderer.getRenderTarget();
    const target = new THREE.WebGLRenderTarget(32, 32);
    renderer.setRenderTarget(target);
    try {
      // Stay in one frame so streamed terrain cannot affect the counters.
      // Warm the shared airframe and livery before measuring later flights.
      const samples = [];
      for (let i = 0; i < 5; i++) {
        const p = { type: 'DH8D', air: 'QFA', a: { reg: 'VH-TS' + i } };
        fleet.addModel(p);
        scene.add(p.model.g);
        for (const level of [1, 0]) {
          p.model.setLod(level);
          renderer.render(scene, camera);
        }
        const active = memory();
        p.model.dispose();
        samples.push({ active, removed: memory() });
      }
      return samples;
    } finally {
      renderer.setRenderTarget(previous);
      target.dispose();
    }
  });
  for (const { active, removed } of counts) {
    assert.ok(active.textures > removed.textures && active.geometries > removed.geometries);
    assert.deepEqual(removed, counts[0].removed, 'GPU resources accumulated as aircraft left the scene');
  }
  console.log('GPU counters stable across five aircraft replacements', counts[0]);
}

async function exercise(page, run) {
  const address = run.extras ? '/yssy' : '/yssy/';
  const profile = full ? 'laptop' : 'low';
  const capture = async (name) => {
    if (captured) await page.screenshot({ path: path.join(captured, name + '.png') });
  };
  console.log('Loading', address, profile);
  const navigation = await page.goto(origin + address + (full ? '' : '?quality=low'));
  if (process.env.AJF_HANDLERS) {
    assert.match(navigation.headers()['content-security-policy'], /connect-src 'self'/);
    assert.equal(navigation.headers()['x-content-type-options'], 'nosniff');
  }
  assert.equal(await page.title(), title);
  const cover = origin + '/' + slug + '/' + thumbnail;
  const meta = await page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('meta')].map((m) => [m.name || m.getAttribute('property'), m.content]),
    ),
  );
  assert.doesNotMatch(meta.robots || '', /noindex/i);
  assert.equal(meta['twitter:card'], 'summary_large_image');
  for (const family of ['og', 'twitter']) {
    assert.equal(meta[family + ':image'], cover);
    assert.ok(meta[family + ':image:alt']);
  }
  const size = await page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  }, cover);
  assert.deepEqual(size, [1200, 630]);
  assert.deepEqual(size, [Number(meta['og:image:width']), Number(meta['og:image:height'])]);
  console.log('Verified YSSY share image', size);
  await page.locator('#starts').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#o-q').inputValue(), profile);
  console.log('Ready. Checking flight worker and displayed textures.');
  await page.waitForFunction((extras) => {
    const { eng, ter, fleet, metar } = window.SYD;
    // A request or upload alone cannot pass. Observe a terrain draw with the
    // real camera, a decoded tile and the expected material on the mesh.
    function displayed(n, fine) {
      const mesh = n.mesh;
      if (
        n.z >= 15 === fine &&
        (extras || n.z === 14) &&
        mesh?.visible &&
        n.tex?.image?.width === 256 &&
        mesh.material.map === n.tex
      ) {
        if (mesh.userData.renderedTile) return true;
        if (mesh.userData.renderedTile === undefined) {
          mesh.userData.renderedTile = false;
          const original = mesh.onAfterRender;
          mesh.onAfterRender = function (...args) {
            original.apply(this, args);
            if (args[2] === eng.camera && args[4].map === n.tex) {
              this.userData.renderedTile = true;
              this.onAfterRender = original;
            }
          };
        }
      }
      return n.ch?.some((child) => displayed(child, fine));
    }
    return (
      fleet.feedState === 'live' &&
      fleet.map.get('7c0001')?.init &&
      fleet.map.get('7c0002')?.init &&
      ter.roots.some((n) => displayed(n, false)) &&
      (!extras ||
        (ter.roots.some((n) => displayed(n, true)) &&
          metar?.rawOb === 'YSSY TEST' &&
          fleet.map.get('7c0002').type === 'A333'))
    );
  }, run.extras);
  assert.ok(page.workers().some((worker) => new URL(worker.url()).pathname === '/yssy/src/live.js'));
  assert.equal(run.packs.size, 16, 'Expected twelve world files and four satellite packs');
  assert.equal(run.hits.capabilities, 1);
  console.log('Worker active. World', run.version, 'loaded with', run.extras ? 'base and detail' : 'base only');

  if (run.extras) {
    await capture('start');
    await page.locator('[data-start=watch]').click();
    await page.waitForFunction(() => {
      const { jets } = window.SYD.sfx;
      const buffer = jets?.[0]?.fan?.source.buffer;
      return (
        buffer?.duration > 7 &&
        jets.every((v) => v.fan?.source.loop && v.fan.source.buffer === buffer) &&
        jets.some((v) => v.id?.hex === '7c0001' && v.fan.mix.gain.value > 0)
      );
    });
    console.log('Airliner voices share a decoded loop with an active flight.');
    await page.locator('#list [data-hex="7c0001"]').waitFor({ state: 'visible' });
    await page.waitForFunction(
      () =>
        window.SYD.player.watch?.hex === '7c0001' &&
        document.querySelector('#card').textContent.includes('Melbourne'),
    );
    const z = await page.evaluate(() => window.SYD.player.watch.pos.z);
    await page.waitForFunction((start) => window.SYD.player.watch.pos.z > start + 10, z);
    await page.locator('#intro').waitFor({ state: 'detached' });
    const visible = await page.evaluate(() => {
      const { player, eng } = window.SYD;
      const p = player.watch.pos.clone().project(eng.camera);
      const x = ((1 + p.x) * innerWidth) / 2;
      return x > 0 && x < document.querySelector('#card').getBoundingClientRect().left && Math.abs(p.y) < 1;
    });
    assert.ok(visible, 'Tower view must leave the aircraft clear of the flight card');
    await capture('watch');
    await page.keyboard.press('KeyP');
    await page.waitForFunction(() => !window.SYD.eng.camera.view?.enabled);
    for (const key of ['weather', 'type', 'callsign', 'tile']) assert.ok(run.hits[key], 'Missing ' + key);
    console.log('Tower view tracks a moving aircraft with route and type details.');
    await checkModelCleanup(page);
  } else {
    assert.equal(await page.locator('#o-wx option[value=live]').count(), 0);
    await capture('satellite');
    await page.locator('[data-start=jet]').click();
    await page.waitForFunction(() => window.SYD.player.veh?.kind === 'jet');
    const position = await page.evaluate(() => window.SYD.player.veh.pos.toArray());
    await page.keyboard.down('Space');
    try {
      await page.waitForFunction(([x, , z]) => {
        const p = window.SYD.player.veh.pos;
        return Math.hypot(p.x - x, p.z - z) > 20;
      }, position);
    } finally {
      await page.keyboard.up('Space');
    }
    await capture('jet');
    console.log('Jet rolled over 20 m with optional services unavailable.');
  }
  if (run.hits.aircraft < 2) await page.waitForResponse(origin + '/yssy/api/aircraft', { timeout: 8000 });
  assert.ok(run.hits.aircraft >= 2, 'Aircraft worker must keep polling');
  console.log(address, run.hits);
}

async function check(extras, handlers) {
  // Release the whole browser and its GPU process before loading the other URL.
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    args: [
      `--${slug}-worker`,
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    ],
  });
  try {
    const run = { extras, hits: Object.create(null), packs: new Set(), start: Date.now() };
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(40000);
    let fail;
    const failure = new Promise((_, reject) => {
      fail = reject;
    });
    page.on('pageerror', fail);
    page.on('crash', () => fail(new Error('Chrome renderer crashed')));
    page.on('console', (message) => {
      if (message.text().startsWith('YSSY stage')) console.log(message.text());
      if (message.type() !== 'error') return;
      const url = message.location().url;
      if (!extras && url === origin + '/yssy/api/capabilities' && message.text().includes('404')) return;
      fail(new Error(message.text() + ' ' + url));
    });
    await page.context().route('**/*', async (route) => {
      try {
        await serve(route, run, handlers);
      } catch (error) {
        fail(error);
        await route.abort().catch(() => {});
      }
    });
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const stage = document.querySelector('#load span');
        if (stage)
          new MutationObserver(() => console.log('YSSY stage', stage.textContent)).observe(stage, {
            childList: true,
          });
      });
    });
    try {
      await Promise.race([exercise(page, run), failure]);
    } catch (error) {
      console.error('Requests', run.hits, 'packs', run.packs.size);
      if (!page.isClosed()) {
        console.error(
          await page
            .evaluate(() => {
              const app = window.SYD;
              return {
                stage: document.querySelector('#load span')?.textContent,
                status: app?.fleet.feedState,
                planes: app && Array.from(app.fleet.map.values(), (p) => [p.hex, p.init, p.type]),
                weather: app?.metar?.rawOb,
                watching: app?.player.watch?.hex,
                terrain: app?.ter.shown,
              };
            })
            .catch(() => 'Page unavailable'),
        );
      }
      throw error;
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  assert.ok(
    process.argv.slice(2).every((arg) => arg === '--full'),
    'Only --full is supported',
  );
  if (captured) {
    assert.ok(path.resolve(captured).startsWith('/private/tmp/'), 'YSSY_CAPTURE must be under /private/tmp');
    fs.mkdirSync(captured, { recursive: true });
    assert.ok(fs.realpathSync(captured).startsWith('/private/tmp/'));
  }
  let handlers;
  if (process.env.AJF_HANDLERS) {
    const load = async (name) =>
      (await import(pathToFileURL(path.resolve(process.env.AJF_HANDLERS, name + '.mjs')))).handler;
    handlers = { rewrite: await load('index_redirect'), secure: await load('security_cache_headers') };
  }
  await check(true, handlers);
  await check(false, handlers);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
