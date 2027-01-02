(() => {
  'use strict';
  const LOW=875, HIGH=1080, INSET=10;
  function surface(canvas) {
    const {width,height} = canvas.getBoundingClientRect();
    if (!width || !height) return null;
    const ratio = Math.min(devicePixelRatio || 1,2);
    if (canvas.width !== Math.round(width*ratio) || canvas.height !== Math.round(height*ratio)) {
      canvas.width = Math.round(width*ratio); canvas.height = Math.round(height*ratio);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    return {ctx,width,height};
  }
  function drawScale(canvas, stations) {
    const view = surface(canvas); if (!view) return;
    const {ctx,width,height} = view, usable = width-2*INSET;
    const xOf = f => INSET+usable*(f-LOW)/(HIGH-LOW);
    const base = height*.60;
    ctx.lineWidth=1;
    ctx.beginPath(); ctx.strokeStyle='#56574a'; ctx.moveTo(INSET,base+.5); ctx.lineTo(width-INSET,base+.5); ctx.stroke();
    const stride = width < 340 ? 4 : width < 680 ? 2 : 1;
    const tickStep = usable/(HIGH-LOW) < 1.8 ? 2 : 1;
    for (let f=LOW;f<=HIGH;f++) {
      if (tickStep === 2 && f%2 && f%5) continue;
      const major = f%10===0, medium=f%5===0;
      const x=Math.round(xOf(f))+.5;
      ctx.strokeStyle = major?'#b7b6a6':medium?'#8a8b79':'#626456';
      ctx.beginPath(); ctx.moveTo(x,base-(major?17:medium?11:6)); ctx.lineTo(x,base); ctx.stroke();
      if (major && (f/10)%stride===0) {
        ctx.font='500 11px "IBM Plex Mono", monospace'; ctx.textAlign='center'; ctx.fillStyle='#c4c3b2';
        ctx.fillText(String(f/10),x,base+15);
      }
    }
    for (const s of stations) {
      const x=xOf(s.frequency);
      ctx.fillStyle=s.colour; ctx.beginPath(); ctx.moveTo(x-3,base-24); ctx.lineTo(x+3,base-24);
      ctx.lineTo(x,base-20); ctx.closePath(); ctx.fill();
    }
  }
  function setNeedle(element,value) {
    const fraction = (value-LOW)/(HIGH-LOW);
    element.style.left = 'calc('+(fraction*100)+'% + '+(INSET*(1-2*fraction))+'px)';
  }
  function fromPointer(element,x) {
    const box = element.getBoundingClientRect();
    return Math.round(LOW+Math.max(0,Math.min(1,(x-box.left-INSET)/(box.width-2*INSET)))*(HIGH-LOW));
  }

  function bindFineDial(input,tune) {
    const knob=input.parentElement, degreesPerStep=15;
    const reading=() => Math.round(input.valueAsNumber*10);
    const marker=value => (value-LOW)*degreesPerStep-135;
    const shortestTurn=degrees => degrees-360*Math.round(degrees/360);
    let drag=null, wheelSteps=0;

    function pointerAngle(event) {
      const x=event.clientX-drag.cx, y=event.clientY-drag.cy;
      return Math.hypot(x,y)<drag.hub ? null : Math.atan2(x,-y)*180/Math.PI;
    }
    knob.addEventListener('pointerdown',event => {
      if (event.button!==0 || drag) return;
      event.preventDefault();
      input.focus({preventScroll:true});
      const box=knob.getBoundingClientRect();
      drag={id:event.pointerId,cx:box.left+box.width/2,cy:box.top+box.height/2,hub:box.width*.22,
        x:event.clientX,y:event.clientY,value:reading(),moved:false};
      drag.angle=pointerAngle(event);
      drag.linear=drag.angle===null;
      knob.setPointerCapture(event.pointerId);
    });
    function turn(event) {
      if (event.pointerId!==drag?.id) return;
      const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<3) return;
      const angle=pointerAngle(event);
      // The rim turns continuously across twelve o’clock. A drag from the hub can move in a straight line.
      let steps=0;
      if (drag.linear) steps=(dx-dy)/8;
      else if (angle!==null && drag.angle!==null) steps=shortestTurn(angle-drag.angle)/degreesPerStep;
      drag.value=Math.max(LOW,Math.min(HIGH,drag.value+steps));
      drag.x=event.clientX; drag.y=event.clientY; drag.angle=angle; drag.moved=true;
      if (Math.round(drag.value)!==reading()) tune(Math.round(drag.value));
    }
    knob.addEventListener('pointermove',turn);
    knob.addEventListener('pointerup',event => {
      if (event.pointerId!==drag?.id) return;
      turn(event);
      if (!drag.moved && !drag.linear) {
        const steps=Math.round(shortestTurn(drag.angle-marker(reading()))/degreesPerStep);
        if (steps) tune(reading()+steps);
      }
      drag=null;
    });
    knob.addEventListener('lostpointercapture',event => {
      if (event.target===knob && event.pointerId===drag?.id) drag=null;
    });
    knob.addEventListener('wheel',event => {
      if (!event.deltaY || event.ctrlKey || drag) return;
      event.preventDefault();
      wheelSteps-=event.deltaMode ? Math.sign(event.deltaY) : Math.max(-1,Math.min(1,event.deltaY/40));
      const steps=Math.trunc(wheelSteps);
      if (steps) { wheelSteps-=steps; tune(reading()+steps); }
    },{passive:false});
    input.addEventListener('input',() => tune(reading()));
    return value => {
      input.value=(value/10).toFixed(1);
      input.setAttribute('aria-valuetext',input.value+' megahertz');
      knob.style.setProperty('--knob-angle',marker(value)+'deg');
    };
  }

  class Instruments {
    constructor(state) {
      this.state=state; this.scale=document.getElementById('dial-canvas'); this.scope=document.getElementById('oscilloscope');
      this.snow=document.getElementById('interference'); this.snow.width=228; this.snow.height=125;
      this.snowCtx=this.snow.getContext('2d',{alpha:false});
      this.pixels=this.snowCtx.createImageData(this.snow.width,this.snow.height);
      this.samples=new Float32Array(2048); this.lastFrame=-1000; this.lastSnow=-1000; this.frame=0;
      this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
      this.reduced.addEventListener?.('change',() => this.invalidate());
      this.resize=new ResizeObserver(() => this.invalidate());
      this.resize.observe(this.scope); this.resize.observe(this.scale);
      document.fonts?.ready.then(() => this.invalidate());
      document.addEventListener('visibilitychange',() => this.invalidate());
    }
    invalidate() {
      const {knownStations,frequency}=this.state();
      drawScale(this.scale,knownStations); setNeedle(document.getElementById('dial-needle'),frequency);
      cancelAnimationFrame(this.frame); this.lastFrame=-1000; this.lastSnow=-1000; this.frame=0;
      if (!document.hidden) this.paint(performance.now());
    }
    paint(time) {
      const {deck,station,strength,knownStations,frequency}=this.state();
      const moving=deck.active && !document.hidden;
      if (time-this.lastFrame >= (this.reduced.matches?220:42)) {
        this.lastFrame=time;
        this.drawScope(deck,knownStations,frequency);
        const snowAmount=station?(1-strength)*.82:1;
        this.snow.style.opacity=String(snowAmount);
        if (snowAmount>.02 && time-this.lastSnow >= (this.reduced.matches?850:145)) {
          this.drawNoise(time,station); this.lastSnow=time;
        }
      }
      this.frame = moving ? requestAnimationFrame(next => this.paint(next)) : 0;
    }
    drawScope(deck,stations,frequency) {
      const w=320,h=100;
      const live=deck.active && deck.analyser;
      const points=[];
      if (live) {
        deck.analyser.getFloatTimeDomainData(this.samples);
        let peak=.11,start=0;
        for (let i=0;i<this.samples.length;i++) peak=Math.max(peak,Math.abs(this.samples[i]));
        for (let i=1;i<260;i++) if (this.samples[i-1]<0 && this.samples[i]>=0) {start=i;break;}
        const amp=Math.min(3.3,.68/peak)*(h*.41);
        for (let x=0;x<=w;x++) {
          const y=h*.62-this.samples[start+Math.floor(x/w*1160)]*amp;
          points.push(x+' '+y.toFixed(1));
        }
      } else {
        // Analytic carrier profile for the dial. The live trace uses the actual audio bus.
        for (let x=0;x<=w;x++) {
          const f=LOW+(HIGH-LOW)*x/w;
          let envelope=.035*Math.abs(Math.sin(x*1.31)+Math.sin(x*.37));
          for (const s of stations) {
            const distance=(f-s.frequency)/2.7;
            envelope+=(s.frequency === frequency ? .67 : .41)*Math.exp(-distance*distance);
          }
          const y=h*.83-envelope*h*.81;
          points.push(x+' '+y.toFixed(1));
        }
      }
      const trace=this.scope.firstElementChild;
      trace.setAttribute('stroke',live?'#e9a262':'#aac18b');
      trace.setAttribute('d','M'+points.join(' L'));
    }
    drawNoise(time,station) {
      const w=this.snow.width,h=this.snow.height,data=this.pixels.data;
      const t=this.reduced.matches?0:time*.00012;
      let seed=((t*1000)|0)+97;
      for (let y=0;y<h;y++) {
        const roll=Math.sin(y*.105+t*5)*2;
        for (let x=0;x<w;x++) {
          seed=(Math.imul(1664525,seed)+1013904223)|0;
          const noise=(seed>>>24)/255;
          const ridge=Math.sin(x*.015+y*.034-t)+.30*Math.sin(x*.058-y*.091+roll+t);
          const filament=Math.exp(-9*Math.abs(Math.sin(y*.093+ridge*3+t)));
          const light=noise*.42+filament*(.30+noise*.53)+(y%3===0?.07:0);
          const i=(y*w+x)*4;
          data[i]=station?50+light*116:14+light*128;
          data[i+1]=station?57+light*100:28+light*106;
          data[i+2]=station?51+light*90:28+light*68;
          data[i+3]=255;
        }
      }
      this.snowCtx.putImageData(this.pixels,0,0);
    }
  }

  const clockFormat=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  const dateFormat=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',day:'2-digit',month:'short',year:'numeric'});
  const clock = date => clockFormat.format(date);
  const date = value => dateFormat.format(value);
  const duration = seconds => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
  function download(blob,name) {
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url; link.download=name; document.body.append(link); link.click(); link.remove();
    globalThis.experimentAction?.('download');
    setTimeout(() => URL.revokeObjectURL(url),15000);
  }
  function qslId(message,created) {
    let code=2166136261;
    for (const char of message+created) code=Math.imul(code^char.charCodeAt(0),16777619);
    return '3WW–'+(code>>>0).toString(16).padStart(8,'0').toUpperCase();
  }
  async function postcard(receipt) {
    await document.fonts?.ready;
    const image=document.querySelector('.scene-images [data-station="return"]');
    await image.decode();
    const canvas=document.createElement('canvas'); canvas.width=1500; canvas.height=1000;
    const c=canvas.getContext('2d'); c.fillStyle='#f2ead4'; c.fillRect(0,0,1500,1000);
    const iw=image.naturalWidth,ih=image.naturalHeight,scale=Math.max(1500/iw,560/ih);
    c.save(); c.beginPath(); c.rect(0,0,1500,560); c.clip(); c.drawImage(image,(1500-iw*scale)/2,(560-ih*scale)*.44,iw*scale,ih*scale); c.restore();
    const fade=c.createLinearGradient(0,125,0,560); fade.addColorStop(0,'#0b141800'); fade.addColorStop(1,'#111a19e8');
    c.fillStyle=fade; c.fillRect(0,0,1500,560);
    c.fillStyle='#ff793f'; c.fillRect(0,560,1500,13);
    c.fillStyle='#f7edd9'; c.font='500 24px "IBM Plex Mono", monospace'; c.fillText('3WW   /   MELBOURNE',60,397);
    c.font='italic 800 127px "Barlow Condensed", Impact, sans-serif'; c.fillText('THE RETURN LINE',54,516);
    c.fillStyle='#2a2a23'; c.font='500 23px "IBM Plex Mono", monospace'; c.fillText('YOUR MESSAGE REACHED ME',61,623);
    c.textAlign='right'; c.fillText('100.9 MHz',1440,623); c.textAlign='left';
    c.fillStyle='#25251e'; c.font='italic 800 66px "Barlow Condensed", Impact, sans-serif'; c.fillText(receipt.message,57,693,1380);
    function writeLines(text,y,leading) {
      let line='';
      for (const word of text.split(' ')) {
        const next=line ? line+' '+word : word;
        if (line && c.measureText(next).width>1380) {
          c.fillText(line,61,y); y+=leading; line=word;
        } else line=next;
      }
      c.fillText(line,61,y);
      return y;
    }
    c.font='500 30px "IBM Plex Mono", monospace';
    const caller=window.WrongwaveStations.find(station => station.id==='return');
    const bottom=writeLines(caller.postcardNote,745,38);
    c.font='500 20px "IBM Plex Mono", monospace'; c.fillText('— THE CALLER ON THE YARRA',61,bottom+36);
    c.fillStyle='#555449'; c.font='500 18px "IBM Plex Mono", monospace';
    writeLines(window.WrongwaveDeck.morse(receipt.message),bottom+77,23);
    c.fillStyle='#a8a28f'; c.fillRect(60,916,1380,2);
    c.fillStyle='#3e4035'; c.font='500 21px "IBM Plex Mono", monospace';
    c.fillText('QSL  /  '+receipt.id+'   /   '+date(receipt.created).toUpperCase()+'   '+clock(receipt.created)+' MEL',61,957);
    c.textAlign='right'; c.font='italic 800 35px "Barlow Condensed", Impact, sans-serif'; c.fillText('WRONGWAVE FM',1440,959);
    const blob=await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('Could not print the QSL card.');
    download(blob,receipt.id.replace('–','-')+'-QSL.png');
  }
  window.WrongwaveInstruments={Instruments,setNeedle,fromPointer,bindFineDial,clock,date,duration,download,qslId,postcard};
})();
