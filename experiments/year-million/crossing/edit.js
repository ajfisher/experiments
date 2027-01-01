// One Metre. All camera marks are timed to the 24 fps negative.
const film = {
  width:1920, height:816, fps:24, duration:45,
  title:'The Other Hand — One Metre',
  credit:'After Damien Broderick’s introduction to Year Million',
  shots:[
    [0,'clasp'], [4.5,'first'], [14,'forty'], [22,'walk'], [29.5,'shell'],
    [31.5,'cord'], [33,'road'], [38.5,'home'], [41,'palm']
  ],
  cues:[
    [1.1,4.35,'','One long squeeze.',.5,.88],
    [5.5,9.1,'','Your parent passes it to theirs.',.5,.88],
    [10.1,13.9,'ONE METRE','One generation. About twenty-five years.',.5,.89],
    [17.2,21.95,'FORTY METRES','You could walk a thousand years in half a minute.',.5,.89],
    [27.9,31.45,'','Who taught her to thread that shell?',.5,.89],
    [34.65,38.45,'FORTY KILOMETRES','Forty thousand generations. A million years.',.5,.89],
    [41,44.96,'','Your right hand is still open.',.752,.493]
  ],
  proofs:[1.8,3.4,4.5,6,7.5,9,11.4,13.9,14,16,18,19.5,21.9,22,23.7,25.8,27.5,28.5,29.45,
          30.5,31.5,32,32.6,33,33.5,34.5,35,36,38,38.75,39.5,40.5,42.5]
}

// The photographic rail visits samples from the line. Only the cranes
// are a literal map of the number of metres between people.
const tracks = {
  first:[
    [0,-.5,13,101,-2],[.122,-.555,19,112,-4],[.216,-1.05,48,170,-6],
    [.29,-1.48,29,133,-5],[.36,-1.53,52,150,-3],
    [.51,-1.77,137,312,-6],[.67,-2.19,182,191,-9],
    [.86,-3.03,139,310,-3],[1,-3.55,63,179,2]
  ],
  walk:[
    [0,-4.67,110,275,-8],[.16,-6.55,174,206,-6],[.29,-8.16,162,234,2],
    [.465,-11.76,132,309,6],[.70,-15.47,128,308,-7],
    [.83,-17.35,154,246,-6],[.92,-17.89,190,174,-2],[1,-17.965,148,110,0]
  ],
  home:[
    [0,-17.96,150,124,0],[.14,-16.8,138,296,4],[.58,-3.3,133,310,9],
    [.805,-.14,190,192,3],[1,0,199,149,0]
  ]
}

function shotAt(t) {
  const i = film.shots.findLastIndex(([start])=>t>=start)
  const [start,name] = film.shots[i]
  const end = film.shots[i+1]?.[0] ?? film.duration
  return {name,start,end,u:(t-start)/(end-start)}
}

function ease(u) {
  const v = Math.max(0,Math.min(1,u))
  return v*v*(3-2*v)
}

// Position, aim and tilt. The two cranes meet in the same overhead shot,
// with forty figures and their shadows in the middle of the frame.
function crane(u,name) {
  const join=1.38+42.1
  if (name==='forty') {
    const a=ease(u), rise=ease((u-.22)/.78)
    const aim=-5-14.5*(1-(1-u)**2)
    return [aim+9*(1-a),1.38+42.1*rise**1.5+1.25*u*(1-u),
      8+11*Math.sin(Math.PI*u)**1.42-2*u,aim,.98*(1-rise),2.5*rise]
  }
  const lift = ease(u/.612)
  const h = join*(36200/join)**lift
  const x = -19.5-(h-join)*(19980.5/(36200-join))
  return [x,h,6+h*.034*lift,x,0,2.5*(1-lift)]
}

// A shared displacement per clasp. Hands lead, elbows follow, then the
// small weight shift reaches the shoulder. Travel speeds up in the wide.
const relay = `
  float grip=floor(world.x/160.)+.5;
  float delay=clock-4.89+1.92*(grip+.5);
  if(clock>22.)delay=clock-21.45+.46*(grip+4.5);
  float wide=exp(-pow(abs(delay-.45)*2.45,2.));
  float shortBeat=exp(-pow(abs(delay-1.36)*5.5,2.));
  float lift=(wide+.83*shortBeat)*body.z;
  world.y+=lift*10.5;
  world.z+=lift*4.2;
  float reply=clock-5.86+1.92*floor(world.x/160.+.5);
  float shrug=exp(-pow(abs(reply)*2.,2.))*body.x;
  world.y+=2.9*shrug;
  world.z+=3.3*shrug;
`
// At the transition from the mill to today the camera comes within
// inches of two adjacent plates. Keep every finger from the mill and
// let the modern coat meet the wrist along the lower edge of its cuff.
const cuff = `
  if(centre==-480. && edge>180.){
    float above=265.-315.*(1.-st.y);
    band=1.5;
    r=edge-240.-mix(14.5,0.,smoothstep(6.,27.,above));
    r+=max(0.,-above-10.)*.33;
  }
  if(centre==0. && edge< -180.){
    float above=273.-315.*(1.-st.y);
    band=1.5;
    float dx=edge+240.;
    float rim=above-5.-.016*(dx-4.)*(dx-4.);
    l=min(dx+2.,max(rim,dx-21.));
  }
`
const gesture = `
  float hand=floor(modelMatrix[3].x+p.x)+.5;
  float delay=clock-13.8+.155*(hand+4.5);
  float side=abs(fract(p.x)-.5);
  float joint=(1.-smoothstep(.06,.22,side))*(1.-smoothstep(.13,.51,abs(p.y-.88)));
  float lift=exp(-pow(abs(delay-.39)*3.6,2.))+.78*exp(-pow(abs(delay-1.14)*7.2,2.));
  p.y+=.115*joint*lift;
  p.z+=.038*joint*lift;
`

if (typeof module!=='undefined') module.exports={film,tracks,crane,shotAt}
else Object.assign(moves,tracks)
