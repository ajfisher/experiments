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
    const page = await browser.newPage({viewport:{width:1440,height:1000}, reducedMotion:'reduce'});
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
        nav, footer, .tools, .remix, article:nth-child(n+4), article :is(h2, p, .meta) { display: none }
        header { padding-top: 40px }
        .brand { font-size: 28px }
        .intro { margin: 16px 0 36px; min-height: 280px }
        .works { gap: 24px }
        .art img { aspect-ratio: 1.9 }
      `});
      const bounds = await page.locator('.art:visible').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().bottom));
      assert(bounds.every(bottom => bottom < 630));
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
    if (!items.length) {
      assert.equal(await visible.count(), 0);
      assert.equal(await page.locator('.tools').isVisible(), false);
      return;
    }
    assert.equal(await visible.count(),items.length);
    for (const item of items) {
      const link = page.getByRole('link',{name:item.title,exact:true});
      assert.equal(await link.getAttribute('href'),origin+'/'+item.slug+'/');
      assert.equal(await page.getByRole('link',{name:'Source code for '+item.title}).getAttribute('href'),
        'https://github.com/ajfisher/experiments/tree/main/experiments/'+item.slug);
    }
    console.log('Gallery links and images', items.length);
    for (const width of [1280,1024,768,620,390,320]) {
      await page.setViewportSize({width,height:850});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      if (width === 390) {
        assert.equal(await page.locator('header').count(),1);
        const boxes = await page.locator('article').evaluateAll(nodes => nodes.map(n => n.offsetTop));
        console.log('Mobile card positions', boxes);
        assert(boxes.every((y,i) => !i || boxes[i-1] < y));
        assert(await page.locator('header').evaluate(node => node.getBoundingClientRect().bottom < 120));
      }
      if (width === 320) await snap('narrow');
    }
    await page.setViewportSize({width:393,height:852});
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    await snap('mobile');
    console.log('Responsive widths passed');
    const signal = page.locator('.signal');
    const pathData = () => signal.locator('path').first().getAttribute('d');
    const before = await pathData();
    await signal.click();
    assert.notEqual(await pathData(),before);
    await page.locator('.theme').click();
    await page.locator('[data-view=list]').click();
    for (const button of await page.locator('[data-topic]').all()) {
      await button.click();
      const topic = await button.getAttribute('data-topic');
      assert.equal(await visible.count(),items.filter(item => !topic || item.tags?.includes(topic)).length);
    }
    const filtered = await visible.count();
    await page.reload();
    assert.equal(await visible.count(),filtered);
    assert.equal(await page.locator('.theme').getAttribute('aria-pressed'),'true');
    await page.locator('[data-topic=""]').click();
    await page.setViewportSize({width:1100,height:800});
    await snap('list');
    if (items.length) {
      await page.locator('.open').first().focus();
      assert(await page.locator('.open').first().evaluate(el => el === document.activeElement));
    }
    await page.locator('[data-view=grid]').click();
    await snap('light');
    const plain = await browser.newPage({javaScriptEnabled:false});
    await plain.route('**/*',serve);
    await plain.goto(origin);
    assert.equal(await plain.locator('article .open:visible').count(),items.length);
    assert.equal(await plain.locator('button:visible').count(),0);
    await plain.close();
    console.log('Static gallery without JavaScript passed');
    assert.deepEqual(errors,[]);
    console.log('Remix, filters, saved theme and list view passed');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error,errors); process.exitCode = 1; });
