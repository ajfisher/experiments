// No outbound HTTP. Chrome receives the packaged files and edge headers locally.
// Replay the browser's intercepted requests through the Lambda using Moto.
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=path.resolve(process.env.AJF_INFRA || process.env.HOME+'/dev/ajf.io','code');
const origin='https://experiments.ajf.io';
const study=origin+'/bucketindex';
const events=[];
function invoke(req){
  const headers=req.headers();
  events.push({
    rawPath:new URL(req.url()).pathname,requestContext:{http:{method:req.method()}},
    headers:{origin:headers.origin,'content-type':headers['content-type'],'x-study-origin':'test'},
    body:req.postData()
  });
  // Each invocation starts with a fresh emulated table and replays the short session.
  return JSON.parse(execFileSync('python',['-B','-c',`
import json, sys, results
from moto import mock_aws
from test_results import Study
with mock_aws():
    case = Study()
    case.setUp()
    try:
        for event in json.load(sys.stdin):
            response = results.handler(event, None)
        print(json.dumps(response))
    finally:
        case.doCleanups()
`],{cwd:path.join(root,'bucketindex'),input:JSON.stringify(events),timeout:5000}));
}
(async()=>{
 const {handler:rewrite}=await import(root+'/handlers/index_redirect.mjs');
 const {handler:secure}=await import(root+'/handlers/security_cache_headers.mjs');
 const browser=await chromium.launch({channel:'chrome',args:['--bucketindex-worker','--mute-audio']});
 try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('**/*',async route=>{
   try{
    const req=route.request(),url=new URL(req.url());
    assert.equal(url.origin,origin);
    if(url.pathname==='/bucketindex/api/results'){
      const response=invoke(req);
      console.log(req.method(),url.pathname,response.statusCode);
      assert.equal(response.statusCode,200);
      return await route.fulfill({status:response.statusCode,headers:response.headers,body:response.body});
    }
    const cf={request:{uri:url.pathname},response:{headers:{}}};
    const event={Records:[{cf}]};
    await rewrite(event);
    const {headers}=await secure(event);
    assert.match(cf.request.uri,/^\/bucketindex\/(index\.html|demo\.mp4|[\w-]+\.woff2)$/);
    const file=cf.request.uri.slice('/bucketindex/'.length);
    const type={'.html':'text/html; charset=utf-8','.woff2':'font/woff2','.mp4':'video/mp4'}[path.extname(file)];
    // Only the video URL is needed here. Playback runs in the local acceptance suite.
    if(file==='demo.mp4')return await route.fulfill({status:204});
    await route.fulfill({path:'aws-dist/'+file,contentType:type,
      headers:Object.fromEntries(Object.entries(headers).map(([k,v])=>[k,v[0].value]))});
   }catch(e){console.error(e);errors.push(e.message);await route.abort()}
  });
  for(const suffix of ['?share=1','/','/index.html']){
    await page.goto(study+suffix);
    assert(await page.isVisible('nav [data-act=stats]'));
    assert.equal(await page.locator('video').evaluate(v=>v.src),study+'/demo.mp4');
    assert.deepEqual(await page.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].map(f=>f.status)}),['loaded','loaded']);
  }
  console.log('Directory paths, CSP and both web fonts passed');
  await page.evaluate(()=>finish(151));
  await page.waitForSelector('#comparison:not(:empty)');
  assert.match(await page.innerText('#receipt'),/First result recorded/);
  await page.goto(study);
  assert.equal(await page.isVisible('#opt'),false);
  await page.click('nav [data-act=stats]');
  await page.waitForSelector('.row');
  assert.match(await page.innerText('dialog'),/1 of 1/);
  assert.deepEqual(events.map(e=>e.requestContext.http.method),['POST','GET']);
  assert.deepEqual(errors,[]);
  console.log('CloudFront simulation, Lambda write, reload and totals passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
