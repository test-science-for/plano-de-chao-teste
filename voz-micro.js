// Roda na parte de áudio do navegador: só entrega o som do microfone em pedaços para o js/voz-grava.js.
registerProcessor('voz-micro', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process([e]) {
    const c = e[0];
    if (c) for (let i = 0; i < c.length; i++) { this.b[this.n++] = c[i]; if (this.n === this.b.length) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
});
