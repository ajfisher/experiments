const {chromium} = require('playwright')
module.exports = async function openBrowser(){
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless:true,
    args:['--overclock-worker','--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-breakpad',
      ...(process.platform==='darwin'?['--use-angle=metal']:[])]
  })
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e)})
  page.on('console',m=>{if(m.type()!=='debug') console.log(m.text().slice(0,1600))})
  return {page,browser,errors}
}
if(require.main===module)(async()=>{
 const {page,browser}=await module.exports()
 try{
 await page.goto('file://'+process.cwd()+'/assets/boot.png')
 console.log(await page.evaluate(async()=>{
   const gl=document.createElement('canvas').getContext('webgl2')
   return [gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),!!gl?.getExtension('EXT_color_buffer_float'), await VideoEncoder.isConfigSupported({codec:'avc1.64002a',width:1920,height:1080,bitrate:25000000,framerate:60,avc:{format:'annexb'}})]
 }))
 }finally{await browser.close()}
})()
