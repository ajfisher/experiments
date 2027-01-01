const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function run() {
  const { NAME: project } = process.env;
  const url = process.argv[2];
  const browser = await chromium.launch({
    channel: 'chrome',
    // On macOS the updater inherits Chrome's output pipes after about
    // 20 seconds, leaving Playwright waiting for EOF even after Chrome exits.
    args: ['--' + project + '-worker', '--disable-background-networking',
      ...(process.platform === 'darwin' ? ['--disable-updater-scheduler'] : [])],
  });
  try {
    const errors = [];
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', (error) => {
      console.error(error);
      errors.push(error.message);
    });
    const shot = async (name) => {
      if (!process.env.FEEDBACK_PREVIEWS) return;
      fs.mkdirSync('build/feedback', { recursive: true });
      await page.screenshot({ path: 'build/feedback/' + name + '.jpg', quality: 90 });
    };
    const hearthvale = project === 'hearthvale';
    if (hearthvale) {
      for (const file of ['dist/hearthvale/index.html', 'exports/Hearthvale.html']) {
        if (fs.existsSync(file)) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\/_feedback\/|previewFrame|previewVillage|previewReplay|previewPose/);
      }
    }
    const overlay = page.locator('aside:has(#launch)');
    const enterVillage = async () => {
      await page.waitForSelector('#loading', { state: 'hidden' });
      if (await page.locator('#arrival').isVisible()) {
        await page.uncheck('#guided');
        await page.click('#new');
      }
    };
    const click = (selector) => overlay.locator(selector).click();
    const input = overlay.locator('textarea');
    if (process.argv.includes('--reopen')) {
      await page.goto(url);
      await click('#queue');
      const filter = overlay.locator('#filter');
      await overlay.getByText('Archive', { exact: true }).click();
      await overlay.getByText('No matching notes.').waitFor();
      assert.equal(await overlay.locator('#queue').innerText(), 'Queue · 0');
      await filter.selectOption('archived');
      await overlay.locator('article[data-state=archived]').filter({ hasText: 'Original' }).waitFor();
      await overlay.getByText('Restore to Done').click();
      await overlay.getByText('No matching notes.').waitFor();
      await filter.selectOption('done');
      await overlay.locator('article[data-state=done]').waitFor();
      if (hearthvale) {
        // A visiting village can use an older layout than the local save.
        const Village = require('../../experiments/hearthvale/src/village');
        const Share = require('../../experiments/hearthvale/src/share');
        const visit = Village.create(4294967295,2,0);
        while (visit.tick<75) Village.step(visit);
        await page.goto(url.slice(0,-1)+await Share.encode(visit));
        await page.waitForSelector('#loading',{state:'hidden'});
        await page.click('#places');
        await page.click('[data-place="'+visit.people[0].home+'"]');
        await page.click('#room');
        await click('#queue');
      }
      await overlay.getByText('Reopen', { exact: true }).click();
      if (hearthvale) assert.match(await overlay.locator('#where').innerText(),/Sheltered coast · Seed 4294967295/);
      await input.fill('A follow-up');
      await click('#save');
      await overlay.getByText('Saved ✓').waitFor();
      await click('#queue');
      await overlay.getByText('No matching notes.').waitFor();
      assert.equal(await filter.inputValue(), 'done');
      await page.reload();
      await click('#queue');
      assert.equal(await filter.inputValue(), 'done');
      await filter.selectOption('open');
      await overlay.locator('article[data-state=queued]').filter({ hasText: 'A follow-up' }).waitFor();
      if (hearthvale) {
        await page.goto(await overlay.getByText('Replay village').evaluate(a=>a.href));
        await page.waitForSelector('#loading',{state:'hidden'});
        assert.equal(await page.innerText('#room'),'Step outside');
        assert.equal(await page.evaluate(()=>window.previewVillage().tick),'75');
      }
      assert.deepEqual(errors, []);
      return;
    }
    if (!process.argv.includes('--speech')) {
      await page.goto(url);
      console.log(
        'Browser speech support',
        await page.evaluate(async () => {
          const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (!Speech?.available || !('processLocally' in Speech.prototype))
            return 'keyboard dictation only';
          return Speech.available({ langs: ['en-US'], processLocally: true }).catch((e) => e.message);
        }),
      );
      if (hearthvale) {
        await enterVillage();
        await page.click('#pause');
        await page.click('#roster');
        await page.locator('[data-person]').first().click();
        await page.click('#follow');
      }
      await page.keyboard.press('n');
      await input.pressSequentially('A villager walks west');
      if (hearthvale) {
        await click('#snapshot');
        await overlay.locator('#picture img').waitFor();
        const download = page.waitForEvent('download');
        await click('#download');
        const file = await download;
        assert.ok(fs.statSync(await file.path()).size > 30000);
        await click('#detach');
        assert.ok(await overlay.locator('#picture').isHidden());
        await click('#snapshot');
        await overlay.locator('#picture img').waitFor();
      }
      await input.press('Escape');
      assert.equal(await overlay.locator('#caption').innerText(), 'Draft');
      await click('#launch');
      assert.equal(await input.inputValue(), 'A villager walks west');
      if (hearthvale) {
        assert.equal(await page.innerText('#follow'), 'Stop following');
        assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play');
        assert.match(await overlay.locator('#where').innerText(),/River valley · Seed 1729/);
      }
      await shot('note');
      await page.route('**/_feedback/notes', (route) => route.abort(), { times: 1 });
      await input.press('Control+Enter');
      await overlay.locator('#status[data-error]').waitFor();
      assert.equal(await input.inputValue(), 'A villager walks west');
      await input.press('Meta+Enter');
      await overlay.getByText('Saved ✓').waitFor();
      await click('#queue');
      await overlay.locator('#items article[data-state=queued]').getByText('Queued').waitFor();
      assert.match(await overlay.locator('#items').innerText(), /A villager walks west/);
      if (hearthvale) {
        const saved = page.waitForEvent('download');
        await click('article a[href="#"]');
        assert.ok(fs.statSync(await (await saved).path()).size > 30000);
        const link = overlay.getByText('Replay village');
        const stored = await page.evaluate(()=>localStorage.getItem('hearthvale-v1'));
        const snapshot = await page.evaluate(()=>window.previewReplay());
        const second = await context.newPage();
        second.setDefaultTimeout(5000);
        try {
          await second.goto(await link.evaluate(a=>a.href));
          await second.waitForSelector('#loading',{state:'hidden'});
          const reopened = await second.evaluate(()=>window.previewReplay());
          assert.equal(reopened.shareCode,snapshot.shareCode);
          assert.deepEqual(reopened.view.slice(6),snapshot.view.slice(6));
          assert.equal(await second.innerText('#follow'),'Stop following');
          assert.equal(await second.getAttribute('#pause','aria-label'),'Play');
        } finally { await second.close(); }
        assert.equal(await page.evaluate(()=>localStorage.getItem('hearthvale-v1')),stored);
        console.log('Verified paused local replay and untouched autosave.');
        const version = await page.locator('script[data-version]').getAttribute('data-version');
        const [shell, engine, style] = version.split('.');
        assert.ok(engine && style);
        const update = shell + '.test.' + style;
        // Replay a real module response with a changed activity string.
        await page.route('**/_feedback/modules.js?' + update, async (route) => {
          const result = await page.request.get(new URL('/_feedback/modules.js?' + version, url).href);
          assert.ok(result.ok());
          const body = (await result.text()).replace(
            "'Farmer', 'Tending crops'",
            "'Grower', 'Tending crops'",
          );
          await route.fulfill({ body, contentType: 'text/javascript' });
        });
        await page.route('**/_feedback/queue', async (route) => {
          const response = await route.fetch();
          await route.fulfill({
            response,
            headers: { ...response.headers(), 'x-preview-version': update },
          });
        });
        await overlay.getByText('ϟ Updated').waitFor();
        assert.match(await page.innerText('#job'), /Grower/);
        assert.equal(await page.innerText('#follow'), 'Stop following');
        assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play');
        await page.unroute('**/_feedback/queue');
        console.log(
          'Replaced the running simulation while preserving the selection, time controls and open queue.',
        );
      }
      // Show all status treatments without mutating a real playtest log.
      await page.route('**/_feedback/queue', (route) =>
        route.fulfill({
          headers: { 'x-preview-version': 'reload' },
          json: ['required', 'working', 'done'].map((status) => ({
            id: '111111111111',
            status,
            updated: new Date().toISOString(),
            text: 'Test <b>entry</b>',
            message: 'Which season?',
          })),
        }),
      );
      await overlay.locator('#queue.alert').waitFor();
      assert.equal(await overlay.locator('#queue').innerText(), 'Feedback required');
      assert.match(
        await overlay.locator('#items article').first().innerText(),
        /Which season\? Reply in the chat/,
      );
      assert.equal(await overlay.locator('#items article b').count(), 3);
      assert.deepEqual(await overlay.locator('#items article b').allTextContents(), [
        'Feedback required',
        'In progress',
        'Done',
      ]);
      if (hearthvale) await overlay.locator('#revision[data-reload]').waitFor();
      await shot('queue');
      await overlay.locator('#filter').selectOption('done');
      await overlay.locator('#items article[data-state=working]').waitFor({ state: 'hidden' });
      assert.equal(await overlay.locator('#items article').count(), 1);
      await click('#hide');
      await click('#queue');
      assert.equal(await overlay.locator('#filter').inputValue(), 'done');
      await overlay.locator('#filter').selectOption('all');
      await overlay.getByText('Reopen', { exact: true }).click();
      assert.equal(await overlay.locator('#save').innerText(), 'Reopen note');
      await click('#close');
      await click('#queue');
      await page.unroute('**/_feedback/queue');
      await click('#hide');
      console.log('Saved the original draft after an interrupted submission.');
    }

    // Exercise local-only recognition, including partial results and cancellation.
    // No microphone access or language downloads are requested by this test.
    await page.addInitScript(() => {
      class FakeSpeech {
        static available(options) {
          if (!options.processLocally) return 'unavailable';
          return window.installed ? 'available' : 'downloadable';
        }
        static install() {
          window.installed = true;
          return true;
        }
        get processLocally() {
          return this.local;
        }
        set processLocally(flag) {
          this.local = flag;
        }
        start() {
          if (!this.local) throw Error('Expected local recognition');
          this.onstart();
          this.onresult({ results: [[{ transcript: 'Follow' }]] });
          this.onresult({ results: [[{ transcript: 'Follow the miller' }]] });
        }
        abort() {
          window.aborted = true;
          this.onend();
        }
        stop() {
          this.onend();
        }
      }
      Object.defineProperty(window, 'SpeechRecognition', { value: FakeSpeech });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url.slice(0, -1));
    if (hearthvale) {
      await enterVillage();
      await page.click('#village');
      await page.click('#choose');
      await page.click('[data-kind="1"]');
      await page.fill('#seed','0');
      await page.click('#new');
    }
    await click('#launch');
    if (hearthvale) assert.match(await overlay.locator('#where').innerText(),/Pine highlands · Seed 0/);
    await click('#voice');
    await overlay.getByRole('button', { name: 'Install English', exact: true }).waitFor();
    await click('#voice');
    await overlay.getByRole('button', { name: 'Dictate', exact: true }).waitFor();
    await click('#voice');
    assert.equal(await input.inputValue(), 'Follow the miller');
    assert.ok(await overlay.locator('#save').isDisabled());
    await click('#close');
    assert.ok(await page.evaluate(() => window.aborted));
    await click('#launch');
    await input.fill('');
    await click('#voice');
    await click('#voice');
    assert.match(await overlay.locator('#status').innerText(), /Review/);
    await input.press('End');
    await input.pressSequentially(' today');
    await shot('phone');
    await click('#save');
    await overlay.getByText('Saved ✓').waitFor();
    console.log('Saved an edited transcript with simulated speech on the slashless page.');
    if (!process.argv.includes('--speech')) {
      await click('#queue');
      const cards = overlay.locator('#items article');
      await cards.nth(1).waitFor();
      await cards.nth(1).dragTo(cards.first(), { targetPosition: { x: 10, y: 5 } });
      await cards.first().filter({ hasText: 'Follow the miller today' }).waitFor();
      await cards.first().getByTitle('Move down').click();
      await cards.first().filter({ hasText: 'A villager walks west' }).waitFor();
      console.log('Reordered an open note by drag and by button.');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
