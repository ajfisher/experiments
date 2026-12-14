(() => {
  'use strict';
  const G=window.Godbelly;
  const scales=[[0,3,7,10,12,15,17,19],[0,2,5,9,12,14,17,21],[0,1,5,7,12,13,17,19],[0,3,7,10,12,15,19,22]];
  const basses=[[38,38,34,36],[34,39,37,32],[36,32,39,35],[38,41,34,36]];
  const hz=m=>440*Math.pow(2,(m-69)/12);
  class Score {
    constructor(muted) {
      this.muted=muted;this.ctx=null;this.active=false;this.next=0;this.beat=0;this.chapter=0;this.duck=0;
    }
    unlock() {
      if(this.muted)return;
      try{
        if(!this.ctx) {
          const Context=window.AudioContext||window.webkitAudioContext;
          if(!Context)return;
          const c=this.ctx=new Context();
          const limiter=c.createDynamicsCompressor();limiter.threshold.value=-15;limiter.ratio.value=6;limiter.connect(c.destination);
          this.master=c.createGain();this.master.gain.value=.47;this.master.connect(limiter);
          this.delay=c.createDelay(.7);this.delay.delayTime.value=.235;
          const feedback=c.createGain();feedback.gain.value=.22;this.delay.connect(feedback);feedback.connect(this.delay);
          const wet=c.createGain();wet.gain.value=.18;this.delay.connect(wet);wet.connect(this.master);
          this.noise=c.createBuffer(1,c.sampleRate*.75,c.sampleRate);
          const samples=this.noise.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
        }
        if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
      }catch{this.ctx=null;}
    }
    mute(value) {
      this.muted=value;
      if(!value)this.unlock();
      if(this.master)this.master.gain.setTargetAtTime(value?0:.47,this.ctx.currentTime,.025);
    }
    setActive(value) {
      this.active=value;
      if(this.ctx)this.next=this.ctx.currentTime+.035;
    }
    reset(){this.beat=0;this.chapter=0;this.duck=0;this.setActive(true);}
    note(when,freq,duration,type,volume,options={}) {
      if(!this.ctx||this.muted)return;
      const c=this.ctx,o=c.createOscillator(),amp=c.createGain();
      o.type=type;o.frequency.setValueAtTime(freq,when);
      if(options.end)o.frequency.exponentialRampToValueAtTime(Math.max(16,options.end),when+duration);
      let output=o;
      const nodes=[amp];
      if(options.filter){
        const f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(options.filter,when);
        f.frequency.exponentialRampToValueAtTime(Math.max(130,options.filter*.28),when+duration);f.Q.value=1.2;
        o.connect(f);output=f;nodes.push(f);
      }
      output.connect(amp);
      const attack=Math.min(duration*.28,options.attack||.007);
      amp.gain.setValueAtTime(.0001,when);amp.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),when+attack);
      amp.gain.exponentialRampToValueAtTime(.0001,when+duration);
      if(options.pan&&c.createStereoPanner){const pan=c.createStereoPanner();pan.pan.value=G.clamp(options.pan,-1,1);amp.connect(pan);pan.connect(this.master);nodes.push(pan);}
      else amp.connect(this.master);
      if(options.delay)amp.connect(this.delay);
      o.onended=()=>{o.disconnect();for(const n of nodes)n.disconnect();};
      o.start(when);o.stop(when+duration+.015);
    }
    hiss(when,duration,cutoff,level,band='highpass') {
      if(!this.ctx||this.muted)return;
      const c=this.ctx,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
      src.buffer=this.noise;f.type=band;f.frequency.value=cutoff;
      src.connect(f);f.connect(g);g.connect(this.master);
      g.gain.setValueAtTime(.0001,when);g.gain.linearRampToValueAtTime(level,when+.004);g.gain.exponentialRampToValueAtTime(.0001,when+duration);
      src.start(when,Math.random()*.08);src.stop(when+duration+.008);
      src.onended=()=>{src.disconnect();f.disconnect();g.disconnect();};
    }
    update(flight){
      if(!this.ctx||this.muted||!this.active||flight.mode!=='play'||this.ctx.state!=='running')return;
      const c=this.ctx,now=c.currentTime,stage=flight.chapter,hot=flight.state.hot;
      this.chapter=stage;
      const step=60/([111,123,118,144][stage])/4;
      if(this.next<now-.12)this.next=now+.016;
      while(this.next<now+.10){
        const t=this.next,k=this.beat%16,bar=Math.floor(this.beat/16)%4;
        const root=basses[stage][bar],scale=scales[stage],soft=t<this.duck?.40:1;
        if(k%4===0 || (stage===3&&k===14))this.note(t,130,.19,'sine',.52*soft,{end:43});
        if(k===4||k===12){this.hiss(t,.105,1400,.19*soft,'bandpass');this.note(t,160,.095,'triangle',.15*soft,{end:75});}
        if(k%2===0 || hot>.52 || stage===3)this.hiss(t,.035+(k%4===2?.035:0),7200,(k%2?.044:.094)*soft);
        if([0,3,6,8,10,14].includes(k)){
          const note=root+(k===6?7:k===14?12:0);
          this.note(t,hz(note),step*1.9,'sawtooth',.15*soft,{filter:540+stage*110+hot*500});
        }
        if(k%2===1&&(stage>0||k%4===1)){
          const n=scale[[0,3,4,2,5,4,1,6][Math.floor(k/2)]];
          this.note(t,hz(root+24+n),step*1.55,'triangle',(.058+hot*.025)*soft,{pan:.5*Math.sin(this.beat),delay:true});
        }
        if(k===0){
          for(const offset of [0,scale[2],scale[3]])this.note(t,hz(root+12+offset),step*14,'sine',.045*soft,{attack:.16,delay:true});
        }
        this.beat++;this.next+=step;
      }
    }
    event(e){
      if(!this.ctx||this.muted)return;
      const t=this.ctx.currentTime+.008,root=basses[this.chapter][0],pan=(e.x||0)/6;
      if(e.type==='ring'){
        const note=root+36+scales[this.chapter][(e.combo-1)%8];
        this.note(t,hz(note),.25,'sine',.28,{pan,delay:true});this.note(t+.025,hz(note+12),.15,'triangle',.08,{pan});
      }else if(e.type==='duet'||e.type==='moon'||e.type==='won'){
        const steps=e.type==='duet'?[7,12,16,19]:[0,7,12,16,19,24];
        steps.forEach((n,i)=>this.note(t+i*.085,hz(root+24+n),.56,'triangle',.18,{delay:true,pan:(i%2?1:-1)*.30}));
      }else if(e.type==='hit'||e.type==='smash'){
        this.hiss(t,.32,950,.39,'lowpass');this.note(t,e.type==='hit'?110:180,.34,'sawtooth',.31,{end:27,filter:1500});
        this.duck=t+.34;
      }else if(e.type==='rewind'){
        this.note(t,1600,.68,'sawtooth',.24,{end:62,filter:2700,attack:.08,delay:true});this.hiss(t,.53,1700,.12,'bandpass');
      }else if(e.type==='echo'||e.type==='recharged'){
        [0,7,12].forEach((n,i)=>this.note(t+i*.053,hz(71+n),.19,'sine',.13,{delay:true}));
      }else if(e.type==='critical'||e.type==='lost'){
        this.note(t,160,.65,'triangle',.36,{end:43});this.note(t+.18,110,.7,'sine',.23,{end:35});
      }else if(e.type==='graze'){
        this.hiss(t,.11,3800,.13);this.note(t,820,.10,'sine',.09,{end:1300,pan});
      }else if(e.type==='chapter'){
        this.chapter=e.index;this.beat=0;this.note(t,90,.7,'sawtooth',.13,{end:46,filter:850});
      }
    }
  }
  G.Score=Score;
})();
