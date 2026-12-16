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
    const file = request.uri.match(/^\/redshift\/([\w-]+\.(html|woff2|svg|png))$/);
    if (!file) return res.writeHead(404).end();
    for (const [key, values] of Object.entries(response.headers)) res.setHeader(key, values[0].value);
    res.setHeader(
      'Content-Type',
      { html: 'text/html; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png' }[file[2]],
    );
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
    if (process.argv.includes('--sharing')) {
      for (const suffix of ['', '/']) await checkSharing(page, await page.goto(url + suffix));
      assert.deepEqual(errors, []);
      return;
    }
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
    if (process.argv.includes('--audio')) {
      await checkAudio(page);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--panels')) {
      await page.close();
      const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      phone.setDefaultTimeout(4000);
      phone.on('pageerror', (err) => errors.push(err.message));
      await phone.goto(url);
      await phone.tap('#start');
      await checkPanels(phone);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--motion')) {
      await page.close();
      const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      phone.setDefaultTimeout(4000);
      phone.on('pageerror', (e) => errors.push(e.message));
      await phone.goto(url);
      await phone.tap('#menu .help');
      await checkMotion(phone);
      await phone.tap('#centre');
      await phone.tap('#done');
      await phone.tap('#start');
      await checkPedals(phone);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--scoring')) {
      await page.click('#start');
      await page.evaluate(() => {
        countdown = 0;
        run.time = 2;
        run.distance = 12;
      });
      await scoring(page);
      assert.deepEqual(errors, []);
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
          for (const d of [450, 825, 2360, 3190, 3380, 4240, 5140, 6720, 18920]) {
            await phone.evaluate((d) => {
              run.distance = d;
              run.x = section(leg, d).centre;
              run.yaw = 0;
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
              0, 455, 740, 820, 940, 1000, 1120, 1560, 2170, 2330, 2440, 2620, 2690, 2780, 3120, 3250, 3380, 3620, 3780, 4050,
              4240, 4450, 4670, 4870, 5140, 5360, 5530, 5880, 6620, 6760, 7300, 9060, 9100, 9280, 9380, 9580, 9650, 16920,
              17360, 18440, 18755, 18930, 19130, 19435, 19485, 19968, 19200, 27200,
            ]
          : [0, 740, 4320, 5210, 11300, 19160]) {
          await page.evaluate((distance) => {
            countdown = 0;
            run.distance = distance;
            run.x = section(leg, distance).centre;
            run.yaw = run.crash = run.grace = 0;
            run.missed = null;
            run.speed = 298;
            run.flow = 0;
            run.traffic = [
              { d: distance + 23, x: laneCentre(section(leg, distance + 23), 0), model: 1, paint: 3 },
              { d: distance + 46, x: laneCentre(section(leg, distance + 46), 1), model: 2, paint: 0 },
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
    await checkAudio(page);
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

// Render more than a race of real Web Audio with no animation frames.
// Tap the score on its own so the engine cannot mask a silent patch.
async function checkAudio(page) {
  const result = await page.evaluate(async () => {
    const rate = 48000;
    const output = new OfflineAudioContext(1, 365 * rate, rate);
    let player;
    class Bus {
      state = 'running';
      sampleRate = rate;
      currentTime = 0;
      destination = output.createGain();
      createBuffer = output.createBuffer.bind(output);
      createBufferSource() {
        player = output.createBufferSource();
        return player;
      }
    }
    const audio = createAudio({ AudioContext: Bus, OfflineAudioContext });
    await audio.unlock();
    audio.play(true);
    if (!player?.loopEnd) throw Error('Score did not start as an audio loop');
    player.disconnect();
    player.connect(output.destination);
    const pcm = (await output.startRendering()).getChannelData(0);
    const step = rate / 10;
    let quietest = Infinity,
      peak = 0;
    for (let i = 0; i < pcm.length; i += step) {
      let energy = 0;
      for (let k = i; k < i + step; k++) {
        energy += pcm[k] * pcm[k];
        peak = Math.max(peak, Math.abs(pcm[k]));
      }
      quietest = Math.min(quietest, Math.sqrt(energy / step));
    }
    // The loop point must have the same waveform as the equivalent
    // uninterrupted transition two bars into the original score.
    const seamErrors = [];
    const first = 3.75 * rate;
    for (let seam = first + 90 * rate; seam < pcm.length; seam += 90 * rate) {
      let error = 0;
      for (let i = -512; i < 512; i++) error = Math.max(error, Math.abs(pcm[seam + i] - pcm[first + i]));
      seamErrors.push(error);
    }
    return { quietest, peak, seamErrors };
  });
  console.log('365 s of continuous Web Audio', result);
  assert.ok(result.peak > 0.2 && result.peak < 1);
  assert.ok(result.quietest > 0.001);
  assert.equal(result.seamErrors.length, 4);
  assert.ok(result.seamErrors.every((e) => e < 0.001));
}

// A link preview reads the original HTML before the game runs. Resolve the
// public image paths against our local server to test the staged artwork.
async function checkSharing(page, response) {
  const { description, thumbnail } = require('./experiment.json');
  const card = await page.evaluate(
    async ({ html, thumbnail }) => {
      const head = new DOMParser().parseFromString(html, 'text/html').head;
      const tags = Object.fromEntries(
        [...head.querySelectorAll('meta')].map((m) => [m.name || m.getAttribute('property'), m.content]),
      );
      async function size(src) {
        const img = new Image();
        img.src = src;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }
      return {
        canonical: head.querySelector('link[rel=canonical]').getAttribute('href'),
        tags,
        social: await size(new URL(tags['og:image']).pathname),
        gallery: await size('/redshift/' + thumbnail),
      };
    },
    { html: await response.text(), thumbnail },
  );
  const { tags } = card;
  assert.equal(card.canonical, 'https://experiments.ajf.io/redshift/');
  assert.equal(tags['og:url'], card.canonical);
  assert.equal(tags['og:type'], 'website');
  assert.match(tags['og:title'], /Redshift/);
  assert.equal(tags.description, description);
  assert.equal(tags['og:description'], description);
  assert.equal(tags['og:image'], card.canonical + 'redshift-card.png');
  assert.equal(tags['og:image:type'], 'image/png');
  assert.ok(tags['og:image:alt']);
  assert.equal(tags['twitter:card'], 'summary_large_image');
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    assert.equal(tags['twitter:' + key], tags['og:' + key]);
  }
  assert.deepEqual(card.social, [1200, 630]);
  assert.deepEqual(card.gallery, card.social);
  assert.deepEqual([Number(tags['og:image:width']), Number(tags['og:image:height'])], card.social);
  console.log('Open Graph, X and gallery artwork', new URL(response.url()).pathname);
}

async function exercise(page, url) {
  const checkMode = (mode) => page.waitForFunction((m) => document.body.dataset.screen === m, mode);
  for (const suffix of ['', '/']) {
    await checkSharing(page, await page.goto(url + suffix));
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
  for (const [slug, from] of [
    ['montague', 'Montague St'],
    ['bolte', 'Bolte loop'],
    ['westgate', 'Docklands'],
    ['gateway', 'Flemington'],
  ]) {
    await page.goto(url + '#' + slug);
    await page.waitForFunction((from) => document.getElementById('from').textContent === from, from);
    assert.equal(await page.textContent('#leg'), 'Practice');
  }
  await page.goto(url + '#essendon');
  await page.waitForFunction(() => document.getElementById('from').textContent === 'Essendon');
  await page.click('#start');
  assert.equal(await page.evaluate(() => run.distance), 16100);
  await page.evaluate(() => {
    run.distance = leg.length - 1;
    run.speed = 155;
    countdown = 0;
  });
  await checkMode('results');
  assert.match(await page.textContent('#state'), /Practice complete/);
  await page.click('#home');
  await page.click('#record a');
  await page.waitForFunction(() => document.getElementById('leg').textContent === 'Leg 01');
  assert.equal(await page.textContent('#record'), '');
  console.log('Five practice links, Essendon start and separate full-run record');
  await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    const render = flatRenderer(300, 150, lights.day, leg);
    const test = newRace(leg);
    for (const distance of [850, 993, 2866, 6010, 9110, 9640, 18950]) {
      test.distance = distance;
      test.x = section(leg, distance).centre;
      render(c, test, true);
    }
  });
  console.log('Canvas fallback renders forks, Sound Tube and Gateway');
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
  console.log('Keyboard, sound and pause/resume');
  await scoring(page);
  await page.evaluate(() => {
    run.distance = 900;
    run.x = 4;
    run.time = 15;
    run.speed = 265;
    run.traffic = [];
    run.first = 0;
    run.crash = run.grace = run.yaw = 0;
  });
  await page.waitForFunction(() => document.querySelector('#location.warning #road')?.textContent.includes('Move left'));
  await page.waitForFunction(() => run.misses === 1);
  assert.equal(await page.textContent('#cue'), 'Missed turn!');
  await page.waitForFunction(() => !run.crash);
  assert.equal(await page.evaluate(() => run.missed), null);
  console.log('Exit guidance, missed turn and recovery');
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
  const guidance = await mobile.evaluate(() => {
    const saved = { distance: run.distance, x: run.x };
    const result = [];
    for (const [distance, x] of [
      [292, 4],
      [292, -4],
      [2164, 1.9],
      [3174, 0],
      [4000, 0],
    ]) {
      Object.assign(run, { distance, x });
      dashboard();
      const guide = document.querySelector('#lanes');
      const panel = document.querySelector('#location');
      result.push([
        guide.offsetWidth > 0,
        guide.childElementCount,
        guide.querySelectorAll('.left').length,
        panel.classList.contains('warning'),
        panel.getBoundingClientRect().right <= innerWidth,
      ]);
    }
    Object.assign(run, saved);
    dashboard();
    return result;
  });
  assert.deepEqual(guidance.slice(0, 4), [
    [true, 4, 2, true, true],
    [true, 4, 2, false, true],
    [true, 2, 1, true, true],
    [true, 3, 2, true, true],
  ]);
  assert.equal(guidance[4][0], false);
  console.log('Early lane indicators and mobile turn guidance');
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
  assert.ok(await mobile.evaluate(() => input.read().steer > 0.55 && input.read().gas === 0));
  await mobile.waitForFunction(() => Number(document.querySelector('#tilt-meter').getAttribute('aria-valuenow')) > 55);
  await mobile.tap('#centre');
  assert.equal(await mobile.evaluate(() => input.read().steer), 0);
  await mobile.tap('#tilt');
  await mobile.evaluate(() => delete DeviceOrientationEvent.requestPermission);
  await checkMotion(mobile);
  await mobile.tap('#centre');
  await mobile.tap('#done');
  await mobile.tap('#continue');
  await checkPedals(mobile);
  console.log('Touch screen, denied sensor access, simulated orientation and accelerometer, calibration, rotation');
  await checkPanels(mobile);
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

// Playwright scrolls buttons into view before a tap, so a successful tap
// alone would miss a clipped footer or a meter pushing Done off screen.
async function checkPanels(phone) {
  async function fits(selector) {
    const overflow = await phone.locator(selector).evaluate((panel) => {
      const targets = [panel, ...panel.querySelectorAll('button, #stats, #tilt-controls, [role=tabpanel]')];
      return targets
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          if (!rect.width) return false;
          return (
            rect.top < 0 ||
            rect.left < 0 ||
            rect.bottom > innerHeight ||
            rect.right > innerWidth ||
            node.scrollHeight > node.clientHeight + 1 ||
            node.scrollWidth > node.clientWidth + 1
          );
        })
        .map((node) => node.id || node.className);
    });
    assert.deepEqual(overflow, [], selector + ' at ' + JSON.stringify(phone.viewportSize()));
  }
  await phone.tap('#pause');
  await fits('.sheet');
  await phone.tap('#overlay .help');
  if (!(await phone.evaluate(() => input.read().tilt))) await checkMotion(phone);
  assert.ok(await phone.isVisible('#tilt-meter'));
  await fits('#controls');
  await phone.tap('#tips-tab');
  assert.ok(await phone.isVisible('#tips'));
  await phone.locator('#tips-tab').press('ArrowRight');
  assert.ok(await phone.isVisible('#credits'));
  assert.equal(await phone.getAttribute('#credits-tab', 'aria-selected'), 'true');
  await phone.setViewportSize({ width: 568, height: 270 });
  await fits('#controls');
  await phone.tap('#done');
  await fits('.sheet');
  await phone.tap('#continue');
  await phone.evaluate(() => {
    countdown = 0;
    run.time = 321;
    run.speed = 280;
    run.traffic = [];
    run.distance = leg.length - 0.1;
  });
  await phone.waitForFunction(() => mode === 'results');
  await fits('.sheet');
  assert.match(await phone.textContent('#elapsed strong'), /^05:21\./);
  assert.equal(await phone.locator('#stats b').count(), 6);
  await phone.setViewportSize({ width: 844, height: 390 });
  await fits('.sheet');
  await phone.tap('#overlay .help');
  assert.ok(await phone.isVisible('#inputs'));
  await phone.tap('#done');
  await phone.tap('#home');
  assert.equal(await phone.evaluate(() => mode), 'title');
  console.log('Landscape controls, tilt meter, help tabs, pause and finish at 844×390 and 568×270');
}

async function checkMotion(mobile) {
  // The phone reports gravity on its physical axes. Rotate the simulated
  // centre and left-tilt samples when testing with the phone on its side.
  const [centre, left] = await mobile.evaluate(() => {
    const angle = screen.orientation.angle;
    if (angle === 90)
      return [
        { x: 7, y: 0, z: 6 },
        { x: 7, y: -3, z: 6 },
      ];
    if (angle === 270)
      return [
        { x: -7, y: 0, z: 6 },
        { x: -7, y: 3, z: 6 },
      ];
    return [
      { x: 0, y: 7, z: 6 },
      { x: 3, y: 7, z: 6 },
    ];
  });
  await mobile.tap('#tilt');
  // The native permission promise can settle several frames after a tap.
  // Keep sending centre samples until the game has calibrated.
  await mobile.waitForFunction(
    (accelerationIncludingGravity) => {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity }));
      return input.read().tilt;
    },
    centre,
    { timeout: 3500 },
  );
  await mobile.waitForFunction(
    (accelerationIncludingGravity) => {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity }));
      return Number(document.querySelector('#tilt-meter').getAttribute('aria-valuenow')) < -55;
    },
    left,
    { timeout: 1500 },
  );
  assert.equal(await mobile.textContent('#tilt-source'), 'Accelerometer');
  assert.ok(await mobile.evaluate(() => input.read().steer < -0.55 && input.read().gas === 0));
}

