'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const stage=$('stage'), canvas=$('screen'), track=$('track'), transport=$('transport');
 const splash=$('splash'), slider=$('seek'), manual=$('manual');
 const cuts=[0,15,30,45,60,75,90,105,116.25];
 const names=['Hello','Copper','Yarra','Vectors','Accelerator','Totality','Gravity','Overclock','Goodnight'];
 const duration=bands.length/180;
 slider.max=duration;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const clock=n=>[Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,'0')).join(':');
 const keys=new Set();
 let scene,showing=false,auto=false,active=false,raf=0,hush=0,notice=0,previous=0,lastWidth=0;
 let x=0,y=0,pressure=0,mx=0,my=0,down=false,dirty=true,quality=1,frames=0,measured=0;
 let ac,output,lastNote=-1;
 function say(message,sticky=false){
   clearTimeout(notice);$('status').hidden=false;$('status').textContent=message;
   if(!sticky)notice=setTimeout(()=>$('status').hidden=true,2100);
 }
 function icon(button,name,title,shortcut){
   const b=$(button);
   b.querySelector('use').setAttribute('href','#'+name);
   b.setAttribute('aria-label',title);
   b.title=title+' ('+shortcut+')';
 }
 // An optional live voice. The pad's vertical position chooses the register,
 // the horizontal position pans the notes. The song always owns the clock.
 const chords=[[66,69,73,76],[62,66,69,73],[64,69,73,76],[64,68,71,76],[65,68,71,73]];
 function unlock(){
   try{
    if(!ac){
     ac=new AudioContext();output=ac.createGain();output.connect(ac.destination);
    }
    if(ac.state==='suspended')ac.resume().catch(()=>{});
   }catch{ /* Media playback still works without the live oscillator. */ }
 }
 function liveNote(t,held){
   const tick=Math.floor(t*128/15);
   if(!ac||!output||lastNote===tick||!held||!active||auto||track.muted||t>=116.25)return;
   lastNote=tick;
   const bar=Math.floor(tick/16);
   // Leave space for the breaks even when boost is held. Allow the
   // previous envelope to finish before each cut.
   if((bar<8&&tick%2)||(bar>=48&&tick%2)||
      (t>=103.96&&t<105)||[45,75,90].some(at=>t>=at-.79&&t<at))return;
   const chord=bar<24?bar%4:bar<32?[0,0,0,0,1,1,3,3][bar-24]:
     bar<40?[0,0,1,3,0,1,3,4][bar-32]:bar<48?[1,1,2,2,0,0,3,4][bar-40]:
     bar<56?[0,0,1,3,0,1,3,4][bar-48]:bar<58?bar-56:bar-58;
   const key=chords[chord][[0,2,1,3,2,0,3,1][tick%8]]+(y<-.35?12:y>.35?-12:0);
   const v=ac.createOscillator(),env=ac.createGain(),pan=ac.createStereoPanner(),now=ac.currentTime;
   v.type=bar<8?'square':bar>=40&&bar<48?'sine':'triangle';
   v.frequency.value=440*2**((key-69)/12);
   pan.pan.value=x*.87;
   env.gain.setValueAtTime(0,now);
   env.gain.linearRampToValueAtTime(bar<8?.026:bar>=48?.061:.094,now+.008);
   env.gain.exponentialRampToValueAtTime(.0001,now+.31);
   v.connect(env).connect(pan).connect(output);v.start(now);v.stop(now+.32);
 }
 function sound(){
   track.muted=!track.muted;
   icon('sound',track.muted?'off':'on',track.muted?'Unmute':'Mute','M');
   volume();reveal();
 }
 function volume(){if(output)output.gain.value=active&&!track.muted&&!auto?1:0}
 function reveal(){
   clearTimeout(hush);
   stage.classList.remove('quiet');
   if(showing&&active)hush=setTimeout(()=>{
     if(!slider.matches(':active'))stage.classList.add('quiet')
   },2250);
 }
 function setAuto(){
   auto=!auto;
   $('live').querySelector('span').textContent=auto?'Auto':'Live';
   $('live').setAttribute('aria-pressed',String(!auto));
   resetControls();volume();reveal();
 }
 function resize(){
   const wanted=clamp(Math.round(Math.min(innerWidth,innerHeight*16/9)*devicePixelRatio/16),40,120);
   let w=Math.max(40,Math.floor(wanted*quality))*16;
   if(w!==lastWidth){scene.resize(w,w*9/16);lastWidth=w;dirty=true;}
 }
 function resetControls(){
   keys.clear();down=false;mx=my=x=y=pressure=0;dirty=true;
 }
 function frame(now){
   if(!showing)return;
   const t=track.currentTime;
   if(track.ended||t>=duration){finish(true);return}
   const gap=now-previous,dt=clamp(gap/1000,0,.05);
   previous=now;
   if(active&&gap>3){
     frames++;measured+=Math.min(gap,150);
     if(frames>=45||(frames>=6&&measured/frames>55)){
       const avg=measured/frames,was=quality;
       quality=clamp(avg>24?quality-.13:avg<17.9?quality+.045:quality,.45,1);
       if(was!==quality)resize();
       frames=measured=0;
     }
   }
   const held=!auto&&(down||keys.has('ShiftLeft')||keys.has('ShiftRight'));
   const ax=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
   const ay=Number(keys.has('KeyS'))-Number(keys.has('KeyW'));
   const ease=1-Math.exp(-dt*7);
   x+=((auto?0:ax||mx)-x)*ease;
   y+=((auto?0:ay||my)-y)*ease;
   pressure+=(Number(held)-pressure)*ease*1.45;
   liveNote(t,held);
   if(active||dirty){
     scene.draw(t,x,y,pressure);dirty=false;
     const word=names[cuts.findLastIndex(value=>value<=t)];
     if($('chapter').textContent!==word)$('chapter').textContent=word;
     if(!slider.matches(':active'))slider.value=t;
     $('now').textContent=clock(t);
     slider.style.setProperty('--pos',100*t/duration+'%');
   }
   raf=requestAnimationFrame(frame);
 }
 function state(running){
   active=running;
   icon('toggle',active?'pause':'triangle',active?'Pause':'Resume','Space');
   volume();reveal();dirty=true;
 }
 async function resume(){
   unlock();
   try{
    await track.play();
    if(!showing){track.pause();return}
    state(true);
    globalThis.experimentAction?.('start');
   }catch(e){
    if(!showing||e.name==='AbortError')return;
    state(false);say('Audio could not start. Press Play to try again.',true);
   }
 }
 function pause(){
   track.pause();state(false);resetControls();
 }
 function toggle(){
   if(active)pause();else{$('status').hidden=true;resume()}
 }
 async function launch(){
   if(showing||manual.open)return;
   $('status').hidden=true;
   try{
     if(!scene)scene=makeShow(canvas);
     resize();
     scene.draw(0); // Compile and warm up the first frame before starting audio.
   }catch(e){say(e.message,true);console.error(e);return}
   showing=true;resetControls();track.currentTime=0;
   splash.hidden=true;transport.hidden=false;stage.classList.remove('returning');stage.classList.add('playing');
   previous=performance.now();raf=requestAnimationFrame(frame);
   await resume();
   if(showing&&active)stage.classList.add('quiet');
 }
 function finish(ended=false){
   if(!showing)return;
   showing=false;cancelAnimationFrame(raf);
   pause();clearTimeout(hush);stage.classList.remove('playing','quiet');
   splash.hidden=false;transport.hidden=true;track.currentTime=0;
   $('status').hidden=true;
   if(ended){
     globalThis.experimentAction?.('complete');
     $('launch').querySelector('strong').textContent='Replay';
     stage.classList.add('returning');
   }
 }
 function jump(t){
   track.currentTime=clamp(t,0,duration-.01);lastNote=-1;dirty=true;reveal();
 }
 function steer(e){
   if(auto||!showing)return;
   const r=canvas.getBoundingClientRect();
   mx=clamp(2*(e.clientX-r.left)/r.width-1,-1,1);
   my=clamp(2*(e.clientY-r.top)/r.height-1,-1,1);
 }
 let tapped=0;
 canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);
   down=true;steer(e);unlock();tapped=performance.now();
   if(active&&!auto)stage.classList.add('quiet');
 });
 canvas.addEventListener('pointermove',steer);
 canvas.addEventListener('pointerup',()=>{
   if(auto||performance.now()-tapped<250)reveal()
 });
 function release(){down=false;mx=my=0}
 canvas.addEventListener('lostpointercapture',release);
 canvas.addEventListener('pointerleave',()=>{if(!down)release()});
 stage.addEventListener('pointermove',e=>{
    if(!showing)return;
    if(!down&&(e.clientY<94||e.clientY>innerHeight-100||auto))reveal();
 });
 stage.addEventListener('pointerdown',e=>{if(e.target===stage)reveal()});
 stage.addEventListener('focusin',reveal);
 function full(){
   const task=document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen?.();
   task?.catch(()=>say('Fullscreen is unavailable in this browser.'));
   reveal();
 }
 if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
 document.addEventListener('fullscreenchange',()=>{
   icon('fullscreen',document.fullscreenElement?'contract':'expand',document.fullscreenElement?'Exit fullscreen':'Fullscreen','F');
 });
 $('fullscreen').onclick=full;
 $('sound').onclick=sound;
 $('launch').onclick=launch;
 $('help').onclick=()=>manual.showModal();
 $('dismiss').onclick=()=>manual.close();
 manual.addEventListener('click',e=>{if(e.target===manual){
   const box=manual.getBoundingClientRect();
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)manual.close()
 }});
 $('back').onclick=()=>finish();
 $('toggle').onclick=toggle;
 $('live').onclick=setAuto;
 slider.oninput=()=>jump(+slider.value);
 slider.onchange=reveal;
 track.onended=()=>finish(true);
 track.onseeked=()=>{dirty=true};
 addEventListener('blur',resetControls);
 addEventListener('resize',()=>{if(showing)resize()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&showing&&active)pause()});
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();finish();scene=null;lastWidth=0;say('Graphics interrupted. Press Play to restart.',true)
 });
 document.addEventListener('keydown',e=>{
   if(manual.open||e.altKey||e.ctrlKey||e.metaKey)return;
   const key=e.code;
   if(e.repeat&&key!=='ArrowLeft'&&key!=='ArrowRight')return;
   if(key==='KeyF')full();
   else if(key==='KeyM')sound();
   else if(!showing){
     if(['Space','Enter'].includes(key)&&!e.target.closest('button')){e.preventDefault();launch()}
     return;
   }else if(key==='Escape')finish();
   else if(key==='KeyP')setAuto();
   else if(key==='Space'){
     if(e.target.closest('button')&&e.target.matches(':focus-visible'))return;
     e.preventDefault();toggle()
   }
   else if(key==='ArrowLeft'||key==='ArrowRight'){
     e.preventDefault();
     jump(key==='ArrowLeft'?cuts.findLast(n=>n<track.currentTime-.8)??0:cuts.find(n=>n>track.currentTime+.09)??track.currentTime);
   }else if(key==='Home'){e.preventDefault();jump(0)}
   else if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(key)){
     keys.add(key);unlock();
   }
 });
 document.addEventListener('keyup',e=>keys.delete(e.code));
})();
