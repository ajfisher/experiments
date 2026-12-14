// Chrome fetches AudioWorklets outside page.route(). Serve local checks on
// loopback and use the public HTTPS origin directly for --live.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { extname, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const base = '/wrongwave/';
const canonical = 'https://experiments.ajf.io' + base;
const live = process.argv.includes('--live');
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.woff2':'font/woff2', '.mp3':'audio/mpeg', '.webp':'image/webp', '.jpg':'image/jpeg' };
const requests = new Set(), errors = [];

async function localSite() {
  const dir = process.env.AJF_HANDLERS;
  const load = name => import(pathToFileURL(resolve(dir,name)));
  const rewrite = dir && (await load('index_redirect.mjs')).handler;
  const headers = dir && (await load('security_cache_headers.mjs')).handler;
  const server = createServer(async (req,res) => {
    try {
      const request = {uri:new URL(req.url,'http://localhost').pathname};
      const response = {headers:{}};
      const event = {Records:[{cf:{request,response}}]};
      if (rewrite) await rewrite(event);
      else if ([base,base.slice(0,-1)].includes(request.uri)) request.uri=base+'index.html';
      assert(request.uri.startsWith(base), 'Request outside '+base);
      const file = request.uri.slice(base.length);
      const type = types[extname(file)];
      assert(type, 'Unexpected resource '+file);
      const body = readFileSync('dist/'+file);
      if (headers) await headers(event);
      for (const [key,fields] of Object.entries(response.headers)) res.setHeader(key,fields[0].value);
      res.setHeader('Content-Type',type);
      requests.add(file);
      res.end(body);
    } catch (error) {
      errors.push(req.url+' '+error.message);
      res.writeHead(404).end();
    }
  });
  await new Promise((done,fail) => server.once('error',fail).listen(0,'127.0.0.1',done));
  console.log('Serving dist/ locally with',dir || 'directory index rewrites');
  return server;
}

async function checkDeployment(page) {
  // Only request public files tracked in dist/. Ignore local scratch files.
  const files = execFileSync('git',['ls-files','-z','--','dist/'],{encoding:'utf8'}).split('\0').filter(Boolean);
  assert(files.includes('dist/index.html'));
  for (const file of files) {
    const url = canonical+file.slice('dist/'.length);
    const response = await page.request.get(url,{maxRedirects:0,timeout:8000});
    assert.equal(response.status(),200,url);
    assert((await response.body()).equals(readFileSync(file)),'Live file differs from '+file);
    console.log('OK live bytes',file);
  }
}

async function checkPaths(page,origin) {
  for (const path of [base,base+'index.html',base.slice(0,-1)]) {
    requests.clear();
    const response = await page.goto(origin+path);
    assert.equal(response.status(),200);
    assert.equal(page.url(),origin+path);
    assert((await response.body()).equals(readFileSync('dist/index.html')),'Unexpected HTML at '+path);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode()));
    });
    for (const file of ['index.html','receiver.css','wrongwave.js','assets/fonts/plex-mono-500.woff2',
      'assets/fonts/barlow-condensed-800-italic.woff2', ...['tram','tide','ibis','return'].map(id=>'assets/art/'+id+'.webp')]) {
      assert(requests.has(file),'Missing '+file+' at '+path);
    }
    assert.equal(await page.textContent('#frequency'),'88.3');
    assert(await page.locator('#play-icon').evaluate(el => el.getBBox().width>0));
    assert(!requests.has('assets/wrongwave-fm.jpg'));
    assert.deepEqual(errors,[]);
    console.log('OK',path,'with fonts, artwork and SVG icons');
  }
  const card = canonical+'assets/wrongwave-fm.jpg';
  assert.equal(await page.getAttribute('link[rel="canonical"]','href'),canonical);
  assert.equal(await page.getAttribute('[property="og:url"]','content'),canonical);
  assert.equal(await page.getAttribute('[property="og:image"]','content'),card);
  assert.equal(await page.getAttribute('[name="twitter:image"]','content'),card);
  const size = await page.evaluate(async path => {
    const image = new Image(); image.src=path; await image.decode();
    return [image.naturalWidth,image.naturalHeight];
  },new URL(card).pathname);
  assert.deepEqual(size,[1200,630]);
  console.log('OK share preview',card);
}

async function download(page,link) {
  const [file] = await Promise.all([page.waitForEvent('download'),link.click()]);
  return readFileSync(await file.path());
}

