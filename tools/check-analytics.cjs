// Test built pages at their real origin. All requests terminate in this process.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const origin = 'https://experiments.ajf.io';
const load = async file => (await import(pathToFileURL(path.resolve(process.env.AJF_HANDLERS, file)))).handler;
const tag = process.env.GA_TAG_FIXTURE && fs.readFileSync(process.env.GA_TAG_FIXTURE);
const project = process.argv.find(s => s.startsWith('--start='))?.slice(8);
const starts = {
  bucketbench:'#run', bucketindex:'[data-act=start]', 'cabin-loops':'#play',
  evergreen:'#start', godbelly:'#launch', hearthvale:'#new', overclock:'#launch',
  redshift:'#start', 'redshift-3d':'[data-mode="1"]', wrongwave:'#listen', yssy:'[data-start=walk]',
};
const suffix = '?private=private-canary#test=hidden-canary&scores=00111';
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.woff2':'font/woff2' };

async function run() {
  const rewrite = process.env.AJF_HANDLERS && await load('index_redirect.mjs');
  const headers = process.env.AJF_HANDLERS && await load('security_cache_headers.mjs');
  const browser = await chromium.launch({channel:'chrome',args:[
    '--gallery-worker','--disable-background-networking','--mute-audio',
    ...(project && process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : []),
  ]});
  try {
    const context = await browser.newContext({
      serviceWorkers:'block', reducedMotion:'reduce', viewport:{width:960,height:620},
    });
    // Exercise the asynchronous success path without touching the system clipboard.
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {async writeText(text) { window.copiedForTest = text; }},
      });
    });
    const page = await context.newPage();
    const hits = [], errors = [];
    let loads = 0;
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) {
        if (url.href === 'https://www.googletagmanager.com/gtag/js?id=G-CPBBDZJVXJ') {
          loads++;
          return route.fulfill({contentType:'text/javascript',body:tag || '/* stub */'});
        }
        if (url.pathname.endsWith('/collect')) {
          for (const row of (request.postData() || '').split('\n')) {
            hits.push(new URLSearchParams(url.search + '&' + row));
          }
          return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'}});
        }
        return route.abort();
      }
      const cf = {request:{uri:url.pathname},response:{headers:{}}};
      if (project === 'yssy') {
        const pack = /^\/static\/yssy\/[0-9a-f]{16}\/(world\/[\w-]+\.(?:bin|json)\.gz|base\/1[1-4]\.bin)$/.exec(url.pathname);
        if (pack) {
          console.log('Local scene asset', pack[1]);
          const file = path.join(process.env.YSSY_INPUT || '.local/yssy/input', pack[1]);
          return route.fulfill({path:file, contentType:'application/octet-stream'});
        }
      }
      const event = {Records:[{cf}]};
      if (rewrite) await rewrite(event);
      else if (!url.pathname.includes('.')) cf.request.uri = url.pathname.replace(/\/?$/, '/index.html');
      if (headers) await headers(event);
      const file = 'dist' + cf.request.uri;
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404, body:''});
      const response = Object.fromEntries(Object.entries(cf.response.headers).map(([k,v]) => [k,v[0].value]));
      await route.fulfill({path:file,contentType:mime[path.extname(file)],headers:response});
    });
    const navigate = path => page.goto(origin + path, {waitUntil:'load'});
    const button = name => page.getByRole('button',{name,exact:true}).click();
    const settings = () => page.evaluate(() => window.dataLayer?.find(x => x[0] === 'config')?.[2]);
    const events = () => page.evaluate(() => (window.dataLayer || []).filter(x => x[0] === 'event').map(x => x[1]));
    const batch = name => tag && page.waitForRequest(req => {
      const url = new URL(req.url());
      return url.pathname.endsWith('/collect') &&
        (url.searchParams.get('en') === name || req.postData()?.includes('en=' + name));
    }, {timeout:8000});
    // Isolate GPU and audio work in a fresh, guarded process per project.
    if (project) {
      assert.ok(Object.hasOwn(starts, project), project);
      console.log('Checking start control', project, starts[project]);
      await navigate('/' + project + '/' + (project === 'yssy' ? '?quality=low' : ''));
      await button('Allow');
      assert.deepEqual(await events(), ['page_view']);
      if (project === 'bucketindex') await page.uncheck('#contribute');
      if (project === 'hearthvale') await page.uncheck('#guided');
      await page.locator(starts[project]).click({timeout:project === 'yssy' ? 11500 : 4500});
      await page.waitForFunction(() => window.dataLayer.some(x => x[1] === 'experiment_start'));
      assert.deepEqual(await events(), ['page_view','experiment_start']);
      assert.deepEqual(errors, []);
      console.log('First user action passed', project);
      return;
    }
    async function share() {
      await page.locator('[data-action="share"]').click();
      await page.locator('#copy').click();
      await page.getByText('Copied!', {exact:true}).waitFor();
      const copied = await page.evaluate(() => window.copiedForTest);
      assert.match(copied, /hidden-canary/);
      assert.doesNotMatch(copied, /private-canary/);
      assert.equal((await events()).at(-1), 'experiment_share');
    }
    await navigate('/');
    await button('No thanks');
    await navigate('/bucketbench' + suffix);
    assert.equal(loads, 0);
    assert.deepEqual(await events(), []);
    await navigate('/');
    await button('Analytics settings');
    await button('Allow');
    assert.deepEqual(await events(), ['page_view']);
    await Promise.all([
      batch('experiment_select'),
      page.locator('a[data-project="bucketbench"]').click(),
    ]);
    await page.waitForURL(origin + '/bucketbench/');
    assert.equal((await settings()).experiment_entry, 'Gallery');
    assert.deepEqual(await events(), ['page_view','experiment_select']);
    if (tag) assert.equal(hits.filter(h => h.get('en') === 'experiment_select').length, 1);
    console.log('Consent, decline, change of mind and gallery navigation passed');
    if (process.argv.includes('--select')) return;

    await navigate('/bucketbench' + suffix);
    assert.equal((await settings()).page_location, origin + '/bucketbench/');
    await page.locator('#run').click();
    assert.deepEqual(await events(), ['page_view','experiment_start']);
    await page.getByText(/^Run complete/).waitFor({timeout:8500});
    await page.locator('#save').click();
    await Promise.all([batch('experiment_share'), share()]);
    assert.deepEqual(await events(), ['page_view','experiment_start','experiment_complete','experiment_download','experiment_share']);
    assert.deepEqual(errors, []);
    console.log('Real project start, finish, download and copy actions passed');
    await navigate('/');
    if (tag) {
      const names = hits.map(h => h.get('en')).filter(Boolean);
      console.log('Locally intercepted events', names);
      for (const name of ['page_view','experiment_select','experiment_start','experiment_complete','experiment_download','experiment_share']) {
        const hit = hits.find(h => h.get('en') === name && h.get('ep.experiment_slug') === 'bucketbench');
        assert.ok(hit, 'No tagged ' + name);
        assert.equal(hit.get('tid'), 'G-CPBBDZJVXJ');
        if (name === 'experiment_start') assert.equal(hit.get('epn.experiment_starts'), '1');
      }
      for (const hit of hits) assert.doesNotMatch(decodeURIComponent(hit.toString()), /private-canary|hidden-canary|scores=/);
    }
    if (process.argv.includes('--flow')) return;

    const projects = fs.readdirSync('dist').filter(n => n !== 'gallery' && fs.existsSync('dist/' + n + '/index.html'));
    for (const slug of projects) {
      const base = '/' + slug;
      const pageFile = 'dist' + base + '/index.html';
      const html = fs.readFileSync(pageFile, 'utf8');
      assert.equal(html.split('data-experiment="' + slug + '"').length, 2);
      for (const path of [base, base + '/']) {
        const before = loads;
        if (path === '/cabin-loops') {
          await Promise.all([page.waitForURL(origin + base + '/'), navigate(path)]);
        } else await navigate(path);
        const config = await settings();
        assert.equal(config?.experiment_slug, slug, path);
        assert.equal(config.page_location, origin + base + '/');
        assert.equal(loads, before + 1, path);
        assert.deepEqual(await events(), ['page_view'], path);
      }
      console.log('Canonical view without autoplay start', slug);
    }
    await navigate('/');
    await button('Analytics settings');
    await button('No thanks');
    const before = loads;
    await navigate('/bucketbench/');
    assert.equal(loads, before);
    assert.deepEqual(await events(), []);
    await navigate('/cabin-loops/offline.html');
    assert.equal(loads, before);
    assert.equal(await page.locator('script[data-experiment]').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Withdrawal and offline edition passed');
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error);process.exitCode = 1;});
