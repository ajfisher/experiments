const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 fs.mkdirSync('checks',{recursive:true});
 const browser=await chromium.launch({...(process.env.BB_CHROME?{executablePath:process.env.BB_CHROME}:{channel:'chrome'}),args:['--bucketbench-worker']});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:1040}}),errors=[];
 p.setDefaultTimeout(3500);p.on('pageerror',e=>{console.log('Page error',e);errors.push(e)});
 await p.goto(pathToFileURL(path.resolve(process.argv.includes('--layout')?'src/index.html':'dist/index.html')).href);
 await p.evaluate(()=>document.querySelector('#pail').decode());
 assert.equal(await p.locator('#spin').count(),0);
 assert.equal(await p.locator('img#pail').count(),1);
 assert.equal(await p.evaluate(()=>card.toString().toLowerCase().includes('satire')),false);
 async function widths(){
 for(const width of [768,390,320]){
 await p.setViewportSize({width,height:844});await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:'checks/'+width+'.png'});await p.evaluate(async()=>{document.querySelector('#leaderboard').scrollIntoView();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await p.screenshot({path:'checks/table-'+width+'.png'});
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 console.log('Width',width,'overflow',overflow);assert.equal(overflow,0);
 }
 }
 if(process.argv.includes('--layout'))return await widths();
 console.log('Loaded');assert.equal(errors.length,0);
 assert.equal(await p.locator('.pass').count(),6);assert.equal(await p.locator('.mark').count(),30);
 await p.screenshot({path:'checks/desktop.png'});
 const uri=await p.evaluate(()=>card().toDataURL());
 fs.writeFileSync('dist/results.png',Buffer.from(uri.split(',')[1],'base64'));
 await p.click('#ranking');assert.equal(await p.locator('.rank').count(),5);await p.click('#matrix');
 await p.click('.task');await p.click('#next');await p.click('#close');
 await p.click('[data-action=paper]');
 assert(await p.locator('article i').first().evaluate(el=>el.getBoundingClientRect().height>30));
 await p.pdf({path:'checks/BucketBench-paper.pdf',format:'A4',margin:{top:'18mm',bottom:'18mm',left:'19mm',right:'19mm'}});await p.click('#close');
 console.log('Card, chart, notes, paper');
 await p.click('[data-action=share]');const down=p.waitForEvent('download');await p.click('#png');assert.equal((await down).suggestedFilename(),'BucketBench.png');await p.click('#close');
 await p.click('[data-action=add]');await p.fill('#testname','Carries <gravel>');await p.click('fieldset input');await p.click('#testform .primary');await p.reload();assert.equal(await p.locator('.pass').count(),8);
 await p.click('[data-action=add]');await p.click('#reset');
 await widths();
 console.log('Custom test and mobile sizes');

 await p.click('#run');await p.waitForSelector('#run:enabled',{timeout:6500});assert.equal(await p.locator('.pass').count(),6);
 console.log('Run complete');
 // Intercept every request locally. Exercise the real path and response policies without deploying.
 const base='https://experiments.ajf.io/bucketbench/';
 const folder=process.env.AJF_HANDLERS;
 const handler=async file=>(await import(pathToFileURL(path.join(folder,file)).href)).handler;
 const rewrite=folder?await handler('index_redirect.mjs'):null;
 const setHeaders=folder?await handler('security_cache_headers.mjs'):null;
 const visited=[];
 await p.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==new URL(base).origin)return route.abort();
   const request={uri:url.pathname},response={headers:{}};
   const event={Records:[{cf:{request,response}}]};
   if(rewrite)await rewrite(event);
   else if(!request.uri.includes('.'))request.uri='/bucketbench/index.html';
   if(setHeaders)await setHeaders(event);
   const file=request.uri.replace(/^\/bucketbench\//,'');
   if(!['index.html','results.png'].includes(file))return route.abort();
   const headers=Object.fromEntries(Object.entries(response.headers).map(([name,values])=>[name,values[0].value]));
   visited.push(file);
   await route.fulfill({body:fs.readFileSync('dist/'+file),contentType:file.endsWith('png')?'image/png':'text/html; charset=utf-8',headers});
 });
 for(const url of [base.slice(0,-1),base,base+'index.html']){
   await p.goto(url);
   await p.evaluate(()=>document.querySelector('#pail').decode());
   assert.equal(await p.locator('.pass').count(),6);
   assert.equal(await p.locator('meta[property="og:image"]').getAttribute('content'),base+'results.png');
   assert.equal(await p.evaluate(()=>card().toDataURL()),uri);
 }
 await p.click('[data-action=share]');
 assert.equal(await p.textContent('#copy'),'Copy link');
 assert(new URL(await p.getAttribute('#post','href')).searchParams.get('text').includes(base));
 await p.click('#close');
 const size=await p.evaluate(async()=>{const i=new Image();i.src=document.querySelector('meta[property="og:image"]').content;await i.decode();return [i.naturalWidth,i.naturalHeight]});
 assert.deepEqual(size,[1200,630]);
 assert.deepEqual(visited,['index.html','index.html','index.html','results.png']);
 assert(fs.readFileSync('dist/index.html').equals(fs.readFileSync('../../exports/BucketBench.html')));
 assert.equal(errors.length,0);console.log('Local deployment rehearsal passed',folder||'with default routing');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
