const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const Share = require('./src/share');
const { thumbnail, description } = require('./experiment.json');
const preview = process.argv.includes('--preview');
const origin = 'https://experiments.ajf.io/hearthvale';
const errors = [];
async function run() {
  const browser = await chromium.launch({
    channel: 'chrome',
    // On macOS the updater inherits Chrome's output pipes after about
    // 20 seconds, leaving Playwright waiting for EOF even after Chrome exits.
    args: ['--hearthvale-worker', '--disable-background-networking',
      ...(process.platform === 'darwin' ? ['--disable-updater-scheduler'] : [])],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => {
      console.log(e);
      errors.push(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.log(m.text());
        errors.push(m.text());
      }
    });
    await page.route(/^https?:/, (route) => {
      const url = route.request().url().split('#')[0];
      if (![origin, origin + '/'].includes(url)) {
        errors.push(url);
        return route.abort();
      }
      const file=path.join(process.env.EXPERIMENT_OUTPUT || 'dist', 'index.html');
      if (['--neighbours','--encourage','--square','--poll','--pace'].some(flag=>process.argv.includes(flag))) return route.fulfill({
        body:fs.readFileSync(file,'utf8')
          .replace('    return angle;', '    window.frameDetail={focus,people,radius,center,target,sight,t,v}; return angle;'),
        contentType:'text/html',
      });
      if (process.argv.includes('--hillside')) return route.fulfill({
        body:fs.readFileSync(file,'utf8').replace('    paint(scene, camera, v.map, radius);',
          '    camera.position.set(22,13,3); camera.lookAt(13,1.3,15); paint(scene, camera, v.map, radius);'),
        contentType:'text/html',
      });
      if (process.argv.includes('--sails')) return route.fulfill({
        body:fs.readFileSync(file,'utf8').replace('    paint(scene, camera, v.map, radius);',
          '    paint(scene, camera, v.map, radius); window.millScene = { sails, buildings, map:v.map, trunks:landscape.trunks };'),
        contentType:'text/html',
      });
      if (process.argv.includes('--smoke')) return route.fulfill({
        body:fs.readFileSync(file,'utf8')
          .replace('v.tick + fraction, dt, clock, selection','v.tick + fraction, dt, window.windClock ?? 0, selection')
          .replace('    paint(scene, camera, v.map, radius);',
            '    paint(scene, camera, v.map, radius); window.plumes = { buildings, clock };'),
        contentType:'text/html',
      });
      // Frame each passing animal using the real landscape and clock.
      if (process.argv.includes('--wildlife')) return route.fulfill({
        body:fs.readFileSync(file,'utf8').replace('    paint(scene, camera, v.map, radius);',
          '    if(window.wildView) { const {x,y,z,yaw}=window.wildView;'+
          'camera.position.set(x+3.5*Math.sin(yaw+1),y+1.57,z+3.5*Math.cos(yaw+1));'+
          'camera.lookAt(x,y+0.42,z); mat.sight.value=3.5; } paint(scene, camera, v.map, radius);'),
        contentType:'text/html',
      });
      // Scrub a paused visit at reproducible sub-tick intervals in Chrome.
      if (process.argv.includes('--inn')) return route.fulfill({
        body:fs.readFileSync(file,'utf8').replace('v.tick + fraction, dt, clock, selection',
          'v.tick + (window.sampleAge || 0), dt, clock, selection'),
        contentType:'text/html',
      });
      return route.fulfill({
        path: file,
        contentType: 'text/html',
      });
    });
    async function shot(name) {
      console.log(name, await page.innerText('#name'), await page.innerText('#count'));
      if (preview || process.env.HEARTHVALE_PREVIEWS) {
        fs.mkdirSync('build', { recursive: true });
        await page.screenshot({ path: 'build/' + name + '.jpg', quality: 92 });
      }
      assert.deepEqual(errors, []);
    }
    const visit = async (url, previewMap=false) => {
      await page.goto(url);
      await page.waitForSelector('#loading', { state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
      if (!previewMap && await page.locator('#arrival').isVisible()) {
        await page.uncheck('#guided');
        await page.click('#new');
      }
    };
    const click = (id) => page.locator(id).first().click();
    async function picture(action) {
      const filename = await page.evaluate(() => ['name','season','year']
        .map(id => document.getElementById(id).textContent.replace(' ','-')).join('-') + '.png');
      const size = await page.locator('#scene').evaluate(c => [c.width,c.height]);
      await action();
      await page.waitForSelector('#print[open]');
      const dimensions = await page.locator('#printView').evaluate(async image => {
        await image.decode();
        return [image.naturalWidth,image.naturalHeight];
      });
      assert.deepEqual(dimensions,size);
      if (process.argv.includes('--photo')) await shot('print-'+size[0]);
      const [download] = await Promise.all([page.waitForEvent('download'), click('#downloadPicture')]);
      await page.waitForSelector('#print',{state:'hidden'});
      assert.equal(download.suggestedFilename(),filename);
      const png = fs.readFileSync(await download.path());
      assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],size);
      assert.ok(png.length > 30000, 'Expected painted landscape, got ' + png.length + ' bytes');
      console.log('Verified picture',filename,size,png.length);
      return png;
    }
    if (process.argv.includes('--photo')) {
      const V = require('./src/village');
      await visit(origin+'/'+await Share.encode(V.create()));
      let files = 0;
      page.on('download', () => files++);
      await click('#cameraShot');
      await click('#discardPicture');
      await page.waitForSelector('#printView:not([src])',{state:'attached'});
      await page.keyboard.press('p');
      await page.waitForSelector('#print[open]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#printView:not([src])',{state:'attached'});
      assert.equal(files,0);
      await picture(() => click('#cameraShot'));
      await click('#roster');
      await click('[data-person]');
      await click('#follow');
      await page.waitForTimeout(850);
      const png = await picture(() => page.keyboard.press('p'));
      assert.ok(await page.isVisible('#follow'));
      assert.equal(await page.getAttribute('#pause','aria-label'),'Play');
      await page.setViewportSize({width:320,height:640});
      await click('#share');
      assert.ok(await page.locator('#takePicture').evaluate(b => {
        const box=b.getBoundingClientRect(), panel=b.closest('#body').getBoundingClientRect();
        return box.top>=panel.top && box.bottom<=panel.bottom;
      }));
      await shot('phone-picture');
      if (process.env.HEARTHVALE_PREVIEWS) fs.writeFileSync('build/souvenir.png',png);
      await picture(() => click('#takePicture'));
      assert.equal(files,3);
      assert.deepEqual(errors,[]);
      return;
    }
    async function checkIcon() {
      const icon = page.locator('link[rel="icon"]');
      assert.match(await icon.getAttribute('href'), /^data:image\/svg\+xml,/);
      await icon.evaluate(async (link) => {
        const image = new Image();
        image.src = link.href;
        await image.decode();
      });
    }
    if (process.argv.includes('--activities')) {
      const V=require('./src/village');
      let v=V.create();
      const find=predicate=>{
        while (!predicate() && v.tick<60000) V.step(v);
        assert.ok(predicate());
      };
      const openScene=async()=>{
        await page.goto('about:blank');
        await visit(origin+'/'+await Share.encode(v));
      };
      const place=id=>click('#body [data-place="'+id+'"]');
      await openScene();
      await click('#places');
      await place(V.homes(v)[0].id);
      // Exercise the cottage hearth in both views. Check the camera actually
      // renders after each entry, even if the game was paused on arrival.
      for (const fromPlan of [false,true]) {
        if (fromPlan) await click('#room');
        await click('#enterRoom');
        await page.waitForSelector('#insideBar');
        await page.waitForTimeout(150);
        assert.deepEqual(errors,[]);
        const yaw=await page.locator('#compass').evaluate(e=>e.style.transform);
        await page.keyboard.press('ArrowLeft');
        await page.waitForFunction(before=>document.getElementById('compass').style.transform!==before,yaw);
        if (fromPlan) await page.keyboard.press('Escape');
        else await click('#outside');
        await page.waitForSelector('#enterRoom');
      }
      await shot('cottage-reentry');
      for (const [slot,id] of [v.map.walks[0],v.map.rests[0]].entries()) {
        await click('#village');
        await click('[data-slot="'+slot+'"]');
        await page.waitForTimeout(790);
        await shot('drops'+slot);
        await click('[data-spot="'+id+'"]');
        await page.waitForTimeout(750);
        await shot('preview'+slot);
        await click('#dropBench');
        assert.match(await page.innerText('#bench'),/Remove/);
      }
      await click('#village');
      await click('[data-slot="1"]');
      await click('#spotPicker');
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      assert.equal(await page.innerText('#spotName'),v.map.sites[v.map.walks[1]].label);
      await click('#spotPicker');
      assert.ok(await page.isVisible('[data-choice="'+v.map.walks[1]+'"][aria-selected=true]'));
      await page.keyboard.press('Escape');
      assert.ok(await page.isHidden('#spotList'));
      await click('#dropBench');
      await click('#bench');
      assert.match(await page.innerText('#bench'),/Place/);
      await click('#village');
      assert.ok(await page.isVisible('[data-place="'+v.map.walks[0]+'"]'));
      console.log('Placed, moved and removed the bench');
      const spot=v.map.walks[0];
      V.activities.moveBench(v,spot);
      find(()=>v.people.some(p=>p.to===spot && V.activities.task(v,p)?.partner));
      await openScene();
      await click('#village');
      await place(spot);
      assert.ok(await page.isDisabled('#bench'));
      assert.match(await page.innerText('#body'),/Sharing the bench/);
      await shot('neighbours-on-the-bench');
      await click('[data-slot="0"]');
      const move=async()=>{
        await click('[data-spot="'+v.map.rests[0]+'"]');
        assert.ok(await page.isVisible('#benchWait'));
        assert.ok(await page.isEnabled('#dropBench'));
        await click('#dropBench');
        assert.match(await page.innerText('.moveNotice'),/Spot reserved/);
      };
      await move();
      await click('[data-cancel-move="0"]');
      await click('#village');
      await click('[data-slot="0"]');
      await move();
      await click('[data-speed="50"]');
      await page.waitForSelector('#bench');
      assert.match(await page.innerText('#bench'),/Remove/);
      await shot('moved-after-chat');
      assert.ok(V.activities.moveBench(v,v.map.rests[0]));
      find(()=>v.bench!==spot);
      const [,visitor,otherVisitor,when]=V.activities.benchVisit(v,spot);
      await openScene();
      await click('#places');
      await place(spot);
      const memory=await page.innerText('.benchMemory');
      for (const id of [visitor,otherVisitor]) assert.ok(memory.includes(V.name(V.person(v,id))));
      assert.ok(memory.includes(V.seasons[V.seasonAt(when)].toLowerCase()+', Year '+V.yearAt(when)));
      await shot('bench-memory');
      await click('.benchMemory [data-life="'+visitor+'"]');
      assert.equal(await page.innerText('#heading'),V.name(V.person(v,visitor)));
      v=V.create(1729,0);
      let pupil;
      find(()=>pupil=v.people.find(p=>V.activities.canJoin(v,p) && V.role(v,V.mentor(v,p))==='Baker'));
      const site=V.mentor(v,pupil).job;
      await openScene();
      await click('#roster');
      await click('[data-person="'+pupil.id+'"]');
      assert.match(await page.innerText('#wish'),/Go to work ·/);
      await click('#joinMentor');
      assert.match(await page.innerText('#wishHint'),/join/);
      assert.ok(V.activities.join(v,pupil));
      find(()=>V.activities.task(v,pupil)?.phase==='pass' && pupil.to===site);
      await openScene();
      await click('#places');
      await place(site);
      await click('#room');
      const body=await page.innerText('#body');
      assert.match(body,/Passing the loaf/);
      assert.match(body,/Taking the loaf/);
      assert.doesNotMatch(body,/All quiet/);
      await click('#enterRoom');
      await page.waitForSelector('#insideBar');
      assert.match(await page.innerText('#insideWho'),/Passing the loaf/);
      const before=await page.screenshot();
      await page.keyboard.down('w');
      await page.waitForTimeout(265);
      await page.keyboard.up('w');
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(180);
      assert.ok(!before.equals(await page.screenshot()));
      await shot('inside-the-bakehouse');
      await page.keyboard.press('Escape');
      assert.ok(await page.isVisible('#enterRoom'));
      await click('#room');
      await shot('baking-together');
      v=V.create();
      let walker;
      find(()=>walker=v.people.find(p=>V.stroll(v,p)));
      const {other,lines}=V.stroll(v,walker);
      await openScene();
      await click('#roster');
      await click('[data-person="'+walker.id+'"]');
      for (const line of lines) assert.ok((await page.innerText('#activity')).includes(line));
      await click('#activity [data-jump="'+other.id+'"]');
      await page.waitForSelector('#activity [data-jump="'+walker.id+'"]');
      // The follow label is projected in the next visible animation frame.
      await page.waitForSelector('#tag:visible:has-text("Walking with")');
      assert.equal(await page.innerText('#tag'),V.first[other.first]+' · Walking with '+V.first[walker.first]);
      await shot('walking-together');
      await openScene();
      await click('#roster');
      await click('[data-person="'+walker.id+'"]');
      const size=page.viewportSize();
      const mark='[data-doing="'+walker.id+'"]';
      await click('[data-favourite="'+walker.id+'"]');
      await click('[data-favourite="-'+walker.id+'"]');
      await click('#back');
      assert.equal(await page.innerText(mark),'Walking with '+V.first[other.first]);
      assert.equal(await page.innerText('[data-root="'+walker.id+'"] small'),'Family tree');
      await shot('favourites-on-a-walk');
      await page.setViewportSize({width:320,height:640});
      await page.waitForTimeout(150);
      assert.ok(await page.locator(mark).evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<320));
      await click('[data-speed="5"]');
      const favourite=page.locator('.marks [data-jump="'+walker.id+'"]');
      await favourite.focus();
      const handle=await favourite.elementHandle();
      await page.waitForFunction(selector=>!document.querySelector(selector).textContent.includes('Walking with'),mark);
      assert.ok(await handle.evaluate(el=>el===document.activeElement));
      await click('#pause');
      await shot('favourites-after');
      await page.setViewportSize(size);
      find(()=>walker=v.people.find(p=>V.stroll(v,p)?.lines.length===0));
      await openScene();
      await click('#roster');
      await click('[data-person="'+walker.id+'"]');
      assert.match(await page.innerText('#activity'),/Walking with/);
      assert.equal(await page.locator('#activity q').count(),0);
      return;
    }
    if (process.argv.includes('--pace')) {
      const V=require('./src/village'), world=V.create();
      while(world.people.length<85 && world.tick<56000) V.step(world);
      console.log('Busy town',world.people.length,'residents');
      await visit(origin+'/'+await Share.encode(world));
      await click('#pause');
      for(const speed of [1,5,10,50]) {
        await click('[data-speed="'+speed+'"]');
        const result=await page.evaluate(()=>new Promise(resolve=>{
          let last=performance.now(), start=last, first=window.frameDetail.t, frames=[];
          function sample(t) {
            frames.push(t-last);
            last=t;
            if(t-start<2100) requestAnimationFrame(sample);
            else resolve({rate:(window.frameDetail.t-first)*1000/(t-start),
              frameMs:frames.sort((a,b)=>a-b)[Math.floor(frames.length*0.9)]});
          }
          requestAnimationFrame(sample);
        }));
        console.log(speed+'×',result);
        assert.ok(Math.abs(result.rate/speed-1)<0.25);
      }
      await click('#pause');
      const snapshot=await page.evaluate(()=>Share.pack(window.frameDetail.v));
      const at=Share.unpack(snapshot);
      while(world.tick<at.tick) V.step(world);
      assert.equal(Share.pack(world),snapshot);
      await shot('busy-town');
      return;
    }
    if (process.argv.includes('--files')) {
      const V=require('./src/village'), Chronicle=require('./src/chronicle');
      const world=V.create(183,2), book=world.archive=new Chronicle(world);
      while (world.tick<26*V.yearLength) V.step(world);
      await visit(origin+'/',true);
      const chooser=page.waitForEvent('filechooser');
      await click('#openVillage');
      await (await chooser).setFiles({name:'village.json',mimeType:'application/json',buffer:Buffer.from(book.file(world,[-1]))});
      await page.waitForSelector('#arrival',{state:'hidden'});
      assert.equal(await page.innerText('#year'),'Year 27');
      assert.equal(await page.evaluate(()=>localStorage.getItem('hearthvale-v1')),null);
      await page.reload();
      await visit(origin+'/');
      await click('#pause');
      await click('#saveVillage');
      const local=()=>page.evaluate(()=>localStorage.getItem('hearthvale-v1'));
      const before=await local();
      assert.ok(before);
      const upload=buffer=>page.setInputFiles('#filePicker',{name:'village.json',mimeType:'application/json',buffer});
      await upload(Buffer.from('{}'));
      await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Could not open'));
      await upload(Buffer.from(book.file(world,[-1])));
      await page.waitForFunction(()=>document.querySelector('#year').textContent==='Year 27');
      assert.equal(await local(),before);
      await click('#share');
      const download=page.waitForEvent('download');
      await click('#saveFile');
      const copy=Chronicle.restore(fs.readFileSync(await (await download).path(),'utf8'));
      assert.deepEqual(copy.archive.chapters,book.chapters);
      assert.deepEqual(copy.favourites,[-1]);
      page.once('dialog',d=>d.dismiss());
      await click('#keepFile');
      assert.equal(await local(),before);
      page.once('dialog',d=>d.accept());
      await click('#keepFile');
      await page.waitForSelector('#keepFile',{state:'detached'});
      assert.equal(await local(),Share.pack(world));
      await visit(origin);
      await click('#news');
      await click('#years');
      assert.match(await page.innerText('#decades'),/Years 1–10/);
      await shot('restored-archive');
      return;
    }
    if (process.argv.includes('--memories')) {
      const V=require('./src/village'), world=V.create(1729,0);
      const first=world.people[0], home=first.home;
      await visit(origin+'/'+await Share.encode(world));
      await page.evaluate(data=>localStorage.setItem('hearthvale-v1',data),Share.pack(world));
      await visit(origin);
      await click('#pause');
      await click('#roster');
      await click('[data-person="1"]');
      assert.match(await page.innerText('#relations'),/Housemate · Friend/);
      await click('[data-favourite="1"]');
      await click('[data-favourite="-1"]');
      await shot('bookmarks');
      await click('[data-life]');
      await click('[data-edition=story]');
      assert.match(await page.innerText('#body'),/added a/);
      await click('.entry [data-place="'+home+'"]');
      assert.ok(await page.locator('.maker').count());
      await click('[data-cottage]');
      await click('[data-edition=facts]');
      assert.match(await page.innerText('.deeds'),/Founding cottage · Year 1/);
      assert.ok((await page.innerText('.deeds')).includes(V.name(first)));
      await shot('cottage-history');
      await click('.entry [data-jump="1"]');
      assert.equal(await page.innerText('#heading'),V.name(first));
      await click('#back');
      assert.match(await page.innerText('#body'),/House history/);
      await visit(origin+'/');
      await click('#pause');
      await click('#roster');
      await click('[data-root="1"]');
      await page.waitForSelector('#tree[open]');
      await click('#treeClose');
      await click('[data-favourite="-1"]');
      assert.equal(await page.locator('[data-root="1"]').count(),0);
      await click('[data-jump="1"]');
      await click('[data-favourite="1"]');
      await click('#back');
      assert.equal(await page.locator('.marks').count(),0);
      console.log('Verified both editions, bookmarks, families and cottage history');
      // Reproduce a death between voting and the count on a new calendar.
      while(world.tick<280) V.step(world);
      world.gathering=null;
      world.electionDue=true;
      V.step(world);
      const [id,b]=world.poll.candidates;
      const p=V.person(world,id);
      p.span=p.age+1;
      world.poll.papers=world.gathering[4].map((voter,i)=>[voter,world.tick,i%6,i?b:id]);
      while(world.tick<300) V.step(world);
      await visit(origin+'/'+await Share.encode(world));
      await click('#gathering');
      assert.match(await page.innerText('.former'),/In memory · 1 vote/);
      await shot('count-in-memory');
      await click('.former');
      await click('[data-life]');
      assert.equal(await page.innerText('#heading'),V.name(p));
      await shot('memorial-story');
      await click('#back');
      await click('[data-site="'+p.home+'"]');
      await click('[data-cottage]');
      assert.match(await page.innerText('#body'),/died aged .* while living at/);
      assert.equal(await page.locator('.entry [data-jump="'+p.id+'"]').count()>0,true);
      await shot('parish-household');
      const parish=V.create(1729,0);
      const hall=parish.map.hall;
      while(parish.tick<120*V.yearLength) {
        V.step(parish);
        const mayor=V.person(parish,parish.mayor);
        if (mayor && V.atHall(parish,mayor) && mayor.withId) break;
      }
      assert.ok(parish.built.includes(hall));
      await visit(origin+'/'+await Share.encode(parish));
      await click('#places');
      await click('#body [data-place="'+hall+'"]');
      await page.waitForTimeout(920);
      assert.equal(await page.innerText('#heading'),'Town hall');
      assert.ok((await page.innerText('#body')).includes(V.hallSession(parish)[0]));
      assert.ok((await page.innerText('#body')).includes(V.name(V.person(parish,parish.mayor))));
      await shot('hall-session');
      while(parish.tick<120*V.yearLength) V.step(parish);
      const rows=parish.people.map(q=>V.familyTree(parish,q)).sort((a,b)=>b.flat().length-a.flat().length)[0];
      const family=rows.flat(), root=family.find(n=>n.level===0 && n.tie==='Selected').p;
      const other=family.find(n=>n.p.id!==root.id).p;
      assert.ok(family.length>20);
      await visit(origin+'/'+await Share.encode(parish));
      await click('#roster');
      await click('[data-person="'+root.id+'"]');
      await click('#depth');
      assert.equal(await page.locator('#findKin option').count(),family.length);
      await click('#fitTree');
      assert.ok(await page.locator('#branches').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await page.selectOption('#findKin',String(other.id));
      assert.equal(await page.innerText('#relativeCard strong'),V.name(other));
      await shot('family-branch');
      await click('#byGeneration');
      assert.equal(await page.locator('#pedigree h3:visible').count(),rows.length);
      assert.equal(await page.locator('#pedigree button').count(),family.length);
      assert.ok(await page.locator('.kinLine:visible').count()>0);
      await shot('family-rows');
      await page.setViewportSize({width:360,height:700});
      await page.selectOption('#findKin',String(root.id));
      for (const id of ['#tree','#branches','#treeTools']) {
        assert.ok(await page.locator(id).evaluate(el=>el.scrollWidth<=el.clientWidth+1),id);
      }
      await shot('family-phone');
      await click('#byGeneration');
      assert.equal(await page.getAttribute('#pedigree [aria-pressed=true]','data-jump'),String(root.id));
      assert.ok(await page.locator('#pedigree .root').evaluate(el=>{
        const r=el.getBoundingClientRect(), a=el.closest('#branches').getBoundingClientRect();
        return r.left>=a.left-1 && r.right<=a.right+1 && r.top>=a.top-1 && r.bottom<=a.bottom+1;
      }));
      return;
    }
    if (process.argv.includes('--neighbours') || process.argv.includes('--encourage')) {
      const V=require('./src/village'), world=V.create(1729,0);
      const worker=world.people.find(p=>p.job);
      Object.assign(worker,{from:worker.home,to:worker.home,depart:0,arrive:0,until:2});
      await visit(origin+'/'+await Share.encode(world));
      await click('#roster');
      await click('[data-person="'+worker.id+'"]');
      await page.selectOption('#wish',{label:'Go to work'});
      assert.ok((await page.innerText('#wishHint')).includes(world.map.sites[worker.job].label));
      const destination=()=>page.evaluate(id=>window.frameDetail.v.people.find(p=>p.id===id).to,worker.id);
      assert.equal(await destination(),worker.home);
      await click('#pause');
      await page.waitForFunction(()=>document.getElementById('wish').value==='0');
      assert.equal(await destination(),worker.job);
      await click('#pause');
      await click('#back');
      const pupil=world.people.find(p=>p.age>=6 && p.age<16);
      await click('[data-person="'+pupil.id+'"]');
      assert.equal(await page.locator('#wish option[value="'+V.workWish+'"]').count(),0);
      await shot('encourage-work');
      if (process.argv.includes('--encourage')) return;
    }
    if (process.argv.includes('--square')) {
      const V=require('./src/village');
      const v=V.create(Number(process.env.VILLAGE_SEED || 1729),0);
      const until=Number(process.env.VILLAGE_TICK || 2400);
      const find=test=>{
        for(let i=0;i<60000;i++) {
          if(test()) return;
          V.step(v);
        }
        assert.fail('Missing scene '+test);
      };
      const show=async name=>{
        await visit(origin+'/'+await Share.encode(v));
        await click('#places');
        assert.equal(await page.locator('[data-market]').count(),1);
        await click('#body [data-place="0"]');
        assert.equal(await page.innerText('#heading'),'Town square');
        await page.waitForTimeout(950);
        await shot(name);
      };
      find(()=>v.tick>=until && v.map.square && !v.gathering);
      await show('town-square');
      await click('[data-market]');
      assert.equal(await page.innerText('#heading'),'Market green');
      assert.match(await page.innerText('#body'),/On the stalls/);
      await page.waitForTimeout(950);
      await shot('north-green');
      await click('#body [data-place="0"]');
      assert.equal(await page.innerText('#heading'),'Town square');
      find(()=>V.weddingPhase(v)==='Gathering' && v.gathering[3]-v.tick===35);
      await show('waiting-at-aisle');
      assert.match(await page.innerText('#gathering'),/Guests arriving/);
      find(()=>V.weddingPhase(v)==='Procession' && v.gathering[3]-v.tick===32);
      await show('procession');
      assert.match(await page.innerText('#gathering'),/Procession/);
      find(()=>V.vows(v) && v.gathering[3]-v.tick===26);
      await show('vows');
      assert.match(await page.innerText('#gathering'),/Wedding vows/);
      const positions=await page.evaluate(()=>[...window.frameDetail.people.values()]
        .filter(g=>g.userData.wedding && g.visible).map(g=>[g.position.x,g.position.z]));
      assert.equal(positions.length,2);
      assert.ok(positions[0][0]*positions[1][0]<0);
      assert.ok(positions.every(([x,z])=>Math.hypot(x,z-0.22)<0.35));
      return;
    }
    if (process.argv.includes('--neighbours')) {
      const V=require('./src/village');
      const v=V.create(Number(process.env.VILLAGE_SEED || 1729),0);
      const until=Number(process.env.VILLAGE_TICK || 2400);
      assert.ok(Number.isSafeInteger(until) && until>=0);
      while(v.tick<until) V.step(v);
      const pause=async()=>visit(origin+'/'+await Share.encode(v));
      const follow=async p=>{
        await click('#roster');
        await click('[data-person="'+p.id+'"]');
        await click('#follow');
        await page.waitForFunction(id=>window.frameDetail?.focus===id && window.frameDetail.radius<6.55,p.id);
      };
      await pause();
      await click('#roster');
      await click('#animals');
      const kinds=await page.locator('[data-animal]').evaluateAll(rows=>rows.map(b=>b.dataset.animal));
      assert.ok(['fox','rabbit','deer','bear'].every(kind=>kinds.includes(kind)));
      for(const kind of kinds) {
        await click('[data-animal="'+kind+'"]');
        await page.waitForFunction(kind=>{
          const d=window.frameDetail;
          return d?.focus===kind && d.center.distanceTo(d.target)<0.012;
        },kind);
        assert.equal(await page.evaluate(()=>window.frameDetail.t),v.tick);
        await shot('follow-'+kind);
      }
      await click('#back');
      assert.equal(await page.locator('#animals').count(),1);
      await click('#close');
      const previewTrades=process.env.HEARTHVALE_PREVIEWS;
      const trades=new Set(previewTrades ? ['Smith','Baker','Farrier','Miller','Teacher','Innkeeper'] : ['Baker']);
      for(let i=0;i<1000 && trades.size;i++) {
        V.step(v);
        const p=v.people.find(p=>trades.has(V.role(v,p)) && p.job===p.to && !p.withId && p.arrive+2<=v.tick && p.until>v.tick+1);
        if(!p) continue;
        await pause();
        await follow(p);
        assert.equal(await page.evaluate(id=>!!window.frameDetail.people.get(id).userData.kit?.root.visible,p.id),true,V.role(v,p));
        await page.mouse.move(900,450);
        await page.mouse.wheel(0,-520);
        await page.waitForTimeout(490);
        await shot('trade-'+V.role(v,p));
        trades.delete(V.role(v,p));
      }
      assert.equal(trades.size,0);
      let speaker;
      for(let i=0;i<200 && !speaker;i++) {
        V.step(v);
        speaker=v.people.find(p=>V.speaking(v,p) && V.words(v,p));
      }
      assert.ok(speaker);
      await pause();
      await follow(speaker);
      assert.equal(await page.locator('#activity q').count(),2);
      assert.deepEqual(errors,[]);
      console.log('Verified animal tracking, work and dialogue in the villager panel');
      return;
    }
    if (process.argv.includes('--wildlife')) {
      const V=require('./src/village'), W=require('./src/wildlife'), v=V.create();
      const clearings=W.clearings(v.map), seen=new Set();
      for(let tick=0;tick<400 && seen.size<5;tick++) {
        V.step(v);
        const animal=W.visit(v.map,clearings,v.tick), flight=W.flight(v.map,v.tick);
        const birds=flight && Math.abs(flight.age-8)<0.55 && !seen.has('flight');
        if (!birds && (!animal || seen.has(animal.kind) || animal.speed>0.16)) continue;
        const frame=birds ? 'flight' : animal.kind;
        seen.add(frame);
        await visit(origin+'/'+await Share.encode(v));
        await page.evaluate(view=>window.wildView=view,birds ? flight : animal);
        await page.waitForTimeout(300);
        await shot(frame);
      }
      assert.equal(seen.size,5);
      return;
    }
    if (process.argv.includes('--grab')) {
      await visit(origin+'/');
      await page.keyboard.press('Space');
      assert.equal(await page.getAttribute('#pause','aria-label'),'Play');
      await page.waitForTimeout(500);
      const angle=await page.getAttribute('#compass','style');
      const before=await page.screenshot();
      await page.keyboard.down('Space');
      await page.mouse.move(720,450);
      await page.mouse.down();
      await page.mouse.move(490,510,{steps:5});
      await page.mouse.up();
      await page.keyboard.up('Space');
      await page.waitForTimeout(600);
      assert.equal(await page.getAttribute('#compass','style'),angle);
      assert.equal(await page.getAttribute('#pause','aria-label'),'Play');
      assert.ok(!before.equals(await page.screenshot()));
      await page.keyboard.press('Space');
      assert.equal(await page.getAttribute('#pause','aria-label'),'Pause');
      await shot('pan');
      return;
    }
    if (process.argv.includes('--sky')) {
      const V=require('./src/village');
      for(const kind of [2,1]){
        const v=V.create(1729,kind);
        await visit(origin+'/'+await Share.encode(v));
        const dx=Math.atan2(Math.sin(v.map.entry-Math.PI/2),Math.cos(v.map.entry-Math.PI/2))/0.006;
        await page.mouse.move(720,520);
        await page.mouse.down();
        await page.mouse.move(720+dx,350,{steps:5});
        await page.mouse.up();
        await page.waitForTimeout(950);
        await shot('sky-'+kind);
        if (kind===2) {
          await page.mouse.move(720,420);
          await page.mouse.down();
          await page.mouse.move(720,508,{steps:5});
          await page.mouse.up();
          await page.waitForTimeout(850);
          await shot('bay');
        }
      }
      return;
    }
    if (process.argv.includes('--inn')) {
      const V=require('./src/village'),v=V.create();
      let p;
      while(!p && v.tick<500) {
        V.step(v);
        p=v.people.find(q=>q.stool!=null && q.arrive===v.tick && q.until-v.tick>=4);
      }
      assert.ok(p);
      await visit(origin+'/'+await Share.encode(v));
      await click('#roster');
      await click('[data-person="'+p.id+'"]');
      await click('#follow');
      await page.waitForTimeout(950);
      for(const [index,age] of [0.36,0.75,1,1.28,1.53,p.until-v.tick-1.24,p.until-v.tick-0.77].entries()){
        await page.evaluate(t=>{window.sampleAge=t;},age);
        await page.waitForTimeout(430);
        if (process.env.HEARTHVALE_PREVIEWS) {
          fs.mkdirSync('build',{recursive:true});
          await page.screenshot({path:'build/seat-'+index+'.jpg',clip:{x:570,y:210,width:620,height:490}});
        }
        assert.deepEqual(errors,[]);
      }
      await shot('inn');
      return;
    }
    if (process.argv.includes('--boat')) {
      const V=require('./src/village'),v=V.create(1729,2);
      let p;
      while(!p && v.tick<1500) {
        V.step(v);
        p=v.people.find(q=>V.afloat(v,q,v.tick)?.net===1);
      }
      assert.ok(p);
      await visit(origin+'/'+await Share.encode(v));
      await click('#roster');
      await click('[data-person="'+p.id+'"]');
      await click('#follow');
      await page.waitForTimeout(950);
      await shot('fishing');
      return;
    }
    if (process.argv.includes('--tailor')) {
      const V=require('./src/village'), v=V.create();
      for(const [tick,name] of [[22,'linen'],[51,'wool']]){
        while (v.tick<tick) V.step(v);
        const p=v.people.find(p=>p.age>=18 && p.arrive>tick && (tick===22 ? V.outfit(p,1).collar===3 : V.outfit(p,1).sleeve>=3));
        assert.ok(p);
        await visit(origin+'/'+await Share.encode(v));
        await click('#roster');
        await click('[data-person="'+p.id+'"]');
        await click('#follow');
        await page.waitForTimeout(950);
        const yaw=await page.locator('#compass').evaluate(el=>parseFloat(el.style.transform.slice(7)));
        const diff=yaw-V.position(v,p,tick).angle-0.95;
        await page.mouse.move(720,520);
        await page.mouse.down();
        await page.mouse.move(720+Math.atan2(Math.sin(diff),Math.cos(diff))/0.006,420,{steps:5});
        await page.mouse.up();
        await page.mouse.move(740,430);
        for(let i=0;i<3;i++) await page.mouse.wheel(0,-350);
        await page.waitForTimeout(850);
        await shot(name);
      }
      return;
    }
    if (process.argv.includes('--yard')) {
      const V=require('./src/village'), v=V.create();
      const show=async(id,name)=>{
        await visit(origin+'/'+await Share.encode(v));
        await click('#places');
        await click('#body [data-place="'+id+'"]');
        await page.waitForTimeout(940);
        await shot(name);
      };
      while (v.tick<4000 && (v.ride || !v.built.includes(v.map.stables))) V.step(v);
      assert.ok(!v.ride && v.built.includes(v.map.stables));
      await show(v.map.stables,'stable-bay');
      while(v.tick<10000 && v.people.filter(p=>V.recess(v,p)?.f===1).length<2) V.step(v);
      assert.ok(v.tick<10000);
      await show(v.map.school,'playtime');
      assert.match(await page.innerText('#body'),/Playing chase/);
      return;
    }
    if (process.argv.includes('--register')) {
      const V=require('./src/village'), v=V.create();
      while(v.tick<60000) V.step(v);
      for(const p of v.people) {
        const kin=V.familyTree(v,p).flat().find(n=>v.register.includes(n.p))?.p;
        if (!kin || p.age<3) continue;
        await visit(origin+'/'+await Share.encode(v));
        await click('#roster');
        await click('[data-person="'+p.id+'"]');
        await click('#depth');
        await click('#pedigree [data-jump="'+kin.id+'"]');
        assert.match(await page.innerText('#relativeCard'),/Parish register/);
        await click('#traceKin');
        assert.ok((await page.innerText('#familyTitle')).startsWith(V.name(kin)));
        await shot('register');
        await click('#visitKin');
        assert.ok(!await page.locator('#tree').isVisible());
        return;
      }
      assert.fail('No parish register entry');
    }
    if (process.argv.includes('--school')) {
      const V=require('./src/village'), v=V.create();
      const {school,oldMill,newMill}=v.map;
      while(v.tick<9000 && !(v.built.includes(newMill) &&
        v.people.filter(p=>V.lesson(v,p)?.startsWith('Learning') && v.tick-p.arrive>=2).length>=2)) V.step(v);
      assert.ok(v.tick<9000);
      await visit(origin+'/'+await Share.encode(v));
      for (const [id,name,label] of [[school,'school','Learning letters'],[oldMill,'granary','Grain keeper'],[newMill,'mill','Miller']]) {
        await click('#places');
        await click('#body [data-place="'+id+'"]');
        await page.waitForTimeout(950);
        assert.ok((await page.innerText('#body')).includes(label));
        await shot(name);
      }
      return;
    }
    if (process.argv.includes('--garden')) {
      const V=require('./src/village'),v=V.create(1729,2);
      for (const activity of ['fish','sit','tend']) {
        let p;
        for(let i=0;i<1500 && !p;i++) {
          V.step(v);
          p=v.people.find(q=>V.gardenVisit(v,q,v.tick)?.[activity]);
        }
        assert.ok(p);
        await visit(origin+'/'+await Share.encode(v));
        await click('#roster');
        await click('[data-person="'+p.id+'"]');
        await click('#follow');
        await page.waitForTimeout(1100);
        await shot('garden-'+activity);
      }
      return;
    }
    if (process.argv.includes('--poll')) {
      const V=require('./src/village'), v=V.create(Number(process.env.VILLAGE_SEED || 1729),0);
      const until=Number(process.env.VILLAGE_TICK || 0);
      assert.ok(Number.isSafeInteger(until) && until>=0);
      while(v.tick<until) V.step(v);
      for (const scene of ['vote','oath']) {
        while (v.tick<until+2300 && !(v.poll && (scene==='vote' ?
            v.poll.papers.some(p=>p[1]===v.tick && p[3]) : V.green(v).left===10))) V.step(v);
        assert.ok(v.poll);
        await visit(origin+'/'+await Share.encode(v));
        await click('#gathering');
        await page.waitForTimeout(850);
        assert.match(await page.innerText('#body'),/ballots cast/);
        await shot(scene);
        if (scene==='oath') {
          const guests=v.people.filter(p=>V.attending(v,p) && p.id!==v.mayor).map(p=>p.id);
          assert.ok(guests.length>3);
          const poses=await page.evaluate(ids=>ids.map(id=>{
            const {spine,limbs}=window.frameDetail.people.get(id).userData;
            return {bend:spine.rotation.x,raised:limbs.some(l=>l.shoulder.rotation.x< -1.9)};
          }),guests);
          assert.ok(poses.every(p=>p.bend<0.1) && poses.some(p=>p.raised));
          await click('[data-person="'+v.mayor+'"]');
          assert.match(await page.innerText('#job'),/Mayor/);
          await click('#follow');
          await page.waitForTimeout(850);
          await shot('mayor');
        }
      }
      return;
    }
    if (process.argv.includes('--founding')) {
      const V=require('./src/village'), v=V.create();
      for(let i=0;i<45050;i++){
        V.step(v);
        if(V.founding(v) && V.yearAt(v.tick)===150 && V.green(v).age===27) break;
      }
      assert.ok(V.founding(v));
      await visit(origin+'/'+await Share.encode(v));
      assert.match(await page.innerText('#gathering'),/Founding Day · Year 150/);
      await click('#gathering');
      await page.waitForTimeout(1050);
      assert.match(await page.innerText('#body'),/guests on the green/);
      await shot('founding');
      return;
    }
    if (process.argv.includes('--town')) {
      const V=require('./src/village'), v=V.create();
      for (let i=0;i<10000;i++) V.step(v);
      const show=async(name,site,person)=>{
        await visit(origin+'/'+await Share.encode(v));
        assert.equal(await page.innerText('#count'),v.people.length+' villagers');
        if (person) {
          await click('#roster');
          await click('[data-person="'+person.id+'"]');
          await click('#follow');
        } else {
          await click('#places');
          await click('#body [data-place="'+site+'"]');
        }
        await page.waitForTimeout(950);
        await shot(name);
      };
      await show('high-street',v.map.sites.find(s=>s.label==='The White Hart').id);
      await show('terrace',v.map.terracePlots[0]);
      const find=fn=>{
        for (let i=0;i<6000;i++) {V.step(v); if (fn()) return;}
        assert.fail('Missing scene '+fn);
      };
      find(()=>v.gathering?.[0]==='Feasting with' && v.gathering[3]-v.tick===10);
      await show('harvest',0);
      for(let j=0;j<7;j++) V.step(v);
      await show('departure',0);
      find(()=>V.vows(v) && v.gathering[3]-v.tick===26);
      await show('ceremony',0);
      find(()=>V.weddingPhase(v)==='Wedding dance' && v.gathering[3]-v.tick===20);
      assert.ok(v.people.filter(p=>V.danceStep(v,p,v.tick)!=null).length>12);
      await show('dance',0);
      find(()=>v.ride && V.person(v,v.ride[0]).depart===v.tick && V.mounted(v,V.person(v,v.ride[0])));
      V.step(v);
      await show('stirrup',null,V.person(v,v.ride[0]));
      const riding=()=>v.people.find(p=>V.saddle(v,p,v.tick)===1 && p.arrive-v.tick>2);
      find(riding);
      await show('saddle',null,riding());
      return;
    }
    if (process.argv.includes('--arrival')) {
      const V = require('./src/village');
      const save = () => page.evaluate(() => localStorage.getItem('hearthvale-v1'));
      await visit(origin+'/',true);
      assert.ok(await page.locator('#arrival').isVisible());
      await shot('arrival');
      await click('[data-kind="1"]');
      await click('#shuffle');
      await page.fill('#seed','0');
      await page.press('#seed','Enter');
      assert.ok(await page.locator('#arrival').isVisible());
      await page.waitForTimeout(450);
      await shot('arrival-hills');
      assert.equal(await page.innerText('#name'),V.create(0,1).map.name);
      assert.equal(await save(), null);
      await page.setViewportSize({width:390,height:844});
      await click('[data-kind="2"]');
      await page.waitForTimeout(500);
      await shot('arrival-phone');
      await page.setViewportSize({width:320,height:640});
      await page.waitForTimeout(350);
      const box = await page.locator('#new').boundingBox();
      assert.ok(box.y+box.height<=640 && box.x>=0 && box.x+box.width<=320);
      await shot('arrival-narrow');
      await click('#new');
      assert.match(await page.innerText('#heading'),/1 of 5/);
      await click('#walkExit');
      await click('#pause');
      const saved=Share.unpack(await save());
      assert.equal(saved.map.seed,0);
      assert.equal(saved.map.kind,2);
      await page.setViewportSize({width:1440,height:900});
      await click('#village');
      await click('#choose');
      const previous=await save();
      await click('[data-kind="0"]');
      await page.waitForTimeout(450);
      await shot('arrival-return');
      await page.keyboard.press('Escape');
      assert.equal(await save(),previous);
      assert.equal(await page.getAttribute('#pause','aria-label'),'Play');
      assert.equal(await page.innerText('#name'),saved.map.name);
      await click('#village');
      await click('#choose');
      await click('#shuffle');
      await page.reload();
      await page.waitForSelector('#loading',{state:'hidden'});
      assert.ok(await page.locator('#arrival').isHidden());
      assert.equal(await page.innerText('#name'),saved.map.name);
      await visit(origin+await Share.encode(V.create()),true);
      assert.ok(await page.locator('#arrival').isHidden());
      assert.equal(await page.innerText('#name'),'Hearthvale');
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes('--walk')) {
      const V = require('./src/village');
      await visit(origin+'/'+await Share.encode(V.create()));
      await click('#help');
      await click('#walkStart');
      await shot('walk-welcome');
      await click('#walkNext');
      await page.waitForTimeout(850);
      await page.keyboard.press('w');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('-');
      assert.equal(await page.locator('.practice [aria-label="Tried"]').count(),3);
      await shot('walk-mill');
      await page.setViewportSize({width:320,height:640});
      await shot('walk-controls');
      assert.ok(await page.locator('#walkNext').evaluate(b =>
        b.getBoundingClientRect().bottom <= b.closest('#body').getBoundingClientRect().bottom));
      await page.setViewportSize({width:1440,height:900});
      await click('#places');
      await click('#body [data-place]');
      await click('#back');
      assert.match(await page.innerText('#heading'),/Buildings/);
      await click('#close');
      assert.match(await page.innerText('#heading'),/2 of 5/);
      assert.equal(await page.locator('.practice [aria-label="Tried"]').count(),3);
      await click('#roster');
      await click('[data-person]');
      await click('#follow');
      await shot('walk-detour');
      await page.keyboard.press('Escape');
      assert.match(await page.innerText('#heading'),/2 of 5/);
      await click('#reset');
      assert.match(await page.innerText('#heading'),/2 of 5/);
      await page.setViewportSize({ width:320, height:640 });
      await click('#walkNext');
      await page.waitForTimeout(900);
      await shot('walk-person');
      assert.equal(await page.locator('.walk .face').count(),1);
      const guide = await page.innerText('.walk-title');
      await click('#help');
      await click('#resumeGuide');
      assert.equal(await page.innerText('.walk-title'),guide);
      await click('#back');
      assert.match(await page.innerText('#heading'),/2 of 5/);
      await click('#walkNext');
      await click('#walkNext');
      assert.match(await page.innerText('#heading'),/4 of 5/);
      await shot('walk-friends');
      assert.ok(await page.locator('#walkExit').evaluate(b =>
        b.getBoundingClientRect().bottom <= b.closest('#body').getBoundingClientRect().bottom));
      await click('#depth');
      assert.equal(await page.innerText('#familyTitle'),guide + ' · Family tree');
      await click('.kin');
      await click('#traceKin');
      await click('#treeClose');
      assert.match(await page.innerText('#heading'),/4 of 5/);
      await click('#walkNeighbours');
      assert.equal(await page.innerText('#heading'),guide);
      assert.equal(await page.innerText('#resumeGuide'),'Return to walk · 4 of 5');
      assert.ok(await page.locator('#neighbours').evaluate(el => {
        const rect=el.getBoundingClientRect(), body=el.closest('#body').getBoundingClientRect();
        return rect.top>=body.top-1 && rect.bottom<=body.bottom;
      }));
      await shot('walk-neighbours');
      await click('#relations [data-person]:has-text("Friend")');
      assert.notEqual(await page.innerText('#heading'),guide);
      await click('#resumeGuide');
      assert.match(await page.innerText('#heading'),/4 of 5/);
      await click('#back');
      assert.equal(await page.innerText('.walk-title'),guide);
      await click('#walkNext');
      await click('#walkNext');
      assert.match(await page.innerText('#heading'),/5 of 5/);
      await click('#walkExit');
      assert.equal(await page.innerText('#heading'),'Chronicle');
      assert.equal(await page.getAttribute('#pause','aria-label'),'Play');
      await click('#help');
      await click('#walkStart');
      await click('#walkExit');
      assert.ok(await page.locator('#panel').isHidden());
      await page.setViewportSize({ width:1440, height:900 });
      await click('#help');
      await click('#roster');
      await click('#close');
      assert.equal(await page.innerText('#heading'),'Field guide');
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes('--sails')) {
      const V = require('./src/village');
      for (const [seed,kind] of [[18657,1],[36782,1],[46,0],[1729,0]]) {
        const v = V.create(seed,kind), { oldMill,newMill } = v.map;
        if (seed===1729) while (!v.built.includes(newMill) && v.tick<45000) V.step(v);
        const id = seed===1729 ? newMill : oldMill;
        await visit(origin+'/'+await Share.encode(v));
        await click('#places');
        await click('#body [data-place="'+id+'"]');
        await page.waitForTimeout(950);
        const result = await page.evaluate(id => {
          const { sails, buildings, map, trunks } = window.millScene;
          const site = map.sites[id], { sweep, height } = site.rotor;
          const centre = map.ground(site.x,site.z)+height;
          const p = new THREE.Vector3(), vertices = sails.geometry.attributes.position;
          const start = sails.rotation.z;
          let outside = 0;
          // Sample the real moving spars, canvas and hub through a full turn.
          for (let step=0; step<36; step++) {
            sails.rotation.z = start + step*Math.PI/18;
            sails.updateWorldMatrix(true,false);
            for (let i=0; i<vertices.count; i++) {
              p.fromBufferAttribute(vertices,i).applyMatrix4(sails.matrixWorld);
              const x = p.x-sweep.x, z = p.z-sweep.z;
              if (Math.abs(x*sweep.a+z*sweep.c)>sweep.rz ||
                  Math.hypot(x*sweep.c-z*sweep.a,p.y-centre)>sweep.rx) outside++;
            }
          }
          sails.rotation.z = start;
          sails.updateWorldMatrix(true,false);
          // Check the actual neighbouring meshes, including overhanging roof
          // tiles, against a box enclosing the rotor at every possible angle.
          const toHub = new THREE.Matrix4().makeRotationY(-site.angle-site.rotor.turn)
            .multiply(new THREE.Matrix4().makeTranslation(-sweep.x,-centre,-sweep.z));
          const bounds = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(),
            new THREE.Vector3(2*sweep.rx,2*sweep.rx,2*sweep.rz));
          const tri = new THREE.Triangle(), strikes = [];
          for (const [other,group] of buildings) {
            if (other===id || Math.hypot(group.position.x-site.x,group.position.z-site.z)>7) continue;
            group.traverse(mesh => {
              if (!mesh.isMesh) return;
              const transform = toHub.clone().multiply(mesh.matrixWorld);
              const { attributes, index } = mesh.geometry;
              const point = (v,i) => v.fromBufferAttribute(attributes.position,index ? index.getX(i) : i)
                .applyMatrix4(transform);
              for (let i=0; i<(index || attributes.position).count; i+=3) {
                point(tri.a,i);
                point(tri.b,i+1);
                point(tri.c,i+2);
                if (bounds.intersectsTriangle(tri)) {
                  strikes.push(map.sites[other].label);
                  break;
                }
              }
            });
          }
          for(const tree of trunks) {
            const x=tree.x-sweep.x, z=tree.z-sweep.z;
            const gap=Math.hypot(Math.max(0,Math.abs(x*sweep.c-z*sweep.a)-sweep.rx),
              Math.max(0,Math.abs(x*sweep.a+z*sweep.c)-sweep.rz));
            if (gap<tree.height+0.249) strikes.push('Crown');
          }
          return { active:sails.parent===buildings.get(id), outside, strikes };
        },id);
        assert.deepEqual(result,{active:true,outside:0,strikes:[]},'Mill clearance for '+seed);
        await shot('sails-'+seed);
      }
      return;
    }
    if (process.argv.includes('--hillside')) {
      const V=require('./src/village');
      for (const seed of [2,38]) {
        const v=V.create(seed,1);
        while(v.tick<7230) V.step(v);
        assert.equal(v.map.sites[v.map.walks[0]].label,'The wishing well');
        await visit(origin+'/'+await Share.encode(v));
        await shot('hillside-'+seed);
      }
      return;
    }
    if (process.argv.includes('--smoke')) {
      const V=require('./src/village'), Land=require('./src/land'), v=V.create();
      while (v.tick<18000) V.step(v);
      await visit(origin+'/'+await Share.encode(v));
      for (const [time,name] of [[0,'breeze'],[Math.PI*11-(v.map.seed%17)*0.66,'calm'],[68,'turn']]) {
        await page.evaluate(t=>window.windClock=t,time);
        await page.waitForFunction(t=>window.plumes?.clock===t,time);
        const samples = await page.evaluate(() => {
          const offsets=[];
          for (const g of window.plumes.buildings.values()) {
            if (!g.userData.smoke) continue;
            const origin = g.localToWorld(new THREE.Vector3(...g.userData.chimney));
            const highest = g.userData.smoke.reduce((a,b) => a.position.y>b.position.y ? a : b);
            const delta = highest.getWorldPosition(new THREE.Vector3()).sub(origin);
            offsets.push([delta.x,delta.z,g.rotation.y]);
          }
          return offsets;
        });
        assert.ok(samples.length>=7 && new Set(samples.map(s=>s[2])).size>=2);
        const wind=Land.breeze(v.map.seed,time);
        for (const [x,z] of samples) {
          if (name==='calm') assert.ok(Math.hypot(x,z)<1e-6);
          else assert.ok((x*wind.x+z*wind.z)/(Math.hypot(x,z)*Math.hypot(wind.x,wind.z))>0.995);
        }
        console.log('Verified',samples.length,'chimneys at',time);
        await shot(name);
      }
      return;
    }
    if (process.argv.includes('--almanac')) {
      const V = require('./src/village'), v = V.create();
      const art = new Set();
      for (const [i, [width,height]] of [[1440,900],[360,800],[320,640],[844,390]].entries()) {
        while (v.tick < 75*i) V.step(v);
        await page.setViewportSize({width,height});
        await visit(origin+(i%2 ? '' : '/')+await Share.encode(v));
        assert.equal(await page.getAttribute('#seasonIcon','data-season'),V.seasons[i]);
        art.add(await page.innerHTML('#seasonIcon'));
        const clashes = await page.evaluate(() => {
          const elements = ['time','nav','village','camera','tools','gathering']
            .map(id => [id,document.getElementById(id).getBoundingClientRect()]);
          const problems = [];
          for (const [i,[id,r]] of elements.entries()) {
            if (r.left<0 || r.right>innerWidth || r.top<0 || r.bottom>innerHeight) problems.push(id);
            for (const [other,b] of elements.slice(i+1))
              if (r.left<b.right && b.left<r.right && r.top<b.bottom && b.top<r.bottom) problems.push([id,other]);
          }
          return problems;
        });
        console.log(V.seasons[i],width,clashes);
        assert.deepEqual(clashes,[]);
        await shot('season-'+i);
        if (width <= 360) {
          const clearance = await page.evaluate(() => {
            document.querySelector('#name').textContent = 'Bramblehaven';
            document.querySelector('#count').textContent = '100 villagers';
            document.querySelector('#homes').textContent = '25 homes';
            return document.querySelector('#tools').getBoundingClientRect().left -
              document.querySelector('#village').getBoundingClientRect().right;
          });
          assert.ok(clearance >= 5, 'The village and tools need space on a narrow screen, got ' + clearance);
        }
      }
      assert.equal(art.size,4);
      return;
    }
    if (process.argv.includes('--archive')) {
      // Seed a disposable local save from a visit so pagehide cannot replace it.
      const V = require('./src/village'), v = V.create();
      const visitCode = await Share.encode(v);
      await visit(origin + '/' + visitCode);
      while (v.tick < 214*300) V.step(v);
      await page.evaluate(data=>localStorage.setItem('hearthvale-v1', data),Share.pack(v));
      await visit(origin);
      await click('#pause');
      await click('#news');
      await click('[data-edition=story]');
      assert.match(await page.locator('.entry small').first().innerText(), /Cottage deed/);
      await click('.entry [data-place]');
      await click('#back');
      assert.equal(await page.getAttribute('#years','value'), '1');
      await shot('deeds');
      await click('#years');
      await shot('decades-gap');
      await page.locator('#decades button').filter({hasText:'No records'}).first().click();
      assert.match(await page.innerText('.archive-source'),/No entries survive/);
      assert.equal(await page.locator('.entry').count(),0);
      await shot('gap');
      // A fresh playthrough keeps all the original entries and people.
      await visit(origin + '/' + visitCode);
      const expected = await page.evaluate(async () => {
        const v = Village.create();
        v.archive = new Chronicle(v);
        while (v.tick < 214*300) Village.step(v);
        const db = await Chronicle.open();
        await v.archive.save(db);
        db.close();
        localStorage.setItem('hearthvale-v1',Share.pack(v));
        for (const p of v.people) {
          const ancestor = Village.familyTree(v,p).flat().find(n=>n.level<=-4 && !Village.relative(v,n.p.id));
          if (ancestor) return { root:p.id, old:ancestor.p.id };
        }
      });
      assert.ok(expected);
      await visit(origin);
      await click('#pause');
      await click('#news');
      assert.equal(await page.locator('#decades button').count(),22);
      assert.equal(await page.getAttribute('#years','value'),'211');
      await page.locator('.year-picker [data-year="201"]').press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id),'years');
      await click('[data-edition=story]');
      assert.equal(await page.getAttribute('#years','value'),'201');
      await click('#years');
      assert.equal(await page.locator('#decades :focus').getAttribute('data-year'),'201');
      await page.keyboard.press('Escape');
      assert.ok(await page.locator('#decades').isHidden());
      await page.keyboard.press('Enter');
      await page.keyboard.press('Home');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.locator('#decades :focus').getAttribute('data-year'),'21');
      await page.keyboard.press('Home');
      await page.keyboard.press('Enter');
      assert.match(await page.locator('.entry span').first().innerText(),/earliest roll/);
      await shot('archive');
      await click('[data-edition=facts]');
      assert.match(await page.locator('.entry span').last().innerText(),/seven households/);
      await click('#roster');
      await click('[data-person="'+expected.root+'"]');
      await click('#depth');
      await click('#pedigree [data-jump="'+expected.old+'"]');
      assert.match(await page.innerText('#relativeCard'),/Parish register/);
      await click('#traceKin');
      assert.equal(await page.getAttribute('#pedigree .root','data-jump'),String(expected.old));
      await shot('ancestry');
      await click('#treeClose');
      await page.reload();
      await page.waitForSelector('#loading',{state:'hidden'});
      await click('#pause');
      await click('#news');
      assert.equal(await page.locator('#decades button').count(),22);
      await page.setViewportSize({width:390,height:844});
      await click('#years');
      await shot('decades-phone');
      await click('#decades [data-year="101"]');
      await shot('archive-phone');
      await page.setViewportSize({width:1440,height:900});
      await click('#village');
      await click('#choose');
      await page.fill('#seed','1729');
      await click('#new');
      await click('#news');
      assert.equal(await page.locator('#years').count(),0);
      const pages = await page.evaluate(async () => {
        const db = await Chronicle.open(), rows = await Chronicle.read(db);
        db.close();
        return rows.map(r=>r.year);
      });
      assert.deepEqual(pages,[1]);
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes('--reading')) {
      const V = require('./src/village');
      const v = V.create();
      while (v.tick < 300) V.step(v);
      await visit(origin + '/' + await Share.encode(v));
      await click('#news');
      for (const mode of ['facts','story']) {
        await click('[data-edition=' + mode + ']');
        const anchor = await page.evaluate(() => {
          const el = document.querySelectorAll('.entry')[10];
          el.scrollIntoView({block:'center'});
          return { text:el.querySelector('span').innerText, y:el.getBoundingClientRect().top };
        });
        await click('[data-speed="10"]');
        if (await page.getAttribute('#pause','aria-label') === 'Play') await click('#pause');
        await page.waitForTimeout(1600);
        await click('#pause');
        const y = await page.evaluate(text => [...document.querySelectorAll('.entry')].find(el =>
          el.querySelector('span').innerText === text)?.getBoundingClientRect().top, anchor.text);
        assert.ok(Math.abs(y-anchor.y) < 3, mode + ' should hold the current entry at ' + anchor.y + ', got ' + y);
      }
      assert.deepEqual(errors, []);
      return;
    }
    if (process.env.HEARTHVALE_DETAILS) {
      const V = require('./src/village');
      const village = V.create();
      for (const season of ['Autumn', 'Winter']) {
        while (V.seasons[V.seasonAt(village.tick)] !== season) V.step(village);
        for (let t = 0; t < 8; t++) V.step(village);
        await visit(origin + (season === 'Autumn' ? '/' : '') + (await Share.encode(village)));
        assert.equal(await page.innerText('#season'), season);
        await shot(season);
      }
      const fisher = village.people.find((p) => p.job === village.map.fishing);
      while (village.tick < 240 && V.action(village, fisher) !== 'Casting a line') V.step(village);
      assert.equal(V.action(village, fisher), 'Casting a line');
      await visit(origin + '/' + (await Share.encode(village)));
      await click('#roster');
      await click('[data-person="' + fisher.id + '"]');
      await click('#follow');
      await page.waitForTimeout(650);
      await shot('fishing');
      await visit(origin + (await Share.encode(V.create())));
      for (let t = 0; t < 1200; t++) V.step(village);
      await visit(origin + '/' + (await Share.encode(village)));
      for (const role of ['Baker', 'Smith']) {
        const p = village.people.find((q) => V.role(village, q) === role);
        assert.ok(p);
        await click('#roster');
        await click('[data-person="' + p.id + '"]');
        await click('[data-site="' + p.job + '"]');
        await click('#locate');
        await page.waitForTimeout(850);
        await shot(role);
        await click('#close');
      }
      for (let t = 0; t < 2400; t++) V.step(village);
      const resident = village.people.find((p) => village.houses[p.home].changed && p.age >= 16);
      assert.ok(resident);
      await visit(origin + (await Share.encode(village)));
      await click('#roster');
      await click('[data-person="' + resident.id + '"]');
      await click('[data-site="' + resident.home + '"]');
      assert.match(await page.innerText('#body'), /Renovated in Year/);
      await click('#locate');
      await page.waitForTimeout(800);
      await shot('renovated');
      const hills = V.create(93913, 1);
      await visit(origin + (await Share.encode(hills)));
      await shot('uplands');
      const mason = hills.people.find((p) => p.job === hills.map.wild);
      await click('#roster');
      await click('[data-person="' + mason.id + '"]');
      await click('[data-site="' + mason.job + '"]');
      await click('#locate');
      await page.waitForTimeout(750);
      await shot('quarry');
      for (const [i, pattern] of ['Riverside street', 'Three forks'].entries()) {
        let demo;
        for (let seed = 1; seed < 40; seed++) {
          demo = V.create(seed);
          if (demo.map.pattern === pattern) break;
        }
        assert.equal(demo.map.pattern, pattern);
        console.log(pattern, 'seed', demo.map.seed);
        await visit(origin + (i ? '' : '/') + (await Share.encode(demo)));
        await shot('pattern-' + i);
      }
      return;
    }
    await visit(origin + '/');
    const cover = origin + '/' + thumbnail;
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), origin + '/');
    const meta = await page.evaluate(() => Object.fromEntries(
      [...document.querySelectorAll('meta')].map(m => [m.name || m.getAttribute('property'), m.content]),
    ));
    assert.equal(meta['og:url'], origin + '/');
    assert.equal(meta.description, description);
    assert.equal(meta['twitter:card'], 'summary_large_image');
    for (const family of ['og', 'twitter']) {
      assert.equal(meta[family + ':title'], await page.title());
      assert.equal(meta[family + ':description'], description);
      assert.equal(meta[family + ':image'], cover);
      assert.ok(meta[family + ':image:alt']);
    }
    await page.route(cover, route => route.fulfill({
      path: path.join(process.env.EXPERIMENT_OUTPUT || 'dist', thumbnail),
    }), { times: 1 });
    const size = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, cover);
    assert.deepEqual(size, [1200, 630]);
    assert.deepEqual(size, [Number(meta['og:image:width']), Number(meta['og:image:height'])]);
    console.log('Verified gallery and link preview', size);
    await checkIcon();
    await shot('village');
    const menswear=process.argv.includes('--menswear');
    if (process.argv.includes('--poses') || menswear) {
      fs.mkdirSync('build', { recursive: true });
      await click('#pause');
      await page.evaluate((menswear) => {
        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1.55, 1.55, 0.67, -0.67, 0.1, 24);
        const render = new THREE.WebGLRenderer({ antialias: true });
        render.setSize(1320, 575);
        render.setClearColor(0xd9d9c7);
        render.domElement.style.cssText = 'position:fixed;left:0;top:0;z-index:5000';
        document.body.append(render.domElement);
        camera.position.set(0, 0.85, 6);
        camera.lookAt(0, 0.5, 0);
        const light = new THREE.DirectionalLight(0xffeedc, 2.5);
        light.position.set(2, 4, 3);
        scene.add(light, new THREE.HemisphereLight(0xfffaff, 0xd9c4a9, 1.75));
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
        const v = Village.create();
        const sample = menswear ? ['Leo','Giles','Henry','Tom','Jasper','John'].map((name,cut) => ({
          ...v.people.find(p=>Village.wardrobe(p).cut===cut),
          first:Village.first.indexOf(name), age:cut===0 ? 68 : 30,
        })) : [9, 2, 18, 0, 11, 15].map(i=>v.people[i]);
        for (const [i, p] of sample.entries()) {
          const g = menswear
            ? Models.citizen(p,mat,i===3 ? 'Baker' : 'Farmer',i===2,[1,1,0,0,3,3][i],i===5)
            : Models.citizen(p, mat, Village.role(v, p));
          if (menswear) {
            const {skirt,drapeRest,limbs}=g.userData;
            const knee=limbs[0].hip.parent.position.y+limbs[0].knee.position.y;
            if (!p.id || skirt || drapeRest.some((v,i)=>i%3===1 && v<=knee))
              throw Error('Hem below the knee on wardrobe cut '+i);
          }
          const { height, width } = g.userData;
          const size = p.age < 16 ? 0.54 + p.age * 0.027 : 1;
          g.scale.set(size * width, size * height, size * width);
          g.position.x = (i - 2.5) * 0.5;
          g.rotation.y = [0.22, -0.62, 1.12, -0.21, 0.63, -0.85][i];
          const {pelvis,neck,spine,limbs}=g.userData;
          const joints=[pelvis,neck,...limbs.flatMap(l=>[l.wrist,l.clavicle])];
          const before=joints.map(joint=>joint.quaternion.clone());
          Models.animate(g,p,0.33,{moving:true});
          if (pelvis.rotation.y*spine.rotation.y>=0 ||
              joints.some((joint,j)=>joint.quaternion.equals(before[j])))
            throw Error('Rigid walking pose on villager '+p.id);
          g.position.y=0;
          Models.animate(g, p, 1.85, { moving: i === 2 || i === 5, chatting: i === 3 });
          g.updateMatrixWorld(true);
          g.traverse(m => {
            if (!m.matrixWorld.elements.every(Number.isFinite) ||
                (m.isMesh && !m.geometry.attributes.position.array.every(Number.isFinite)))
              throw Error('Invalid mesh on villager ' + p.id);
          });
          scene.add(g);
        }
        render.render(scene, camera);
      },menswear);
      await page.screenshot({path: menswear ? 'build/menswear.jpg' : 'build/poses.jpg', quality: 94, clip: { x: 0, y: 0, width: 1320, height: 575 }});
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--portraits')) {
      await click('#pause');
      await click('#roster');
      await click('[data-person]');
      await click('#follow');
      await page.waitForTimeout(500);
      await page.mouse.move(972, 555);
      await page.mouse.wheel(0, -830);
      await page.waitForTimeout(750);
      await shot('portrait');
      return;
    }
    await click('#roster');
    await click('[data-person]');
    await page.selectOption('#wish', { label: 'Go fishing' });
    await page.selectOption('#wish', { label: 'Start an impromptu celebration' });
    await page.selectOption('#wish', '2');
    await click('#follow');
    assert.equal(await page.innerText('#follow'), 'Stop following');
    await page.waitForTimeout(1100);
    await shot('following');
    if (process.argv.includes('--follow')) return;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await shot('phone-follow');
    await click('#close');
    await click('#reset');
    await page.waitForTimeout(800);
    await shot('phone');
    assert.ok(await page.locator('#time').evaluate((el) => el.getBoundingClientRect().left >= 0));
    await click('#places');
    assert.ok(await page.locator('#body [data-place]').count() > 12);
    await click('.directory summary');
    await page.waitForSelector('.directory:not([open])');
    await click('.directory:not([open]) summary');
    await click('#body [data-place="0"]');
    assert.ok(await page.locator('#locate').isVisible());
    await click('#back');
    assert.match(await page.innerText('#heading'), /Buildings/);
    await click('#close');
    await click('#reset');
    if (preview) return;
    await click('[data-speed="50"]');
    await page.waitForFunction(() => document.getElementById('year').textContent !== 'Year 1',null,{timeout:12000});
    await click('#pause');
    await click('#share');
    const code = async () => {
      await page.waitForSelector('#copy:enabled');
      return page.inputValue('#code');
    };
    const url = await code(),
      hash = new URL(url).hash;
    const snapshot = await Share.decode(hash);
    assert.ok(snapshot.tick >= 300 && snapshot.people.some((p) => p.wish === 2));
    await shot('share');
    await page.setViewportSize({ width: 1366, height: 830 });
    await visit(origin + hash);
    assert.equal(await page.getAttribute('#pause', 'aria-label'), 'Play');
    await click('#share');
    assert.equal(Share.pack(await Share.decode(new URL(await code()).hash)), Share.pack(snapshot));
    await click('#close');
    await click('#roster');
    await click('[data-person]');
    await click('[data-site]');
    await click('#locate');
    await page.waitForTimeout(700);
    await shot('household');
    await click('#close');
    await click('#reset');
    await page.waitForTimeout(650);
    await page.mouse.move(550, 330);
    await page.mouse.down();
    await page.mouse.move(690, 430, { steps: 4 });
    await page.mouse.up();
    await page.mouse.wheel(0, 340);
    await page.waitForTimeout(550);
    await shot('orbit');
    for (const [kind, seed] of [
      [1, 93913],
      [2, 9928726],
    ]) {
      await click('#village');
      await click('#choose');
      await click('[data-kind="'+kind+'"]');
      await page.fill('#seed', String(seed));
      await click('#new');
      await page.waitForFunction(() => document.getElementById('name').innerText !== 'Hearthvale');
      await page.waitForTimeout(350);
      await click('#pause');
      await click('#share');
      const fresh = await Share.decode(new URL(await code()).hash);
      assert.equal(fresh.map.kind, kind);
      assert.equal(fresh.map.seed, seed);
      await click('#close');
      await shot('landscape-' + kind);
    }
    await visit(origin + '/');
    const local = await page.innerText('#name');
    assert.notEqual(local, 'Hearthvale');
    await click('#share');
    await page.fill('#paste', hash);
    await click('#visit');
    await page.waitForFunction(() => document.getElementById('name').innerText === 'Hearthvale');
    await click('#news');
    await shot('chronicle');
    await click('[data-edition=story]');
    assert.ok(await page.locator('.entry.prose [data-place]').count());
    await click('[data-edition=facts]');
    await click('.entry [data-place]');
    assert.ok(await page.locator('#locate').isVisible());
    await click('#back');
    await click('.entry [data-jump]');
    assert.ok(await page.locator('#follow,[data-place],#locate').count());
    await click('#back');
    await click('#body .outline[data-place]');
    await page.waitForTimeout(650);
    await shot('graveyard');
    await click('.row[data-jump="22"]');
    await page.waitForTimeout(650);
    await shot('stone');
    await click('#depth');
    assert.equal(await page.getAttribute('#depth', 'aria-expanded'), 'true');
    assert.ok(await page.locator('#tree[open]').isVisible());
    assert.ok(await page.locator('#pedigree > svg path').count());
    await click('#shrink');
    await click('#fitTree');
    await shot('generations');
    await click('.kin');
    assert.ok(await page.locator('#tree[open]').isVisible());
    assert.ok((await page.locator('.kin[aria-pressed=true] span').innerText()).startsWith(await page.innerText('#relativeCard strong')));
    await click('#visitKin');
    assert.equal(await page.locator('#tree').isVisible(), false);
    await page.waitForTimeout(650);
    await shot('family');
    assert.ok(await page.locator('.web').isVisible());
    await page.reload();
    await page.waitForSelector('#loading', { state: 'hidden' });
    assert.equal(await page.innerText('#name'), local);
    await page.context().setOffline(true);
    await visit(pathToFileURL(path.resolve('../../exports/Hearthvale.html')).href);
    await checkIcon();
    await click('#share');
    assert.ok((await code()).startsWith('#v1.'));
    await page.fill('#paste', hash);
    await click('#visit');
    await click('#share');
    assert.equal(Share.pack(await Share.decode(await code())), Share.pack(snapshot));
    await shot('offline');
    await picture(() => click('#takePicture'));
  } finally {
    await browser.close();
    console.log('Closed test browser');
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
