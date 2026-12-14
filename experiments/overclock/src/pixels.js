// OVERCLOCK • bars 08–23. A little software rasteriser, then a trip over the Yarra.
// The only persistent state is artwork. Every motion is a function of song time.
var drawPixels = (() => {
  'use strict';
  const W = 480, H = 270, TAU = 2 * Math.PI;
  const {sin, cos, floor, round, sqrt, abs, min, max, exp} = Math;
  const ink = '#100b28', cream = '#ffeff5', pink = '#ff5e9a', orange = '#ff825e', mint = '#5effa9';
  const fract = x => x - floor(x);
  const mod = (x, n) => x - floor(x/n)*n;
  function smooth(lo, hi, x) {
    x = max(0, min(1, (x-lo)/(hi-lo)));
    return x*x*(3-2*x);
  }
  function random(seed) {
    return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  }
  function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    return c;
  }
  function rect(c, col, x, y, w, h) {
    c.fillStyle = col;
    c.fillRect(round(x), round(y), round(w), round(h));
  }
  function line(c, col, x, y, u, v) {
    const n = max(1, abs(round(u-x)), abs(round(v-y)));
    c.fillStyle = col;
    for (let i = 0; i <= n; i++) c.fillRect(round(x+(u-x)*i/n), round(y+(v-y)*i/n), 1, 1);
  }
  function span(c, col, pts) {
    // Even–odd, integer scan conversion. Used for sprite hulls and the chrome die.
    const ys = pts.filter((_,i) => i&1);
    c.fillStyle = col;
    for (let y = min(...ys); y < max(...ys); y++) {
      const xs = [];
      for (let i=0,j=pts.length-2; i<pts.length; j=i, i+=2) {
        const y0=pts[i+1], y1=pts[j+1];
        if ((y0>y)!==(y1>y)) xs.push(round(pts[i]+(pts[j]-pts[i])*(y+.5-y0)/(y1-y0)));
      }
      xs.sort((a,b) => a-b);
      for (let k=1; k<xs.length; k+=2) c.fillRect(xs[k-1], y, xs[k]-xs[k-1], 1);
    }
  }
  function ramp(c, y, h, colors) {
    const g = c.createLinearGradient(0, y, 0, y+h);
    colors.forEach((col, i) => g.addColorStop(i/(colors.length-1), col));
    return g;
  }
  function flare(c, x, y, n) {
    if (n<1) return;
    rect(c, '#ffbdcc', x-n, y, 2*n+1, 1);
    rect(c, '#ffbdcc', x, y-n, 1, 2*n+1);
    rect(c, '#fff', x-1, y-1, 3, 3);
  }

  // Hand-cut italic caps. Bake the mask, outline, extrusion and bevel information
  // once, then move an artificial horizon and specular streaks across the faces.
  const caps = {
    O:[11, [0,3, 3,0, 9,0, 11,2, 11,13, 8,16, 2,16, 0,14], [3,4, 4,3, 8,3, 8,12, 7,13, 3,13]],
    V:[11, [0,0, 3,0, 5,11, 6,11, 8,0, 11,0, 8,16, 3,16]],
    E:[10, [0,0, 10,0, 9,3, 3,3, 3,6, 9,6, 8,9, 3,9, 3,13, 10,13, 9,16, 0,16]],
    R:[11, [0,0, 9,0, 11,2, 11,8, 8,10, 11,16, 7,16, 4,10, 3,10, 3,16, 0,16], [3,3, 7,3, 8,4, 8,6, 7,7, 3,7]],
    C:[10, [0,3, 3,0, 10,0, 9,3, 4,3, 3,4, 3,13, 10,13, 9,16, 2,16, 0,14]],
    L:[9,  [0,0, 3,0, 3,13, 9,13, 8,16, 0,16]],
    K:[11, [0,0, 3,0, 3,6, 4,6, 7,0, 11,0, 6,8, 11,16, 7,16, 4,10, 3,10, 3,16, 0,16]]
  };
  function chrome() {
    const w=448, h=84, c=surface(w,h);
    let left=10;
    for (const letter of 'OVERCLOCK') {
      const [size, outside, hole] = caps[letter];
      const cut = pts => span(c, '#fff', pts.map((p,i) => i&1 ? 6+p*4 : left+p*4+16-pts[i+1]));
      cut(outside);
      if (hole) {
        c.globalCompositeOperation = 'destination-out';
        cut(hole);
        c.globalCompositeOperation = 'source-over';
      }
      left+=(size+1)*4;
    }
    const pixels=c.getImageData(0,0,w,h), mask=new Uint32Array(pixels.data.buffer);
    const relief = new Uint8Array(w*h);
    for (let i=0; i<mask.length; i++) {
      if (mask[i]) {
        relief[i] = !mask[i-w] || !mask[i-1] ? 1 :
          !mask[i+w] || !mask[i+1] ? 2 :
          !mask[i-w*2] || !mask[i-2] ? 3 :
          !mask[i+w*3] || !mask[i+3] ? 4 : 5;
      } else {
        for (let j=0; j<=8; j++) {
          const k=i-j*w+(j>>1);
          if (mask[k] || mask[k-1] || mask[k+1] || mask[k+w] || mask[k-w]) {
            relief[i]= j<2 ? 6 : j>6 ? 7 : 8;
            break;
          }
        }
      }
    }
    const swatch=surface(64,1), g=swatch.createLinearGradient(0,0,64,0);
    for (const [y,col] of [[0,'#fff'],[3,'#ffd4ed'],[7,'#9fa6f6'],[13,'#494ab0'],[22,'#9b9eef'],[29,'#e5edff'],[32,'#fff'],
       [33,'#180f43'],[35,'#540f52'],[41,'#df306b'],[48,orange],[54,'#ffdfb3'],[57,'#fff7d8'],[62,pink],[64,'#d8296c']]) g.addColorStop(y/64,col);
    rect(swatch,g,0,0,64,1);
    const lut=swatch.getImageData(0,0,64,1).data;
    return (b,mx,my) => {
      const edge=round(560*fract(b/8)-58+55*mx);
      const wobble=round(3*sin(b*.7)+2*my);
      const data=pixels.data;
      for (let y=0,i=0; y<h; y++) {
        const k=max(0,min(63,y-6+wobble))*4;
        for (let x=0; x<w; x++,i++) {
          const id=relief[i];
          if (!id) { mask[i]=0; continue; }
          const ray=abs(x+(y>>1)-edge);
          const shine=ray<5 ? 140 : ray<19 ? 51 : ray>=26 && ray<30 ? 36 : 0;
          const v=id===1 ? 220 : id===2 ? -104 : id===3 ? 64 : id===4 ? -48 : 0;
          const shade=shine+v;
          const rib=(x+y)%12<4 ? 24 : 0;
          data[i*4]   = id>=6 ? (id===6 ? 30 : id===7 ? 241 : 91+rib) : lut[k]+shade;
          data[i*4+1] = id>=6 ? (id===6 ? 12 : id===7 ? 57 : 25+rib) : lut[k+1]+shade;
          data[i*4+2] = id>=6 ? (id===6 ? 68 : id===7 ? 127 : 103+rib) : lut[k+2]+shade;
          data[i*4+3] = 255;
        }
      }
      c.putImageData(pixels,0,0);
      return c.canvas;
    };
  }

  const glyphs = {
    A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',
    F:'1f10101e101010',G:'0f10101711110e',H:'1111111f111111',I:'0e04040404040e',J:'0702020212120c',
    K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',
    P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',
    U:'1111111111110e',V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',Y:'11110a04040404',
    Z:'1f01020408101f',"'":'04040800000000','!':'04040404040004','.':'00000000000606','*':'04150e1f0e1504'
  };
  function font() {
    const f={};
    for (const key in glyphs) {
      const c=surface(16,23);
      const g=ramp(c,0,21,key==='*' ? [cream,mint,'#54b4cf'] : ['#fff',cream,'#ffd7a8',orange]);
      const bits=glyphs[key].match(/../g).map(hex=>parseInt(hex,16));
      for (const d of [2,0]) for (let y=0;y<7;y++) for (let x=0;x<5;x++) {
        if (bits[y]&(16>>x)) rect(c,d?'#942263':g,3*x+d/2,3*y+d,3,3);
      }
      f[key]=c.canvas;
    }
    return f;
  }
  function sphere() {
    const c=surface(40,40);
    const env=['#faf1ff','#afbafb','#7f79e3','#6256c0','#5142a1','#5446ad','#9b89e4','#cecbfa','#fff',
      '#ffede4','#271451','#75185d','#bf1d69','#f43d77',orange,'#ffc083','#fff7c6',pink,'#931c63'];
    for(let v=-20; v<20; v++) for(let u=-20; u<20; u++) {
      const x=(u+.5)/20, y=(v+.5)/20, z2=1-x*x-y*y;
      if(z2<=0) continue;
      const k=round(9+9*y*2*sqrt(z2));
      const h=(x+.4)**2+(y+.47)**2;
      rect(c,z2<.04 ? cream : z2<.1 ? '#471459' : h<.019 ? '#fff' : h<.055 ? '#ffddfc' : env[k],20+u,20+v,1,1);
    }
    return c.canvas;
  }
  function plasma() {
    const w=240,h=135,c=surface(w,h), buf=c.createImageData(w,h);
    const f=new Uint32Array(buf.data.buffer), s=new Int16Array(512), r=new Int16Array(w*h);
    const pal=surface(1,256);
    rect(pal,ramp(pal,0,256,['#170d35','#622271','#d22a78','#ff825e','#892671','#55228e','#263384','#45267e','#170d35']),0,0,1,256);
    const lut=new Uint32Array(pal.getImageData(0,0,1,256).data.buffer);
    for(let i=0;i<512;i++) s[i]=round(48*sin(i*TAU/512));
    for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i++) r[i]=round(7*Math.hypot(x-110,y-61));
    return (b,mx,my) => {
      const a=round(35*b+60*mx), d=round(51*b+60*my);
      for(let y=0,i=0;y<h;y++) {
        const cy=s[(y*8+a)&511], wiggle=s[(y*4-d)&511];
        for(let x=0;x<w;x++,i++) {
          const j=s[(x*5+wiggle+a)&511]+cy+s[(7*(x+y)-d)&511]+s[(r[i]-a)&511];
          f[i]=lut[(j+d)&255];
        }
      }
      c.putImageData(buf,0,0);
      return c.canvas;
    };
  }
  let demo;
  function amiga(c,b,mx,my,boost) {
    if (!demo) demo={logo:chrome(), ball:sphere(), type:font(), plasma:plasma()};
    const pop=exp(-fract(b)*6), chaos=smooth(9,16,b), fly=smooth(24,30,b);
    const open=smooth(0,3,b), up=smooth(2,5,b);
    rect(c,'#09071c',0,0,W,H);
    if (chaos>0) {
      c.globalAlpha=.76*chaos;
      c.drawImage(demo.plasma(b,mx,my),0,0,W,H);
      c.globalAlpha=1;
    }
    for (let i=0; i<150; i++) {
      const x=mod(i*37.3-b*(2+i%11)+mx*16,490)-5;
      const y=mod(i*i*21.3+my*12,270);
      rect(c,['#793579','#924d9b','#ff9bc0',cream][i%4],x,y,1+(i%4===3)+boost*6,1);
    }
    if (b<3) {
      for (let i=0; i<W; i+=4) rect(c,b<.5?cream:pink,i,135+sin(i*.047+b*3)*26*(1-open),2,2);
    }
    const horizon=round(154+my*4+sin(b)*3);
    if (up>0) {
      const depth=round(60*up);
      rect(c,'#301345',0,horizon,W,depth);
      for(let j=1; j<depth; j++) {
        const z=93/(j+4)-b*.9, width=(j+4)*1.04;
        const start=mod(240+(mx*50+sin(b*.5)*54)*j/60+(floor(z)&1)*width,2*width);
        c.fillStyle=['#6e205e','#942467','#b93276','#e94283'][min(3,j>>4)];
        for(let x=start-2*width; x<W; x+=2*width) c.fillRect(round(x),horizon+j,round(x+width)-round(x),1);
      }
      rect(c,pink,0,horizon,W,1);
    }
    // Copper list: split from a single scanline into two independently phased ribbons.
    const bars=[['#a01d52','#ff4283','#fff2ed','#ff9dc0','#d22a62','#7e1657','#411443'],
                ['#932254',orange,'#fff4cb','#ffae65','#f34c54','#811254','#3f1141'],
                ['#393799','#8987ff','#fff','#d5cfff','#6b63d7','#472b98','#1b103b']];
    for(let i=0;i<10;i++) {
      const phase=b*1.45+i*.35;
      const y=round(135+(sin(phase)*(84-49*up)+(i<5?-83:23)*up+my*9)*open);
      if (b<.18+i*.07) continue;
      bars[i%3].forEach((col,j)=>rect(c,b<.5?cream:col,0,y+j-3,W,1));
    }
    // A line of bouncing balls uncoils into a helix around the wordmark.
    const balls=[];
    for(let i=0;i<10;i++) {
      const phi=TAU*i/10+b*1.43;
      const blend=smooth(11,15,b), depth=sin(phi);
      const bounce=abs(sin(Math.PI*b*.5+i*.45));
      const x=(1-blend)*(31+i*46)+(240+mx*18+(186+boost*18)*cos(phi))*blend;
      const y=(1-blend)*(184-50*bounce)+(108+78*sin(phi*2+b*.5)+my*13)*blend;
      const size=round((27+blend*10*depth+2*pop)*smooth(3+i*.15,4+i*.15,b)*(1-fly));
      if(size<2) continue;
      if(blend<.5) rect(c,'#29123d',x-12,196,24,3);
      balls.push({x,y,size, back:blend>.5 && depth<0});
    }
    function bounce(back) {
      for(const p of balls) if(p.back===back)
        c.drawImage(demo.ball,round(p.x-p.size/2),round(p.y-p.size/2),p.size,p.size);
    }
    bounce(true);
    if(b>1 && b<30) {
      const logo=demo.logo(b,mx,my);
      const x=round(16+mx*11);
      const y=round(94+41*(1-up)+my*9+4*sin(1.1*b)-pop*3)-42;
      const amp=(3+chaos*12+boost*7)*smooth(3.9,4.7,b)*(1-smooth(23,25,b));
      if (b<3.9 || b>=25) {
        for(let j=0; j<84; j+=2) {
          const drift=1-smooth(1+j*.014,2.7+j*.014,b)+smooth(25+j*.017,28+j*.017,b);
          const dx=(j&2 ? 1:-1)*round(drift*485);
          c.drawImage(logo,0,j,448,2,x+dx,y+j,448,2);
        }
      } else {
        const wave=j => round(amp*sin(j*.021+b*1.7));
        for(let j=0; j<448; j+=2) c.drawImage(logo,j,0,2,84,x+j,y+wave(j),2,84);
        const k=[40,175,323,434][floor(b)%4];
        flare(c,x+k,y+wave(k)+6,round(8*exp(-fract(b)*4)));
      }
    }
    bounce(false);
    const band=round(270-63*up*(1-smooth(27,29,b)));
    rect(c,'#100826',0,band,W,68);
    for(let i=0; i<7; i++) {
      rect(c,bars[1][i],0,band+i,W,1);
      rect(c,bars[0][i],0,band+56+i,W,1);
    }
    const txt="G'DAY FROM MELBOURNE  *  GREETS TO THE CREWS ACROSS THE DITCH AND BEYOND!";
    const ox=round(W-(b-3)*(W+txt.length*18)/24);
    for(let i=0; i<txt.length; i++) {
      const x=ox+i*18;
      if(x>-18 && x<W && demo.type[txt[i]]) c.drawImage(demo.type[txt[i]],x,band+20+round(10*sin(x*.03+b*1.5)));
    }
  }

  // Second movement. Painted, repeating planes have different lengths so the
  // waterfront never loops. Draw the skyline once per frame, then sample its
  // scanlines backwards to make all the building lights dance on the water.
  const art={};
  function repeat(c, tile, x, y) {
    for(let j=-mod(round(x),tile.width); j<W; j+=tile.width) c.drawImage(tile,j,round(y));
  }
  function sunset() {
    const sky=surface(W,244);
    rect(sky,ramp(sky,0,228,['#191141','#372060','#76317e','#cb477d','#ff746a','#ffbb7a','#ffb170']),0,0,W,244);
    const sun=surface(276,276), glow=sun.createRadialGradient(138,138,47,138,138,137);
    glow.addColorStop(0,'#ff9b51aa');
    glow.addColorStop(1,'#ff7b4300');
    rect(sun,glow,0,0,276,276);
    const hot=ramp(sun,83,110,['#fffcdf','#ffde98','#ff9761','#ff536d','#ed2c79']);
    for(let y=-54; y<=54; y++) {
      if (y>0 && y%10 < 1+floor(y/11)) continue;
      const x=round(sqrt(54*54-y*y));
      rect(sun, hot, 138-x, 138+y, 2*x+1, 1);
    }
    art.sky=sky.canvas;
    art.sun=sun.canvas;
    const r=random(23), c=surface(830,210);
    for(let i=0; i<33; i++) {
      const x=round(830*r()), y=round(6+151*r()), w=round(22+r()*83);
      const light=y>95;
      const col=light ? '#ee6577' : '#963169', rim=light ? '#ff9f74' : '#e95578';
      // Scalloped undersides and little disconnected streamers pick up the sunset.
      for(let k=0; k<7; k++) {
        const px=round(x+w*r()), rad=round(3+13*r());
        for(let j=0; j<rad; j++) {
          const dx=round(sqrt(rad*rad-j*j)*1.5);
          rect(c,j<2?rim:col,px-dx,y-j,dx*2,1);
        }
      }
      for(let j=0;j<5;j++) rect(c,j%2?rim:col,x-15+80*r(),y+8*r(),5+r()*w,1);
    }
    art.cloud=c.canvas;
    const m=surface(907,90);
    for(let layer=0; layer<2; layer++) {
      let a=0, b=0;
      for(let x=0;x<907;x++) {
        a=.88*a+(r()-.5)*2;
        b=.75*b+(r()-.5)*2;
        const t=TAU*x/907;
        const h=round(40-15*layer+9*sin(t*5+layer)+8*cos(t*9)+5*sin(t*14)+2*sin(t*26)+a+b);
        rect(m, layer?'#b23e6a':'#e65a6b',x,90-h,1,h);
        if (a+b>0) rect(m, layer?'#d64c68':'#fa7a69',x,90-h,1,1+abs(a+b));
      }
    }
    art.ridge=m.canvas;
  }
  function waterfront(near) {
    const w=near?1553:871,h=170,c=surface(w,h),r=random(near?173:722);
    const rim=near?'#f24c76':'#ff896c';
    const lamps=[pink,orange,'#ffd58a','#fd9bbc','#bc4b85','#8162bf',mint];
    function tower(x, roof, width, col, side, feature) {
      const face=round(width*.62);
      rect(c,col,x,h-roof,width,roof);
      rect(c,side,x+face,h-roof,width-face,roof);
      rect(c,rim,x,h-roof,width,1);
      rect(c,rim,x+width-1,h-roof,1,roof);
      const n=round(r()*4);
      for(let j=1; j<face; j+=3) {
        for(let v=4; v<roof-2; v+=4) {
          if (v%28===0 && n===1) rect(c,side,x+j,h-roof+v,3,2);
          if (r()<.26) rect(c,lamps[floor(r()*6)],x+j,h-roof+v,2,1);
          if (n===0) rect(c,side,x+j,h-roof+v-2,1,4);
        }
      }
      for(let y=4; y<roof-2; y+=4) {
        if (n%2===0 || r()<.55) rect(c,col,x+face,h-roof+y,width-face-1,1);
        if (r()<.16) rect(c,lamps[floor(r()*5)],x+face+1,h-roof+y,width-face-3,1);
      }
      if(roof>35 || feature) {
        const p=round(x+width*.58);
        rect(c,col,x+2,h-roof-3,face-1,3);
        rect(c,side,p,h-roof-13,1,14);
        rect(c,cream,p,h-roof-14,1,1);
        if(near) rect(c,lamps[floor(r()*7)],x+1,h-roof+2,1,roof*.7);
      }
    }
    if(near) {
      // Southbank’s gold crown, ribbed setbacks and the red stripe.
      const e=482;
      tower(e,122,22,'#251e55','#533575',true);
      rect(c,'#ffa553',e,45,22,16);
      for(let j=0;j<22;j+=3) rect(c,'#ffdb7d',e+j,45,1,16);
      rect(c,'#ff2758',e+17,45,3,103);
      rect(c,'#2e1c52',e+1,40,7,5);
      for(let j=0;j<5;j++) {
        tower(e-4-j*3,103-13*j,6,'#352764','#5c437a');
        rect(c,'#ad80bd',e-4-j*3,67+13*j,1,100);
      }
      // Rialto twins, and a staggered second district.
      for(const [x,height,width] of [[85,85,27],[111,65,14],[535,64,22],[679,82,22],[716,109,28],
          [917,61,30],[970,96,21],[992,68,12],[1271,120,27],[1298,94,16],[1390,69,22]])
        tower(x,height,width,'#322459','#533476');
      // Arts Centre spire in open lattice, tapering to the mast.
      const a=611;
      for(const sign of [-1,1]) {
        for(let j=0; j<5; j++) {
          const y=146-15*j, dx=round(19*((5-j)/5)**2)*sign;
          const nx=round(19*((4-j)/5)**2)*sign;
          line(c,ink,a+dx,y,a+nx,y-15);
          line(c,'#ffcf84',a+dx,y,a-nx,y-15);
          line(c,'#ffc993',a+dx,y,a-dx,y);
        }
      }
      rect(c,ink,a,54,1,19);
      rect(c,cream,a,54,1,2);
      // A big wheel over Docklands.
      const cx=1150,cy=117;
      for(let i=0; i<32; i++) {
        const p=TAU*i/32, q=TAU*(i+1)/32;
        for (const radius of [42,46]) {
          line(c,radius===46?ink:pink,cx+radius*cos(p),cy+radius*sin(p),cx+radius*cos(q),cy+radius*sin(q));
        }
        if(i%2) line(c,'#653570',cx,cy,cx+46*cos(p),cy+46*sin(p));
        rect(c,ink,cx+46*cos(p)-1,cy+46*sin(p),3,3);
        rect(c,cream,cx+46*cos(p),cy+46*sin(p),1,1);
      }
      for(let j=-1;j<=1;j++) {
        line(c,ink,cx+j,cy,cx+j-20,h);
        line(c,ink,cx+j,cy,cx+j+20,h);
      }
    }
    for(let x=0; x<w;) {
      const width=round((near?11:5)+r()*(near?18:11));
      const roof=round((near?8:20)+r()**1.5*(near?21:30)+
        (near?0:32)*(.5+.5*sin(x*.03)));
      const variant=r()>.5;
      tower(x,roof,width,near ? (variant?'#211840':'#352054') : '#973d72',
        near ? (variant?'#47306b':'#553477') : '#b74c76');
      x+=width+round(r()*(near?8:3));
    }
    if(near) {
      rect(c,ink,0,h-8,w,8);
      rect(c,'#832653',0,h-5,w,2);
      for(let x=0;x<w;x+=7) rect(c,r()>.18?orange:mint,x,h-6,2,1);
      for(let x=0;x<w;x+=32) {
        rect(c,ink,x,h-14,1,8);
        rect(c,cream,x-1,h-14,3,1);
      }
    }
    return c.canvas;
  }

  function racer() {
    const c=surface(96,44), steel='#6c559a', slate='#302455', gold='#ffba5f', nose='#fffaf7';
    const panel=(col,...pts)=>span(c,col,pts);
    // Swept tail, dorsal intake and twin thrusters.
    panel(ink,0,0,14,1,35,15,53,19,51,33,17,34,5,29,8,17,15,16);
    panel(pink,3,1,13,2,31,15,18,17);
    panel(nose,6,2,13,2,29,14,24,14);
    panel(steel,9,5,19,10,24,16,18,16);
    rect(c,ink,2,17,22,13);
    rect(c,steel,4,18,9,10);
    rect(c,slate,6,18,3,10);
    rect(c,pink,2,18,2,10);
    rect(c,nose,2,20,1,6);
    panel(ink,10,14,28,13,37,10,54,10,68,16,96,22,84,27,64,28,49,34,16,33,10,29);
    panel(steel,11,15,46,12,92,23,62,27,49,32,12,29);
    panel(nose,11,15,30,14,37,11,53,11,68,17,93,22,54,23,22,19);
    panel('#ffabc1',42,18,68,18,87,22,56,22);
    panel(pink,13,16,23,16,55,21,90,22,77,25,52,24);
    panel(slate,34,15,41,11,53,11,69,18,47,17);
    panel('#436896',41,12,53,12,64,17,49,15);
    panel(mint,48,12,53,12,64,17,58,15);
    rect(c,'#fff',50,12,5,1);
    line(c,cream,71,19,90,22);
    panel(ink,15,21,40,21,54,25,45,30,20,31);
    panel(steel,15,22,32,22,25,28,15,27);
    for(let x=27;x<=39;x+=4) line(c,'#aa81b4',x+2,23,x,26);
    rect(c,gold,57,25,11,1);
    // Near wing and its nacelle.
    panel(ink,43,25,61,26,36,38,7,43,0,38,2,32,25,29);
    panel(nose,43,26,57,27,35,35,9,39,5,33,23,31);
    panel(pink,6,35,28,33,47,28,30,35,7,39);
    panel(steel,8,39,26,36,35,36,9,42);
    rect(c,slate,2,33,6,7);
    rect(c,pink,1,33,2,6);
    rect(c,cream,1,34,1,4);
    rect(c,gold,17,32,7,1);
    rect(c,cream,78,22,9,1);
    return c.canvas;
  }

  function overpass() {
    const c=surface(630,104);
    for (let x=0;x<630;x+=105) {
      for (let j=0; j<4; j++) line(c,ink,x+j,20,x+53+j,55);
      for (let j=0; j<4; j++) line(c,ink,x+53+j,55,x+105+j,20);
      rect(c,ink,x,6,6,98);
      rect(c,'#8e3061',x,6,2,98);
      rect(c,ink,x-7,1,20,6);
      rect(c,orange,x-6,2,18,2);
    }
    for(const y of [18,56]) {
      rect(c,ink,0,y,630,7);
      rect(c,'#5e2858',0,y+1,630,2);
      for(let x=0;x<630;x+=21) rect(c,y===18?pink:orange,x,y+1,9,1);
    }
    return c.canvas;
  }

  function jet(c, s, mx, my, boost, exit) {
    const b=s*32/15, pop=exp(-fract(b)*4);
    const entry=smooth(-.55,1.7,s);
    const x=round(-108+entry*(219+31*sin(s*1.61)+16*sin(s*.8)+mx*83+boost*28)+exit*501);
    const y=round(max(32,112-29*sin(.92*s)+34*sin(.56*s+.9)+my*51-28*exit));
    const bank=round(4*sin(2*s)+2*sin(5*s)+5*my-6*exit);
    const heat=.65+boost*.9+pop*.19+exit;
    for(const k of [23,36]) {
      const tail=round(y+k-22+bank);
      for(let i=0;i<7;i++) {
        const len=round((50+i*8)*heat*(1+.13*sin(55*s+k+i)));
        const w=7-i;
        rect(c,['#ff237441','#ff1e8055','#fe237b','#ff5972','#ff9b55','#ffe5a7',cream][i],x-len,tail-w,len+2,w*2-1);
      }
      for(let j=0; j<27; j++) {
        const f=fract(j*.382+s*(1+(j%5)*.26));
        rect(c,j%3===0?cream:pink,x-f*206*heat,tail+15*f*sin(j*4.6),2+f*10,1);
      }
    }
    for(let u=0;u<96;u+=3) {
      const v=round(y-22+bank*(1-u/48));
      c.drawImage(art.jet,u,0,3,44,x+u,v,3,44);
    }
    if (pop>.25) flare(c,x+82,y-round(bank*.7),round(pop*5));
  }

  function flight(c,s,mx,my,boost) {
    // Ease off the waterfront and match the following shot's central vanishing point.
    const leave=smooth(12.4,15,s), launch=smooth(12,14.1,s), motion=1-leave;
    const speed=16*s+1.05*s*s+.25*s*s*s;
    const sy=round(181+motion*(8*sin(.8*s)-4*my)-34*leave);
    const sunX=round(240+motion*(113-6*s-8*mx)), sunY=round(sy-68+36*leave);
    const a=art.upper;
    a.drawImage(art.sky,0,sy-218);
    for(let i=0;i<125;i++) {
      const x=mod(i*24.47-speed*.023-mx*5,W), y=mod(i*i*1.577,102);
      if(sin(i+s*3)>.65 && !(i%19)) flare(a,x,y,2);
      else rect(a,i%3 ? '#ed99b9':'#fff8ea',x,y,1,1);
    }
    a.drawImage(art.sun,sunX-138,sunY-138);
    a.globalAlpha=.62*motion;
    repeat(a,art.cloud,speed*.087+mx*5,sy-197);
    a.globalAlpha=1;
    repeat(a,art.ridge,speed*.19+mx*7,sy-90+40*leave);
    a.globalAlpha=motion;
    repeat(a,art.far,speed*.48+mx*10,sy-170+38*leave);
    repeat(a,art.city,speed+mx*16,sy-170+73*leave);
    a.globalAlpha=1;
    c.drawImage(a.canvas,0,0,W,sy,0,0,W,sy);
    rect(c,ramp(c,sy,H-sy,['#8f2c66','#492058','#161335']),0,sy,W,H-sy);
    c.globalAlpha=.63*motion;
    for(let j=0; j<H-sy; j++) {
      const dx=round((sin(j*j*1.3+s*4)+sin(j*.8+s*5))*(1+j*.13));
      c.drawImage(a.canvas,0,sy-1-floor(j*.86),W,1,dx,sy+j,W,1);
    }
    c.globalAlpha=motion;
    for(let i=0; i<185; i++) {
      const y=fract(i*.3747), x=mod(i*i*1.74-speed*(1.3+y)+mx*17,510)-20;
      const bright=abs(x-sunX)<38+y*18 && sin(i*2.91+s*4)>-.3;
      rect(c,bright?'#ffbc81':i%2?'#ff677c91':'#351b53a6',x,sy+y*(H-sy),2+y*(i%20),1);
    }
    // Close structure slices by, below the player.
    if (s>2.6 && s<11.9) {
      const x=round(480-(s-2.6)*300-14*mx);
      for(const delta of [0,1630]) c.drawImage(art.bridge,x+delta,sy+7+round(13*sin(s)));
    }
    c.globalAlpha=1;
    if (leave>0) {
      c.globalAlpha=leave;
      rect(c,ink,0,sy,W,H-sy);
      c.drawImage(art.spokes,0,sy,W,H-sy);
      for(let j=0;j<23;j++) {
        const dy=255/(j+2-fract(s*4))-10;
        rect(c,pink,0,sy+dy,W,1);
      }
      rect(c,orange,0,sy,W,2);
      c.globalAlpha=1;
    }
    // Slipstream and lights close to the lens.
    const rush=motion*min(1,smooth(2,13,s)+boost*.8);
    for(let j=0;j<62*rush;j++) {
      const y=mod(j*j*4.367,270);
      const x=mod(j*41.6-s*(550+45*(j%13)),650)-130;
      rect(c,['#ff91b075','#ffdca17a','#ffeff559'][j%3],x,y,rush*(16+j%9*10),1);
    }
    if (launch<1) jet(c,s,mx,my,boost,launch);
    if (s>5 && s<13) {
      const d=mod((s-5)*673+mx*37,1350);
      for(let j=0;j<2;j++) {
        const x=round(520+86*j-d);
        rect(c,ink,x,0,17,270);
        rect(c,'#482148',x+3,0,3,270);
        rect(c,orange,x+15,0,1,270);
        for(let k=0;k<6;k++) rect(c,pink,x+9,k*48,3,24);
      }
    }
  }

  return function drawPixels(ctx,t,mx=0,my=0,boost=0,treble=0) {
    boost+=treble*.18;
    const b=(t-15)*32/15;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    // Amortise the work in playback. A direct seek prepares every needed layer.
    if (b>6 && !art.sky) sunset();
    if (b>9 && !art.far) art.far=waterfront(false);
    if (b>13 && !art.city) art.city=waterfront(true);
    if (b>18 && !art.jet) {
      art.jet=racer();
      art.bridge=overpass();
      const grid=surface(W,123);
      for(let j=-15; j<=15; j++) line(grid,'#c82a7b',240,0,240+63*j,123);
      art.spokes=grid.canvas;
      art.upper=surface(W,208);
      art.curtain=surface(W,H);
    }
    if (t<30) amiga(ctx,b,mx,my,boost);
    if (b>28 && t<30) {
      // Copper-list wipe, interleaved banks of 9 lines.
      flight(art.curtain,t-30,mx,my,boost);
      for(let y=0; y<H; y+=9) {
        const n=round(9*smooth(28+y/270,29+y/270,b));
        if(n>0) ctx.drawImage(art.curtain.canvas,0,y,W,n,0,y,W,n);
      }
    } else if(t>=30) flight(ctx,t-30,mx,my,boost);
    ctx.restore();
  };
})();
