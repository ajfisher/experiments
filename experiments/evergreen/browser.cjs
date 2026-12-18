const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const D = require('./src/design.js');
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
      if (msg.type() === 'error') {
        console.error(msg.text());
        errors.push(msg.text());
      }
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
      if (url.origin !== origin || !/^\/evergreen\/[\w.-]+\.(html|woff2)$/.test(request.uri)) {
        errors.push(url.href);
        return route.abort();
      }
      await route.fulfill({
        path: path.join(root, request.uri.slice(base.length)),
        contentType: request.uri.endsWith('.woff2') ? 'font/woff2' : 'text/html',
        headers: Object.fromEntries(Object.entries(response.headers).map(([k, v]) => [k, v[0].value])),
      });
    });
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
    if (process.argv.includes('--resize')) {
      const tree = { ...D.defaults(), size: 2, pieces: D.example(0) };
      await page.goto(origin + base + D.encode(tree));
      await click('#settings');
      await resizeTree();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--placement')) {
      const designUnderTest = { ...D.defaults(), room: 1, size: 2, theme: 2 };
      await page.goto(origin + base + D.encode(designUnderTest));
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
    await page.goto(origin + base.slice(0, -1));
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
    await click('#sound');
    await page.locator('input[type=checkbox]').first().check();
    await page.locator('input[type=checkbox]').last().check();
    await click('#close');
    await click('#settings');
    await resizeTree();
    await page.locator('#content select').last().selectOption('2');
    await page.locator('#content select').nth(1).selectOption('1');
    await page.locator('#content input[type=checkbox]').uncheck();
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
    await page.goto(origin + base + hash);
    assert.equal(await page.getAttribute('body', 'data-mode'), 'play');
    assert.deepEqual(await design(), D.decode(hash));
    await save('restored');
    await page.unrouteAll();
    await page.context().setOffline(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(portable);
    await save('phone');
    await page.tap('#keep');
    await save('touch');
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
