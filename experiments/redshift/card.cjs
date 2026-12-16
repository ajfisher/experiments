const fs = require('node:fs');
const share = 'redshift-card.png';
const svg = fs.readFileSync('src/cover.svg', 'utf8').replace('<!-- logo -->', () => fs.readFileSync('src/logo.svg', 'utf8'));
module.exports = { svg, share };

// Only the artwork authoring step needs Chrome. The ordinary build ships
// the saved PNG, including on a clean checkout without Playwright.
async function render() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--redshift-worker', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage();
    const png = await page.evaluate(
      async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        if (image.naturalWidth !== 1200 || image.naturalHeight !== 630) throw Error('Expected a 1200 × 630 cover');
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
      },
      'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
    );
    fs.writeFileSync('src/' + share, Buffer.from(png, 'base64'));
    console.log('Rendered 1200 × 630', share);
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  render().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
