'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.join(__dirname, '../dist');
const sandbox = {window:{}};
for (const file of ['flight.js','models.js','renderer.js','sound.js','arcade.js']) {
  const script = new vm.Script(fs.readFileSync(path.join(base,file),'utf8'),{filename:file});
  if (file==='flight.js') script.runInNewContext(sandbox);
}
const {Flight,makeCourse,pose,DT,END} = sandbox.window.Godbelly;
const noop = {x:0,y:0,boost:false};
function until(game,stop,input=()=>noop,limit=9000) {
  for(let i=0;i<limit;i++){
    if(stop())return;
    game.step(DT,input());
  }
  assert.fail('Flight did not reach the expected state. Mode '+game.mode+', distance '+game.state.z);
}
function timeline() {
  const events=[];
  const game=new Flight(472,e=>events.push(e.type));
  game.course=[
    {id:1,kind:'ring',z:61,x:-2.8,y:0,pair:1},
    {id:2,kind:'ring',z:61,x:2.8,y:0,pair:1}
  ];
  const left=()=>({...noop,target:{x:-2.8,y:0}}),right=()=>({...noop,target:{x:2.8,y:0}});
  until(game,()=>game.state.z>=66,left);
  assert.equal(game.state.rings,1);
  assert.equal(game.state.pairs,0);
  assert.equal(game.startRewind(),true);
  until(game,()=>game.mode==='play');
  assert(game.state.z<22);
  assert.equal(game.state.rings,0);
  assert.equal(game.charges,1);
  until(game,()=>game.state.z>=66,right);
  assert.equal(game.state.rings,2);
  assert.equal(game.state.echoRings,1);
  assert.equal(game.state.pairs,1);
  assert.equal(game.refill,1);
  assert.equal(game.state.score,795);
  assert(events.includes('duet'));
  console.log('PASS rewind cancels previous scoring and makes a second, collectible flight line.');
}
const routeIndex=process.argv.indexOf('--route');
if(!process.argv.includes('--impacts')&&routeIndex<0)timeline();
if(process.argv.includes('--timeline'))process.exit(0);
if(routeIndex<0) {
  const game=new Flight(11);
  game.course=[{id:1,kind:'spore',z:28,x:0,y:0,phase:0,r:.8,drift:0}];
  until(game,()=>game.state.z>30);
  assert.equal(game.state.hp,2);
  assert(game.startRewind());until(game,()=>game.mode==='play');
  assert.equal(game.state.hp,3);
  until(game,()=>game.state.z>30,()=>({...noop,boost:true}));
  assert.equal(game.state.hp,3);assert.equal(game.state.smashes,1);
  const doomed=new Flight(12);
  doomed.course=[{id:1,kind:'spore',z:22,x:0,y:0,phase:0,r:1,drift:0}];
  doomed.state.hp=1;doomed.history=[];doomed.remember();
  until(doomed,()=>doomed.mode==='critical');
  assert(doomed.startRewind());until(doomed,()=>doomed.mode==='play');
  assert.equal(doomed.state.hp,1);
  console.log('PASS boost breaks a spore, rewind repairs a collision and rescues a breached hull.');
}
if(process.argv.includes('--impacts'))process.exit(0);
if(routeIndex<0) {
  const game=new Flight(13);
  game.course=game.course.filter(e=>e.kind==='moon').map(e=>({...e,x:4.4,y:2.9}));
  until(game,()=>game.mode==='lost');
  assert.match(game.reason,/orbit/);
  console.log('PASS missing the final lunar intercept ends the heist.');
}
for(const seed of routeIndex<0?[31,9303,15790,1984,4294967295]:[Number(process.argv[routeIndex+1])]) {
  const stages=[0];
  const impacts=[];
  const game=new Flight(seed,e=>{
    if(e.type==='chapter')stages.push(e.index);
    if(e.type==='hit')impacts.push([Math.floor(e.z),Number(e.x.toFixed(1)),Number(e.y.toFixed(1))]);
  });
  function pilot() {
    const s=game.state;
    const next=game.course.find(e=>e.z>s.z+.01 && (e.kind!=='moon'||!s.cargo));
    if(!next)return noop;
    const p=pose(next,s.time+(next.z-s.z)/s.speed);
    const spore=game.course.find(e=>e.kind==='spore'&&e.z>s.z&&e.z-s.z<9);
    const boost=!!spore&&s.boost>12;
    if(next.kind==='spore')return {...noop,target:{x:s.x<p.x?-4.2:4.2,y:s.y<p.y?-3:3},boost};
    if(next.kind==='valve'){
      const nx=-Math.sin(p.a),ny=Math.cos(p.a);
      const side=nx*s.x+ny*s.y>=next.offset?1:-1;
      return {...noop,target:{x:side*nx*4.2,y:side*ny*3.2}};
    }
    return {...noop,target:p,boost};
  }
  until(game,()=>game.mode==='won'||game.mode==='lost',pilot);
  assert.equal(game.mode,'won','route '+seed+' / '+game.reason+' / impacts '+JSON.stringify(impacts));
  assert.equal(game.state.z,END);assert.equal(game.state.cargo,true);
  assert.deepEqual(stages,[0,1,2,3]);
  assert(game.state.score>5000);
  assert.deepEqual(makeCourse(seed),makeCourse(seed));
  console.log('PASS complete four-organ heist on route '+seed+', score '+game.state.score+'.');
}
