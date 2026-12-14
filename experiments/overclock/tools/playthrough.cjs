// Let the audio clock run without seeking. Track delivered frames inside
// the page so the observer doesn't require a per-frame trip over CDP.
const path=require('node:path')
const assert=require('node:assert/strict')
const open=require('./browser.cjs')
;(async()=>{
 const {browser,page,errors}=await open()
 try{
  await page.setViewportSize({width:1920,height:1080})
  await page.goto('file://'+path.resolve('../../exports/Overclock.html'),{waitUntil:'domcontentloaded',timeout:7000})
  await page.evaluate(()=>{
    const track=document.querySelector('audio')
    const canvas=document.querySelector('#screen')
    let bins=Array.from({length:9},()=>({frames:0,lo:1920,hi:0,boost:0,maxGap:0}))
    window.readStats=()=>({t:track.currentTime,bins,done:document.querySelector('#launch strong').textContent==='Replay'})
    const wrap=window.makeShow
    window.makeShow=el=>{
     const show=wrap(el), draw=show.draw
     let last=0
     show.draw=(t,x,y,b)=>{
       draw(t,x,y,b)
       const s=bins[Math.min(8,Math.floor(t/15))]
       s.frames++;s.lo=Math.min(s.lo,canvas.width);s.hi=Math.max(s.hi,canvas.width)
       if(b>.2)s.boost++
       s.maxGap=Math.max(s.maxGap,Math.round((t-last)*1000))
       last=t
     }
     return show
    }
  })
  await page.click('#launch',{timeout:4000})
  let result
  for(let i=0;i<72;i++){
   await page.waitForTimeout(2000)
   if(errors.length)throw errors[0]
   result=await page.evaluate(()=>window.readStats())
   if(result.done)break
   console.log(result.t.toFixed(2),'seconds ·',result.bins[Math.min(8,Math.floor(result.t/15))].frames,'frames in scene')
   if(i%4===0)await page.keyboard.down('Shift')
   if(i%4===1)await page.keyboard.up('Shift')
   await page.mouse.move(960+330*Math.sin(i*.9),540+148*Math.cos(i*.69))
  }
  assert(result.done)
  console.log(JSON.stringify(result.bins))
  assert(result.bins.every(s=>s.frames>0&&s.boost>0))
 }finally{await browser.close()}
})()
