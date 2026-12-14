// Capture the title separately so publishing dist/ never needs a browser.
const {pathToFileURL} = require('node:url')
const open = require('./browser.cjs')

;(async () => {
  const {browser, page, errors} = await open()
  try {
    await page.setViewportSize({width:1200, height:630})
    await page.goto(pathToFileURL('index.html').href)
    await page.addStyleTag({content:`
      #top, #launch, footer { display:none }
      .art { background-size:cover }
      .art::after { background:linear-gradient(90deg,#13082655,transparent 56%) }
      .deck { left:5%; width:48%; top:39% }
      .byline { font-size:17px }
      #twinkles i, h1 b { animation-play-state:paused }
      h1 b { animation-delay:-3.6s }
    `})
    await page.evaluate(async () => {
      const art = new Image()
      art.src = 'assets/boot.png'
      await art.decode()
      await document.fonts.ready
    })
    if (errors.length) throw errors[0]
    const path = 'assets/overclock-card.jpg'
    const image = await page.screenshot({path, quality:94})
    console.log('Captured', path, image.length, 'bytes')
  } finally {
    await browser.close()
  }
})()
