// Headless Chrome can advertise fullscreen support but deny an activated
// request. Require a real browser event and test the corresponding UI.
const assert = require('node:assert/strict')

module.exports = async function checkFullscreen(page) {
  await page.evaluate(() => {
    document.addEventListener('keydown', event => {
      if (event.code === 'KeyF') window.testActivation = navigator.userActivation.isActive
    }, {capture: true, once: true})
    document.addEventListener('fullscreenerror', event => {
      window.testFullscreenDenied = event.target.id
    }, {once: true})
  })
  await page.keyboard.press('f')
  await page.waitForFunction(() => document.fullscreenElement || window.testFullscreenDenied)
  assert.equal(await page.evaluate(() => window.testActivation), true)
  if (await page.evaluate(() => window.testFullscreenDenied === 'stage')) {
    const message = page.getByText('Fullscreen is unavailable in this browser.', {exact:true})
    await message.waitFor({state:'visible'})
    assert.equal(await page.evaluate(() => document.fullscreenElement), null)
    console.log('Chrome denied fullscreen. Verified the unavailable message.')
    return
  }
  assert.equal(await page.evaluate(() => document.fullscreenElement.id), 'stage')
  await page.keyboard.press('f')
  await page.waitForFunction(() => !document.fullscreenElement)
  console.log('OK entered and exited fullscreen')
}
