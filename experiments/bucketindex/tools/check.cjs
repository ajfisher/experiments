const {chromium}=require('playwright'),{once}=require('node:events'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{create}=require('../server/index.cjs');
const save=(name,uri)=>fs.writeFileSync(name,Buffer.from(uri.split(',')[1],'base64'));
(async()=>{
 const server=create(':memory:');server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/bucketindex/';
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',args:['--bucketindex-worker','--mute-audio']});
  const page=await browser.newPage({viewport:{width:1360,height:880}}),errors=[];
  page.on('pageerror',e=>{errors.push(e);console.error(e.message)});page.setDefaultTimeout(5000);
  const click=s=>page.locator(s).first().click();
  const shot=async(name)=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:'checks/'+name+'.png'})};
  const playing=async()=>page.waitForFunction(()=>!document.querySelector('#want').disabled&&document.querySelector('video').currentTime>0);
  const seek=async seconds=>{await page.evaluate(time=>{document.querySelector('video').currentTime=time},seconds);
    await page.waitForFunction(time=>{const v=document.querySelector('video');return !v.seeking&&v.currentTime>=time&&v.readyState>=2},seconds)};
  const start=async()=>{await click('[data-act=start]');await playing()};
  const count=async()=> (await (await fetch(base+'api/results')).json()).counts.reduce((a,b)=>a+b);
  await page.goto(pathToFileURL(path.resolve('dist/index.html')).href);
  if(process.argv.includes('--restart')){
    await page.setViewportSize({width:390,height:844});
    await start();await click('#want');await click('#report [data-act=restart]');
    assert(await page.isVisible('#intro'));console.log('Phone restart passed');return
  }
  console.log('Standalone');
  assert.equal(await page.locator('#opt').isVisible(),false);
  await shot('desktop');
  save('dist/preview.png',await page.evaluate(async()=> (await makeCard()).toDataURL()));
  fs.copyFileSync('dist/preview.png','aws-dist/preview.png');
  await start();await page.keyboard.press('Space');
  assert.equal(await page.textContent('#type'),'Early adopter');
  console.log('File playback and keyboard tap');
  await page.goto(base.slice(0,-1));await click('[data-act=stats]');await page.getByText('No responses yet.',{exact:false}).waitFor();await click('#close');
  await start();await click('#play');assert(await page.evaluate(()=>document.querySelector('video').paused));
  await click('#audio');await click('#overlay');await playing();await seek(48.1);await playing();await shot('watch');
  await click('#want');await page.waitForSelector('#comparison:not(:empty)');
  assert.equal(await page.textContent('#type'),'Vacuum lock survivor');
  assert.equal(await count(),1);await shot('report');
  await click('[data-act=share]');await page.waitForSelector('dialog canvas');await shot('share');
  const down=page.waitForEvent('download');await click('dialog [data-act=save]');await (await down).saveAs('checks/share-card.png');
  await click('#close');console.log('Video, pause, resume, chart API, sharing');
  await click('[data-act=resume]');await page.waitForFunction(()=>document.querySelector('dialog video').currentTime>48);
  await click('#close');assert.equal(await count(),1);
  await page.setViewportSize({width:390,height:844});await click('#report [data-act=restart]');await shot('phone');
  await start();await seek(18.1);await shot('phone-watch');
  assert(await page.evaluate(()=>document.querySelector('#want').getBoundingClientRect().bottom<innerHeight));
  await click('#want');await page.waitForSelector('#comparison:not(:empty)');await shot('phone-result');
  assert.equal(await page.textContent('#type'),'Latent renovator');assert.equal(await count(),1);
  console.log('Phone and repeat suppression');
  await click('#report [data-act=restart]');await start();await seek(53.7);await page.waitForSelector('#report:visible');
  assert.equal(await page.textContent('#type'),'Clinically resistant');await shot('resistant');
  await click('nav [data-act=stats]');await page.waitForSelector('.row');assert.equal(await page.locator('.hist div').count(),55);await shot('stats');await click('#close');
  await page.evaluate(()=>localStorage.clear());await page.goto(base);await page.uncheck('#contribute');await start();await click('#want');await page.waitForSelector('#comparison:not(:empty)');assert.equal(await count(),1);
  console.log('No tap, opt-out and counts');
  for(const [width,height] of [[320,568],[768,1024],[844,390],[1024,768]]){
    await page.setViewportSize({width,height});await page.goto(base);await shot('intro-'+width);await start();
    const dims=await page.evaluate(()=>[document.body.scrollWidth-innerWidth,document.querySelector('#want').getBoundingClientRect().bottom-innerHeight]);
    console.log(width,'overflow, button edge',dims);assert(dims[0]<=0&&dims[1]<=0)
  }
  assert.equal(errors.length,0);console.log('All checks passed. Database discarded.');
 }finally{if(browser)await browser.close();server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
