(() => {
  'use strict';

  const voiceCutoff = strength => 1350 + 9450 * strength * strength;
  const MORSE = {
    A:'.-', B:'-...', C:'-.-.', D:'-..', E:'.', F:'..-.', G:'--.', H:'....', I:'..',
    J:'.---', K:'-.-', L:'.-..', M:'--', N:'-.', O:'---', P:'.--.', Q:'--.-', R:'.-.',
    S:'...', T:'-', U:'..-', V:'...-', W:'.--', X:'-..-', Y:'-.--', Z:'--..',
    0:'-----', 1:'.----', 2:'..---', 3:'...--', 4:'....-', 5:'.....', 6:'-....', 7:'--...',
    8:'---..', 9:'----.', '.':'.-.-.-', ',':'--..--', '?':'..--..', '!':'-.-.--', "'":'.----.', '-':'-....-'
  };
  function cleanMessage(text) {
    return text.toUpperCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[’‘]/g,"'").replace(/[^A-Z0-9 .,?!'-]/g,'').trim().replace(/ +/g,' ').slice(0,32);
  }
  function morse(text) {
    return cleanMessage(text).split(' ').filter(Boolean).map(word => [...word].map(c => MORSE[c]).join(' ')).join(' / ');
  }
  function wav(chunks, frames, rate) {
    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const tag = (offset, value) => [...value].forEach((c,i) => view.setUint8(offset+i,c.charCodeAt(0)));
    tag(0,'RIFF'); view.setUint32(4,36+frames*4,true); tag(8,'WAVE'); tag(12,'fmt ');
    view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,2,true);
    view.setUint32(24,rate,true); view.setUint32(28,rate*4,true); view.setUint16(32,4,true);
    view.setUint16(34,16,true); tag(36,'data'); view.setUint32(40,frames*4,true);
    return new Blob([header,...chunks],{type:'audio/wav'});
  }

  // Transfer PCM in blocks rather than posting a message for each 128-sample render quantum.
  const workletSource = `
    class WrongwavePrintHead extends AudioWorkletProcessor {
      constructor() {
        super();
        this.block = new Int16Array(8192);
        this.used = 0;
        this.frames = 0;
        this.done = false;
        this.port.onmessage = event => { if (event.data === 'stop') this.end(); };
      }
      flush() {
        if (!this.used) return;
        const pcm = this.used === this.block.length ? this.block : this.block.slice(0,this.used);
        this.port.postMessage(pcm.buffer,[pcm.buffer]);
        this.block = new Int16Array(8192);
        this.used = 0;
      }
      end() {
        if (this.done) return;
        this.done = true;
        this.flush();
        this.port.postMessage('ended');
      }
      process(inputs) {
        if (this.done) return false;
        const left = inputs[0]?.[0];
        if (!left) return true;
        const right = inputs[0][1] || left;
        const count = Math.min(left.length, sampleRate*60-this.frames);
        for (let i=0;i<count;i++) {
          this.block[this.used++] = Math.max(-1,Math.min(1,left[i]))*32767;
          this.block[this.used++] = Math.max(-1,Math.min(1,right[i]))*32767;
          if (this.used === this.block.length) this.flush();
        }
        this.frames += count;
        if (this.frames >= sampleRate*60) this.end();
        return !this.done;
      }
    }
    registerProcessor('wrongwave-print-head',WrongwavePrintHead);
  `;

  class TapeTransport {
    constructor(context, input, onTape) {
      this.context = context;
      this.input = input;
      this.onTape = onTape;
      this.current = null;
      this.workletReady = null;
    }
    async hasWorklet() {
      if (!this.context.audioWorklet || !window.AudioWorkletNode) return false;
      if (!this.workletReady) {
        const url = URL.createObjectURL(new Blob([workletSource],{type:'text/javascript'}));
        this.workletReady = this.context.audioWorklet.addModule(url).then(() => true, () => false).finally(() => URL.revokeObjectURL(url));
      }
      return this.workletReady;
    }
    async start(stationName) {
      if (this.current) return;
      const ctx = this.context;
      const worklet = await this.hasWorklet();
      const node = worklet ? new AudioWorkletNode(ctx,'wrongwave-print-head',{channelCount:2,channelCountMode:'explicit'}) : ctx.createScriptProcessor(2048,2,1);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      let resolveStop;
      const stopped = new Promise(resolve => { resolveStop = resolve; });
      const take = {node,silent,worklet,stopped,resolveStop,created:Date.now(),startAt:ctx.currentTime,frames:0,chunks:[],stations:[stationName]};
      this.current = take;
      if (worklet) {
        node.port.onmessage = ({data}) => {
          if (this.current !== take) return;
          if (data === 'ended') this.finish(take);
          else { take.chunks.push(data); take.frames += data.byteLength/4; }
        };
        node.onprocessorerror = () => this.finish(take);
      } else {
        node.onaudioprocess = event => {
          if (this.current !== take) return;
          const left = event.inputBuffer.getChannelData(0);
          const right = event.inputBuffer.getChannelData(1);
          const count = Math.min(left.length,ctx.sampleRate*60-take.frames);
          const block = new Int16Array(count*2);
          for (let i=0;i<count;i++) {
            block[i*2] = Math.max(-1,Math.min(1,left[i]))*32767;
            block[i*2+1] = Math.max(-1,Math.min(1,right[i]))*32767;
          }
          take.chunks.push(block.buffer); take.frames += count;
          if (take.frames >= ctx.sampleRate*60) this.finish(take);
        };
      }
      this.input.connect(node); node.connect(silent); silent.connect(ctx.destination);
    }
    mark(name) {
      const take = this.current;
      if (take && !take.stations.includes(name)) take.stations.push(name);
    }
    stop() {
      const take = this.current;
      if (!take) return Promise.resolve();
      if (!take.stopping) {
        take.stopping = true;
        if (take.worklet) {
          take.node.port.postMessage('stop');
          // A browser can suspend an audio device while a recording is ending.
          take.stopTimer = setTimeout(() => this.finish(take),500);
        } else this.finish(take);
      }
      return take.stopped;
    }
    finish(take) {
      if (this.current !== take) return;
      this.current = null;
      clearTimeout(take.stopTimer);
      this.input.disconnect(take.node); take.node.disconnect(); take.silent.disconnect();
      if (take.worklet) { take.node.port.close(); take.node.onprocessorerror = null; }
      else take.node.onaudioprocess = null;
      const recorded = take.frames ? {
        id:globalThis.crypto?.randomUUID?.() || ('ww-'+take.created+'-'+Math.random().toString(36).slice(2,9)),
        created:take.created, duration:take.frames/this.context.sampleRate, stations:take.stations,
        blob:wav(take.chunks,take.frames,this.context.sampleRate)
      } : null;
      take.chunks.length = 0;
      Promise.resolve().then(() => this.onTape(recorded)).finally(take.resolveStop);
    }
  }

  class TapeShelf {
    constructor() {
      this.memory = new Map();
      this.db = new Promise(resolve => {
        let request;
        try { request = indexedDB.open('wrongwave-tape-box',1); }
        catch { resolve(null); return; }
        request.onupgradeneeded = () => request.result.createObjectStore('tapes',{keyPath:'id'});
        request.onerror = request.onblocked = () => resolve(null);
        request.onsuccess = () => resolve(request.result);
      });
    }
    async access(mode, operation) {
      const db = await this.db;
      if (!db) throw new Error('Tape storage is unavailable');
      return new Promise((resolve,reject) => {
        const tx = db.transaction('tapes',mode);
        const request = operation(tx.objectStore('tapes'));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error('Tape storage interrupted'));
      });
    }
    async list() {
      const stored = await this.access('readonly',store => store.getAll()).catch(() => []);
      return [...stored,...this.memory.values()].sort((a,b) => b.created-a.created);
    }
    async save(tape) {
      try { await this.access('readwrite',store => store.put(tape)); return true; }
      catch { this.memory.set(tape.id,tape); return false; }
    }
    async erase(id) {
      if (this.memory.delete(id)) return;
      await this.access('readwrite',store => store.delete(id));
    }
  }

  class RadioDeck {
    constructor(onTape, returnAnswered = false) {
      this.onTape = onTape; this.ctx = null; this.active = false; this.id = null;
      this.strength = 0; this.level = .7; this.clips = new Map(); this.epoch = 0;
      this.voiceId = null; this.bulletin = null; this.keyer = null;
      this.returnAnswered = returnAnswered;
    }
    async start() {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) throw new Error('This browser has no Web Audio output.');
        const ctx = this.ctx = new Audio({latencyHint:'interactive'});
        this.music = ctx.createGain(); this.music.gain.value = .94;
        this.mix = ctx.createDynamicsCompressor();
        this.mix.threshold.value = -10; this.mix.knee.value = 10; this.mix.ratio.value = 4;
        this.mix.attack.value = .004; this.mix.release.value = .18;
        this.speakers = ctx.createGain();
        this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = .78;
        this.music.connect(this.mix); this.mix.connect(this.analyser); this.analyser.connect(this.speakers);
        this.speakers.connect(ctx.destination);
        this.score = new window.WrongwaveScore(ctx,this.music);
        this.tape = new TapeTransport(ctx,this.mix,this.onTape);
        this.setVolume(this.level);
      }
      clearTimeout(this.suspendTimer);
      await this.ctx.resume();
      if (this.active) return;
      this.active = true;
      this.score.tune(this.id,this.strength); this.score.setActive(true);
      this.syncVoice();
    }
    async pause() {
      if (!this.ctx || !this.active) return;
      this.active = false;
      this.cancelKey(); this.clearVoice(); this.score.setActive(false);
      await this.tape.stop();
      clearTimeout(this.suspendTimer);
      this.suspendTimer = setTimeout(() => {
        if (!this.active && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      },240);
    }
    setSignal(id,strength) {
      this.id = id; this.strength = strength;
      if (!this.active) return;
      this.score.tune(id,strength);
      if (id !== 'return' || strength < .55) this.cancelKey();
      this.syncVoice();
      if (this.voice && this.voiceId === id) {
        this.voice.gain.gain.setTargetAtTime(.85*strength,this.ctx.currentTime,.035);
        this.voice.filter.frequency.setTargetAtTime(voiceCutoff(strength),this.ctx.currentTime,.035);
      }
    }
    setVolume(value) {
      this.level = value;
      if (this.speakers) this.speakers.gain.setTargetAtTime(value**1.4*.95,this.ctx.currentTime,.018);
    }
    getClip(id) {
      if (!this.clips.has(id)) {
        const request = fetch(window.wrongwaveAsset(window.WrongwaveVoices[id].src))
          .then(response => { if (!response.ok) throw new Error('Station audio unavailable'); return response.arrayBuffer(); })
          .then(data => this.ctx.decodeAudioData(data));
        this.clips.set(id,request);
        request.catch(() => this.clips.delete(id));
      }
      return this.clips.get(id);
    }
    duck(value) {
      const now = this.ctx.currentTime;
      this.music.gain.cancelScheduledValues(now);
      this.music.gain.setTargetAtTime(value,now,.065);
    }
    clearVoice() {
      this.epoch++; clearTimeout(this.nextBulletin);
      this.bulletin = null; this.voiceId = null;
      if (this.voice) {
        const {source,gain} = this.voice;
        gain.gain.cancelScheduledValues(this.ctx.currentTime);
        gain.gain.setTargetAtTime(0,this.ctx.currentTime,.009);
        try { source.stop(this.ctx.currentTime+.05); } catch {}
        this.voice = null;
      }
      if (this.ctx) this.duck(.94);
    }
    syncVoice(force=false) {
      const target = this.active && this.strength >= .55 && !this.keyer ? this.id : null;
      if (!force && target === this.voiceId) return;
      this.clearVoice();
      if (!target || (target === 'return' && this.returnAnswered && !force)) return;
      this.voiceId = target;
      this.playBulletin(target,this.epoch);
    }
    async playBulletin(id,epoch) {
      const definition = window.WrongwaveVoices[id];
      const buffer = await this.getClip(id).catch(() => null);
      if (this.epoch !== epoch || !this.active) return;
      const ctx = this.ctx;
      const start = ctx.currentTime+.18;
      const duration = buffer?.duration || definition.duration;
      this.bulletin = {id,start,duration,captionOnly:!buffer};
      if (buffer) {
        const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = voiceCutoff(this.strength);
        source.buffer = buffer; source.connect(filter); filter.connect(gain); gain.connect(this.mix);
        gain.gain.value = .85*this.strength;
        this.voice = {source,gain,filter};
        this.duck(.48);
        this.music.gain.setTargetAtTime(.94,start+duration,.22);
        source.onended = () => {
          source.disconnect(); filter.disconnect(); gain.disconnect();
          if (this.voice?.source === source) this.voice = null;
        };
        source.start(start);
      }
      if (id !== 'return' || !this.returnAnswered) {
        this.nextBulletin = setTimeout(() => {
          if (this.active && this.epoch === epoch) this.playBulletin(id,epoch);
        },(duration+17)*1000);
      }
    }
    cancelKey() {
      const keyer = this.keyer;
      if (!keyer) return;
      this.keyer = null; keyer.cancelled = true;
      const now = this.ctx.currentTime;
      keyer.gain.gain.cancelScheduledValues(now); keyer.gain.gain.setTargetAtTime(0,now,.005);
      try { keyer.osc.stop(now+.03); } catch {}
    }
    send(text) {
      const message = cleanMessage(text);
      if (!message || !this.active || this.id !== 'return' || this.strength < .55 || this.keyer) return null;
      this.clearVoice();
      this.duck(.37);
      const ctx = this.ctx, unit = .065;
      const osc = ctx.createOscillator(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      osc.frequency.value = 638; pan.pan.value = -.12;
      osc.connect(gain); gain.connect(pan); pan.connect(this.mix); gain.gain.value = 0;
      const start = ctx.currentTime+.08;
      let cursor = start;
      const letters = [];
      const words = message.split(' ');
      words.forEach((word,wi) => {
        [...word].forEach((letter,li) => {
          letters.push({letter,at:cursor-start});
          [...MORSE[letter]].forEach((symbol,si) => {
            const end = cursor + (symbol === '-' ? 3 : 1)*unit;
            gain.gain.setValueAtTime(0,cursor); gain.gain.linearRampToValueAtTime(.16,cursor+.005);
            gain.gain.setValueAtTime(.16,end-.006); gain.gain.linearRampToValueAtTime(0,end);
            cursor = end + (si < MORSE[letter].length-1 ? unit : 0);
          });
          if (li < word.length-1) cursor += 3*unit;
        });
        if (wi < words.length-1) cursor += 7*unit;
      });
      const keyer = {osc,gain,start,end:cursor,letters,message,cancelled:false};
      this.keyer = keyer;
      keyer.finished = new Promise(resolve => {
        osc.onended = () => {
          osc.disconnect(); gain.disconnect(); pan.disconnect();
          if (this.keyer === keyer) this.keyer = null;
          if (this.active && this.id === 'return' && !keyer.cancelled) {
            this.returnAnswered = true;
            this.duck(.94); this.score.pad('tram');
          }
          resolve(!keyer.cancelled);
        };
      });
      osc.start(start); osc.stop(cursor+.48);
      return keyer;
    }
  }
  window.WrongwaveDeck = {RadioDeck,TapeShelf,cleanMessage,morse};
})();