async function checkPedals(phone) {
  await phone.evaluate(() => {
    countdown = 0;
    run.time = 2;
    run.speed = 0;
  });
  await phone.waitForFunction(() => document.querySelector('#notice').textContent === 'Hold Gas');
  assert.ok(await phone.evaluate(() => input.read().tilt && run.speed === 0));
  const cdp = await phone.context().newCDPSession(phone);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [568, 270],
    [844, 390],
  ]) {
    await phone.setViewportSize({ width, height });
    await phone.waitForFunction(() => Math.abs((canvas.width * innerHeight) / canvas.height - innerWidth) < 2);
    const [gas, brake] = await phone.evaluate(() => {
      const boxes = ['#numbers', '#dial', '#utilities', '[data-drive=right]'].map((s) =>
        document.querySelector(s).getBoundingClientRect(),
      );
      return ['gas', 'brake'].map((name) => {
        const r = document.querySelector('[data-drive=' + name + ']').getBoundingClientRect();
        const blocked = boxes.some((b) => r.left < b.right && r.right > b.left && r.bottom > b.top && r.top < b.bottom);
        return {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          height: r.height,
          blocked,
          guide: (guideBottom * innerHeight) / h,
        };
      });
    });
    assert.ok(!gas.blocked && !brake.blocked && gas.x === brake.x && gas.x > width * 0.7);
    assert.ok(gas.height >= 44 && gas.y + gas.height / 2 < brake.y - brake.height / 2);
    assert.ok(gas.guide < gas.y - gas.height / 2 && brake.y + brake.height / 2 <= height - 24);
    if (width === 320 || width === 568) continue;
    const touch = (type, point) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: point ? [{ x: point.x, y: point.y, id: 0 }] : [],
      });
    await touch('touchStart', gas);
    await phone.waitForFunction(() => run.speed > 18 && input.read().gas === 1);
    await touch('touchMove', brake);
    await phone.waitForFunction(() => run.braking && input.read().gas === 0);
    assert.equal(await phone.locator('[data-held]').getAttribute('data-drive'), 'brake');
    await touch('touchMove', gas);
    await phone.waitForFunction(() => !run.braking && input.read().gas === 1);
    await touch('touchEnd');
    assert.ok(await phone.evaluate(() => !input.read().gas && !input.read().brake));
    assert.equal(await phone.locator('[data-held]').count(), 0);
  }
  await cdp.detach();
  console.log('Manual tilt throttle, thumb slide, release and pedal clearance in portrait and landscape');
}

async function scoring(page) {
  await page.evaluate(() => {
    // Set a straight heading for this staged pass. The preceding keyboard
    // steering test leaves lateral momentum when we jump to 300 km/h.
    run.x = run.steer = run.yaw = 0;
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
  console.log('Scoring and crash');
}
