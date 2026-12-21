// Author the gallery artwork once, using the offline WebGL scene as the
// background. Normal builds only need the finished, typeset JPEG.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { thumbnail, title } = require('./experiment.json');

async function card() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--evergreen-worker', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 945 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.context().setOffline(true);
    await page.goto(pathToFileURL('../../exports/Evergreen.html').href);
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 8000 });
    await page.click('#settings');
    await page.getByRole('combobox', { name: 'Graphics' }).selectOption('1');
    await page.click('#close');
    const jpeg = await page.evaluate(async (name) => {
      await document.fonts.load('600 126px Cormorant');
      await document.fonts.load('600 18px Schibsted');
      const sprig = document.querySelector('.sprig').cloneNode(true);
      sprig.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      sprig.setAttribute('color', '#f4cf8f');
      sprig.setAttribute('width', '384');
      sprig.setAttribute('height', '92');
      const mark = new Image();
      mark.src = 'data:image/svg+xml,' + encodeURIComponent(sprig.outerHTML);
      await mark.decode();
      const artwork = document.createElement('canvas');
      artwork.width = 1200;
      artwork.height = 630;
      const c = artwork.getContext('2d');
      const source = document.querySelector('#view');
      // Copy during the render frame, before the WebGL buffer is discarded.
      await new Promise(requestAnimationFrame);
      c.imageSmoothingQuality = 'high';
      c.drawImage(source, 0, 0, 1200, 630);
      if (c.getImageData(805, 290, 1, 1).data[3] === 0) throw Error('Empty WebGL frame');
      const ink = c.createLinearGradient(0, 0, 752, 0);
      ink.addColorStop(0, '#091e1b');
      ink.addColorStop(0.43, '#09231ff2');
      ink.addColorStop(0.72, '#0b201ac4');
      ink.addColorStop(1, '#10261d00');
      c.fillStyle = ink;
      c.fillRect(0, 0, 1200, 630);
      c.drawImage(mark, 220, 188, 180, 43);
      c.textAlign = 'center';
      c.fillStyle = '#fff5de';
      c.font = '600 126px Cormorant';
      c.letterSpacing = '-5px';
      c.fillText(name, 307, 345);
      c.font = '600 17px Schibsted';
      c.letterSpacing = '3px';
      c.fillStyle = '#f4cf8f';
      c.fillText('CHRISTMAS TREE SIMULATOR', 311, 413);
      for (const x of [78, 489]) c.fillRect(x, 406, 53, 1);
      return artwork.toDataURL('image/jpeg', 0.94).split(',')[1];
    }, title);
    assert.deepEqual(errors, []);
    fs.writeFileSync('src/' + thumbnail, Buffer.from(jpeg, 'base64'));
    console.log('Composed 1200 × 630 gallery artwork in src/' + thumbnail);
  } finally {
    await browser.close();
  }
}
card().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
