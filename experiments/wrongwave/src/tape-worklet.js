// Transfer PCM in blocks rather than posting a message for each 128-sample render quantum.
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
