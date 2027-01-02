(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stations = window.WrongwaveStations, voices = window.WrongwaveVoices;
  const {RadioDeck,TapeShelf,cleanMessage,morse} = window.WrongwaveDeck;
  const {Instruments,setNeedle,fromPointer,bindFineDial,clock,date,duration,download,qslId,postcard} = window.WrongwaveInstruments;
  const asset = window.wrongwaveAsset;
  const known = stations.slice(0,3), last = stations[3], clueCue = {tram:4,tide:4,ibis:3};
  const fmt = n => (n/10).toFixed(1);
  const shelf = new TapeShelf();
  const saved = read('log',{});
  const fragments = new Set(Array.isArray(saved?.fragments) ? saved.fragments.filter(id => known.some(s => s.id === id)) : []);
  let foundReturn = saved?.foundReturn === true && hasAllClues();
  let receipt = typeof saved?.receipt?.message === 'string' && Number.isFinite(saved.receipt.created) ? saved.receipt : null;
  const deck = new RadioDeck(saveTape,Boolean(receipt));
  let frequency=883, station=stations[0], strength=1, instruments;
  let starting=null, recordBusy=false, tapeCount=0, modal='', modalToken=0, toastTimer, padTimer;
  let modalUrls=[], lastClock='', lastCaption='', currentTake=null, tapeContext=null;
  const artImages = new Map(), presetButtons = new Map();
  const setFineDial=bindFineDial($('fine-frequency'),tune);
  if (saved?.foundReturn === true && !foundReturn) saveLog();
  function read(key,fallback) {
    try { const value=localStorage.getItem('wrongwave.v1.'+key); return value===null?fallback:JSON.parse(value); }
    catch { return fallback; }
  }
  function write(key,value) {
    try { localStorage.setItem('wrongwave.v1.'+key,JSON.stringify(value)); } catch {}
  }
  function saveLog() { write('log',{fragments:[...fragments],foundReturn,receipt}); }
  function node(tag,cls='',text='') {
    const result=document.createElement(tag);
    if (cls) result.className=cls;
    if (text) result.textContent=text;
    return result;
  }
  function symbol(name,className='icon') {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS('http://www.w3.org/2000/svg','use');
    svg.setAttribute('class',className); svg.setAttribute('aria-hidden','true');
    use.setAttribute('href','#i-'+name); svg.append(use); return svg;
  }
  function action(label,fn,cls='pill-button',icon) {
    const button=node('button',cls); button.type='button';
    if (icon) button.append(symbol(icon));
    button.append(document.createTextNode(label)); button.addEventListener('click',fn); return button;
  }
  function toast(message) {
    clearTimeout(toastTimer); $('toast').textContent=message; $('toast').classList.add('show');
    toastTimer=setTimeout(() => $('toast').classList.remove('show'),3400);
  }
  function hasAllClues() { return fragments.size===known.length; }
  function available(atFrequency) {
    return foundReturn || (hasAllClues() && atFrequency===last.frequency) ? stations : known;
  }
  function buildArt() {
    for (const s of stations) {
      const img=new Image(); img.src=asset('assets/art/'+s.id+'.webp'); img.alt=''; img.dataset.station=s.id;
      $('scene-images').append(img); artImages.set(s.id,img);
    }
  }
  function buildPresets() {
    const host=$('presets'); host.replaceChildren(); presetButtons.clear();
    for (const s of stations) {
      const mystery=s===last && !foundReturn;
      const button=node('button','preset'+(mystery?' preset-mystery':''));
      button.type='button'; button.dataset.station=s.id; button.style.setProperty('--preset-colour',s.colour);
      button.setAttribute('aria-label',mystery?'Investigate the unlisted signal':'Tune '+s.name+' at '+fmt(s.frequency)+' FM');
      if (mystery) {
        const thumb=node('span','preset-art mystery-art'); thumb.append(symbol('lock')); button.append(thumb);
      } else {
        const img=new Image(); img.className='preset-art'; img.alt=''; img.src=asset('assets/art/'+s.id+'.webp'); button.append(img);
      }
      const copy=node('span','preset-copy');
      copy.append(node('span','preset-frequency',mystery?'???.? MHz':fmt(s.frequency)+' FM'),node('span','preset-title',mystery?'Unlisted signal':s.name));
      button.append(copy);
      button.addEventListener('click',() => mystery ? openNotes() : listenTo(s.frequency));
      host.append(button); presetButtons.set(s.id,button);
    }
    markPreset();
  }
  function markPreset() {
    for (const [id,button] of presetButtons) {
      const selected=station?.id===id && strength>=.55 && (id!=='return'||foundReturn);
      button.classList.toggle('selected',selected); button.setAttribute('aria-pressed',String(selected));
    }
  }
  function discoverReturn() {
    if (foundReturn || !hasAllClues() || !deck.active || station!==last || frequency!==last.frequency) return;
    globalThis.experimentAction?.('complete');
    foundReturn=true; saveLog(); buildPresets();
    toast('A phone is ringing in the Yarra. Return line logged.');
  }
  function updateStationCopy() {
    const answered=station===last && receipt;
    $('pad-label').textContent=answered?'Read postcard':station?.pad || 'No signal';
    $('station-description').textContent=answered?'Two more passengers on the last tram.':
      station?.description || 'Sweep the band. There’s a voice somewhere in the noise.';
  }
  function tune(value) {
    frequency=Math.max(875,Math.min(1080,Math.round(value)));
    const nearest=available(frequency).reduce((best,s) => Math.abs(s.frequency-frequency)<Math.abs(best.frequency-frequency)?s:best);
    const distance=Math.abs(nearest.frequency-frequency);
    station=distance<=5?nearest:null;
    strength=station ? [1,.84,.62,.39,.21,.09][distance] : 0;
    deck.setSignal(station?.id || null,strength);
    if (strength>=.55) deck.tape?.mark(station.name);
    const parts=fmt(frequency).split('.');
    $('frequency').replaceChildren(document.createTextNode(parts[0]),node('span','decimal','.'),document.createTextNode(parts[1]));
    $('dial').setAttribute('aria-valuenow',fmt(frequency)); $('dial').setAttribute('aria-valuetext',fmt(frequency)+' megahertz');
    setNeedle($('dial-needle'),frequency);
    setFineDial(frequency);
    document.documentElement.style.setProperty('--accent',station?.colour || '#afb292');
    for (const [id,img] of artImages) img.classList.toggle('current',id===station?.id);
    $('scene-images').style.setProperty('--picture-opacity',String(.36+strength*.64));
    $('station-name').textContent=station?.name || 'Between stations';
    updateStationCopy();
    $('location').textContent=station?.location || 'Unoccupied band';
    $('carrier-state').textContent=strength>=.55?'Signal lock':station?'Weak carrier':'No carrier';
    $('feed').classList.toggle('unlocked',strength<.55);
    $('open-art').hidden=!station; $('perform').disabled=!station || strength<.55;
    $('replay').disabled=!station || strength<.55;
    discoverReturn(); markPreset(); lastCaption=''; tick(); instruments?.invalidate();
  }
  async function start() {
    if (deck.active) return true;
    if (!starting) {
      $('listen').disabled=true; $('listen-label').textContent='Tuning in…';
      starting=deck.start().then(() => {
        globalThis.experimentAction?.('start');
        discoverReturn(); refreshTransport(); instruments.invalidate(); tick(); return true;
      }).catch(() => {
        toast('Audio output is unavailable. Open the offline receiver in a browser with sound enabled.');
        return false;
      }).finally(() => { starting=null; $('listen').disabled=false; refreshTransport(); });
    }
    return starting;
  }
  async function listenTo(value) { tune(value); await start(); }
  async function pause() {
    const completion=deck.pause(); refreshTransport(); instruments.invalidate(); tick(); await completion; refreshTransport();
  }
  async function toggleListen() {
    if (starting) return;
    if (deck.active) await pause(); else await start();
  }
  function refreshTransport() {
    const recording=Boolean(deck.tape?.current);
    $('play-icon').setAttribute('href',deck.active?'#i-pause':'#i-play');
    $('listen-label').textContent=deck.active?'Pause radio':'Listen live';
    $('listen').setAttribute('aria-pressed',String(deck.active));
    $('scope-mode').textContent=deck.active?'Oscilloscope':'Band scan';
    $('scope-right').textContent=deck.active?'Audio out':'87.5–108 MHz';
    $('oscilloscope').setAttribute('aria-label',deck.active?'Live stereo mix waveform':'Carrier strengths across the FM band');
    $('record').disabled=recordBusy; $('record').setAttribute('aria-pressed',String(recording));
    $('record').classList.toggle('recording',recording);
    $('record-icon').setAttribute('href',recording?'#i-stop':'#i-reel');
    $('record-label').textContent=recording?'Stop '+duration(deck.ctx.currentTime-deck.tape.current.startAt):'Record tape';
    $('record').setAttribute('aria-label',recording?'Stop and save recording':'Record tape');
  }
  async function record() {
    if (recordBusy) return;
    recordBusy=true; refreshTransport();
    try {
      if (deck.tape?.current) await deck.tape.stop();
      else if (await start()) {
        await deck.tape.start(strength>=.55?station.name:'Between stations');
        if (!deck.active) await deck.tape.stop();
        else toast('Tape rolling. Stop it here or let the 60-second reel run out.');
      }
    } catch { toast('The tape transport could not start in this browser.'); }
    finally { recordBusy=false; refreshTransport(); }
  }
  async function saveTape(tape) {
    try {
      if (!tape) { toast('The reel stopped before it caught any audio.'); return; }
      const durable=await shelf.save(tape); tapeCount=(await shelf.list()).length; $('tape-count').textContent=tapeCount;
      toast(durable?'Tape saved to the tape box.':'Tape is in this session’s box. Download the WAV to keep it.');
      if (modal==='tapes') openTapes();
    } finally { refreshTransport(); }
  }
  async function perform() {
    if (!station || strength<.55) return;
    if (station===last && receipt) { openReply(); return; }
    if (!await start()) return;
    if (station===last) { openReply(); return; }
    deck.score.pad(); $('perform').classList.add('struck');
    clearTimeout(padTimer); padTimer=setTimeout(() => $('perform').classList.remove('struck'),170);
  }
  function logFragment(id) {
    if (fragments.has(id)) return;
    fragments.add(id); saveLog(); $('notes-count').textContent=fragments.size+'/3';
    if (modal==='notes') updateNotes();
    toast(fragments.size===3?'Three fragments logged. The return frequency is in your field notes.':'Return-frequency fragment copied to field notes.');
  }
  function setCaption(label,quote) {
    const signature=label+'|'+quote;
    if (signature===lastCaption) return;
    $('wire-label').textContent=label; $('caption').textContent=quote; lastCaption=signature;
  }
  function tick() {
    const current=clock(Date.now());
    if (current!==lastClock) { $('clock').textContent=current; lastClock=current; }
    if (deck.tape?.current) $('record-label').textContent='Stop '+duration(deck.ctx.currentTime-deck.tape.current.startAt);
    if (deck.keyer) {
      const keyer=deck.keyer, elapsed=deck.ctx.currentTime-keyer.start;
      if (deck.ctx.currentTime>=keyer.end) {
        setCaption('Listening','Waiting for the tram bell…');
        if (modal==='reply' && $('reply-status')) $('reply-status').textContent='Listening for the tram bell…';
        return;
      }
      const index=Math.max(0,keyer.letters.findLastIndex(item => elapsed>=item.at));
      setCaption('Keying out','Sending “'+keyer.message+'” · '+(index+1)+' / '+keyer.letters.length);
      if (modal==='reply' && $('reply-status')) $('reply-status').textContent='On the wire · '+(index+1)+' of '+keyer.letters.length+' characters';
      return;
    }
    if (!station || strength<.55) {
      setCaption('Band noise',station?'A voice is breaking through. Fine-tune for a clear bulletin.':'Open frequency. Drag the dial or recall a station below.'); return;
    }
    const info=voices[station.id], bulletin=deck.bulletin;
    if (station===last && receipt && (!bulletin || deck.ctx.currentTime>bulletin.start+bulletin.duration+.65)) {
      setCaption('Message received','Two bells. The caller made it to the tram. Her postcard is in your field notes.'); return;
    }
    if (!deck.active) { setCaption('Preview','“'+info.cues[0].text+'”'); return; }
    if (!bulletin || bulletin.id!==station.id) { setCaption('On the wire','Waiting for the station ident…'); return; }
    const elapsed=deck.ctx.currentTime-bulletin.start;
    const trigger=clueCue[station.id];
    if (trigger!==undefined && elapsed >= (info.clueAt ?? info.cues[trigger].at+.4)) logFragment(station.id);
    if (elapsed<0) { setCaption('On the wire','Carrier acquired.'); return; }
    if (elapsed>bulletin.duration+.65) {
      setCaption('Music bed',station===last?'The caller is listening. Choose Answer call to send her a signal to follow home.':'The music continues. The next bulletin follows shortly.'); return;
    }
    const cue=info.cues.findLast(c => c.at<=elapsed) || info.cues[0];
    setCaption(bulletin.captionOnly?'Caption feed':'On the wire','“'+cue.text+'”');
  }

  function clearModalMedia() {
    currentTake?.pause();
    if (tapeContext) { tapeContext.close(); tapeContext=null; }
    for (const url of modalUrls) URL.revokeObjectURL(url);
    modalUrls=[];
  }
  function show(kind,eyebrow,title) {
    modalToken++; clearModalMedia(); modal=kind; const dialog=$('drawer');
    dialog.classList.toggle('art-dialog',kind==='art');
    $('dialog-eyebrow').textContent=eyebrow; $('dialog-title').textContent=title;
    const body=$('dialog-content'); body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    return body;
  }
  function close() { if ($('drawer').open) $('drawer').close(); }
  $('drawer').addEventListener('close',() => { if ($('drawer').open) return; modal=''; modalToken++; clearModalMedia(); });
  $('drawer').addEventListener('click',event => { if (event.target===$('drawer')) close(); });
  $('close-dialog').addEventListener('click',close);

  function openArt() {
    if (!station) return;
    const body=show('art',fmt(station.frequency)+' FM  /  '+station.location,station.name);
    const img=new Image(); img.className='full-art'; img.alt=station.alt; img.src=asset('assets/art/'+station.id+'.webp');
    body.append(img,node('p','',station.description));
  }
  function openNotes() {
    const body=show('notes','Operator’s log','Field notes');
    body.append(node('p','dialog-intro','Stay for each announcer’s clue. Once all three pieces are in these notes, tune the frequency they spell out.'));
    const list=node('ol','note-list'); list.id='note-list'; body.append(list); updateNotes();
    const form=node('form');
    form.innerHTML='<label class="form-label" for="direct-frequency">Dial a frequency</label><div class="form-row"><input id="direct-frequency" type="text" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="87.5–108.0 MHz" required><button class="pill-button primary-action" type="submit">Tune in</button></div><p class="reply-status" id="tune-status" role="status"></p>';
    form.addEventListener('submit',event => {
      event.preventDefault();
      const input=$('direct-frequency').value.trim().replace(',','.');
      let number=/^\d{2,4}(?:\.\d)?$/.test(input)?Number(input):NaN;
      if (!input.includes('.') && number>=875) number/=10;
      if (!Number.isFinite(number) || number<87.5 || number>108) { $('tune-status').textContent='Use a frequency from 87.5 to 108.0 MHz.'; return; }
      close(); listenTo(Math.round(number*10));
    });
    body.append(form);
    if (foundReturn) {
      const replyButton=action(receipt?'Read postcard':'Answer the return line',async () => {
        if (!receipt) await listenTo(last.frequency);
        openReply();
      },'pill-button','radio');
      replyButton.id='notes-return'; body.append(replyButton);
    }
  }
  function updateNotes() {
    const list=$('note-list'); if (!list) return;
    list.replaceChildren();
    for (const s of known) {
      const li=node('li','note-row'), row=node('div','note-heading');
      row.append(node('strong','',s.name),node('span',fragments.has(s.id)?'code-piece':'small-label',fragments.has(s.id)?s.digits:fmt(s.frequency)+' FM'));
      li.append(row,node('p','',fragments.has(s.id)?'“'+voices[s.id].cues[clueCue[s.id]].text+'”':'Awaiting the station bulletin.'));
      list.append(li);
    }
  }
  // The experiments site allows WAV downloads but blocks blob: media URLs.
  // Decode just the selected reel. The live receiver suspends when paused,
  // so the tape box owns its own Web Audio output until the drawer closes.
  function tapePlayer(tape,title,level) {
    const row=node('div','tape-player'), button=action('',toggle,'pill-button');
    const seek=node('input'), time=node('span','small-label');
    seek.type='range'; seek.min=0; seek.max=tape.duration; seek.step=.01;
    seek.setAttribute('aria-label','Seek in '+title+' recording');
    function position(seconds) {
      seek.value=seconds;
      time.textContent=duration(seconds);
      seek.setAttribute('aria-valuetext',time.textContent+' of '+duration(tape.duration));
    }
    function label(playing) {
      const text=playing?'Pause':'Play';
      button.replaceChildren(symbol(playing?'pause':'play'),text);
      button.setAttribute('aria-label',text+' '+title+' recording');
    }
    async function toggle() {
      const playing=currentTake?.button===button;
      currentTake?.pause();
      if (playing) return;
      if (deck.active) pause();
      let source, timer, start;
      function disconnect() {
        if (!source) return;
        source.onended=null; source.stop(); source.disconnect(); source=null;
      }
      const take=currentTake={button,pause() {
        clearInterval(timer); disconnect(); seek.oninput=null; level.oninput=null;
        take.gain?.disconnect();
        label(false); currentTake=null;
      }};
      label(true);
      try {
        const Audio=window.AudioContext || window.webkitAudioContext;
        const ctx=tapeContext ??= new Audio();
        await ctx.resume();
        const buffer=await ctx.decodeAudioData(await tape.blob.arrayBuffer());
        if (currentTake!==take) return;
        take.gain=ctx.createGain();
        take.gain.gain.value=level.valueAsNumber/100;
        take.gain.connect(ctx.destination);
        level.oninput=() => take.gain.gain.setTargetAtTime(level.valueAsNumber/100,ctx.currentTime,.018);
        function playFromCursor() {
          disconnect();
          const offset=seek.valueAsNumber>=buffer.duration?0:seek.valueAsNumber;
          start=ctx.currentTime-offset;
          source=ctx.createBufferSource(); source.buffer=buffer;
          source.connect(take.gain);
          source.onended=() => { source.disconnect(); source=null; take.pause(); position(0); };
          source.start(0,offset);
        }
        playFromCursor();
        seek.oninput=playFromCursor;
        timer=setInterval(() => position(ctx.currentTime-start),100);
      } catch {
        if (currentTake===take) { take.pause(); toast('Could not play this tape. Try downloading the WAV.'); }
      }
    }
    seek.addEventListener('input',() => position(seek.valueAsNumber));
    label(false); position(0); row.append(button,seek,time);
    return row;
  }
  async function openTapes() {
    const body=show('tapes','Receiver recordings','Tape box'), token=modalToken;
    body.append(node('p','dialog-intro','Pull up a reel, or take a stereo WAV with you. Each tape holds up to a minute of the receiver’s output.'));
    const tapes=await shelf.list(); if (token!==modalToken || modal!=='tapes') return;
    tapeCount=tapes.length; $('tape-count').textContent=tapeCount;
    if (!tapes.length) {
      const blank=node('div','empty-box'); blank.append(symbol('tape')); body.append(blank,node('p','','No tapes yet. Hit Record tape, play with the dial, then press Stop.'));
      const actions=node('div','dialog-actions');
      actions.append(action(deck.tape?.current?'Back to recording':'Record a tape',() => { close(); if (!deck.tape?.current) record(); },'pill-button primary-action','reel'));
      body.append(actions); return;
    }
    const volume=node('label','volume'), level=node('input'), value=node('output');
    level.type='range'; level.value=$('volume').value;
    function updateVolume() {
      value.textContent=level.value+'%';
      level.style.setProperty('--gain',value.textContent);
    }
    level.addEventListener('input',updateVolume); updateVolume();
    volume.append(symbol('volume'),node('span','sr-only','Tape volume'),level,value);
    body.append(volume);
    const list=node('ol','tape-list');
    for (const tape of tapes) {
      const li=node('li','tape-row'), head=node('div','tape-heading');
      const names=tape.stations || []; const title=names.length>1?'Band sweep':(names[0] || 'Aircheck');
      head.append(node('strong','',title),node('span','small-label',duration(tape.duration)+' stereo'));
      const meta=node('p','tape-meta'); meta.textContent=date(tape.created)+' · '+clock(tape.created)+' MEL';
      const url=URL.createObjectURL(tape.blob); modalUrls.push(url);
      const player=tapePlayer(tape,title,level);
      const links=node('div','tape-options'); const file=node('a','','Download WAV');
      file.onclick=()=>globalThis.experimentAction?.('download');
      file.href=url; file.download='wrongwave-'+new Date(tape.created).toISOString().replace(/[:.]/g,'-')+'.wav';
      const erase=action('Erase',() => {
        if (erase.dataset.confirm!=='yes') { erase.dataset.confirm='yes'; erase.textContent='Confirm erase'; return; }
        shelf.erase(tape.id).then(() => openTapes()).catch(() => toast('The tape box could not erase this reel.'));
      },'text-button');
      links.append(file,erase); li.append(head,meta);
      if (names.length>1) li.append(node('div','small-label',names.join(' / ')));
      li.append(player,links); list.append(li);
    }
    body.append(list);
  }
  function openReply() {
    if (!receipt || deck.keyer) { composeReply(); return; }
    const card=receipt;
    const body=show('reply','100.9 FM  /  Yarra River','A postcard from the caller');
    const print=node('div','field-print');
    print.append(node('small','','Your message reached me'),node('strong','',card.message),node('p','',last.postcardNote),
      node('small','','— The caller on the Yarra'),node('small','card-id',card.id+'  /  '+date(card.created)));
    const actions=node('div','dialog-actions');
    actions.append(action('Save postcard',async () => {
      try { await postcard(card); } catch { toast('The postcard could not be saved. Open the offline edition and try again.'); }
    },'pill-button primary-action','download'),action('Write again',() => { composeReply(); $('reply-message').focus(); }));
    body.append(print,node('p','postcard-explainer','Radio operators call this a QSL card. It’s a postcard that says “I heard you.”'),actions);
  }
  function composeReply(draft='THE KETTLE IS ON') {
    const body=show('reply','100.9 FM  /  Yarra River',receipt?'Write to the caller':'Answer the caller');
    body.append(node('p','dialog-intro',receipt?'The caller is listening from the tram. Send a new message for your postcard and she’ll ring twice to let you know it arrived.':
      'Send her a few words she can follow to the riverbank. Your radio taps them out in Morse. She’ll ring the tram bell twice when she gets there.'));
    const form=node('form');
    form.innerHTML='<label class="form-label" for="reply-message">Your message to the caller</label><input class="message-input" id="reply-message" maxlength="32" autocomplete="off"><div id="morse-preview" class="morse-strip" aria-label="Your message in Morse"></div><div class="dialog-actions"><button class="pill-button primary-action" id="send-reply" type="submit">Send message</button></div><p class="reply-status" id="reply-status" role="status"></p>';
    const input=form.querySelector('input');
    input.value=draft;
    const preview=form.querySelector('.morse-strip');
    const update=() => { preview.textContent=morse(input.value) || '· · ·'; form.querySelector('button').disabled=!cleanMessage(input.value) || Boolean(deck.keyer); };
    if (deck.keyer) { input.value=deck.keyer.message; input.disabled=true; }
    input.addEventListener('input',update); update();
    form.addEventListener('submit',async event => {
      event.preventDefault();
      const message=cleanMessage(input.value); if (!message || deck.keyer) return;
      if (station!==last || strength<.55) tune(last.frequency);
      if (!await start()) return;
      const keyer=deck.send(message); if (!keyer) return;
      input.value=message; input.disabled=true; update();
      const success=await keyer.finished;
      if (success) {
        const created=Date.now(); receipt={message,created,id:qslId(message,created)}; saveLog();
        updateStationCopy(); tick();
        if (modal==='reply') {
          openReply(); $('dialog-title').focus();
        } else {
          if ($('notes-return')) $('notes-return').lastChild.textContent='Read postcard';
          toast('Two bells. Her postcard is in your field notes.');
        }
      } else if (modal==='reply' && !deck.keyer) {
        composeReply(message); $('reply-status').textContent='The signal broke up. Send your message again to reconnect.';
      }
    });
    body.append(form);
  }
  function openManual() {
    const body=show('manual','3WW  /  Operator’s guide','Receiver manual');
    body.append(node('p','dialog-intro','Recall a station or drag across the band. Turn the fine-tuning dial or scroll over it to move in 0.1 MHz steps. Each broadcast carries a voice, a live score and one sound you can play yourself.'));
    const list=node('ul','manual-keys');
    for (const [key,text] of [['Space','Play or pause'],['1 / 2 / 3','Recall a listed station'],['← / →','Tune in 0.1 MHz steps'],['P','Perform the station sound'],['R','Start or finish a tape']]) {
      const li=node('li'); li.append(node('span','',text),node('kbd','',key)); list.append(li);
    }
    body.append(list,node('p','','The announcers have a number for someone who’s trying to get home. Your field notes fill in as their clues come over the air.'));
    body.append(node('p','','Tapes capture the receiver before the speaker volume control. They stay in this browser’s tape box. A WAV download is yours to keep.'));
    body.append(node('p','','Wrongwave FM is an original radio fiction. Each announcer has a voice created for the part with Qwen3-TTS VoiceDesign. The photographs are AI-generated and the scores play live in your browser.'));
  }

  $('listen').addEventListener('click',toggleListen); $('perform').addEventListener('click',perform); $('record').addEventListener('click',record);
  $('open-art').addEventListener('click',openArt); $('open-tapes').addEventListener('click',openTapes);
  $('open-notes').addEventListener('click',openNotes); $('open-manual').addEventListener('click',openManual);
  $('replay').addEventListener('click',async () => {
    if (!station || strength<.55) return;
    if (deck.keyer) { toast('Your return transmission is on the wire.'); return; }
    const wasPlaying=deck.active; if (await start() && (wasPlaying || (station===last && receipt))) deck.syncVoice(true);
  });
  function volume(value) {
    const number=Math.max(0,Math.min(100,Number(value)));
    $('volume').value=number; $('volume-value').textContent=number+'%';
    $('volume').style.setProperty('--gain',number+'%'); deck.setVolume(number/100);
  }
  const storedVolume=read('volume',70); volume(Number.isFinite(storedVolume)?storedVolume:70);
  $('volume').addEventListener('input',event => { volume(event.target.value); write('volume',Number(event.target.value)); });
  const dial=$('dial'); let dragId=null;
  dial.addEventListener('pointerdown',event => {
    if (event.button!==0 || dragId!==null) return;
    dragId=event.pointerId; dial.setPointerCapture(dragId); dial.focus({preventScroll:true});
    tune(fromPointer(dial,event.clientX));
  });
  dial.addEventListener('pointermove',event => {
    if (event.pointerId!==dragId) return;
    const value=fromPointer(dial,event.clientX); if (value!==frequency) tune(value);
  });
  dial.addEventListener('lostpointercapture',() => { dragId=null; });
  dial.addEventListener('keydown',event => {
    const changes={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,PageDown:-10,PageUp:10};
    if (Object.hasOwn(changes,event.key) || ['Home','End'].includes(event.key)) {
      event.preventDefault(); event.stopPropagation(); tune(event.key==='Home'?875:event.key==='End'?1080:frequency+changes[event.key]);
    }
  });
  window.addEventListener('keydown',event => {
    const fineDialFocused=event.target.id==='fine-frequency';
    if (modal || event.ctrlKey || event.metaKey || event.altKey || (!fineDialFocused && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName))) return;
    const key=event.key.toLowerCase();
    if (!fineDialFocused && (key==='arrowleft' || key==='arrowright')) { event.preventDefault(); tune(frequency+(key==='arrowleft'?-1:1)); return; }
    if (event.repeat) return;
    if (key===' ' && event.target.tagName!=='BUTTON') { event.preventDefault(); toggleListen(); }
    else if (['1','2','3'].includes(key)) listenTo(known[Number(key)-1].frequency);
    else if (key==='p') perform(); else if (key==='r') record();
  });
  buildArt(); buildPresets(); $('notes-count').textContent=fragments.size+'/3';
  instruments=new Instruments(() => ({deck,station,frequency,strength,knownStations:available()}));
  tune(883); refreshTransport();
  shelf.list().then(tapes => { tapeCount=tapes.length; $('tape-count').textContent=tapeCount; });
  setInterval(tick,200);
})();
