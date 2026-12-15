const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');

const root = process.env.EXPERIMENT_OUTPUT || 'dist';
const portable = pathToFileURL(path.resolve('../../exports/Redshift.html')).href;
const load = async (name) => (await import(pathToFileURL(path.resolve(process.env.AJF_HANDLERS, name + '.mjs')))).handler;
async function check() {
  const rewrite = process.env.AJF_HANDLERS && (await load('index_redirect'));
  const headers = process.env.AJF_HANDLERS && (await load('security_cache_headers'));
  const server = http.createServer(async (req, res) => {
    const request = { uri: req.url },
      response = { headers: {} };
    const event = { Records: [{ cf: { request, response } }] };
    if (rewrite) await rewrite(event);
    else if (['/redshift', '/redshift/'].includes(req.url)) request.uri = '/redshift/index.html';
    if (headers) await headers(event);
    const file = request.uri.match(/^\/redshift\/([\w-]+\.(html|woff2))$/);
    if (!file) return res.writeHead(404).end();
    for (const [key, values] of Object.entries(response.headers)) res.setHeader(key, values[0].value);
    res.setHeader('Content-Type', file[2] === 'html' ? 'text/html; charset=utf-8' : 'font/woff2');
    res.end(fs.readFileSync(path.join(root, file[1])));
  });
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--redshift-worker', '--disable-background-networking'],
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/redshift';
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
    if (process.argv.includes('--motion')) {
      await page.close();
      const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await phone.goto(url);
      await phone.tap('#menu .help');
      await checkMotion(phone);
      console.log('Accelerometer input, live meter and auto gas');
      return;
    }
    if (process.argv.includes('--frames')) {
      fs.mkdirSync('build', { recursive: true });
      const shot = async (name) => {
        await page.screenshot({ path: 'build/' + name + '.png', animations: 'disabled' });
        console.log(name);
      };
      await shot('cover');
      const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await phone.goto(url);
      await phone.evaluate(() => document.fonts.ready);
      for (const [name, width, height] of [
        ['portrait', 390, 844],
        ['landscape', 844, 390],
        ['tablet', 790, 880],
      ]) {
        await phone.setViewportSize({ width, height });
        await phone.screenshot({ path: 'build/' + name + '.png' });
        await phone.tap('#start');
        await phone.evaluate(() => {
          countdown = 0;
          run.speed = 270;
          run.time = 4;
        });
        await phone.screenshot({ path: 'build/' + name + '-drive.png' });
        if (name !== 'tablet') {
          for (const d of [4240, 5140]) {
            await phone.evaluate((d) => {
              run.distance = d;
              run.traffic = [];
              run.speed = 260;
              draw(performance.now());
            }, d);
            await phone.screenshot({ path: 'build/' + name + '-' + d + '.png' });
          }
        }
        await phone.tap('#pause');
        await phone.tap('#home');
      }
      await phone.close();
      await page.setViewportSize({ width: 1200, height: 700 });
      for (const time of ['sunset', 'night', 'day']) {
        await page.click('[data-time=' + time + ']');
        if (time !== 'sunset') await shot('cover-' + time);
        await page.click('#start');
        assert.ok(await page.evaluate(() => drawRoad.webgl), 'Expected WebGL highway');
        for (const distance of time === 'sunset'
          ? [
              0, 1000, 1120, 1560, 2170, 2780, 3250, 3780, 4050, 4240, 4450, 4670, 4870, 5140, 5360, 5530, 5880, 9100, 9580,
              19200, 27200,
            ]
          : [0, 4320, 5210, 11300]) {
          await page.evaluate((distance) => {
            countdown = 0;
            run.distance = distance;
            run.speed = 298;
            run.flow = 0;
            run.traffic = [
              { d: distance + 23, x: -3.85, model: 1, paint: 3 },
              { d: distance + 46, x: 0, model: 2, paint: 0 },
            ];
            run.first = 0;
            run.time = distance / 82 + 9;
            draw(performance.now());
          }, distance);
          await shot(time + distance);
        }
        await page.keyboard.press('p');
        await page.click('#home');
      }
      assert.deepEqual(errors, []);
      return;
    }
    await exercise(page, url);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
}

check().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

