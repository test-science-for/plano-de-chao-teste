// Peça separada do Plano de Chão, com licença própria: GPL-3.0-or-later (ver LICENSE e LEIA-ME.md nesta pasta).
// Roda sozinha num Worker. Entra um WAV de 16 kHz, mono, 16 bits; sai o texto em português. Nada sai do celular.
//   recebe { id, wav }   (sem wav: só deixa o motor pronto)
//   devolve { id, texto } ou { id, erro }
const GUARDA = 'plano-tinyasr';
let motor = null;

async function guardado(nome) {
  const r = await (await caches.open(GUARDA)).match(new URL(nome, self.location).href);
  if (!r) throw new Error('falta ' + nome);
  const b = new Uint8Array(await r.arrayBuffer());
  // Alguns servidores já entregam o .gz aberto.
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

async function liga() {
  const wasm = await guardado('motor.wasm');
  const x = (await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } })).instance.exports;
  const mem = () => new Uint8Array(x.memory.buffer);
  const texto = p => { if (!p) return ''; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
  const poe = b => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return p; };
  const erro = x.tinyasr_alloc(512);
  const carrega = async nome => { const b = await guardado(nome); return [poe(b), b.length]; };
  const m = await carrega('en-es-it-pt.tzf.gz'), v = await carrega('silero_vad.onnx.gz');
  mem()[erro] = 0;
  const modelo = x.tinyasr_load(m[0], m[1], v[0], v[1], erro, 512);
  x.tinyasr_dealloc(m[0], m[1]); x.tinyasr_dealloc(v[0], v[1]);
  if (!modelo) throw new Error(texto(erro) || 'modelo');
  const pt = poe(new TextEncoder().encode('pt\0'));
  return som => {
    mem()[erro] = 0;
    const f = x.tinyasr_file_new(modelo, pt, 0, erro, 512), palavras = [];
    if (!f) throw new Error(texto(erro) || 'leitura');
    const colhe = () => { for (let r = x.tinyasr_file_next(f); r; r = x.tinyasr_file_next(f)) palavras.push(...JSON.parse(texto(r)).map(w => w.text)); };
    const p = x.tinyasr_alloc(som.length * 4);
    new Float32Array(x.memory.buffer, p, som.length).set(som);
    x.tinyasr_file_push(f, p, som.length); x.tinyasr_dealloc(p, som.length * 4);
    colhe(); x.tinyasr_file_finish(f); colhe(); x.tinyasr_file_free(f);
    return palavras.join(' ').replace(/\s+/g, ' ').trim();
  };
}

onmessage = async ({ data: { id, wav } }) => {
  try {
    const ouve = await (motor ||= liga());
    postMessage({ id, texto: wav ? ouve(Float32Array.from(new Int16Array(wav, 44), k => k / 32768)) : '' });
  } catch (e) { postMessage({ id, erro: String(e?.message || e) }); }
};
