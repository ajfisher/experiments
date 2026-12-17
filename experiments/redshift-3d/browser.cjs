const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { slug, title, description, thumbnail } = require('./experiment.json');

const root = process.env.EXPERIMENT_OUTPUT || 'dist';
const origin = 'https://experiments.ajf.io';
const base = '/' + slug + '/';
const portable = pathToFileURL(path.resolve('../../exports/Redshift in 3D.html')).href;
const load = async name => (await import(pathToFileURL(path.resolve(process.env.AJF_HANDLERS, name + '.mjs')))).handler;

// Keep the public origin so relative paths and the real edge headers are exercised
// even on the slashless URL. All responses come from the local build.
async function serve(page, errors) {
  const rewrite = process.env.AJF_HANDLERS && (await load('index_redirect'));
  const headers = process.env.AJF_HANDLERS && (await load('security_cache_headers'));
  const types = { html: 'text/html; charset=utf-8', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml' };
  await page.route(/^https?:/, async route => {
    try {
      const url = new URL(route.request().url());
      assert.equal(url.origin, origin);
      const request = { uri: url.pathname };
      const response = { headers: {} };
      const event = { Records: [{ cf: { request, response } }] };
      if (rewrite) await rewrite(event);
      else if ([base, base.slice(0, -1)].includes(request.uri)) request.uri = base + 'index.html';
      if (headers) await headers(event);
      assert.ok(request.uri.startsWith(base), request.uri);
      const file = request.uri.slice(base.length);
      assert.match(file, /^[\w-]+\.(html|woff2|png|svg)$/);
      await route.fulfill({
        path: path.join(root, file),
        contentType: types[path.extname(file).slice(1)],
        headers: Object.fromEntries(Object.entries(response.headers).map(([k, v]) => [k, v[0].value])),
      });
    } catch (err) {
      errors.push(err.message);
      await route.abort();
    }
  });
}

async function sharing(page, response) {
  const { canonical, tags, size } = await page.evaluate(
    async html => {
      const head = new DOMParser().parseFromString(html, 'text/html').head;
      const tags = Object.fromEntries(
        [...head.querySelectorAll('meta')].map(m => [m.name || m.getAttribute('property'), m.content]),
      );
      const image = new Image();
      image.src = tags['og:image'];
      await image.decode();
      return {
        canonical: head.querySelector('[rel=canonical]').href,
        tags,
        size: [image.naturalWidth, image.naturalHeight],
      };
    },
    await response.text(),
  );
  assert.equal(canonical, origin + base);
  assert.equal(tags['og:url'], canonical);
  assert.ok(tags['og:title'].includes(title));
  assert.equal(tags.description, description);
  assert.equal(tags['og:description'], description);
  assert.equal(tags['og:image'], canonical + thumbnail);
  assert.equal(tags['og:image:type'], 'image/png');
  assert.ok(tags['og:image:alt']);
  assert.deepEqual(size, [1200, 630]);
  assert.deepEqual([Number(tags['og:image:width']), Number(tags['og:image:height'])], size);
  assert.equal(tags['twitter:card'], 'summary_large_image');
  for (const name of ['title', 'description', 'image', 'image:alt']) {
    assert.equal(tags['twitter:' + name], tags['og:' + name]);
  }
}

// Compare sparse samples from the same paused frame within a single browser,
// instead of maintaining GPU-specific reference images.
function sample(page) {
  return page.locator('#screen').evaluate(canvas => {
    const { width, height } = canvas;
    const pixels = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, width, height).data.buffer);
    return [0.15, 0.45, 0.75].map(start => {
      let hash = 0;
      for (let y = 0; y < height; y += 7) {
        for (let x = Math.floor(width * start); x < width * (start + 0.1); x += 5) {
          hash = Math.imul(hash ^ pixels[y * width + x], 16777619);
        }
      }
      return hash;
    });
  });
}