async function exercise(page, url) {
  const checkMode = (mode) => page.waitForFunction((m) => document.body.dataset.screen === m, mode);
  for (const suffix of ['', '/']) {
    await page.goto(url + suffix);
    assert.ok(
      await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.check('italic 800 24px Race') && document.fonts.check('500 16px Plex');
      }),
    );
    await page.click('.help:visible');
    await page.click('#done');
  }
  console.log('Both hosted paths, fonts and help');
  await page.click('[data-time=night]');
  await page.locator('[data-time=night]').blur();
  await page.keyboard.press('Enter');
  await checkMode('driving');
  await page.keyboard.down('w');
  await page.waitForFunction(() => run.speed > 30, null, { timeout: 6000 });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => run.x > 0.5);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('w');
  await page.keyboard.press('p');
  await checkMode('paused');
  const pausedTime = await page.evaluate(() => run.time);
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => run.time), pausedTime);
  await page.click('#continue');
  await page.click('#audio');
  assert.equal(await page.getAttribute('#audio', 'aria-label'), 'Unmute');
  await page.keyboard.press('m');
  await page.evaluate(() => {
    run.speed = 300;
    run.traffic = [{ x: run.x + 2.4, d: run.distance - run.flow + 8, model: 2, paint: 0 }];
    run.first = 0;
  });
  await page.waitForFunction(() => run.near === 1);
  assert.match(await page.textContent('#notice'), /500/);
  await page.evaluate(() => {
    run.traffic = [{ x: run.x, d: run.distance - run.flow + 8, model: 1, paint: 1 }];
    run.first = 0;
  });
  await page.waitForFunction(() => run.crash > 0);
  console.log('Keyboard, sound, pause/resume, scoring and crash');
  await page.evaluate(() => {
    run.crash = 0;
    run.speed = 280;
    run.distance = leg.length - 3;
  });
  await checkMode('results');
  assert.match(await page.textContent('#stats'), /Near misses1/);
  await page.click('#continue');
  await checkMode('driving');
  assert.equal(await page.evaluate(() => run.hits + run.distance), 0);
  await page.click('#pause');
  await page.click('#home');
  assert.match(await page.textContent('#record'), /Best time/);

  await page.evaluate(() => {
    window.padTest = {
      connected: true,
      mapping: 'standard',
      axes: [-0.7, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0 })),
    };
    navigator.getGamepads = () => [null, window.padTest];
    window.padTest.buttons[7].value = 0.8;
    window.padTest.buttons[0].value = 1;
  });
  await checkMode('driving');
  await page.evaluate(() => {
    countdown = 0;
    window.padTest.buttons[0].value = 0;
  });
  await page.waitForFunction(() => run.speed > 12 && run.x < -0.1);
  await page.evaluate(() => (window.padTest.buttons[9].value = 1));
  await checkMode('paused');
  console.log('Results, retry, local record, simulated analogue gamepad');
  const browser = page.context().browser();
  await page.close();

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  mobile.setDefaultTimeout(4000);
  mobile.on('pageerror', (error) => errors.push(error.message));
  await mobile.goto(url);
  await mobile.tap('#menu .help');
  await mobile.evaluate(() =>
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
      configurable: true,
      value: async () => 'denied',
    }),
  );
  await mobile.tap('#tilt');
  await mobile.waitForFunction(() => document.querySelector('#sensor').textContent.includes('No motion'));
  await mobile.tap('#done');
  await mobile.tap('[data-time=day]');
  await mobile.tap('#start');
  await mobile.evaluate(() => {
    countdown = 0;
  });
  const cdp = await mobile.context().newCDPSession(mobile);
  const touchPoints = [];
  for (const key of ['gas', 'left']) {
    const { x, y, width, height } = await mobile.locator('[data-drive=' + key + ']').boundingBox();
    touchPoints.push({ x: x + width / 2, y: y + height / 2, id: touchPoints.length });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  }
  await mobile.waitForFunction(() => run.speed > 10 && run.x < -0.1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mobile.tap('#pause');
  await mobile.tap('#overlay .help');
  await mobile.evaluate(() =>
    Object.defineProperty(DeviceOrientationEvent, 'requestPermission', { value: async () => 'granted' }),
  );
  await mobile.tap('#tilt');
  const tilt = (gamma) =>
    mobile.evaluate(
      (gamma) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 5, gamma })),
      gamma,
    );
  await tilt(0);
  await mobile.waitForFunction(() => input.read().tilt);
  await tilt(19);
  assert.ok(await mobile.evaluate(() => input.read().steer > 0.55 && input.read().gas === 1));
  await mobile.waitForFunction(() => Number(document.querySelector('#tilt-meter').getAttribute('aria-valuenow')) > 55);
  await mobile.tap('#centre');
  assert.equal(await mobile.evaluate(() => input.read().steer), 0);
  await mobile.tap('#tilt');
  await mobile.evaluate(() => delete DeviceOrientationEvent.requestPermission);
  await checkMotion(mobile);
  await mobile.tap('#centre');
  await mobile.tap('#done');
  await mobile.tap('#continue');
  await mobile.setViewportSize({ width: 844, height: 390 });
  await mobile.waitForFunction(() => run.speed > 30);
  console.log('Touch screen, denied sensor access, simulated orientation and accelerometer, calibration, rotation');
  await mobile.context().setOffline(true);
  await mobile.goto(portable);
  await mobile.tap('#start');
  await mobile.waitForFunction(() => mode === 'driving');
  await mobile.tap('#pause');
  await mobile.tap('#restart');
  assert.equal(await mobile.evaluate(() => mode), 'driving');
  assert.deepEqual(errors, []);
  console.log('Standalone offline start and restart');
}

async function checkMotion(mobile) {
  await mobile.tap('#tilt');
  // The native permission promise can settle several frames after a tap.
  // Keep sending centre samples until the game has calibrated.
  await mobile.waitForFunction(
    () => {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 0, y: 7, z: 6 } }));
      return input.read().tilt;
    },
    null,
    { timeout: 3500 },
  );
  await mobile.waitForFunction(
    () => {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 3, y: 7, z: 6 } }));
      return Number(document.querySelector('#tilt-meter').getAttribute('aria-valuenow')) < -55;
    },
    null,
    { timeout: 1500 },
  );
  assert.equal(await mobile.textContent('#tilt-source'), 'Accelerometer');
  assert.ok(await mobile.evaluate(() => input.read().steer < -0.55 && input.read().gas === 1));
}
