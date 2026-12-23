// Leitor PaddleOCR (PP-OCRv6 tiny) num Worker: a página tem CSP sem wasm, o Worker não.
// Para gerar o leitor.js: npm i esbuild onnxruntime-web ppu-paddle-ocr && node gerar.mjs (nesta pasta).
import * as ort from 'onnxruntime-web';
import { PaddleOcrService } from 'ppu-paddle-ocr/web';
const BASE = new URL('./', self.location.href).href;
ort.env.wasm.wasmPaths = BASE;
const gunzip = async f => {
  const r = await fetch(BASE + f);
  if (!r.ok) throw new Error('Sem internet para baixar o leitor. Tente de novo com internet.');
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};
let ready = null;
// th = núcleos do celular para dividir a conta. Mais de um só funciona com a página isolada (sw.js).
const init = th => ready || (ready = (async () => {
  ort.env.wasm.numThreads = self.crossOriginIsolated ? th || 1 : 1;
  if (ort.env.wasm.numThreads > 1) ort.env.wasm.initTimeout = 12000;
  ort.env.wasm.wasmBinary = await gunzip('ort.wasm.gz');
  const [det, rec] = await Promise.all([gunzip('det.ort.gz'), gunzip('rec.ort.gz')]);
  const svc = new PaddleOcrService({ model: { detection: det, recognition: rec, charactersDictionary: BASE + 'dict.txt' } });
  await svc.initialize();
  return svc;
})().catch(e => { ready = null; throw e }));
self.onmessage = async e => {
  const { id, bitmap, th, warm } = e.data;
  try {
    const svc = await init(th);
    if (!bitmap) {
      // Aquecer: uma leitura de mentira deixa a primeira de verdade mais rápida.
      if (warm) {
        const w = new OffscreenCanvas(640, 200), x = w.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 200); x.fillStyle = '#111'; x.font = '30px monospace';
        x.fillText('20:00  53  3077.49', 30, 60); x.fillText('21:00  35  1945.62', 30, 130);
        await svc.recognize(w);
      }
      return self.postMessage({ id, ok: true, th: ort.env.wasm.numThreads });
    }
    const c = new OffscreenCanvas(bitmap.width, bitmap.height);
    c.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close();
    const r = await svc.recognize(c);
    self.postMessage({
      id, ok: true,
      text: (r.lines || []).map(l => l.map(x => x.text).join(' ')).join('\n'),
      items: (r.lines || []).map(l => l.map(x => [x.text, Math.round(x.box.x), Math.round(x.box.y), Math.round(x.box.width), Math.round(x.box.height)])),
    });
  } catch (err) { self.postMessage({ id, ok: false, error: String((err && err.message) || err) }) }
};
