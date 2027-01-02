'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const video=$('video'),modal=$('dialog'),content=$('#contents');
const base=new URL(location.href);base.search='';base.hash='';
if(!base.pathname.endsWith('/'))base.pathname=base.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
const asset=path=>new URL(path,base).href;
const aws=document.documentElement.dataset.host==='aws';
const live=document.documentElement.dataset.collect==='yes'&&
  (aws?location.origin==='https://experiments.ajf.io':/^https?:$/.test(location.protocol));
const memory='bucketindex.first.v1';
let state='intro',frame,submitted=false,stored,result,session=0,statsTimer;
try{stored=localStorage.getItem(memory)}catch{}
function setup(){
  if(!live)return;
  all('[data-act=stats]').forEach(b=>b.hidden=false);
  $('#opt').hidden=!!stored||submitted;
  $('#privacy').textContent=$('#opt').hidden?'Practice run · Your first entry is already recorded.':'No account required. The study receives a time and a random ID. Site analytics are optional and separate.';
}
setup();
video.src=asset('demo.mp4');
function screen(name){
  state=name;document.body.dataset.state=name;
  $('#intro').hidden=name!=='intro';$('#watch').hidden=name!=='watch';
  $('.experiment').hidden=name==='report';$('#report').hidden=name!=='report';
  window.scrollTo(0,0)
}
function sound(){
  $('#audio').setAttribute('aria-label',video.muted?'Unmute':'Mute');
  $('#audio').innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-5v16l-5-5H3Z M16 9'+(video.muted?'l6 6m0-6-6 6':'q3 3 0 6m3-9q6 6 0 12')+'"/></svg>';
}
sound();
function update(){
  const tick=Math.min(543,Math.floor(video.currentTime*10));
  $('#clock').textContent=Study.time(tick);$('#readout').textContent=Study.time(tick).slice(0,5);
  $('#elapsed').style.width=(tick/Study.length*100)+'%';
}
function loop(){update();if(!video.paused&&state==='watch')frame=requestAnimationFrame(loop)}
function controls(){
  const paused=video.paused;
  $('#overlay').hidden=!paused;$('#overlay').setAttribute('aria-label',state==='intro'?'Start experiment':'Resume video');
  $('#play').setAttribute('aria-label',paused?'Play':'Pause');
  $('#play').innerHTML='<span class="'+(paused?'triangle':'pause')+'"></span>';
  $('#want').disabled=paused||video.readyState<2;
  cancelAnimationFrame(frame);
  if(!paused&&state==='watch')loop()
}
function notice(text=''){$('#notice').textContent=text;$('#notice').hidden=!text}
function restart(){
  session++;video.pause();cancelAnimationFrame(frame);screen('intro');
  video.load();update();notice();controls();setup();$('#error').textContent='';
}
function failed(){
  if(state!=='watch')return;
  restart();$('#error').textContent='The video could not play. Check the connection or keep demo.mp4 beside index.html, then try again.'
}
function start(){
  if(state==='intro'){screen('watch');$('#error').textContent=''}
  const run=session;
  notice('Loading…');$('#want').disabled=true;
  video.play().catch(e=>{if(run===session&&e.name!=='AbortError')failed()});
}
function toggle(){if(video.paused)start();else video.pause()}
$('#audio').onclick=()=>{video.muted=!video.muted;sound()};
$('#play').onclick=toggle;$('#overlay').onclick=toggle;video.onclick=toggle;
video.onplaying=()=>{
  if(state==='watch')globalThis.experimentAction?.('start');
  notice();controls()
};
video.onwaiting=()=>{notice('Buffering…');$('#want').disabled=true};
video.onpause=()=>{notice();controls()};
video.onerror=failed;
video.onended=()=>{if(state==='watch')finish(Study.length)};
document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()});
function tap(){if(state==='watch'&&!video.paused&&!$('#want').disabled)finish(Math.min(543,Math.floor(video.currentTime*10)))}
$('#want').onclick=tap;
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&state==='watch'&&!modal.open&&!video.paused){
    e.preventDefault();if(!e.repeat)tap()
  }
});
function finish(tick){
  globalThis.experimentAction?.('complete');
  const current=++session;
  result=tick;screen('report');video.pause();cancelAnimationFrame(frame);
  const index=Study.stage(tick),[,feature,type,diagnosis]=Study.stages[index];
  $('[data-act=resume]').hidden=index===7;
  $('#outcome').textContent=index===7?'Full exposure · No conversion':'Time to conversion';
  $('#finalTime').textContent=Study.time(tick);$('#feature').textContent=feature;$('#type').textContent=type;
  $('#diagnosis').textContent=diagnosis;$('#comparison').textContent='';
  $('#receipt').textContent=live?'Checking study results…':'Personal result · No study entry sent';
  $('#type').focus({preventScroll:true});
  if(live)compare(tick,current);
}
async function request(entry){
  const response=await fetch(asset('api/results'),{method:entry?'POST':'GET',headers:entry?{'Content-Type':'application/json'}:{},body:entry?JSON.stringify(entry):undefined,cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8500)});
  if(!response.ok)throw Error('Unavailable');
  const data=await response.json();
  if(data.counts?.length!==545||!data.counts.every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid data');
  return data
}
async function compare(tick,current){
  const send=$('#contribute').checked&&!stored&&!submitted;
  let id;
  if(send){
    id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    try{id=localStorage.getItem('bucketindex.id')||id;localStorage.setItem('bucketindex.id',id)}catch{}
    submitted=true;
  }
  try{
    const {added,counts}=await request(send?{id,tick}:null);
    if(send){stored='yes';try{localStorage.setItem(memory,stored)}catch{}}
    if(session!==current)return;
    if(added)counts[tick]--;
    const s=Study.summarise(counts,tick);
    $('#comparison').textContent=s.n?'You held out longer than '+s.earlier+' of '+s.n+' '+(added?'other ':'')+(s.n===1?'participant':'participants')+' ('+Math.round(100*s.earlier/s.n)+'%).':added?'You’re the first participant. The entire literature is about you.':'No results yet. The research is in its infancy.';
    $('#receipt').textContent=added?'First result recorded. Retests won’t change the study.':'Personal result · No new entry added';
  }catch{
    if(send)submitted=false;
    if(current===session)$('#receipt').textContent=send?'Couldn’t confirm submission. Your report is still available.':'Study totals unavailable. Your report is still available.'
  }
}
function dialog(title){
  clearInterval(statsTimer);content.replaceChildren();
  const h=document.createElement('h2');h.id='heading';h.textContent=title;content.append(h);
  if(!modal.open)modal.showModal();modal.scrollTop=0;
}
$('#close').onclick=()=>modal.close();
modal.onclose=()=>clearInterval(statsTimer);
function notes(){
  dialog('Study notes');
  content.insertAdjacentHTML('beforeend','<p>The <strong>Bucket Conversion Index</strong> measures the time between seeing a bucket and deciding you need one. You may pause the clip. The clock follows the video.</p><p>We assign the last feature introduced before your tap. If you never tap, you’re recorded as unconverted. The classifications are for fun. Results reflect self-selected viewers, some of whom already own excellent buckets.</p><p>'+ (live?'If you participate, your browser sends a random ID and your time in tenths of a second, or an end-of-clip response. '+(aws?'We store a hash of the ID separately from the totals. ':'')+'Uncheck the box before starting to keep your score private. We count the first submission per browser ID. Comparisons count strictly earlier conversions, and the median includes converts only.':'This standalone copy does not collect responses or calculate crowd rankings.')+'</p><p>Based on <a href="https://bsky.app/profile/852dude.bsky.social/post/3n4lqqdaqtc2p" target="_blank" rel="noopener">the original MultiPail demonstration ↗</a> posted by @852dude. No affiliation with MultiPail.</p><a href="https://experiments.ajf.io/bucketbench" target="_blank" rel="noopener">Read our previous research at BucketBench ↗</a>')
}
function resume(){
  dialog('Finish watching');
  const clip=document.createElement('video');
  clip.src=video.src;clip.controls=true;clip.playsInline=true;clip.muted=video.muted;
  clip.currentTime=result/10;
  content.append(clip);
  modal.addEventListener('close',()=>{clip.pause();clip.removeAttribute('src');clip.load();clip.remove()},{once:true});
  clip.play().catch(()=>{});
}
function histogram(counts){
  const seconds=Array(55).fill(0);
  counts.slice(0,Study.length).forEach((n,t)=>seconds[Math.floor(t/10)]+=n);
  const max=Math.max(...seconds);
  if(!max)return '';
  const peak=seconds.indexOf(max);
  const bars=seconds.map((n,i)=>'<div title="'+i+'s · '+n+'" style="height:'+(100*n/max)+'%"></div>').join('');
  const rules=Study.stages.slice(1,-1).map(([t,f])=>'<i title="'+f+'" style="left:'+t/5.5+'%"></i>').join('');
  const marker=result===undefined||result===Study.length?'':'<b style="left:'+result/5.5+'%"></b>';
  return '<div class="sharelabel">Conversions per second</div><div class="hist">'+bars+rules+marker+'</div><div class="axis"><span>0s</span><span>15s</span><span>30s</span><span>45s</span><span>54s</span></div><p class="fine">Dashed lines mark feature introductions.'+(marker?' Orange marks your tap.':'')+' '+(max>1?'First peak at '+peak+'s ('+max+' taps).':'')+'</p>'
}
function stats(){
  dialog('Study results');
  const panel=document.createElement('div');content.append(panel);panel.textContent='Counting buckets…';
  async function refresh(){
    if(!modal.open||!panel.isConnected||document.hidden)return;
    try{
      const {counts}=await request();const s=Study.summarise(counts);
      if(!s.n){panel.textContent='No responses yet. The lab is open.';return}
      panel.innerHTML='<p><strong>'+s.converts+' of '+s.n+'</strong> '+(s.n===1?'participant':'participants')+' wanted the bucket.'+(s.median===null?'':' Median conversion time <strong>'+Study.time(s.median)+'</strong>.')+'</p>'+
        histogram(counts)+'<div class="sharelabel">Responses by feature</div>'+
        s.bins.map((n,i)=>'<div class="row"><span>'+Study.stages[i][1]+'</span><div><i style="width:'+n/Math.max(...s.bins)*100+'%"></i></div><b>'+n+'</b></div>').join('')+
        '<p class="fine">First submissions only · Refreshes every 15 seconds</p>'
    }catch{panel.textContent='Study results are temporarily unavailable.'}
  }
  refresh();statsTimer=setInterval(refresh,15000)
}
const ink='#152033',blue='#174be0';
async function makeCard(tick){
  const pic=$('#specimen');await Promise.all([pic.decode(),document.fonts.ready]);
  const el=document.createElement('canvas');el.width=1200;el.height=630;
  const c=el.getContext('2d');
  function text(s,x,y,font,color=ink,width=1100){c.fillStyle=color;c.font=font;c.fillText(s,x,y,width)}
  c.fillStyle='#faf9f4';c.fillRect(0,0,1200,630);c.fillStyle=blue;c.fillRect(0,0,1200,12);
  text('INSTITUTE FOR APPLIED BUCKET RESEARCH',54,74,'500 21px Plex',blue);
  text('STUDY 02   /   BUCKET CONVERSION INDEX',663,74,'500 20px Plex',blue,477);
  c.fillStyle='#b7c0cd';c.fillRect(54,106,1092,2);c.fillRect(54,532,1092,2);
  for(let x=761;x<1150;x+=16)for(let y=133;y<515;y+=16){c.fillStyle='#c0cce2';c.fillRect(x,y,2,2)}
  c.save();c.translate(942,321);c.rotate(.12);c.shadowBlur=18;c.shadowOffsetY=10;c.shadowColor='#19346022';c.drawImage(pic,-196,-196,392,392);c.restore();
  if(tick===undefined){
    text('How long can',50,230,'96px Georgia',ink,655);
    text('you resist',50,337,'96px Georgia',ink,650);
    text('the bucket?',50,449,'italic 105px Georgia',blue,675);
    text('54 SECONDS   /   6 FEATURES   /   1 BUCKET',54,591,'500 23px Plex');
  }else{
    const i=Study.stage(tick),[,feature,type]=Study.stages[i];
    text(i===7?'FULL EXPOSURE  /  NO CONVERSION':'TIME TO CONVERSION',55,179,'500 23px Plex');
    text(Study.time(tick),47,320,'500 143px Plex',blue,674);
    text(type,50,427,'italic 66px Georgia',ink,675);
    text('TRIGGER   /   '+feature.toUpperCase(),54,490,'500 22px Plex',ink,685);
    text('How long can you resist the bucket?',54,594,'600 30px Lab',blue);
  }
  return el
}
async function save(){
  const a=document.createElement('a');a.download='Bucket-Conversion-Index.png';a.href=(await makeCard(result)).toDataURL();a.click();
  globalThis.experimentAction?.('download');
}
async function share(){
  const i=Study.stage(result),[,feature,type]=Study.stages[i];
  const url=/^https?:$/.test(location.protocol)&&!['127.0.0.1','localhost','[::1]'].includes(location.hostname)?base.href:'';
  const message=(i===7?'I survived all 54 seconds of the MultiPail demonstration.':i===0?'I wanted the MultiPail before he even got to the features.':'I lasted '+(result/10).toFixed(1)+' seconds before I wanted the bucket.\n\nIt was the '+feature.toLowerCase()+'.')+'\n\nDiagnosis — '+type+'.\n\nHow long can you resist the bucket?'+(url?'\n'+url:'');
  dialog('Share your report');
  const card=await makeCard(result);content.append(card);
  content.insertAdjacentHTML('beforeend','<p>Save the image to attach to your post.</p><div class="tools"><button class="action" data-act="save">Save image ↓</button><button class="link" id="copy">Copy text</button><a id="bluesky" target="_blank" rel="noopener">Bluesky ↗</a></div>');
  $('#bluesky').onclick=()=>globalThis.experimentAction?.('share');
  $('#bluesky').href='https://bsky.app/intent/compose?text='+encodeURIComponent(message);
  $('#copy').onclick=async e=>{
    const b=e.currentTarget;
    try{await navigator.clipboard.writeText(message);globalThis.experimentAction?.('share');b.textContent='Copied'}
    catch{const field=document.createElement('textarea');field.value=message;content.append(field);field.select()}
  }
}
const actions={start,notes,stats,save,share,restart,resume};
document.addEventListener('click',e=>{
  const key=e.target.closest('[data-act]')?.dataset.act;
  if(!Object.hasOwn(actions,key))return;
  if(state==='watch'&&!video.paused)video.pause();
  actions[key]()
});
