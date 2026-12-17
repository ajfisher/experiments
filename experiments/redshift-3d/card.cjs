// Author gallery artwork from the original vertex buffers. The public build
// ships the saved PNG and needs neither a display nor browser dependencies.
const fs = require('node:fs');
const { chromium } = require('playwright');
const { engine, fonts, logo } = require('./build.cjs');

async function card() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--redshift-3d-worker', '--disable-background-networking'],
  });
  try {
    const page = await browser.newPage();
    page.on('pageerror', e => console.error(e.message));
    await page.setContent(
      '<style>' +
        fonts().css +
        '</style><canvas id="screen" width="960" height="540"></canvas><script>' +
        engine() +
        '</script>',
    );
    const png = await page.evaluate(
      async svg => {
        await document.fonts.load('italic 800 68px Race');
        const mark = new Image();
        mark.src = svg;
        await mark.decode();
        prepare();
        const output = document.createElement('canvas');
        output.width = 1200;
        output.height = 630;
        const c = output.getContext('2d');
        c.imageSmoothingEnabled = false;
        const scene = stage => {
          display(817, stage);
          c.drawImage(frame, 0, -22, 1200, 675);
        };
        scene(0);
        c.save();
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(672, 0);
        c.lineTo(427, 630);
        c.lineTo(0, 630);
        c.clip();
        scene(3);
        c.restore();
        c.beginPath();
        c.moveTo(672, 0);
        c.lineTo(427, 630);
        c.lineWidth = 4;
        c.strokeStyle = '#fff7de';
        c.stroke();
        c.drawImage(mark, 24, 30, 420, 72);
        c.font = 'italic 800 68px Race';
        c.fillStyle = '#84f5ff';
        c.fillText('IN 3D', 455, 89);
        c.fillStyle = '#ff385d';
        c.fillRect(0, 620, 1200, 10);
        return output.toDataURL('image/png').split(',')[1];
      },
      'data:image/svg+xml;base64,' + Buffer.from(logo.replace('-50 -5 617 113', '-89 -5 656 113')).toString('base64'),
    );
    fs.writeFileSync('src/share.png', Buffer.from(png, 'base64'));
    console.log('Rendered the two live passes to 1200 × 630 artwork.');
  } finally {
    await browser.close();
  }
}
card().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
