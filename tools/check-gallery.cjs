const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const origin = 'https://experiments.ajf.io';
const types = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.woff2':'font/woff2', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp'};
const base = 'build/gallery';
const items = fs.readdirSync('experiments').filter(dir => !dir.startsWith('.'))
  .map(dir => require('../experiments/'+dir+'/experiment.json'))
  .filter(item => item.status === 'published');
const errors = [];
const load = async file => (await import(pathToFileURL(path.resolve(process.env.AJF_HANDLERS, file)))).handler;

async function run() {
  const rewrite = process.env.AJF_HANDLERS && await load('index_redirect.mjs');
  const headers = process.env.AJF_HANDLERS && await load('security_cache_headers.mjs');
  const browser = await chromium.launch({channel:'chrome', args:['--gallery-worker','--disable-background-networking']});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}, reducedMotion:'reduce', hasTouch:true});
    page.setDefaultTimeout(3500);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    const serve = async route => {
      const url = new URL(route.request().url());
      try {
        assert.equal(url.origin, origin);
        const request = {uri:url.pathname}, response = {headers:{}};
        const event = {Records:[{cf:{request,response}}]};
        if (rewrite) await rewrite(event);
        else if (request.uri === '/') request.uri = '/index.html';
        if (headers) await headers(event);
        const name = request.uri;
        let file = items.some(item => name === '/' + item.slug + '/' + item.thumbnail)
          ? 'dist'+name : base+name;
        if (!fs.existsSync(file) && file.startsWith('dist/')) {
          // A checkout without a local video still contains the saved social card.
          const [slug, ...asset] = name.slice(1).split('/');
          file = ['src', ''].map(dir => path.join('experiments', slug, dir, ...asset))
            .find(candidate => fs.existsSync(candidate));
        }
        const fields = Object.fromEntries(Object.entries(response.headers).map(([k,v]) => [k,v[0].value]));
        await route.fulfill({body:fs.readFileSync(file), contentType:types[path.extname(name)], headers:fields});
      } catch (error) {
        errors.push(error.message);
        await route.abort();
      }
    };
    await page.route('**/*', serve);
    await page.goto(origin);
    await page.getByRole('button', {name:'No thanks'}).click();
    assert.equal(await page.locator('#analytics-choice').count(), 0);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => {
        img.loading = 'eager';
        return img.decode();
      }));
    });
    if (process.argv.includes('--card')) {
      await page.setViewportSize({width:1200,height:800});
      await page.addStyleTag({content:`
        body { width: 90% }
        nav, footer, .controls, .remix, .motion, article:nth-child(n+4), article :is(h2, p) { display: none !important }
        header { margin: 62px 0 36px; min-height: 280px }
        .gallery { column-gap: 24px }
        article picture img { aspect-ratio: 1.9 }
      `});
      const bounds = await page.locator('article picture:visible').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().bottom));
      assert.equal(bounds.length, Math.min(items.length, 3));
      assert(bounds.every(bottom => bottom < 630), JSON.stringify(bounds));
      await page.screenshot({path:'gallery/share.jpg', quality:92,
        clip:{x:0,y:0,width:1200,height:630}});
      console.log('Captured 1200 × 630 gallery card');
      return;
    }
    const snap = async name => {
      if (process.env.GALLERY_PREVIEWS) {
        await page.screenshot({path:path.join(process.env.GALLERY_PREVIEWS,name+'.png'),fullPage:name !== 'mobile'});
      }
    };
    await snap('desktop');
    const card = await page.evaluate(async () => {
      const img = new Image();
      img.src = document.querySelector('meta[property="og:image"]').content;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
    assert.deepEqual(card, [1200,630]);
    const visible = page.locator('article:visible');
    const checkCard = async layout => {
      const card = visible.first();
      const image = await card.locator('picture').boundingBox();
      const title = await card.locator('h2').boundingBox();
      if (layout === 'list') assert(image.x + image.width <= title.x, 'List thumbnail beside title');
      else assert(image.y + image.height <= title.y, 'Grid thumbnail above title');
      // Check the actual hit targets without following links off the page.
      await card.locator('footer a').click({trial:true});
      assert(await card.evaluate(node => {
        const box = node.querySelector('p').getBoundingClientRect();
        const target = document.elementFromPoint(box.x + box.width / 2, box.y + 1);
        return target?.closest('a') === node.querySelector(':scope > a');
      }), 'Description opens the experiment');
    };
    if (!items.length) {
      assert.equal(await visible.count(), 0);
      assert.equal(await page.locator('.controls').isVisible(), false);
      return;
    }
    assert.equal(await visible.count(),items.length);
    for (const item of items) {
      const link = page.getByRole('link',{name:item.title,exact:true});
      assert.equal(await link.getAttribute('href'),origin+'/'+item.slug+'/');
      assert.equal(await page.getByRole('link',{name:'Source code for '+item.title,exact:true}).getAttribute('href'),
        'https://github.com/ajfisher/experiments/tree/main/experiments/'+item.slug);
    }
    console.log('Gallery links and images', items.length);
    assert.equal(await page.locator('nav a[href="https://ajfisher.me/"]').count(),1);
    assert.equal(await page.locator('time').first().evaluate(el => getComputedStyle(el, '::before').content),'none');
    for (const width of [1280,1024,768,621,620,504,500,390,320]) {
      await page.setViewportSize({width,height:850});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert(await page.locator('nav a').first().isVisible());
      const motionBox = await page.locator('.motion').boundingBox();
      const viewBox = await page.getByRole('group', {name:'Display'}).boundingBox();
      assert(motionBox.y + motionBox.height <= viewBox.y, 'Wave controls overlap view buttons at ' + width);
      for (const button of await page.locator('[data-topic]').all()) {
        const box = await button.boundingBox();
        assert(box.x + box.width <= viewBox.x || box.y >= viewBox.y + viewBox.height,
          'Filters overlap view controls at ' + width);
      }
      if (width > 620 && items.length > 1) {
        const row = await visible.evaluateAll(nodes => {
          const title = nodes[0].querySelector('h2').firstChild;
          const original = title.data;
          title.data += ' with a much longer title that wraps onto several lines';
          const top = nodes[0].offsetTop;
          const positions = nodes.filter(node => node.offsetTop === top).map(node => {
            const rect = selector => node.querySelector(selector).getBoundingClientRect();
            return [rect('p').top, rect('footer span').top, rect('time').top, rect('footer a').top,
              rect('time').left - rect('footer').left, rect('footer').right - rect('footer a').right];
          });
          title.data = original;
          return positions;
        });
        assert.equal(row.length, Math.min(items.length, width > 1040 ? 3 : 2));
        for (const positions of row) {
          assert(positions.every((n, i) => Math.abs(n - row[0][i]) < 1), JSON.stringify(row));
        }
      }
      if (width === 390) {
        assert.equal(await page.locator('nav').count(),1);
        const boxes = await page.locator('article').evaluateAll(nodes => nodes.map(n => n.offsetTop));
        console.log('Mobile card positions', boxes);
        assert(boxes.every((y,i) => !i || boxes[i-1] < y));
        assert(await page.locator('nav').evaluate(node => node.getBoundingClientRect().bottom < 120));
      }
      if (width === 320) await snap('narrow');
    }
    await page.setViewportSize({width:393,height:852});
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    await snap('mobile');
    console.log('Responsive widths passed');
    const featured = items.filter(item => item.featured)
      .sort((a,b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
    const selection = page.locator('[data-topic=featured]');
    assert.equal(await selection.count(), featured.length ? 1 : 0);
    if (featured.length) {
      await selection.tap();
      assert.equal(page.url(), origin + '/?topic=featured');
      await page.reload();
      assert.equal(await selection.getAttribute('aria-pressed'), 'true');
      const links = () => page.locator('article:visible > a').evaluateAll(nodes => nodes.map(el => el.href));
      const expected = featured.map(item => origin + '/' + item.slug + '/');
      assert.deepEqual(await links(), expected);
      await snap('featured');
      await page.locator('[data-view=list]').tap();
      await checkCard('list');
      assert.deepEqual(await links(), expected);
      await page.locator('[data-topic=""]').tap();
      assert.equal(page.url(), origin + '/?view=list');
      assert.equal(await visible.count(), items.length);
      await page.locator('[data-view=grid]').tap();
      assert.equal(page.url(), origin + '/');
      console.log('Featured selection, order, shared URL and reset passed');
    }
    const signal = page.getByRole('button', {name:'Remix the waveform'});
    const motion = page.locator('.motion');
    const pathData = () => signal.locator('svg g path').first().getAttribute('d');
    const checkStopped = async () => {
      assert.equal(await motion.getAttribute('aria-label'), 'Play waveform');
      const frozen = await pathData();
      await page.waitForTimeout(160);
      assert.equal(await pathData(), frozen);
    };
    const checkPlaying = async () => {
      assert.equal(await motion.getAttribute('aria-label'), 'Stop waveform');
      await page.waitForFunction(d => document.querySelector('.signal svg g path').getAttribute('d') !== d, await pathData());
    };
    await checkStopped();
    const before = await pathData();
    await signal.tap();
    assert.notEqual(await pathData(),before);
    await checkStopped();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.reload();
    await checkPlaying();
    await signal.tap();
    await checkPlaying();
    await motion.tap();
    await checkStopped();
    const paused = await pathData();
    await signal.tap();
    assert.notEqual(await pathData(), paused);
    await checkStopped();
    await motion.press('Space');
    await checkPlaying();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForSelector('.motion[aria-label="Play waveform"]');
    await checkStopped();
    console.log('Touch, keyboard, slow drift and reduced motion passed');
    await page.getByRole('button', {name:'Light theme'}).click();
    await page.locator('[data-view=list]').click();
    for (const button of await page.locator('[data-topic]').all()) {
      await button.click();
      const topic = await button.getAttribute('data-topic');
      const matches = topic === 'featured' ? featured : items.filter(item => !topic || item.tags?.includes(topic));
      assert.equal(await visible.count(), matches.length);
    }
    const filtered = await visible.count();
    await page.reload();
    assert.equal(await visible.count(),filtered);
    assert.equal(await page.getByRole('button', {name:'Light theme'}).getAttribute('aria-pressed'),'true');
    await page.locator('[data-topic=""]').click();
    await page.setViewportSize({width:1100,height:800});
    await snap('list');
    await checkCard('list');
    const firstLink = page.locator('article > a').first();
    await firstLink.focus();
    assert(await firstLink.evaluate(el => el === document.activeElement));
    await page.locator('[data-view=grid]').click();
    await snap('light');
    await checkCard('grid');
    const plain = await browser.newPage({javaScriptEnabled:false});
    await plain.route('**/*',serve);
    await plain.goto(origin);
    assert.equal(await plain.locator('article > a:visible').count(),items.length);
    assert.equal(await plain.locator('button:visible').count(),0);
    await plain.close();
    console.log('Static gallery without JavaScript passed');
    assert.deepEqual(errors,[]);
    console.log('Remix, filters, saved theme and list view passed');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error,errors); process.exitCode = 1; });