async function exercise(page) {
  const click = selector => page.locator(selector).click();
  const scrub = page.locator('#scrub');
  const split = page.locator('#split');
  const box = await split.boundingBox();
  await split.click({ position: { x: box.width * 0.65, y: box.height / 2 } });
  assert.ok(Number(await split.inputValue()) > 600);
  const right = await sample(page);
  await split.click({ position: { x: box.width * 0.35, y: box.height / 2 } });
  const left = await sample(page);
  assert.deepEqual([left[0], left[2]], [right[0], right[2]]);
  assert.notEqual(left[1], right[1], 'Dragging the divider should change the middle of the scene');
  const passes = new Set();
  for (const mode of [3, 2, 1, 0, 4]) {
    await click('[data-mode="' + mode + '"]');
    passes.add((await sample(page)).join());
  }
  assert.equal(passes.size, 5, 'Each rendering stage should look different');
  await click('[data-mode="5"]');
  await page.waitForFunction(() => document.getElementById('scrub').valueAsNumber > 1);
  await page.keyboard.press('k');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.match(await page.textContent('#phase'), /Route data/);
  const points = await sample(page);
  await click('[data-frame="1120"]');
  assert.match(await page.textContent('#phase'), /Final frame/);
  assert.notDeepEqual(await sample(page), points);
  console.log('Divider, five distinct views and interactive tour');

  await click('#orbit');
  await click('[data-frame="312"]');
  assert.equal(await page.getAttribute('#orbit', 'aria-pressed'), 'true');
  const loop = await sample(page);
  const { x, y, width, height } = await page.locator('#screen').boundingBox();
  await page.mouse.move(x + width * 0.6, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.4, y + height / 2, { steps: 3 });
  await page.mouse.up();
  assert.notDeepEqual(await sample(page), loop, 'Orbit drag should rotate the mesh');
  await click('#chase');
  await click('[data-frame="795"]');
  assert.equal(await scrub.inputValue(), '795');
  await scrub.press('ArrowLeft');
  assert.equal(await scrub.inputValue(), '794');
  await click('#speed');
  assert.match(await page.textContent('#speed'), /0\.5/);
  await click('#play');
  await page.waitForFunction(() => Number(document.getElementById('scrub').value) > 795);
  await click('#play');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  await click('#info');
  assert.ok(await page.isVisible('#about'));
  assert.match(await page.textContent('#about'), /OpenStreetMap/);
  await click('#close');
  assert.ok(await page.isHidden('#about'));
  console.log('Orbit, camera, timeline, playback and credits');
}

async function resize(page, cdp, width, height, mobile) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    mobile,
    screenWidth: width,
    screenHeight: height,
    deviceScaleFactor: 1,
  });
  await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
  const clipped = await page.evaluate(() => {
    const targets = document.querySelectorAll(
      'header a, #info, #screen, #camera button, #modes button, #controls button, #scrub',
    );
    return [...targets]
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1);
      })
      .map(el => el.id || el.textContent);
  });
  assert.deepEqual(clipped, [], 'Controls at ' + width + '×' + height);
}

async function check() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--redshift-3d-worker', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1240, height: 860 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const cdp = await page.context().newCDPSession(page);
    const errors = [];
    page.setDefaultTimeout(3500);
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await serve(page, errors);
    for (const uri of [base.slice(0, -1), base]) {
      const response = await page.goto(origin + uri);
      assert.ok(
        await page.evaluate(async () => {
          await document.fonts.ready;
          return document.fonts.check('italic 800 24px Race') && document.fonts.check('500 14px Plex');
        }),
      );
      assert.deepEqual(errors, []);
      assert.ok(await page.isHidden('#error'));
      await resize(page, cdp, 1240, 860, false);
      await sharing(page, response);
      console.log(uri, 'loaded with local share card');
    }
    const preview = async name => {
      if (process.env.REDSHIFT_PREVIEWS) {
        const [width, height] = await page.evaluate(() => [innerWidth, innerHeight]);
        const { data } = await cdp.send('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height, scale: 1 },
        });
        const image = Buffer.from(data, 'base64');
        assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [width, height]);
        require('node:fs').mkdirSync('build', { recursive: true });
        require('node:fs').writeFileSync(path.join('build', name + '.png'), image);
      }
    };
    await preview('desktop');
    await exercise(page);
    await page.unrouteAll();
    await page.context().setOffline(true);
    page.on('request', req => {
      if (req.url() !== portable) errors.push(req.url());
    });
    await page.goto(portable);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
    ]) {
      await resize(page, cdp, width, height, true);
      await preview('phone-' + width);
      await page.tap('#orbit');
      await page.tap('[data-frame="312"]');
      const loop = await sample(page);
      await page.tap('[data-frame="1120"]');
      assert.notDeepEqual(await sample(page), loop, 'Jump to bridge towers');
      await page.tap('[data-mode="4"]');
      assert.ok(await page.isVisible('#split'));
      assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [width, height]);
      console.log('Offline touch replay', width, height);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

check().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
