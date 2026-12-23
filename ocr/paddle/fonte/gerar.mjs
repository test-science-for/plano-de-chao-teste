// Gera ../leitor.js. Depois, suba o ?v= de LEITOR no ocr.js (e no app.js e no test-pwa.mjs): o celular guarda o arquivo.
import { build } from 'esbuild';
const ort = new URL('./node_modules/onnxruntime-web/dist/ort.wasm.min.mjs', import.meta.url).pathname;
await build({ entryPoints: ['worker-entry.js'], bundle: true, format: 'iife', minify: true, outfile: '../leitor.js', logLevel: 'warning', legalComments: 'none',
  plugins: [{ name: 'ort-wasm', setup(b) { b.onResolve({ filter: /^onnxruntime-web(\/wasm)?$/ }, () => ({ path: ort })) } }] });
