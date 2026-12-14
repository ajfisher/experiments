// No screen capture or requestAnimationFrame. Render exactly frame number / fps.
// Run with the guard (see README). The H.264 stream is muxed as a separate step.
const open=require('./browser.cjs')
const fs=require('node:fs')
const path=require('node:path')
const smoke=process.argv.includes('--sample')
const filename=process.argv[2]
if(!filename||filename.startsWith('--'))throw Error('Give a fresh path for the .h264 elementary stream')
const fd=fs.openSync(filename,'wx')
const fps=60, width=1920,height=1080,count=smoke?240:68*1.875*fps
;(async()=>{
 const {browser,page,errors}=await open()
 try{
   console.log('Opening stage')
   await page.goto('file://'+path.resolve('tools/stage.html'),{waitUntil:'domcontentloaded',timeout:6000})
   await page.exposeFunction('writeVideoChunk',str=>{
     const b=Buffer.from(str,'base64')
     for(let i=0;i<b.length;)i+=fs.writeSync(fd,b,i,b.length-i)
   })
   await page.evaluate(async({fps,width,height,count,smoke})=>{
     const c=document.createElement('canvas')
     document.body.append(c)
     const show=makeShow(c)
     if(!smoke&&bands.length!==count*3)throw Error('Audio and video length mismatch')
     show.resize(width,height)
     const config={codec:'avc1.64002a',width,height,bitrate:28000000,framerate:fps,
      avc:{format:'annexb'},latencyMode:'quality',hardwareAcceleration:'prefer-hardware'}
     if(!(await VideoEncoder.isConfigSupported(config)).supported) config.hardwareAcceleration='no-preference'
     if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('This browser needs an H.264 WebCodecs encoder.')
     let chunks=0,received=0,error=null,writing=Promise.resolve()
     const encoder=new VideoEncoder({
       output(packet){
         if(packet.timestamp!==Math.round(chunks*1e6/fps))error=new Error('Out of sequence at frame '+chunks+' time '+packet.timestamp)
         chunks++
         const bytes=new Uint8Array(packet.byteLength)
         packet.copyTo(bytes)
         let s=''
         for(let offset=0;offset<bytes.length;offset+=16384)s+=String.fromCharCode(...bytes.subarray(offset,offset+16384))
         const encoded=btoa(s)
         writing=writing.then(()=>window.writeVideoChunk(encoded)).then(()=>{received++})
       },error(e){error=e}
     })
     encoder.configure(config)
     console.log('Rendering '+count+' frames · '+width+'×'+height+' @ '+fps+'fps')
     for(let i=0;i<count;i++){
       const time=smoke?[2,19,35,46.5,64,81,96.5,109,118,122.8,123.72,125.58][Math.floor(i/20)]+(i%20)/fps:i/fps
       show.draw(time)
       const frame=new VideoFrame(c,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
       encoder.encode(frame,{keyFrame:i%120===0})
       frame.close()
       if(encoder.encodeQueueSize>=5)await new Promise(resolve=>encoder.addEventListener('dequeue',resolve,{once:true}))
       if(chunks-received>6)await writing
       if(error)throw error
       if(i%(smoke?20:180)===0){
         if(show.gl.isContextLost()||show.gl.getError())throw Error('GL failure at '+i)
         console.log('t='+time.toFixed(2)+' · sent '+i+', written '+received)
       }
     }
     await encoder.flush()
     await writing
     encoder.close()
     if(error)throw error
     if(chunks!==count||received!==count)throw Error('Frame count mismatch')
     console.log('Encoded and checked '+received+' ordered frames')
   },{fps,width,height,count,smoke})
   if(errors.length)throw errors[0]
 }finally{
  fs.closeSync(fd)
  await browser.close()
 }
})()
