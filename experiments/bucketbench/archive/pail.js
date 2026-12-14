// Orthographic turntable. Project a tapered, flat-backed shell, flared spout,
// reinforcing ribs, markings and a hanging steel bail at the same azimuth.
function drawPail(c, angle=0, labels=true){
  const {sin,cos,PI,abs,max,min}=Math, tau=2*PI;
  const line=(pts,stroke,width=1,fill=null)=>{
    c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  };
  const grad=(x,y,a,b,stops)=>{
    const g=c.createLinearGradient(x,y,a,b);stops.forEach(([p,s])=>g.addColorStop(p,s));return g
  };
  const circle=(x,y,r,color)=>{c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()};
  const range=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  const project=(x,y,z)=>[x*cos(angle)+z*sin(angle),y*.967+(z*cos(angle)-x*sin(angle))*.255];
  function pt(t,y,extra=0){
    const radius=124-y*.082+extra;
    const offset=Math.atan2(sin(t-1.04),cos(t-1.04));
    const spout=max(0,1-abs(offset)/.36)**1.6*max(0,min(1,(-y-36)/95))*25;
    const z=max(-.74,cos(t));
    return project((radius+spout)*sin(t),y,(radius+spout)*z);
  }
  // Split the perimeter at the projected tangents.
  const ring=(y,r)=>range(240,x=>pt(tau*x,y,r)).slice(0,-1);
  function arc(y,r,front=true){
    const a=ring(y,r),xs=a.map(p=>p[0]),l=xs.indexOf(min(...xs)),h=xs.indexOf(max(...xs));
    const points=[];
    for(let i=l;i!==h;i=(i+(front?1:239))%240)points.push(a[i]);
    return points.concat([a[h]])
  }
  c.save();c.lineJoin='round';c.lineCap='round';
  c.save();c.translate(292,382);c.scale(1,.172);
  const shadow=c.createRadialGradient(0,0,4,0,0,153);
  shadow.addColorStop(0,'#12397146');shadow.addColorStop(.5,'#12397124');shadow.addColorStop(1,'#12397100');circle(0,0,154,shadow);c.restore();
  c.translate(300,205);c.rotate(.132);
  const blue=grad(-138,0,138,0,[[0,'#0142a6'],[.05,'#036bec'],[.115,'#278eff'],[.19,'#53abff'],[.26,'#2d96ff'],[.42,'#0a79fa'],[.64,'#0064ea'],[.83,'#0045bd'],[.91,'#003ba6'],[.97,'#0060d7'],[1,'#2497ff']]);
  const shine=grad(-140,0,144,0,[[0,'#317ee6'],[.21,'#c7f0ff'],[.53,'#79c9ff'],[.8,'#2985f8'],[1,'#75cbff']]);
  function band(top,bottom,r1,r2,paint,stroke=null){
    const a=arc(top,r1),b=arc(bottom,r2);
    line(a.concat(b.reverse()),stroke,.65,paint);
  }
  const wire=(u)=>project(145*sin(u),-83+110*cos(u),138*cos(u));
  function handle(front){
    const pts=range(170,f=>{const t=(f-.5)*PI;return [...wire(t),138*cos(t)*cos(angle)-145*sin(t)*sin(angle),t]});
    const visible=pts.filter(p=>front?p[2]>=0:p[2]<0);
    function segment(points,w){
      if(!points.length)return;
      line(points,'#102647',w+1);
      line(points,'#8597a8',w);
      line(points.map(([x,y])=>[x-.6,y-.8]),'#f2f7ff',w*.31);
    }
    for(const s of [-1,1])segment(visible.filter(p=>p[3]*s>=-.01),3.6);
    let grip=visible.filter(p=>abs(p[3])<.31);
    if(grip.length){
      line(grip,'#526276',15);line(grip,'#c0cddd',14);
      line(grip.map(([x,y])=>[x,y-1.7]),'#eef4ff',10);
      line(grip.map(([x,y])=>[x,y-4]),'#fff',3)
    }
  }
  handle(false);
  band(129,141,1,-1,blue,'#003b95');
  band(-133,136,0,0,blue);
  band(-98,136,0,0,grad(0,-69,0,165,[[0,'#00186f60'],[.26,'#03367800'],[.83,'#0042cd00'],[1,'#001c6c64']]));
  line(arc(135,0),shine,1.4);
  // Printed brand follows the surface, including its curvature.
  function print(text,y,size,theta,weight){
    c.save();c.font=weight+' '+size+'px Arial';c.textAlign='center';c.fillStyle='#fcfdff';
    const widths=Array.from(text,t=>c.measureText(t).width*.95);
    let x=-widths.reduce((a,b)=>a+b,0)/2;
    Array.from(text).forEach((letter,i)=>{
      const t=theta+(x+widths[i]/2)/(124-.082*y);x+=widths[i];
      const a=pt(t,y),b=pt(t+.01,y),d=pt(t,y-1);
      if(b[0]<=a[0])return;
      c.save();c.transform((b[0]-a[0])/1.17,(b[1]-a[1])/1.17,a[0]-d[0],a[1]-d[1],...a);c.fillText(letter,0,0);c.restore()
    });c.restore()
  }
  print('MultiPail',94,39,-.12,900);
  print('EDGE CONCEPTS',109,9,-.05,700);
  for(let t of [1.05,-1.32,2.7]){
    for(let i=0;i<25;i++){
      const y=118-i*7;
      const a=pt(t,y),b=pt(t+(i%4?.078:.16),y);
      if(b[0]>a[0])line([a,b],'#d3eaffb0',i%4?1:1.8);
    }
  }
  for(let [y,h] of [[-75,6],[-95,5],[-119,5],[-136,8]]){
    band(y+h-1,y+h+5,4,0,'#00348399');
    band(y,y+h,6,6,blue,'#0752b5');line(arc(y,6),shine,2.3);
    line(arc(y+h,6),'#042f8855',1.6)
  }
  for(let sign of [-1,1]){
    const t=sign*PI/2;
    if(cos(t+angle)<-.2)continue;
    const a=pt(t,-84,10);
    line([pt(t-.11,-119,6),pt(t-.11,-71,6),pt(t+.11,-71,6),pt(t+.11,-119,6)],'#0c5ec7',1,blue);
    circle(...a,10,'#0349b1');circle(...a,7,'#248afe');circle(...a,4,'#12365e')
  }
  // Inside wall and chevron roller ribs, clipped to the mouth.
  line(ring(-136,6),'#0f68ce',1,shine);
  line(ring(-136,-1),null,1,grad(-138,-135,134,-108,[[0,'#0055cd'],[.18,'#003396'],[.48,'#0046ba'],[.86,'#278cff'],[1,'#0051bd']]));
  c.save();c.clip();
  for(let j=0;j<9;j++){
    const y=-133+10*j;
    const ridge=[project(-80,y,-97),project(0,y+16,-97),project(80,y,-97)];
    line(ridge,'#00368c',5);line(ridge.map(([x,y])=>[x,y-2]),'#419eff',2.4)
  }
  c.restore();line(arc(-136,6),shine,2.5);line(arc(-136,-1),'#bceaff',1);
  handle(true);
  c.restore();
  if(!labels)return;
  function leader(text,x,y,a,b,align){
    const side=align==='right'?-1:1;
    c.save();c.font='600 13px Menlo, monospace';c.textAlign=align;c.fillStyle='#305ea4';
    c.fillText(text,x,y-7);
    line([[x,y],[a-32*side,y],[a,b]],'#7195cc',1.25);
    circle(a,b,5,'white');circle(a,b,3,'#1555ef');c.restore()
  }
  leader('5 US GAL',19,124,218,157,'left');
  leader('0 TOKENS',579,251,391,285,'right');
}
const pail=document.querySelector('#pail');
let rotation=0,drag=null,spinFrame=0;
function turn(a){
  rotation=a;
  const c=pail.getContext('2d');c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,600,450);drawPail(c,a)
}
turn(0);
pail.onpointerdown=e=>{cancelAnimationFrame(spinFrame);drag=[e.clientX,rotation];pail.setPointerCapture(e.pointerId)};
pail.onpointermove=e=>{if(drag)turn(drag[1]+(e.clientX-drag[0])*8/pail.clientWidth)};
pail.onlostpointercapture=()=>drag=null;
pail.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();cancelAnimationFrame(spinFrame);turn(e.key==='Home'?0:rotation+(e.key==='ArrowLeft'?-.25:.25))}};
document.querySelector('#spin').onclick=()=>{
  cancelAnimationFrame(spinFrame);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return turn(rotation+Math.PI/2);
  const start=performance.now(),a=rotation;
  function frame(t){let f=Math.min(1,Math.max(0,t-start)/1250);turn(a+Math.PI*(1-Math.cos(f*Math.PI)));if(f<1)spinFrame=requestAnimationFrame(frame)}
  spinFrame=requestAnimationFrame(frame)
};
