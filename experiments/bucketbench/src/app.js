const $=s=>document.querySelector(s);
const icons={
 play:'M6 4v16l13-8z',doc:'M6 2h8l5 5v15H5V2z M14 2v6h5M9 12h6m-6 4h6',
 share:'M8.5 10.5l7-4M8.5 13.5l7 4M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 out:'M5 19 19 5M6 5h13v13',grid:'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16',bars:'M5 20V10m7 10V3m7 17v-6',
 down:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
 check:'M5 12l5 5L20 7',x:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',
 drop:'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12zM8 14q0 3 3 4',
 roller:'M3 3h14v6H3zM17 6h4v6h-10v3M9 15h4v7H9z',
 broom:'M3 19l3-8 6-1 8 8-2 3H4zM9 11l4-4 4 4-3 2M15 9l6-6M8 17l-2 4m6-3-1 3',
 bucket:'M3 5h18l-3 16H6zM7 8a5 5 0 0 0 10 0',
 pour:'M3 9l9-7 8 7-10 10zM3 9l7 10M13 16l6 5m1-7v2',
 stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 ruler:'M2 16 16 2l6 6L8 22zM6 12l4 4m0-8 2 2m2-6 4 4'
};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(n==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[n]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const models=['ChatGPT','Claude','Gemini','Grok','MultiPail'];
const logos=[
 Array.from({length:6},(_,i)=>'<path transform="rotate('+i*60+' 12 12)" d="M7.6 11.3V6.9a5.25 5.25 0 0 1 10-2.3L18.3 6 12 9.6v4.8" stroke="#131b26" stroke-width="1.6" stroke-linejoin="round" fill="none"/>').join(''),
 Array.from({length:13},(_,i)=>'<path transform="rotate('+i*27.69+' 12 12)" d="M10.4 12 11 .6l2.4.4-.1 11z" fill="#d66b42"/>').join(''),
 '<defs><linearGradient id="gem" x2=".9" y2=".5"><stop stop-color="#ed5368"/><stop offset=".45" stop-color="#9873f3"/><stop offset="1" stop-color="#167af5"/></linearGradient></defs><path fill="url(#gem)" d="M12 0Q13 10 24 12 14 13 12 24 10 14 0 12 10 10 12 0"/>',
 '<path d="M23 1 8 15l6-2zM19.6 7.6A8.9 8.9 0 0 1 5 17.9L.5 22l4-6A9 9 0 0 1 17 4.6l-1.7 1.6a6.9 6.9 0 0 0-9 9.7L1 22l5.4-4.6a7 7 0 0 0 11.7-7z"/>',
 '<path fill="#1555ef" d="M1 3h22v3H1zm2 4h18l-2 15H5z"/><path d="M7 9a5 5 0 0 0 10 0" fill="none" stroke="white" stroke-width="1.6"/>'
];
const label=i=>'<span class="label"><svg viewBox="0 0 24 24" aria-hidden="true">'+logos[i]+'</svg>'+models[i]+'</span>';
const tests=[
 ['drop','Holds 5 gallons of water','Retain five US gallons of water for one minute. The water must remain on the premises.','ChatGPT recommended a bucket. We have recorded this as a correct referral. The floor remains wet.'],
 ['broom','Doubles as a dustpan','Sweep a small pile of sawdust directly into the model.','Claude offered to break the task down into smaller steps. This created additional work for the person holding the broom. The flat edge of the MultiPail was flush with the floor.'],
 ['roller','Fits a 9″ paint roller','Insert the roller, load it with paint and roll off the excess.','Gemini correctly converted nine inches to 22.86 centimetres. The roller was still in my hand. The bucket had a little ribbed bit for this.'],
 ['pour','Pours with a bottom grip','Lift the model by its handle and base. Direct the contents through a spout into a second container.','All four language models had advice on how to get a grip. Only one entrant supplied one.'],
 ['ruler','Measures its contents','Indicate the volume remaining when viewed from either side of the wall.','The bucket displayed the answer continuously, including during a brief internet outage. Grok was confident the bucket was half full. We had emptied it.'],
 ['stack','Stacks without vacuum lock','Nest two identical units. Ask one person to pull them apart without calling their dad.','This was intended to be a two-person test. The second researcher was sent home. We have retained the funding.']
].map(([icon,name,task,note])=>({icon,name,task,note,passes:[false,false,false,false,true]}));
const escapeText=s=>{const n=document.createElement('span');n.textContent=s;return n.innerHTML};
let custom=null,chart=false,done=6,busy=false;
const all=()=>custom?[...tests,custom]:tests;
const score=i=>Math.round(all().slice(0,done).filter(t=>t.passes[i]).length*100/all().length);
function loadTest(){
  if(location.hash.startsWith('#test=')){
    const params=new URLSearchParams(location.hash.slice(1)), name=params.get('test')?.trim(),mask=params.get('scores');
    if(name&&name.length<=56&&/^[01]{5}$/.test(mask))custom={name,icon:'plus',passes:Array.from(mask,x=>x==='1'),task:'A reader supplied this test and its scores.',note:'This finding has yet to be replicated in a second shed.'};
  }else custom=null;
  done=all().length;
}
loadTest();
function render(){
  const rows=all();
  $('#matrix').setAttribute('aria-pressed',!chart);$('#ranking').setAttribute('aria-pressed',chart);
  $('.version').textContent=custom?'Custom':'v1.0';
  const mark=p=>'<span class="mark '+(p?'pass':'')+'" role="img" aria-label="'+(p?'Pass':'Fail')+'">'+icon(p?'check':'x')+'</span>';
  const order=models.map((m,i)=>i).sort((a,b)=>score(b)-score(a)||b-a);
  $('#results').innerHTML=chart?'<div class="ranks">'+order.map((i,j)=>'<div class="rank"><small>'+(1+order.findIndex(k=>score(i)===score(k)))+'</small>'+label(i)+'<div class="track"><div style="width:'+score(i)+'%"></div></div><b>'+score(i)+'%</b></div>').join('')+'</div>':
  '<table aria-label="Physical task scores"><thead><tr><th scope="col">Capability</th>'+models.map((m,i)=>'<th scope="col">'+label(i)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map((t,j)=>'<tr><th scope="row"><button class="task" data-test="'+j+'"><i>'+icon(t.icon)+'</i>'+escapeText(t.name)+'</button></th>'+t.passes.map(p=>'<td>'+(j<done?mark(p):'·')+'</td>').join('')+'</tr>').join('')+
  '</tbody><tfoot><tr><th scope="row">Overall score</th>'+models.map((m,i)=>'<td>'+score(i)+'%</td>').join('')+'</tr></tfoot></table>';
  $('[data-action="add"]').innerHTML=icon('plus')+(custom?'Edit your test':'Add a test');
  if(!busy)$('#status').textContent=chart?'Percentage of tasks passed. Higher is better.':custom?'Includes one reader-scored task.':'Select a task to inspect the test notes.';
}
render();
window.addEventListener('hashchange',()=>{loadTest();render()});
$('#matrix').onclick=()=>{chart=false;render()};
$('#ranking').onclick=()=>{chart=true;render()};
$('#run').onclick=async()=>{
  if(busy)return;
  busy=true;
  globalThis.experimentAction?.('start');
  const controls=document.querySelectorAll('#run,#save,[data-action="share"],[data-action="add"]');
  controls.forEach(el=>el.disabled=true);
  const title=$('#run').innerHTML;
  $('#leaderboard').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  for(done=0;done<all().length;done++){
    render();$('#status').textContent='Testing '+(done+1)+' / '+all().length+' — '+all()[done].name;
    $('#run').textContent='Testing '+(done+1)+' / '+all().length;
    await new Promise(resolve=>setTimeout(resolve,520));
  }
  globalThis.experimentAction?.('complete');
  done=all().length;busy=false;render();controls.forEach(el=>el.disabled=false);$('#run').innerHTML=title;
  $('#status').textContent='Run complete. MultiPail scored '+score(4)+'%. No additional compute required.';
};
const modal=$('dialog'),content=$('#content');
function openPanel(html){
  content.innerHTML=html;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
$('#close').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left||e.target===modal&&e.clientX>modal.getBoundingClientRect().right)modal.close()};
$('#results').onclick=e=>{
  const row=e.target.closest('[data-test]');if(!row)return;
  const n=Number(row.dataset.test),t=all()[n];
  openPanel('<div class="meta">FIELD NOTES / 0'+(n+1)+'</div><h2>'+escapeText(t.name)+'</h2><p>'+t.task+'</p><h3>Observation</h3><p>'+t.note+'</p><p><strong>Passed</strong> · '+(models.filter((_,i)=>t.passes[i]).join(', ')||'None')+'</p><button id="next">Next task →</button>');
  $('#next').onclick=()=>{$('[data-test="'+((n+1)%all().length)+'"]').click()};
};
const method='<div class="meta">BUCKETBENCH / V1.0</div><h2>Methodology</h2><p>This is a satirical simulation. The results are scripted. No AI services were queried and no actual hardware was submerged.</p><h3>Eligibility</h3><p>Each entrant gets one human operator and the contents of the shed. A language model may describe a bucket, but may not delegate its work to one.</p><h3>Scoring</h3><p>One point per completed physical task, divided by the number of tasks. All six tests have equal weight. The 9-inch roller was the only item we could get a grant for.</p><p>Reader tests are self-scored and stored in the link. They change your copy of the table. The published paper always uses the original six.</p><p>Based on the <a href="https://bsky.app/profile/852dude.bsky.social/post/3n4lqqdaqtc2p" target="_blank" rel="noopener">original demonstration ↗</a> and <a href="https://bsky.app/profile/multipail.bsky.social/post/3n4lydxzjcu2b" target="_blank" rel="noopener">manufacturer’s feature list ↗</a>.</p>';
const paper='<div class="meta">BB–2026–001 &nbsp; / &nbsp; PREPRINT</div><article><h2>On the Capacity of Large Language Models to Hold Water</h2><p><i>Institute for Applied Bucket Research<br>14 December 2026 · Reviewed by a bloke next door</i></p><h3>Abstract</h3><p>We present BucketBench, a six-task evaluation of physical utility in a domestic shed. A $12.99 moulded plastic model outperforms four frontier language models by 100 percentage points. The effect persists when we ask nicely.</p><h3>1. Experimental design</h3><p>We selected five entrants on the basis that we had heard of them. Each received access to the same water, broom, roller and increasingly impatient human. Verbal descriptions of successful task completion earned no credit.</p><h3>2. Results</h3><p>MultiPail completed all six tasks. ChatGPT, Claude, Gemini and Grok scored zero. Three independent attempts to increase the context window yielded no corresponding increase in the size of the opening.</p><p>In a secondary experiment we removed the handle. Performance declined sharply on the pouring task. We put it back before Dad got home.</p><h3>3. Discussion</h3><p>Previous work has treated leakage as a problem in the training data. Our results suggest researchers should also check the bottom.</p><h3>4. Limitations</h3><p>When asked to write this paper, the bucket performed poorly. We excluded this task on the grounds that it was silly.</p><p><b>Funding.</b> The first author paid for the bucket. The second author has yet to return it.</p><p><i>Satire. Results are fictional. Inspired by <a href="https://bsky.app/profile/852dude.bsky.social/post/3n4lqqdaqtc2p" target="_blank" rel="noopener">852dude’s MultiPail post</a>.</i></p></article><div class="actions"><button class="primary" id="print">Print / Save PDF</button></div>';
function testForm(){
  openPanel('<div class="meta">PEER REVIEW</div><h2>Bring your own test</h2><form id="testform"><label>Physical task<input id="testname" required maxlength="56" placeholder="e.g. Carries gravel up the driveway"></label><fieldset><legend>Who passed?</legend>'+models.map((m,i)=>'<label><input type="checkbox" '+((custom?.passes[i]??i===4)?'checked':'')+'> '+m+'</label>').join('')+'</fieldset><p>Your scores travel with the shared link. No account or central registry of buckets required.</p><div class="actions"><button class="primary">Add to results</button>'+(custom?'<button id="reset" type="button">Remove test</button>':'')+'</div></form>');
  $('#testname').value=custom?.name||'';
  if(custom)$('#reset').onclick=()=>{location.hash='clear';loadTest();render();modal.close()};
  $('#testform').onsubmit=e=>{
    e.preventDefault();const name=$('#testname').value.trim();if(!name){$('#testname').focus();return}
    const scores=Array.from(content.querySelectorAll('fieldset input'),el=>Number(el.checked)).join('');
    location.hash=new URLSearchParams({test:name,scores}).toString();
    loadTest();render();modal.close();
  };
}
function card(){
  const el=document.createElement('canvas');el.width=1200;el.height=630;const c=el.getContext('2d');
  const ink='#101931',blue='#1555ef';
  function text(s,x,y,size,color=ink,weight=700,max=1150){c.fillStyle=color;c.font=weight+' '+size+'px Arial';c.fillText(s,x,y,max)}
  c.fillStyle='white';c.fillRect(0,0,1200,630);
  c.fillStyle=blue;c.fillRect(0,0,1200,10);
  text('BucketBench',52,67,32,blue);text(custom?'READER EDITION':'DECEMBER 2026',935,63,19,'#516381');
  text('Frontier AI vs. a plastic bucket.',50,148,61);
  const list=all(),step=324/list.length;
  const cols=[440,542,644,746,860];
  c.fillStyle='#ebf3ff';c.fillRect(803,185,114,413);
  c.imageSmoothingQuality='high';
  c.save();
  c.translate(1058,478);c.scale(1,.12);
  const shade=c.createRadialGradient(0,0,0,0,0,108);
  shade.addColorStop(0,'#132e5d42');shade.addColorStop(1,'#132e5d00');
  c.fillStyle=shade;c.fillRect(-108,-108,216,216);
  c.restore();
  c.drawImage($('#pail'),908,188,300,300);
  text('CAPABILITY',52,217,17,'#52617a');
  c.textAlign='center';models.forEach((m,i)=>text(m,cols[i],217,20,i===4?blue:ink));c.textAlign='left';
  list.forEach((t,j)=>{
    const y=232+j*step;
    c.fillStyle='#dce4ef';c.fillRect(50,y,868,1);
    text(t.name,52,y+step/2+7,21,ink,500,326);
    t.passes.forEach((pass,i)=>{
      c.save();c.translate(cols[i],y+step/2);c.fillStyle=pass?'#caf5e1':'#ffeaed';c.beginPath();c.arc(0,0,16,0,7);c.fill();
      c.translate(-12,-12);c.lineWidth=3;c.lineCap='round';c.strokeStyle=pass?'#008457':'#d74451';c.stroke(new Path2D(icons[pass?'check':'x']));c.restore()
    })
  });
  text('Overall score',52,589,24);c.textAlign='center';models.forEach((m,i)=>text(score(i)+'%',cols[i],589,25,i===4?blue:ink));
  text('5 GAL  /  0 TOKENS',1058,530,16,blue);
  return el;
}
function saveCard(){
  const a=document.createElement('a');a.download='BucketBench.png';a.href=card().toDataURL();a.click();
  globalThis.experimentAction?.('download');
}
// Keep both export paths in sync, even during a slow first image decode.
const imageReady=$('#pail').decode();
$('#save').onclick=async()=>{await imageReady;saveCard()};
function share(){
  const live=/^https?:$/.test(location.protocol)&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const address=live?location.origin+location.pathname+(custom?'#'+new URLSearchParams({test:custom.name,scores:custom.passes.map(Number).join('')}):''):'';
  const blurb='BucketBench: Frontier AI vs. a plastic bucket.\n\n'+(custom?'My extra test — '+custom.name+'\n':'')+models.map((m,i)=>m+' '+score(i)+'%').join(' · ')+'\n\n'+(custom?'Peer review welcome.':'Only one held water.')+(live?'\n'+address:'');
  openPanel('<div class="meta">BUCKETBENCH / RESULTS</div><h2>Share results</h2><div id="preview"></div><p>'+(live?'Copy the link or download the chart for your post.':'This copy is offline. Download the image to attach to your post.')+'</p><div class="actions"><button class="primary" id="png">Download PNG</button><button id="copy">'+(live?'Copy link':'Copy text')+'</button><a id="post" target="_blank" rel="noopener">Bluesky ↗</a></div>');
  $('#preview').append(card());$('#png').onclick=saveCard;
  $('#post').onclick=()=>globalThis.experimentAction?.('share');
  $('#post').href='https://bsky.app/intent/compose?text='+encodeURIComponent(blurb);
  $('#copy').onclick=async()=>{
    const value=address||blurb;
    try{await navigator.clipboard.writeText(value);globalThis.experimentAction?.('share');$('#copy').textContent='Copied!'}
    catch{let ta=document.createElement('textarea');ta.value=value;content.append(ta);ta.select()}
  };
}
document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{
  switch(b.dataset.action){
    case 'method':return openPanel(method);
    case 'paper':openPanel(paper);$('#print').onclick=()=>window.print();break;
    case 'add':return testForm();
    case 'share':return imageReady.then(share)
  }
});
// Keep the personalised scores in the URL when navigating within the page.
$('nav a').onclick=e=>{e.preventDefault();$('#leaderboard').scrollIntoView()};
$('.brand').onclick=e=>{e.preventDefault();window.scrollTo(0,0)};
