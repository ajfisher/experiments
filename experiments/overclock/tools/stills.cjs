const path=require('node:path'),fs=require('node:fs');
const open=require('./browser.cjs');
(async()=>{
 const {browser,page,errors}=await open();
 try{
  console.log('Chrome ready. Opening the render stage.');
  page.setDefaultTimeout(5000);
  await page.goto('file://'+path.resolve('tools/stage.html'), {waitUntil:'domcontentloaded'});
  if(errors.length) throw errors[0];
  console.log('Loaded. Compiling WebGL…')
  await page.evaluate(()=>{
    window.c=document.createElement('canvas');document.body.append(c);
    window.engine=makeShow(c);engine.resize(1280,720);
  });
  const times=process.argv.slice(2).map(Number);
  const shots=times.length?times:[2,8.1,12.1,16.6,18.5,23.5,27.4,30.6,34,36,41.9,44.8,45.2,45.6,46.5,48.65,50.6,54,57.35,58,59.58,60.7,62,64.24,65,69,70.06,72.5,74.7,76.5,80,83,86.4,89.21,90.54,93,96.5,100.1,103.8,104.6,105.3,107.7,109.18,112.2,114.86,115.8,116.25,117.5,119.7,120.95,121.92,122.8,123.25,123.75,124.4,125.65,126.4,126.59,127.46];
  for(const t of shots){
   const data=await page.evaluate(t=>{
     engine.draw(t);
     const error=engine.gl.getError();
     if(error) throw Error('GL error '+error);
     const dest=document.createElement('canvas');dest.width=640;dest.height=360;
     dest.getContext('2d').drawImage(c,0,0,640,360);
     return dest.toDataURL('image/jpeg',.92).split(',')[1];
   },t)
   fs.writeFileSync('checks/'+t+'.jpg',Buffer.from(data,'base64'));
   console.log('Frame',t,Math.round(data.length*.00075)+'k');
  }
  if(errors.length) throw errors[0];
 }finally{await browser.close()}
})()
