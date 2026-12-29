const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const Share = require('./src/share');
const preview = process.argv.includes('--preview');
const origin = 'https://experiments.ajf.io/hearthvale';
const errors = [];
async function run() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--hearthvale-worker', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => {
      console.log(e);
      errors.push(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.log(m.text());
        errors.push(m.text());
      }
    });
    await page.route(/^https?:/, (route) => {
      const url = route.request().url().split('#')[0];
      if (![origin, origin + '/'].includes(url)) {
        errors.push(url);
        return route.abort();
      }
      return route.fulfill({
        path: path.join(process.env.EXPERIMENT_OUTPUT || 'dist', 'index.html'),
        contentType: 'text/html',
      });
    });
    async function shot(name) {
      console.log(name, await page.innerText('#name'), await page.innerText('#count'));
      if (preview || process.env.HEARTHVALE_PREVIEWS) {
        fs.mkdirSync('build', { recursive: true });
        await page.screenshot({ path: 'build/' + name + '.jpg', quality: 92 });
      }
      assert.deepEqual(errors, []);
    }
    const visit = async (url) => {
      await page.goto(url);
      await page.waitForSelector('#loading', { state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
    };
    const click = (id) => page.locator(id).first().click();
    if (process.env.HEARTHVALE_DETAILS) {
      const V = require('./src/village');
      const village = V.create();
      for (const season of ['Autumn', 'Winter']) {
        while (V.seasons[V.seasonAt(village.tick)] !== season) V.step(village);
        for (let t = 0; t < 8; t++) V.step(village);
        await visit(origin + (season === 'Autumn' ? '/' : '') + (await Share.encode(village)));
        assert.equal(await page.innerText('#season'), season);
        await shot(season);
      }
      const fisher = village.people.find((p) => p.job === village.map.fishing);
      while (village.tick < 240 && V.action(village, fisher) !== 'Casting a line') V.step(village);
      assert.equal(V.action(village, fisher), 'Casting a line');
      await visit(origin + '/' + (await Share.encode(village)));
      await click('#roster');
      await click('[data-person="' + fisher.id + '"]');
      await click('#follow');
      await page.waitForTimeout(650);
      await shot('fishing');
      await visit(origin + (await Share.encode(V.create())));
      for (let t = 0; t < 1200; t++) V.step(village);
      await visit(origin + '/' + (await Share.encode(village)));
      for (const role of ['Baker', 'Smith']) {
        const p = village.people.find((q) => V.role(village, q) === role);
        assert.ok(p);
        await click('#roster');
        await click('[data-person="' + p.id + '"]');
        await click('[data-site="' + p.job + '"]');
        await click('#locate');
        await page.waitForTimeout(850);
        await shot(role);
        await click('#close');
      }
      for (let t = 0; t < 2400; t++) V.step(village);
      const resident = village.people.find((p) => village.houses[p.home].changed && p.age >= 16);
      assert.ok(resident);
      await visit(origin + (await Share.encode(village)));
      await click('#roster');
      await click('[data-person="' + resident.id + '"]');
      await click('[data-site="' + resident.home + '"]');
      assert.match(await page.innerText('#body'), /Renovated in Year/);
      await click('#locate');
      await page.waitForTimeout(800);
      await shot('renovated');
      const hills = V.create(93913, 1);
      await visit(origin + (await Share.encode(hills)));
      await shot('uplands');
      const mason = hills.people.find((p) => p.job === hills.map.wild);
      await click('#roster');
      await click('[data-person="' + mason.id + '"]');
      await click('[data-site="' + mason.job + '"]');
      await click('#locate');
      await page.waitForTimeout(750);
      await shot('quarry');
      for (const [i, pattern] of ['Riverside rows', 'Long street'].entries()) {
        let demo;
        for (let seed = 1; seed < 40; seed++) {
          demo = V.create(seed);
          if (demo.map.pattern === pattern) break;
        }
        assert.equal(demo.map.pattern, pattern);
        console.log(pattern, 'seed', demo.map.seed);
        await visit(origin + (i ? '' : '/') + (await Share.encode(demo)));
        await shot('pattern-' + i);
      }
      return;
    }
    await visit(origin + '/');
    await shot('village');
    if (process.argv.includes('--portraits')) {
      await click('#pause');
      await click('#roster');
      await click('[data-person]');
      await click('#follow');
      await page.waitForTimeout(500);
      await page.mouse.move(972, 555);
      await page.mouse.wheel(0, -830);
      await page.waitForTimeout(750);
      await shot('portrait');
      return;
    }
    await click('#roster');
    await click('[data-person]');
    await page.selectOption('#wish', { label: 'Go fishing' });
    await page.selectOption('#wish', { label: 'Start an impromptu celebration' });
    await page.selectOption('#wish', '2');
    await click('#follow');
    assert.equal(await page.innerText('#follow'), 'Stop following');
    await page.waitForTimeout(1100);
    await shot('following');
    if (process.argv.includes('--follow')) return;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await shot('phone-follow');
    await click('#close');
    await click('#reset');
    await page.waitForTimeout(800);
    await shot('phone');
    assert.ok(await page.locator('#time').evaluate((el) => el.getBoundingClientRect().left >= 0));
    if (preview) return;
    await click('[data-speed="30"]');
    await page.waitForFunction(() => document.getElementById('year').textContent !== 'Year 1');
    await click('#pause');
    await click('#share');
    const code = async () => {
      await page.waitForSelector('#copy:enabled');
      return page.inputValue('#code');
    };
    const url = await code(),
      hash = new URL(url).hash;
    const snapshot = await Share.decode(hash);
    assert.ok(snapshot.tick >= 60 && snapshot.people.some((p) => p.wish === 2));
    await shot('share');
    await page.setViewportSize({ width: 1366, height: 830 });
    await visit(origin + hash);
    assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play');
    await click('#share');
    assert.equal(Share.pack(await Share.decode(new URL(await code()).hash)), Share.pack(snapshot));
    await click('#close');
    await click('#roster');
    await click('[data-person]');
    await click('[data-site]');
    await click('#locate');
    await page.waitForTimeout(700);
    await shot('household');
    await click('#close');
    await click('#reset');
    await page.waitForTimeout(650);
    await page.mouse.move(550, 330);
    await page.mouse.down();
    await page.mouse.move(690, 430, { steps: 4 });
    await page.mouse.up();
    await page.mouse.wheel(0, 340);
    await page.waitForTimeout(550);
    await shot('orbit');
    for (const [kind, seed] of [
      [1, 93913],
      [2, 9928726],
    ]) {
      await click('#village');
      await page.selectOption('#kind', String(kind));
      await page.fill('#seed', String(seed));
      await click('#new');
      await page.waitForFunction(() => document.getElementById('name').innerText !== 'Hearthvale');
      await page.waitForTimeout(350);
      await click('#pause');
      await click('#share');
      const fresh = await Share.decode(new URL(await code()).hash);
      assert.equal(fresh.map.kind, kind);
      assert.equal(fresh.map.seed, seed);
      await click('#close');
      await shot('landscape-' + kind);
    }
    await visit(origin + '/');
    const local = await page.innerText('#name');
    assert.notEqual(local, 'Hearthvale');
    await click('#share');
    await page.fill('#paste', hash);
    await click('#visit');
    await page.waitForFunction(() => document.getElementById('name').innerText === 'Hearthvale');
    await click('#news');
    await shot('chronicle');
    await click('[data-edition=story]');
    assert.ok(await page.locator('.entry.prose [data-place]').count());
    await click('[data-edition=facts]');
    await click('.entry [data-place]');
    assert.ok(await page.locator('#locate').isVisible());
    await click('#back');
    await click('.entry [data-jump]');
    assert.ok(await page.locator('#follow,[data-place],#locate').count());
    await click('#back');
    await click('#body .outline[data-place]');
    await page.waitForTimeout(650);
    await shot('graveyard');
    await click('.row[data-jump="22"]');
    await page.waitForTimeout(650);
    await shot('stone');
    await click('#depth');
    assert.equal(await page.getAttribute('#depth', 'aria-expanded'), 'true');
    assert.ok(await page.locator('#tree[open]').isVisible());
    assert.ok(await page.locator('#pedigree > svg path').count());
    await click('#shrink');
    await click('#fitTree');
    await shot('generations');
    await click('.kin');
    assert.equal(await page.locator('#tree').isVisible(), false);
    await page.waitForTimeout(650);
    await shot('family');
    assert.ok(await page.locator('.web').isVisible());
    await page.reload();
    await page.waitForSelector('#loading', { state: 'hidden' });
    assert.equal(await page.innerText('#name'), local);
    await page.context().setOffline(true);
    await visit(pathToFileURL(path.resolve('../../exports/Hearthvale.html')).href);
    await click('#share');
    assert.ok((await code()).startsWith('#v1.'));
    await page.fill('#paste', hash);
    await click('#visit');
    await click('#share');
    assert.equal(Share.pack(await Share.decode(await code())), Share.pack(snapshot));
    await shot('offline');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
