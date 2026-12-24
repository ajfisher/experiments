// Offline, frame-accurate negative. Chrome supplies WebGL and the H.264 encoder.
// All requests, including fonts, are fulfilled from this checkout.
const fs = require('node:fs')
const { chromium } = require('playwright')
const clean = process.argv[2] === '--crossing-clean'
const crossing = clean || process.argv[2] === '--crossing'
if (crossing) process.argv.splice(2, 1)
const { film } = require(crossing ? './crossing/edit.js' : './src/edit.js')
const scripts = crossing ? [
  'three.min.js', 'src/line.js', 'crossing/edit.js', 'src/people.js', 'src/road.js',
  'src/travelling.js', 'src/portraits.js', 'crossing/flock.js', 'crossing/cord.js', 'crossing/weather.js',
  'crossing/camera.js'
] : ['three.min.js','src/edit.js','src/people.js','src/road.js',
                 'src/line.js','src/travelling.js','src/strand.js','src/portraits.js','src/camera.js']
const vendor = {
  'three.min.js':'../evergreen/vendor/three.min.js',
  'serif.woff2':'../evergreen/vendor/cormorant.woff2',
  'sans.woff2':'../../gallery/fonts/schibsted-grotesk-latin-wght-normal.woff2'
}
const stage = `<!doctype html><meta charset="utf-8">
<style>
@font-face{font-family:Cormorant;src:url(serif.woff2)}
@font-face{font-family:Schibsted;src:url(sans.woff2)}
body{margin:0}
</style><canvas></canvas>` + scripts.map(src=>'<script src="'+src+'"></script>').join('')
const samples = crossing ? film.proofs : [3,9,12.5,15,17,19,21,26,32,36,40,43,46,51,54,59,63,67,71,75,78,80,
                 85,91,94.5,95,95.5,96,97,98,99,102,106,109,112,114,117,121,128,131,135,139,
                 142,145,147,151,157,162,166,175]
async function run() {
  const output=process.argv[2]
  const stills=output==='--stills'
  const smoke=output==='--sample'
  const times=process.argv.length>3 ? process.argv.slice(3).map(Number) : samples
  const browser=await chromium.launch({
    channel:'chrome',args:['--year-million-worker','--enable-gpu','--ignore-gpu-blocklist',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding',
      ...(process.platform==='darwin'?['--use-angle=metal']:[])]
  })
  let fd
  try {
    const page=await browser.newPage({viewport:{width:film.width,height:film.height}})
    const errors=[]
    page.on('console',m=>{
      if(m.type()==='error') errors.push(m.text())
      if(m.type()!=='debug') console.log(m.text().slice(0,1600))
    })
    page.on('pageerror',e=>{console.error(e.message);errors.push(e)})
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname.slice(1)
      if(!file) return route.fulfill({contentType:'text/html',body:stage})
      if(Object.hasOwn(vendor,file)) return route.fulfill({path:vendor[file]})
      if(scripts.includes(file)||/^assets\/[a-z]+\.webp$/.test(file))return route.fulfill({path:file})
      return route.abort()
    })
    await page.goto('https://film.invalid/')
    await page.evaluate(async clean=>{
      window.draw=await makeFilm(document.querySelector('canvas'),clean)
    },clean)
    console.log('Stage loaded')
    if(stills){
      for(const t of times){
        const data=await page.evaluate(time=>{
          draw(time)
          return document.querySelector('canvas').toDataURL('image/jpeg',.97).split(',')[1]
        },t)
        fs.writeFileSync((clean?'build/clean-':crossing?'build/metre-':'build/frame-')+t+'.jpg',Buffer.from(data,'base64'))
        console.log('Proof',t)
        if(errors.length) throw Error(errors[0])
      }
    }else{
      if(!smoke) fd=fs.openSync(output,'wx')
      await page.exposeFunction('packet',str=>{
        if(smoke)return
        const bytes=Buffer.from(str,'base64')
        for(let i=0;i<bytes.length;) i+=fs.writeSync(fd,bytes,i,bytes.length-i)
      })
      await page.evaluate(async({smoke,times})=>{
        const {width,height,fps,duration,shots}=film
        const canvas=document.querySelector('canvas')
        const frames=smoke?times.length*4:fps*duration
        const config={codec:'avc1.640028',width,height,bitrate:20000000,framerate:fps,
          avc:{format:'annexb'},latencyMode:'quality',hardwareAcceleration:'prefer-hardware'}
        if(!(await VideoEncoder.isConfigSupported(config)).supported) config.hardwareAcceleration='no-preference'
        if(!(await VideoEncoder.isConfigSupported(config)).supported) throw Error('H.264 encoding unavailable')
        let received=0, sent=0, failure, writing=Promise.resolve()
        const stamp=i=>Math.round(i*1e6/fps)
        const encoder=new VideoEncoder({
          output(chunk) {
            if(chunk.timestamp!==stamp(sent++)) failure=Error('Out of order at packet '+sent)
            const data=new Uint8Array(chunk.byteLength)
            chunk.copyTo(data)
            let str=''
            for(let i=0;i<data.length;i+=0x4000) str+=String.fromCharCode(...data.subarray(i,i+0x4000))
            const payload=btoa(str)
            writing=writing.then(()=>window.packet(payload)).then(()=>{received++})
          },
          error(error) {failure=error}
        })
        encoder.configure(config)
        console.log('Encoding '+frames+' frames')
        for(let i=0;i<frames;i++){
          const t=smoke ? times[Math.floor(i/4)]+i%4/fps : i/fps
          draw(t)
          const frame=new VideoFrame(canvas,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)})
          encoder.encode(frame,{keyFrame:i%48===0 || shots.some(s=>s[0]===t)})
          frame.close()
          if(encoder.encodeQueueSize>=5)await new Promise(r=>encoder.addEventListener('dequeue',r,{once:true}))
          if(sent-received>5)await writing
          if(failure)throw failure
          if(i%(smoke?16:96)===0) console.log('Frame '+i+' · '+received+' packets written')
        }
        await encoder.flush()
        await writing
        encoder.close()
        if(failure)throw failure
        if(received!==frames)throw Error('Missing packets')
        console.log('Verified '+received+' frames in order')
      },{smoke,times})
    }
    if(errors.length)throw Error(errors[0])
  }finally{
    if(fd!==undefined)fs.closeSync(fd)
    await browser.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
