'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { extname, join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const withBrowser = require('../tools/browser.cjs');

const site = process.argv.includes('--site');
const origin = site ? 'https://godbelly.test' : 'https://experiments.ajf.io';
const prefix = site ? '/' : '/godbelly/';
const directory = site ? 'build' : 'dist';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ttf': 'font/ttf'
};
const resources = [
  'index.html', 'style.css', 'godbelly.js', 'assets/cover.webp', 'assets/gut-etch.webp',
  'assets/homebound.webp', 'assets/barlow-condensed-black-italic.ttf', 'assets/space-mono.ttf'
];

async function checkCard(page, response) {
  // Read the initial HTML like a link unfurler, before scripts can change it.
  const preview = await page.evaluate(async source => {
    const head = new DOMParser().parseFromString(source, 'text/html').head;
    const og = name => head.querySelector('meta[property="og:' + name + '"]').content;
    const twitter = name => head.querySelector('meta[name="twitter:' + name + '"]').content;
    const image = new Image();
    image.src = og('image');
    await image.decode();
    return {
      url: og('url'), canonical: head.querySelector('link[rel="canonical"]').href,
      image: image.src, twitterImage: twitter('image'), card: twitter('card'),
      declared: [Number(og('image:width')), Number(og('image:height'))],
      actual: [image.naturalWidth, image.naturalHeight]
    };
  }, await response.text());
  assert.equal(preview.canonical, origin + '/godbelly');
  assert.equal(preview.url, preview.canonical);
  assert.equal(preview.image, origin + prefix + 'assets/godbelly-card.jpg');
  assert.equal(preview.twitterImage, preview.image);
  assert.equal(preview.card, 'summary_large_image');
  assert.deepEqual(preview.actual, [1200, 630]);
  assert.deepEqual(preview.declared, preview.actual);
  console.log('PASS social image and canonical URL');
}

withBrowser(async page => {
  const handlers = !site && process.env.AJF_HANDLERS;
  const load = name => import(pathToFileURL(resolve(handlers, name)));
  const rewrite = handlers && (await load('index_redirect.mjs')).handler;
  const setHeaders = handlers && (await load('security_cache_headers.mjs')).handler;
  const requested = new Set();
  const failures = [];

  // Route every request to local files, including the absolute share URL.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    try {
      assert.equal(url.origin, origin);
      const request = {uri: url.pathname};
      const response = {headers: {}};
      const event = {Records: [{cf: {request, response}}]};
      if (rewrite) await rewrite(event);
      else if ([prefix, prefix.slice(0, -1)].includes(request.uri)) request.uri = prefix + 'index.html';
      assert(request.uri.startsWith(prefix), 'Path outside game directory');
      const file = request.uri.slice(prefix.length);
      const contentType = types[extname(file)];
      assert(contentType, 'Unexpected file type');
      const body = readFileSync(join(directory, file));
      if (setHeaders) await setHeaders(event);
      const headers = Object.fromEntries(Object.entries(response.headers).map(([key, values]) => [key, values[0].value]));
      requested.add(file);
      await route.fulfill({body, headers, contentType});
    } catch (error) {
      failures.push(url.pathname + ' ' + error.message);
      await route.abort();
    }
  });

  const routes = site ? ['/'] : ['/godbelly/', '/godbelly/index.html', '/godbelly'];
  for (const path of routes) {
    requested.clear();
    const response = await page.goto(origin + path, {waitUntil: 'load'});
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(failures, []);
    for (const file of resources) assert(requested.has(file), 'Missing ' + file + ' on ' + path);
    assert(!requested.has('assets/godbelly-card.jpg'), 'Social image downloaded by the player');
    assert(await page.locator('#launch').isVisible());
    assert(await page.locator('#launch use').evaluate(icon => icon.getBBox().width > 0));
    if (path === '/godbelly') await checkCard(page, response);
    console.log('PASS', path, handlers ? 'with ajf.io handlers' : 'with local routing');
  }
  await page.locator('#launch').click();
  await page.waitForFunction(() => Number(document.getElementById('score').textContent) >= 100);
  await page.keyboard.press('p');
  await page.locator('#pause-dialog[open]').waitFor();
  assert.deepEqual(failures, []);
  console.log('PASS flight launched, first ring scored, pause menu opened');
});
