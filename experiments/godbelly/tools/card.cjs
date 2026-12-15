'use strict';
const { pathToFileURL } = require('node:url');
const { writeFileSync } = require('node:fs');
const withBrowser = require('./browser.cjs');

// A separate capture keeps Chrome out of the normal distribution build.
withBrowser(async page => {
  // The portable edition embeds the fonts so the capture works over file://.
  await page.goto(pathToFileURL('../../exports/GODBELLY.html').href);
  await page.addStyleTag({content: `
    #topbar, .deck, .menu-actions, .title-tag { display: none }
    .menu-body { left: 5.6%; transform: translateY(-47%) }
    h1 { font-size: 202px }
    .premise { margin: 33px 0 0; font-size: 28px }
    .cover-plate img { animation: none }
  `});
  await page.evaluate(async () => {
    await document.querySelector('.cover-plate img').decode();
    await document.fonts.ready;
    if (!document.fonts.check('italic 900 202px "Barlow Condensed"')) {
      throw new Error('The title font did not load');
    }
  });
  const image = await page.screenshot({type: 'jpeg', quality: 93});
  const path = 'src/assets/godbelly-card.jpg';
  writeFileSync(path, image);
  console.log('Captured', path, image.length, 'bytes');
});
