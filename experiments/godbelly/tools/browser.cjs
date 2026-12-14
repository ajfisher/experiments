'use strict';
const { chromium } = require('playwright');

module.exports = async function withBrowser(run) {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    chromiumSandbox: true,
    args: ['--godbelly-worker', '--disable-background-networking', '--disable-breakpad']
  });
  try {
    const page = await browser.newPage({
      viewport: {width: 1200, height: 630},
      reducedMotion: 'reduce',
      serviceWorkers: 'block'
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await run(page);
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
};
