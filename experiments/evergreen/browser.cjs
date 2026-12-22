const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const D = require('./src/design.js');
const { thumbnail, description } = require('./experiment.json');
const origin = 'https://experiments.ajf.io';
const base = '/evergreen/';
const root = process.env.EXPERIMENT_OUTPUT || 'dist';
const portable = pathToFileURL(path.resolve('../../exports/Evergreen.html')).href;
const errors = [];
const previewOnly = process.argv.includes('--preview');
async function run() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--evergreen-worker', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.text().includes('room bake could not be loaded')) {
        console.error(msg.text());
        errors.push(msg.text());
      }
    });
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      window.fires = [];
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop && this.buffer?.duration > 30)
          window.fires.push([this.buffer.numberOfChannels, this.loopStart]);
        return start.apply(this, args);
      };
    });
    const handlers = process.env.AJF_HANDLERS;
    const load = async (name) => (await import(pathToFileURL(path.resolve(handlers, name + '.mjs')))).handler;
    const rewrite = handlers && (await load('index_redirect')),
      secure = handlers && (await load('security_cache_headers'));
    await page.route(/^https?:/, async (route) => {
      const url = new URL(route.request().url());
      const request = { uri: url.pathname },
        response = { headers: {} },
        event = { Records: [{ cf: { request, response } }] };
      if (rewrite) await rewrite(event);
      else if ([base, base.slice(0, -1)].includes(request.uri)) request.uri = base + 'index.html';
      if (secure) await secure(event);
      const card = request.uri === base + thumbnail;
      if (url.origin !== origin || (!card && !/^\/evergreen\/[\w.-]+\.(html|woff2)$/.test(request.uri))) {
        errors.push(url.href);
        return route.abort();
      }
      await route.fulfill({
        path: path.join(root, request.uri.slice(base.length)),
        contentType: card ? 'image/jpeg' : request.uri.endsWith('.woff2') ? 'font/woff2' : 'text/html',
        headers: Object.fromEntries(Object.entries(response.headers).map(([k, v]) => [k, v[0].value])),
      });
    });
    async function visit(url) {
      await page.goto(url);
      await page.waitForSelector('#loading', { state: 'hidden' });
    }
    const click = (sel) => page.locator(sel).click();
    const save = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      if (previewOnly || process.env.EVERGREEN_PREVIEWS) {
        fs.mkdirSync('build', { recursive: true });
        await page.screenshot({ path: 'build/' + name + '.png' });
      }
      assert.deepEqual(errors, []);
      console.log(name, page.url().split('#')[0]);
    };
    // Read in the page. Playwright's URL-change event can lag a synchronous replaceState.
    const design = async () => D.decode(await page.evaluate(() => location.hash));
    async function exportModel(name) {
      await click('#share');
      const before = await design();
      const link = await page.inputValue('#content input');
      assert.deepEqual(D.decode(new URL(link, origin).hash), before);
      const button = page.getByRole('button', { name: 'Download 3D tree (.glb)' });
      const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
      assert.equal(file.suggestedFilename(), 'Evergreen.glb');
      const data = fs.readFileSync(await file.path());
      assert.equal(data.toString('ascii', 0, 4), 'glTF');
      assert.equal(data.readUInt32LE(8), data.length);
      const doc = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
      assert.equal(doc.asset.version, '2.0');
      assert.ok(doc.images.length && doc.images.every((img) => img.mimeType === 'image/png' && !img.uri));
      assert.equal(doc.buffers.length, 1);
      assert.ok(!doc.buffers[0].uri);
      assert.ok(!doc.cameras && !doc.animations);
      const node = (name) => doc.nodes.find((n) => n.name === name);
      assert.ok(node('Fraser fir • needle sprays'));
      assert.ok(!node('Printed wrapping paper'));
      assert.equal(node('Fraser fir').matrix[0], [0.5, 1, 1.5][before.size]);
      assert.equal(node('Decorations')?.children.length ?? 0, before.pieces.length);
      if (before.pieces.length) {
        assert.equal(node('Decorations').scale[0], node('Fraser fir').matrix[0]);
        for (const [i, id] of node('Decorations').children.entries()) {
          const piece = before.pieces[i],
            item = doc.nodes[id];
          assert.ok(item.children.length);
          if (piece.type === 'ornament') {
            const [x, y, z] = item.matrix.slice(12, 15);
            const angle = D.angle(piece.at);
            assert.ok(Math.abs(x * Math.cos(angle) - z * Math.sin(angle)) < 1e-6);
            assert.ok(x * Math.sin(angle) + z * Math.cos(angle) > 0);
            assert.ok(Math.abs(y - ((piece.at[1] / 255 - 0.043) * 2.44 + 0.105)) < 1e-6);
          } else if (piece.type === 'light') {
            const lamps = item.children
              .map((child) => {
                const primitive = doc.meshes[doc.nodes[child].mesh].primitives[0];
                return doc.materials[primitive.material].emissiveFactor;
              })
              .filter(Boolean);
            assert.ok(lamps.length);
            const rgb = D.lights[piece.palette][1][0].slice(1).match(/../g);
            for (const [channel, hex] of rgb.entries()) {
              const n = parseInt(hex, 16) / 255;
              const linear = n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
              assert.ok(Math.abs(lamps[0][channel] - (linear * piece.power) / 100) < 1e-6);
            }
          }
        }
      }
      assert.deepEqual(await design(), before);
      assert.equal(await page.inputValue('#content input'), link);
      assert.ok(await button.isEnabled());
      assert.match(await page.textContent('#exportStatus'), /Evergreen\.glb/);
      if (process.env.EVERGREEN_PREVIEWS) {
        fs.mkdirSync('build', { recursive: true });
        await file.saveAs('build/' + name + '.glb');
        await save(name);
      }
      console.log(
        name,
        before.pieces.length,
        'decorations,',
        doc.nodes.length,
        'nodes,',
        data.length,
        'bytes',
      );
      await click('#close');
    }
    async function resizeTree() {
      const originalPieces = (await design()).pieces;
      // The label also contains the option text. Match its caption, then the nested control.
      const height = page.locator('#content label').filter({ hasText: 'Tree height' }).locator('select');
      await height.selectOption('1');
      assert.equal((await design()).size, 1);
      assert.deepEqual((await design()).pieces, originalPieces);
      await height.selectOption('2');
      assert.equal((await design()).size, 2);
      assert.deepEqual((await design()).pieces, originalPieces);
      console.log('Resized tree in place');
    }
    async function fireSound() {
      await click('#sound');
      const ambience = page.locator('input[type=checkbox]').first();
      await ambience.check();
      await page.waitForFunction(() => window.fires.length);
      await ambience.uncheck();
      await ambience.check();
      assert.deepEqual(await page.evaluate(() => window.fires), [[2, 1.2]]);
      await page.locator('input[type=checkbox]').last().check();
      await click('#close');
      console.log('Decoded and looped one stereo recording through ambience changes');
    }
    async function ornamentPhoto() {
      // Use the saved tree directly so the test starts in the default tool.
      const tree = { ...D.defaults(), size: 2, pieces: D.example(0) };
      await visit(portable + D.encode(tree));
      await page.waitForSelector('#snap');
      const place = () => page.mouse.click(720, 405);
      await place();
      await page.mouse.move(840, 400);
      await page.mouse.down();
      await page.mouse.move(590, 400, { steps: 5 });
      await page.mouse.up();
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await place();
      const after = await design();
      const added = after.pieces.slice(tree.pieces.length);
      assert.equal(added.length, 2);
      assert.equal(added[0].at[1], added[1].at[1]);
      assert.ok(Math.abs(added[1].at[0] - 41) <= 1);
      console.log(
        'Orbited between ornaments',
        added.map((p) => p.at),
      );
      await page.keyboard.press('c');
      await page.waitForTimeout(700);
      await save('parked');

      // Two exports in the same animation frame must match exactly, even
      // with twinkling lights and moving shadows. Suppress these two downloads.
      const equal = await page.evaluate(() => {
        const capture = document.querySelector('#snap');
        const files = [];
        const click = HTMLAnchorElement.prototype.click;
        try {
          HTMLAnchorElement.prototype.click = function () {
            files.push(this.href);
          };
          capture.click();
          document.querySelector('#settings').click();
          document.querySelector('#stow').click();
          capture.click();
          return files.length === 2 && files[0].startsWith('data:image/jpeg;') && files[0] === files[1];
        } finally {
          HTMLAnchorElement.prototype.click = click;
        }
      });
      assert.ok(equal, 'Clean photo matches the view with ladder stowed');
      await click('#settings');
      assert.match(await page.textContent('#stow'), /Bring ladder back/);
      await click('#close');
      await click('#tabs button:last-child');
      await click('#tabs button:first-child');
      await save('stowed');
      await page.keyboard.press('h');
      await click('#settings');
      assert.match(await page.textContent('#stow'), /Put ladder away/);
      await click('#close');
      await page.keyboard.press('l');
      await page.waitForTimeout(925);
      const download = page.waitForEvent('download');
      await page.keyboard.press('p');
      const shot = await download;
      assert.ok(fs.statSync(await shot.path()).size > 10000);
      assert.equal(await page.getAttribute('#climb', 'aria-pressed'), 'true');
      if (process.env.EVERGREEN_PREVIEWS) await shot.saveAs('build/treetop.jpg');
      await page.keyboard.press('h');
      assert.equal(await page.getAttribute('#climb', 'aria-pressed'), 'false');
      assert.deepEqual(await design(), after);
      console.log('Photographed from the ladder and put it away without changing the tree');
      assert.deepEqual(errors, []);
    }
    if (process.argv.includes('--photo')) return await ornamentPhoto();
    async function movement() {
      const hash = D.encode(D.defaults());
      await page.setViewportSize({ width: 1440, height: 900 });
      await visit(origin + base + hash);
      await page.waitForSelector('#movement');
      const checkMode = async (orbit) => {
        assert.equal(await page.getAttribute('#moveOrbit', 'aria-pressed'), String(orbit));
        assert.equal(await page.getAttribute('#moveWalk', 'aria-pressed'), String(!orbit));
        const active = await page.evaluate(() => {
          const [on, off] = ['true', 'false'].map((value) =>
            document.querySelector('#movement [aria-pressed="' + value + '"]'),
          );
          return getComputedStyle(on).backgroundColor !== getComputedStyle(off).backgroundColor;
        });
        assert.ok(active, 'The active movement mode must be visually distinct');
        assert.equal(await page.evaluate(() => location.hash), hash);
      };
      await checkMode(true);
      await click('#tabs button:last-child');
      await checkMode(true);
      await click('#erase');
      await checkMode(true);
      await click('#moveWalk');
      await click('#tabs button:nth-child(2)');
      await page.keyboard.press('h');
      await click('#orbit');
      assert.ok(await page.isHidden('#movement'));
      await click('#edit');
      await checkMode(false);
      await click('#settings');
      const orbitSetting = page.getByRole('checkbox', { name: 'Circle tree while decorating' });
      assert.ok(!(await orbitSetting.isChecked()));
      await orbitSetting.check();
      await click('#close');
      await checkMode(true);

      // Use the position of a pin to distinguish a free pan from circling.
      await page.mouse.click(720, 389);
      const anchor = page.locator('#anchor');
      const start = (await anchor.boundingBox()).x;
      await page.locator('#moveWalk').press('Enter');
      await checkMode(false);
      await save('walk');
      await page.mouse.move(720, 390);
      await page.mouse.down();
      await page.mouse.move(635, 390);
      await page.mouse.up();
      await page.evaluate(() => new Promise(requestAnimationFrame));
      assert.ok((await anchor.boundingBox()).x > start + 180, 'Walk lets the tree move off centre');
      await page.keyboard.press('m');
      await checkMode(true);
      await page.waitForFunction(
        (x) => Math.abs(document.querySelector('#anchor').getBoundingClientRect().x - x) < 6,
        start,
      );
      await page.keyboard.press('m');
      await page.keyboard.down('d');
      await page.waitForFunction(
        (x) => document.querySelector('#anchor').getBoundingClientRect().x < x - 55,
        start,
      );
      await page.keyboard.up('d');
      await checkMode(false);
      console.log('Switched between walking, strafing and circling with a strand in progress');
      for (const [width, height] of [
        [390, 844],
        [844, 390],
        [320, 568],
      ]) {
        await page.setViewportSize({ width, height });
        await page.tap('#moveOrbit');
        await checkMode(true);
        await page.tap('#moveWalk');
        await checkMode(false);
        assert.equal(await page.textContent('#anchors'), '1 pinned');
        assert.ok(await page.isVisible('#strand'));
      }
      await save('walk-phone');
    }
    if (process.argv.includes('--movement')) return await movement();
    async function circleTree() {
      await visit(origin + base + D.encode({ ...D.defaults(), pieces: [] }));
      await fireSound();
      await click('#tabs button:nth-child(2)');
      const pin = () => page.mouse.click(720, 389);
      await pin();
      await page.waitForSelector('#anchor');
      async function walk(key) {
        const x = (await page.locator('#anchor').boundingBox()).x;
        assert.ok(Math.abs(x - 714) < 6, 'Last pin is centred before ' + key + ' at ' + x);
        console.log('Circling with', key, 'from', x);
        await page.keyboard.down(key);
        await page.waitForFunction(
          (start) => document.querySelector('#anchor').getBoundingClientRect().x < start - 26,
          x,
        );
        await page.keyboard.up(key);
      }
      await walk('d');
      await pin();
      await page.keyboard.press('l');
      await page.waitForTimeout(950);
      await pin();
      await walk('ArrowRight');
      await pin();
      await click('#finish');
      const { points } = (await design()).pieces.at(-1);
      assert.equal(points.length, 4);
      for (const i of [0, 2]) {
        assert.ok(points[i + 1][0] > points[i][0], 'Circle right with a held key');
        assert.equal(points[i + 1][1], points[i][1]);
      }
      assert.ok(points[2][1] > points[1][1]);
      console.log('Walked and climbed while pinning lights', points);

      await page.setViewportSize({ width: 390, height: 844 });
      await visit(portable + D.encode({ ...D.defaults(), pieces: [] }));
      await fireSound();
      await page.tap('#tabs button:nth-child(3)');
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, x, y) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
        });
      const tap = () => page.touchscreen.tap(195, 380);
      await tap();
      for (let i = 0; i < 7; i++) {
        await touch('touchStart', 275, 357);
        await touch('touchMove', 130, 369);
        await touch('touchEnd');
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await page.textContent('#anchors'), i + 1 + ' pinned', 'Swiping does not pin');
        await tap();
      }
      await save('swipe');
      const box = await page.locator('#stick').boundingBox();
      const x = (await page.locator('#anchor').boundingBox()).x;
      await touch('touchStart', box.x + box.width / 2, box.y + box.height / 2);
      await touch('touchMove', box.x + box.width / 2 - 30, box.y + box.height / 2 + 3);
      await page.waitForFunction(
        (start) => document.querySelector('#anchor').getBoundingClientRect().x > start + 12,
        x,
      );
      await touch('touchEnd');
      await tap();
      await page.tap('#finish');
      const strand = (await design()).pieces.at(-1);
      assert.equal(strand.type, 'tinsel');
      assert.equal(strand.points.length, 9);
      for (let i = 1; i < 8; i++) {
        const [angle, level] = strand.points[i];
        assert.equal(level, strand.points[0][1], 'Maintain height around tree');
        const change = (angle - strand.points[i - 1][0] + 256) % 256;
        assert.ok(change >= 39 && change <= 43, 'Stay centred through 360 degrees');
      }
      assert.ok(strand.points[8][0] < strand.points[7][0], 'Touch stick reverses the circle');
      console.log('Pinned tinsel around an entire tree via swipes and stick', strand.points);
      await page.tap('#tabs button:first-child');
      await tap();
      await touch('touchStart', 120, 340);
      await touch('touchMove', 267, 352);
      await touch('touchEnd');
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await tap();
      const pieces = (await design()).pieces;
      assert.equal(pieces.length, 3, 'Swipe did not hang an extra ornament');
      const [, first, second] = pieces;
      assert.equal(first.at[1], second.at[1]);
      assert.ok(Math.abs(((first.at[0] - second.at[0] + 256) % 256) - 41) <= 2);
      await page.tap('#settings');
      await page.tap('#stow');
      await page.tap('#settings');
      assert.match(await page.textContent('#stow'), /Bring ladder back/);
      await page.tap('#close');
      await cdp.detach();
      assert.deepEqual(errors, []);
    }
    if (process.argv.includes('--glb')) {
      await visit(origin + base.slice(0, -1));
      await click('#keep');
      await exportModel('traditional');
      await visit(origin + base + D.encode({ ...D.defaults(), size: 0 }));
      await exportModel('bare-tree');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.context().setOffline(true);
      const pieces = D.ornaments.map((_, item) => ({
        type: 'ornament',
        item,
        at: D.anchor(item * 2.4, 0.21 + item * 0.022),
      }));
      for (let i = 0; i < 4; i++) {
        const points = [
          D.anchor(-1, 0.3 + i * 0.15),
          D.anchor(0.2, 0.37 + i * 0.15),
          D.anchor(1, 0.31 + i * 0.15),
        ];
        pieces.push({ ...D.strand(i), style: i, power: i * 30, points });
        pieces.push({ type: 'tinsel', style: i, points });
      }
      pieces.push({ type: 'top', item: 1 });
      await visit(portable + D.encode({ ...D.defaults(), size: 2, pieces }));
      await click('#orbit');
      await exportModel('all-ornaments');
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--circle')) return await circleTree();
    if (process.argv.includes('--resize')) {
      const tree = { ...D.defaults(), size: 2, pieces: D.example(0) };
      await visit(origin + base + D.encode(tree));
      await click('#settings');
      await resizeTree();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--placement')) {
      const designUnderTest = { ...D.defaults(), room: 1, size: 2, theme: 2 };
      await visit(origin + base + D.encode(designUnderTest));
      await page.waitForSelector('#dock');
      await placeBall();
      return;
    }
    async function placeBall() {
      await page.mouse.click(720, 390);
      const current = await design();
      console.log('Placed ornament', current.pieces[0]);
      assert.equal(current.pieces.length, 1, await page.textContent('#toast'));
    }
    await visit(origin + base.slice(0, -1));
    const canonical = origin + base;
    assert.equal(await page.getAttribute('link[rel=canonical]', 'href'), canonical);
    const meta = (key) =>
      page.getAttribute('meta[property="' + key + '"],meta[name="' + key + '"]', 'content');
    assert.equal(await meta('og:url'), canonical);
    assert.equal(await meta('twitter:card'), 'summary_large_image');
    for (const family of ['og', 'twitter']) {
      assert.equal(await meta(family + ':image'), canonical + thumbnail);
      assert.equal(await meta(family + ':title'), await page.title());
      assert.equal(await meta(family + ':description'), description);
      assert.ok(await meta(family + ':image:alt'));
    }
    const dimensions = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, canonical + thumbnail);
    assert.deepEqual(dimensions, [1200, 630]);
    assert.equal(await meta('og:image:width'), String(dimensions[0]));
    assert.equal(await meta('og:image:height'), String(dimensions[1]));
    console.log('Verified link preview and hosted artwork', dimensions);
    await save('lodge');
    assert.ok(await page.isHidden('#loading'));
    if (previewOnly) return;
    await click('#rooms button:last-child');
    await click('#sizes button:last-child');
    await click('#collection');
    await click('#content button:nth-child(3)');
    await save('townhouse');
    await click('#start');
    assert.equal((await design()).room, 1);
    assert.equal((await design()).theme, 2);
    assert.equal((await design()).size, 2);
    await save('bare');
    await placeBall();
    await click('#undo');
    assert.equal((await design()).pieces.length, 0);
    await click('#redo');
    assert.equal((await design()).pieces.length, 1);
    await click('#erase');
    await page.mouse.click(720, 412);
    assert.equal((await design()).pieces.length, 0);
    await click('#undo');
    await click('#tabs button:nth-child(2)');
    await page.mouse.click(666, 415);
    await page.mouse.move(783, 448);
    assert.ok(await page.getAttribute('#aim path', 'd'));
    await page.mouse.click(783, 448);
    await click('#finish');
    assert.equal((await design()).pieces.at(-1).points.length, 2);
    await click('.options');
    await page.locator('#content select').first().selectOption('1');
    await page.locator('#content select').last().selectOption('2');
    await click('#content button');
    assert.equal((await design()).pieces.at(-1).pattern, 2);
    await click('#tabs button:nth-child(3)');
    await page.mouse.click(653, 479);
    await page.mouse.click(761, 484);
    await page.keyboard.press('Enter');
    assert.equal((await design()).pieces.at(-1).type, 'tinsel');
    await page.keyboard.press('l');
    assert.equal(await page.getAttribute('#climb', 'aria-pressed'), 'true');
    await page.waitForTimeout(950);
    await save('ladder');
    await click('#tabs button:last-child');
    await page.mouse.click(720, 332);
    assert.equal((await design()).pieces.at(-1).type, 'top');
    await page.keyboard.press('l');
    await page.keyboard.down('w');
    await page.waitForTimeout(204);
    await page.keyboard.up('w');
    await page.mouse.move(670, 377);
    await page.mouse.down();
    await page.mouse.move(690, 404, { steps: 4 });
    await page.mouse.up();
    await click('#centre');
    await fireSound();
    await click('#settings');
    await resizeTree();
    await page.locator('#content select').last().selectOption('2');
    await page.locator('#content select').nth(1).selectOption('1');
    await page.getByRole('checkbox', { name: 'Fireplace' }).uncheck();
    await click('#close');
    await click('#orbit');
    await click('#pause');
    const download = page.waitForEvent('download');
    await click('#photo');
    const file = await download;
    assert.ok(fs.statSync(await file.path()).size > 10000);
    await click('#share');
    const hash = new URL(await page.inputValue('#content input')).hash;
    assert.deepEqual(D.decode(hash), await design());
    await visit(origin + base + hash);
    assert.equal(await page.getAttribute('body', 'data-mode'), 'play');
    assert.deepEqual(await design(), D.decode(hash));
    await save('restored');
    await exportModel('restored-tree');
    await ornamentPhoto();
    await circleTree();
    await movement();
    await page.unrouteAll();
    await page.context().setOffline(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(portable);
    await save('phone');
    await page.tap('#keep');
    await save('touch');
    await exportModel('offline-tree');
    const undo = await page.locator('#undo').boundingBox(),
      ladder = await page.locator('#climb').boundingBox();
    assert.ok(undo.x + undo.width < ladder.x, 'Touch tool rails must be separate');
    const before = (await design()).pieces.length;
    await page.touchscreen.tap(196, 380);
    assert.equal((await design()).pieces.length, before + 1);
    await page.tap('#orbit');
    await save('orbit');
    await page.tap('#edit');
    await page.setViewportSize({ width: 844, height: 390 });
    await save('landscape');
    await page.tap('#home');
    await page.setViewportSize({ width: 320, height: 568 });
    await save('narrow');
    await page.setViewportSize({ width: 1024, height: 768 });
    await save('tablet');
    await page.tap('#sizes button:first-child');
    await page.tap('#start');
    assert.equal((await design()).size, 0);
    await save('small');
    await page.goBack();
    await page.waitForFunction(() => location.hash.startsWith('#fir1-'));
    assert.equal((await design()).pieces.length, before + 1, 'Back restores the previous tree');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
