(() => {
  'use strict';
  const G=window.Godbelly, el=id=>document.getElementById(id);
  const ui=Object.fromEntries(Array.from(document.querySelectorAll('[id]'),node=>[node.id,node]));
  const preferences=(()=>{
    try {
      const value=JSON.parse(localStorage.getItem('godbelly.arcade.v1')||'{}');
      return {best:Math.max(0,Math.floor(Number(value.best)||0)),muted:value.muted===true};
    }catch{return {best:0,muted:false};}
  })();
  function store(){try{localStorage.setItem('godbelly.arcade.v1',JSON.stringify(preferences));}catch{/* A private session can still play a whole run. */}}
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const music=new G.Score(preferences.muted);
  const keys=new Set();
  const scoreText=n=>String(Math.max(0,Math.floor(n))).padStart(6,'0');
  let flight=null,scene=null,paused=false,screen='title',seed=0,frame=0,lastTime=0,accumulator=0;
  let drag=null,target=null,boostPointer=null,lastHud=-1,announcementTime=0,toastTime=0,toastPriority=0,hints=new Set(),outroTime=0;
  const show=(node,visible)=>{node.hidden=!visible;};
  function newSeed(){
    return window.crypto?.getRandomValues?crypto.getRandomValues(new Uint32Array(1))[0]:Math.floor(Math.random()*4294967296);
  }
  function soundUI(){
    const on=!preferences.muted;
    ui.sound.querySelector('use').setAttribute('href',on?'#icon-speaker':'#icon-silent');
    ui.sound.querySelector('span').textContent=on?'Sound on':'Sound off';
    ui.sound.setAttribute('aria-pressed',String(on));
    ui.sound.setAttribute('aria-label',on?'Mute sound':'Enable sound');
    ui['pause-sound'].textContent=on?'Mute sound':'Enable sound';
  }
  function toggleSound(){
    preferences.muted=!preferences.muted;music.mute(preferences.muted);store();soundUI();
  }
  function announce(tag,line,seconds=3){
    ui['call-sign'].textContent=tag;ui['call-text'].textContent=line;
    ui.announcement.classList.add('visible');announcementTime=seconds;
  }
  function toast(line,tone='mint',duration=.84,priority=0){
    if(toastTime>0&&priority<toastPriority)return;
    ui.toast.textContent=line;ui.toast.dataset.tone=tone;ui.toast.classList.add('visible');toastTime=duration;toastPriority=priority;
  }
  function notify(event) {
    music.event(event);scene?.event(event);
    switch(event.type){
      case 'chapter':{
        const bio=G.CHAPTERS[event.index];
        announce('Organ 0'+(event.index+1)+'  /  '+bio.name,bio.line,3.6);break;
      }
      case 'ring':toast((event.ghost?'Echo catch':'Ring')+'  +'+event.points,event.ghost?'violet':'mint',.65);break;
      case 'duet':toast('Temporal duet  +500','violet',2,4);break;
      case 'recharged':toast('Rewind cell restored','violet',1.6,2);break;
      case 'graze':toast('Close shave','orange',.72);break;
      case 'smash':toast('Spore burst  +175','orange',1.0,1);break;
      case 'hit':toast(event.hp>0?'Hull strike  /  '+event.hp+' left':'Hull breached','orange',1.3,3);break;
      case 'rewind':
        ui.announcement.classList.remove('visible');announcementTime=0;
        ui.toast.classList.remove('visible');toastTime=0;clearControls();break;
      case 'echo':toast('Echo flying your old line','violet',1.5,2);break;
      case 'moon':announce('Cargo secured','Luna is on the towline. Get out.',3.2);break;
      case 'missMoon':announce('Luna slipped the tether',event.passes===1?'One more pass. Aim for the moon.':'Two more passes. Aim for the moon.',2.75);break;
      case 'critical':ui['critical-caption'].textContent=flight.state.hp<=0?'Hull breached':'Luna out of reach';break;
      case 'lost':endReport(false);break;
      case 'won':globalThis.experimentAction?.('complete');homecoming();break;
    }
    lastHud=-1;
  }
  function clearControls(){
    keys.clear();drag=null;target=null;boostPointer=null;ui.boost.classList.remove('held');
  }
  function setScreen(next){
    screen=next;ui.cabinet.dataset.screen=next;
    show(ui['title-screen'],next==='title');show(ui.topbar,next==='title');show(ui.cockpit,next!=='title');
    show(ui.homecoming,next==='outro');
  }
  function clearMessages(){
    ui.announcement.classList.remove('visible');ui.toast.classList.remove('visible');
    toastTime=0;toastPriority=0;announcementTime=0;
  }
  function begin(replay=false){
    for(const d of document.querySelectorAll('dialog[open]'))d.close();
    cancelAnimationFrame(frame);frame=0;
    if(!replay||!flight)seed=newSeed();
    clearControls();clearMessages();paused=false;hints=new Set();accumulator=0;lastHud=-1;
    setScreen('flight');music.unlock();
    if(!scene)scene=new G.Scene(ui.world,ui.glass);
    scene.reset();
    flight=new G.Flight(seed,notify);music.reset();
    globalThis.experimentAction?.('start');
    announce('Lunar salvage control','Aim your white sight through the mint rings.',3.3);
    ui.glass.focus({preventScroll:true});updateHud();scene.render(flight,0,reduced.matches);schedule();
  }
  function title(){
    cancelAnimationFrame(frame);frame=0;
    for(const d of document.querySelectorAll('dialog[open]'))d.close();
    paused=false;clearControls();clearMessages();music.setActive(false);setScreen('title');
    ui['best-score'].textContent=scoreText(preferences.best);ui.launch.focus({preventScroll:true});
  }
  function pause(){
    if(screen!=='flight'||paused||ui.result.open)return;
    paused=true;cancelAnimationFrame(frame);frame=0;clearControls();music.setActive(false);
    ui['pause-dialog'].showModal();ui.resume.focus();
  }
  function resume(){
    if(!paused||screen!=='flight')return;
    if(ui['pause-dialog'].open)ui['pause-dialog'].close();
    paused=false;clearControls();accumulator=0;ui.glass.focus({preventScroll:true});music.unlock();music.setActive(true);schedule();
  }
  function endReport(win){
    const s=flight.state,record=s.score>preferences.best;
    music.setActive(false);clearControls();clearMessages();
    if(record){preferences.best=s.score;store();}
    ui['outcome-kicker'].innerHTML=win?'<i></i>Lunar recovery confirmed':'<i></i>Salvage report';
    ui['outcome-title'].textContent=win?'Moon repossessed.':s.hp<=0?'Hull breached.':'Moon lost.';
    ui['outcome-line'].textContent=win?'The tides are back. The god has filed a complaint.':flight.reason;
    ui['outcome-score-label'].textContent=record?'New best haul':'Final haul';
    ui['final-score'].textContent=scoreText(s.score);ui['final-rings'].textContent=s.rings;
    ui['final-duets'].textContent=s.pairs;ui['final-route'].textContent=Math.floor(s.z/G.END*100)+'%';
    setScreen('result');ui.result.showModal();ui.retry.focus();
  }
  function homecoming(){
    cancelAnimationFrame(frame);frame=0;music.setActive(false);clearControls();clearMessages();setScreen('outro');
    outroTime=0;lastTime=performance.now();scene.outro(0,reduced.matches);
    ui['skip-outro'].focus({preventScroll:true});
    frame=requestAnimationFrame(flyover);
  }
  function flyover(now){
    frame=0;if(screen!=='outro')return;
    outroTime+=Math.min(.1,(now-lastTime)/1000);lastTime=now;
    scene.outro(outroTime,reduced.matches);
    if(outroTime>=(reduced.matches?2.4:4.6))endReport(true);
    else frame=requestAnimationFrame(flyover);
  }
  function rewind(){
    if(paused||screen!=='flight')return;
    if(!flight.startRewind())toast(flight.charges?'Recording flight path':'Four fresh rings charge a cell','violet',1.2,1);
    updateHud();
  }
  function schedule(){
    if(frame||paused||screen!=='flight')return;
    lastTime=performance.now();frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;if(paused||screen!=='flight')return;
    const elapsed=Math.max(0,(now-lastTime)/1000);lastTime=now;
    const dt=Math.min(.10,elapsed);accumulator+=dt;
    scene.observeFrame(elapsed);
    const input={x:Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA')),
      y:Number(keys.has('ArrowUp')||keys.has('KeyW'))-Number(keys.has('ArrowDown')||keys.has('KeyS')),
      boost:boostPointer!==null||keys.has('ShiftLeft')||keys.has('ShiftRight'),target};
    while(accumulator>=G.DT&&screen==='flight'){flight.step(G.DT,input);accumulator-=G.DT;}
    if(screen==='outro')return;
    music.update(flight);
    scene.render(flight,dt,reduced.matches);
    announcementTime-=dt;toastTime-=dt;
    if(announcementTime<=0)ui.announcement.classList.remove('visible');
    if(toastTime<=0)ui.toast.classList.remove('visible');
    if(flight.mode==='play'){
      for(const [z,tag,line] of [
        [62,'Tactical','Dodge the red spores, or boost through them.'],
        [119,'Temporal fork','Fly one mint ring. Rewind. Take its twin.'],
        [894,'Lunar transponder','Moon ahead. Put your white sight on it.'],
        [1393,'Recovery control','Daylight ahead. Bring her home.']
      ]){
        if(flight.state.z>=z&&!hints.has(z)){hints.add(z);announce(tag,line,3.2);}
      }
    }
    if(now-lastHud>65||lastHud<0){updateHud();lastHud=now;}
    if(!paused&&screen==='flight')frame=requestAnimationFrame(tick);
  }
  function updateHud(){
    const s=flight.state,i=flight.chapter,p=s.z/G.END;
    ui['sector-no'].textContent='Organ 0'+(i+1)+' / 04';ui['sector-name'].textContent=G.CHAPTERS[i].name;
    ui.percent.textContent=Math.floor(p*100)+'%';ui['route-fill'].style.transform='scaleX('+p+')';
    ui['route-caption'].textContent=s.cargo?'Outbound':'Inbound';
    ui.score.textContent=scoreText(s.score);
    ui['boost-fill'].style.transform='scaleX('+s.boost/100+')';ui.boost.classList.toggle('held',s.hot>.48);
    for(let j=0;j<3;j++)ui.hull.children[j].classList.toggle('spent',j>=s.hp);
    ui.hull.setAttribute('aria-label',s.hp+' hull points');
    for(let j=0;j<2;j++)ui.cells.children[j].classList.toggle('spent',j>=flight.charges);
    ui.rewind.setAttribute('aria-label','Rewind flight, '+flight.charges+' cells');
    ui.rewind.disabled=!flight.canRewind();
    show(ui.cargo,s.cargo);show(ui.critical,flight.mode==='critical');show(ui.reversing,flight.mode==='rewind');
    if(flight.mode==='critical')ui.critical.querySelector('.critical-clock i').style.transform='scaleX('+G.clamp(flight.criticalTime/2.6,0,1)+')';
  }
  function manual(){
    ui['manual-dialog'].showModal();ui['manual-dialog'].querySelector('.compact').focus();
  }
  function full(){
    const root=document.documentElement;
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    else if(root.requestFullscreen)root.requestFullscreen().catch(()=>{});
  }
  if(!document.fullscreenEnabled) {show(ui.fullscreen,false);show(document.querySelector('.utility-rule'),false);}
  document.addEventListener('fullscreenchange',()=>ui.fullscreen.setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Enter full screen'));
  ui.launch.addEventListener('click',()=>begin());
  ui.retry.addEventListener('click',()=>begin(true));ui['end-title'].addEventListener('click',title);
  ui.pause.addEventListener('click',pause);ui.resume.addEventListener('click',resume);ui.quit.addEventListener('click',title);
  ui['open-manual'].addEventListener('click',manual);ui['pause-manual'].addEventListener('click',manual);
  ui.sound.addEventListener('click',toggleSound);ui['pause-sound'].addEventListener('click',toggleSound);ui.fullscreen.addEventListener('click',full);
  for(const b of document.querySelectorAll('[data-close]'))b.addEventListener('click',()=>el(b.dataset.close).close());
  ui['pause-dialog'].addEventListener('cancel',e=>{e.preventDefault();resume();});
  ui.result.addEventListener('cancel',e=>{e.preventDefault();title();});
  ui['last-chance'].addEventListener('click',rewind);ui.rewind.addEventListener('click',rewind);
  ui['skip-outro'].addEventListener('click',()=>{if(screen==='outro'){cancelAnimationFrame(frame);frame=0;endReport(true);}});
  const steerKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD']);
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(ui['manual-dialog'].open)return;
    if(screen==='outro'&&['Enter','Escape','Space'].includes(e.code)){e.preventDefault();ui['skip-outro'].click();return;}
    if(e.code==='KeyM'&&!e.repeat){e.preventDefault();toggleSound();return;}
    if(screen==='title'){
      if(e.code==='Enter'&&(!document.activeElement?.matches('button')||document.activeElement===ui.launch)){
        e.preventDefault();if(!e.repeat)begin();
      }
      return;
    }
    if(screen!=='flight')return;
    if(e.code==='Escape'||e.code==='KeyP'){
      e.preventDefault();if(!e.repeat){if(paused)resume();else pause();}return;
    }
    if(paused)return;
    if(e.code==='Space'){
      e.preventDefault();if(!e.repeat)rewind();return;
    }
    if(steerKeys.has(e.code)||e.code.startsWith('Shift')){
      e.preventDefault();keys.add(e.code);if(steerKeys.has(e.code)){target=null;drag=null;}
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  ui.glass.addEventListener('pointerdown',e=>{
    if(screen!=='flight'||paused||drag||flight.mode!=='play'||(e.pointerType==='mouse'&&e.button!==0))return;
    e.preventDefault();ui.glass.focus({preventScroll:true});ui.glass.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,x:flight.state.x,y:flight.state.y};
    target={x:drag.x,y:drag.y};
  });
  ui.glass.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const scale=Math.min(ui.glass.clientWidth*.64,ui.glass.clientHeight*.84);
    target={x:G.clamp(drag.x+(e.clientX-drag.sx)*12/scale,-G.X_LIMIT,G.X_LIMIT),
      y:G.clamp(drag.y-(e.clientY-drag.sy)*10/scale,-G.Y_LIMIT,G.Y_LIMIT)};
  });
  function endDrag(e){if(drag&&e.pointerId===drag.id)drag=null;}
  for(const type of ['pointerup','pointercancel','lostpointercapture'])ui.glass.addEventListener(type,endDrag);
  ui.boost.addEventListener('pointerdown',e=>{
    if(screen!=='flight'||paused)return;
    e.preventDefault();boostPointer=e.pointerId;ui.boost.setPointerCapture(e.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])ui.boost.addEventListener(type,e=>{if(boostPointer===e.pointerId)boostPointer=null;});
  ui.boost.addEventListener('keydown',e=>{if(e.code==='Enter'){e.preventDefault();boostPointer='key';}});
  ui.boost.addEventListener('keyup',e=>{if(e.code==='Enter')boostPointer=null;});
  window.addEventListener('blur',()=>{if(screen==='flight'&&!paused)pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&screen==='flight'&&!paused)pause();});
  window.addEventListener('resize',()=>{
    if(!scene||!flight)return;
    if(screen==='outro'||(screen==='result'&&flight.mode==='won'))scene.outro(outroTime,reduced.matches);
    else if(paused||screen==='result')scene.render(flight,0,reduced.matches);
  });
  ui['best-score'].textContent=scoreText(preferences.best);soundUI();
})();
