// Voz no app instalado do iPhone: grava só enquanto alguém fala, corta no silêncio e o servidor devolve o texto (servidor/voz.js).
// Começa e termina no toque da pessoa. O som fica só na memória e some depois de enviado.
const VOZ_HZ = 16000, VOZ_QUADRO = 320, VOZ_MAX = 15 * 50; // quadros de 20 ms
const temMicrofone = () => !!(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode);
const podeGravar = () => !!SERVIDOR_AVISOS && temMicrofone();

// Separa fala de silêncio pelo volume, comparado com o barulho do lugar. entra(som) devolve as falas prontas.
class VozCorte {
  constructor(hz) { this.passo = hz / VOZ_HZ; this.pos = 0; this.soma = 0; this.qt = 0; this.q = []; this.antes = []; this.fala = null; this.liso = 0; this.vales = []; this.alto = 0; this.quieto = 0; this.ativos = 0; }
  entra(som) {
    const out = [];
    for (const x of som) {
      this.soma += x; this.qt++;
      if (++this.pos < this.passo) continue;
      this.pos -= this.passo; this.q.push(this.soma / this.qt); this.soma = this.qt = 0;
      if (this.q.length === VOZ_QUADRO) { const f = this.quadro(this.q); this.q = []; if (f) out.push(f); }
    }
    return out;
  }
  quadro(q) {
    const v = Math.sqrt(q.reduce((s, x) => s + x * x, 0) / q.length), fundo = Math.min(1, ...this.vales), voz = v > Math.max(.003, fundo * 1.9);
    // Barulho do lugar = o ponto mais baixo dos últimos 2,5 s. Entre uma sílaba e outra a fala desce até ele.
    this.liso += (v - this.liso) * .3; this.vales.push(this.liso); if (this.vales.length > 125) this.vales.shift();
    if (!this.fala) {
      this.antes.push(q); if (this.antes.length > 20) this.antes.shift();
      this.alto = voz ? this.alto + 1 : 0;
      if (this.alto >= 4) { this.fala = this.antes; this.antes = []; this.quieto = 0; this.ativos = this.alto; }
      return null;
    }
    this.fala.push(q);
    if (voz) { this.quieto = 0; this.ativos++; } else this.quieto++;
    return this.quieto >= 40 || this.fala.length >= VOZ_MAX ? this.fim() : null;
  }
  // Estalo de menos de 0,2 s não é palavra.
  fim() { const f = this.fala, ok = f && this.ativos >= 10; this.fala = null; this.alto = this.quieto = this.ativos = 0; return ok ? vozWav(f.flat()) : null; }
}
function vozWav(som) {
  const d = new DataView(new ArrayBuffer(44 + som.length * 2)), t = (i, s) => { for (let k = 0; k < s.length; k++) d.setUint8(i + k, s.charCodeAt(k)); };
  t(0, 'RIFF'); d.setUint32(4, 36 + som.length * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, VOZ_HZ, true); d.setUint32(28, VOZ_HZ * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, som.length * 2, true);
  som.forEach((x, i) => { d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true); });
  return d.buffer;
}

async function vozGrava() {
  const v = voz, g = v.grava = { fila: [], indo: false };
  // Sem internet: a peça vai se aprontando enquanto a pessoa começa a falar.
  if (v.local) vlOuve().catch(() => {});
  try {
    // O iPhone só liga o som se isto acontecer dentro do toque, antes de qualquer espera.
    g.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ligou = g.ctx.resume();
    g.mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    await ligou; await g.ctx.audioWorklet.addModule('voz-micro.js?v=' + APP_BUILD);
  } catch (e) {
    vozSolta(g);
    if (voz === v) { v.grava = null; vozCampo(e?.name === 'NotAllowedError' ? 'O microfone está bloqueado para o app.' : 'O microfone não ligou.'); }
    return;
  }
  // Saiu da tela enquanto o celular pedia a permissão: desliga na hora.
  if (voz !== v || v.fim) { vozSolta(g); if (voz === v) { vozPara(); render(); } return; }
  g.corte = new VozCorte(g.ctx.sampleRate); g.no = new AudioWorkletNode(g.ctx, 'voz-micro');
  g.no.port.onmessage = e => { if (voz !== v || v.fim) return; const f = g.corte.entra(e.data); vozEstado(); f.forEach(vozEnvia); };
  g.ctx.createMediaStreamSource(g.mic).connect(g.no); g.no.connect(g.ctx.destination); // não toca nada: a saída é muda
  g.mic.getAudioTracks()[0].onended = () => { if (voz === v && !v.fim) vozCai('O microfone desligou.'); };
  vozEstado();
}
function vozSolta(g) { if (!g) return; g.mic?.getTracks().forEach(t => { t.onended = null; t.stop(); }); if (g.no) g.no.port.onmessage = null; g.ctx?.close().catch(() => {}); g.mic = g.no = g.ctx = null; }
function vozCai(aviso) { vozSolta(voz.grava); voz.grava = null; voz.fim = false; vozCampo(aviso); }
// Uma linha só diz o que está acontecendo: ouvindo, gravando a fala ou esperando o texto.
function vozEstado() {
  const g = voz?.grava, el = document.querySelector('#voz-texto');
  if (!g || !el) return;
  const t = !g.corte ? 'Ligando o microfone…' : g.corte.fala && !voz.fim ? 'Ouvindo você…' : g.indo ? 'Entendendo…' : voz.texto ? vozFim(voz.texto) : 'Pode falar.';
  if (el.textContent !== t) el.textContent = t;
}
// Uma fala por vez, na ordem: a data de uma pode completar o produto da anterior.
function vozEnvia(wav) { if (wav) { voz.grava.fila.push(wav); vozAnda(); } }
async function vozAnda() {
  const v = voz, g = v?.grava;
  if (!g || g.indo) return;
  const wav = g.fila.shift();
  if (!wav) { if (v.fim) { vozPara(); render(); } else vozEstado(); return; }
  g.indo = true; vozEstado();
  const pede = async () => v.local ? Response.json({ texto: await vlOuve(wav) }) : fetch(SERVIDOR_AVISOS + '/voz', { method: 'POST', body: wav, signal: AbortSignal.timeout(15000) });
  let r = null;
  try { r = await pede(); } catch { if (voz === v) try { r = await pede(); } catch {} }
  const x = await r?.json().catch(() => null), d = r?.ok ? x : null;
  g.indo = false;
  if (voz !== v) return;
  if (!d) { vozCai((r ? r.status === 429 ? x?.erro === 'limite deste celular' ? 'Este celular já usou a voz de hoje. Volta amanhã.' : 'A cota de voz de hoje acabou. Volta às 21h.' : 'O servidor não respondeu.' : v.local ? 'A voz sem internet parou.' : 'Sem internet.') + ' A última fala não entrou.'); return; }
  if (d.texto) { v.texto = (v.antes + ' ' + d.texto).trim(); vozAnota(true); if (voz !== v) return; v.antes = v.resto || ''; v.feitos = []; }
  vozAnda();
}
// Parar no toque: a fala que ficou no meio ainda vale. O segundo toque não espera.
function vozTermina() {
  const g = voz.grava, f = g.corte?.fim();
  voz.fim = true; vozSolta(g);
  if (f) g.fila.push(f);
  if (g.fila.length || g.indo) { render(); vozEstado(); vozAnda(); } else { vozPara(); render(); }
}