async function checkTapes(page) {
  await page.click('#listen');
  await page.click('#record');
  await page.waitForFunction(()=>document.querySelector('#record-label').textContent.includes('0:01'));
  await page.click('#record');
  await page.waitForFunction(()=>document.querySelector('#tape-count').textContent==='1');
  // The loopback server sees worklet requests even when Playwright cannot.
  // Both modes also fail on Chrome's ScriptProcessor fallback warning.
  if (!live) assert(requests.has('tape-worklet.js'));
  await page.reload();
  await page.click('#open-tapes');
  const wav = await download(page,page.getByText('Download WAV'));
  assert.equal(wav.toString('ascii',0,4),'RIFF');
  assert.equal(wav.readUInt16LE(22),2);
  assert(wav.subarray(44).some(b=>b!==0),'Recording contains only silence');
  const play = page.locator('.tape-player button'), seek = page.locator('.tape-player input');
  await play.click();
  await page.waitForFunction(()=>document.querySelector('.tape-player input').valueAsNumber>.2);
  await play.click();
  const pos = Number(await seek.inputValue());
  await seek.press('ArrowRight');
  assert(Number(await seek.inputValue())>pos);
  await play.click();
  await page.waitForFunction(()=>document.querySelector('.tape-player button').textContent==='Play');
  assert.equal(await seek.inputValue(),'0');
  await page.click('#close-dialog');
  assert.deepEqual(errors,[]);
  console.log('OK recorded, reloaded, downloaded and replayed stereo WAV with pause and seek');
}

async function checkStations(page) {
  async function tune() {
    await page.click('#open-notes');
    await page.fill('#direct-frequency','100.9');
    await page.click('#drawer button[type=submit]');
    assert.equal(await page.textContent('#frequency'),'100.9');
  }
  await tune();
  assert.equal(await page.textContent('#station-name'),'Between stations');
  assert(!requests.has('assets/voice/return.mp3'));
  console.log('OK return line hidden before the clues');
  let count = 0;
  for (const id of ['tram','tide','ibis','return']) {
    if (id==='return') await tune();
    else await page.click('.preset[data-station="'+id+'"]');
    const cues = await page.evaluate(id=>window.WrongwaveVoices[id].cues,id);
    for (const cue of cues) {
      await page.waitForFunction(text=>document.querySelector('#caption').textContent.includes(text),cue.text);
      assert.equal(await page.textContent('#wire-label'),'On the wire');
      assert(requests.has('assets/voice/'+id+'.mp3'));
      console.log('OK',id,'broadcast at',cue.at+'s');
      if (id==='return') break;
    }
    if (id!=='return') {
      await page.waitForFunction(text=>document.querySelector('#notes-count').textContent===text,++count+'/3');
    }
  }
  assert.equal(await page.textContent('#station-name'),'The Return Line');
  await page.click('#perform');
  await page.fill('#reply-message','HI');
  await page.click('#send-reply');
  assert.equal(await page.textContent('.field-print strong'),'HI');
  const png = await download(page,page.getByText('Save postcard'));
  assert.equal(png.toString('ascii',1,4),'PNG');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1500,1000]);
  console.log('OK all three clues, 100.9, Morse reply and postcard download');
}

(async () => {
  const server = live ? null : await localSite();
  let browser;
  try {
    const origin = live ? new URL(canonical).origin : 'http://127.0.0.1:'+server.address().port;
    const args = ['--wrongwave-worker','--disable-breakpad'];
    if (!live) args.push('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1');
    browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args});
    const page = await browser.newPage();
    page.setDefaultTimeout(8500);
    if (live) {
      console.log('Checking',canonical);
      await checkDeployment(page);
      page.on('response',response=>{
        const url = new URL(response.url());
        if (url.origin!==origin) return;
        if (response.status()>=400) errors.push(response.status()+' '+url.pathname);
        if (response.request().isNavigationRequest()) requests.add('index.html');
        else if (url.pathname.startsWith(base)) requests.add(url.pathname.slice(base.length));
      });
    }
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{
      if (msg.type()==='error' || msg.text().includes('ScriptProcessorNode')) errors.push(msg.text());
    });
    await checkPaths(page,origin);
    await checkTapes(page);
    await checkStations(page);
    assert.deepEqual(errors,[]);
  } finally {
    await browser?.close();
    server?.close();
  }
})().catch(error=>{ console.error(error,errors); process.exitCode=1; });
