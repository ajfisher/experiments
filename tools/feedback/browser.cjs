const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function run() {
  const { NAME: project } = process.env;
  const url = process.argv[2];
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--' + project + '-worker', '--disable-background-networking'],
  });
  try {
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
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
        if (fs.existsSync(file)) assert.ok(!fs.readFileSync(file, 'utf8').includes('/_feedback/'));
      }
    }
    const overlay = page.locator('aside:has(#launch)');
    const click = (selector) => overlay.locator(selector).click();
    const input = overlay.locator('textarea');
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
        await page.waitForSelector('#loading', { state: 'hidden' });
        await page.click('#pause');
        await page.click('#roster');
        await page.locator('[data-person]').first().click();
        await page.click('#follow');
      }
      await page.keyboard.press('n');
      await input.pressSequentially('A villager walks west');
      await input.press('Escape');
      assert.equal(await overlay.locator('#caption').innerText(), 'Draft');
      await click('#launch');
      assert.equal(await input.inputValue(), 'A villager walks west');
      if (hearthvale) {
        assert.equal(await page.innerText('#follow'), 'Stop following');
        assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play');
      }
      await shot('note');
      await page.route('**/_feedback/notes', (route) => route.abort(), { times: 1 });
      await input.press('Control+Enter');
      await overlay.locator('#status[data-error]').waitFor();
      assert.equal(await input.inputValue(), 'A villager walks west');
      await input.press('Meta+Enter');
      await overlay.getByText('Saved ✓').waitFor();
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
    await click('#launch');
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
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
