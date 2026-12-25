// Peças dos testes que comparam versões: abre um servidor que entrega o app da pasta ou de um commit antigo, sem copiar nada para o disco.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { promisify } from 'node:util';

const root = import.meta.dirname, roda = promisify(execFile);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
export const git = async (...a) => (await roda('git', a, { cwd: root, encoding: 'buffer', maxBuffer: 1 << 28 })).stdout;

// Uma versão do app: de um commit, ou a que está na pasta quando não vem commit.
export function versao(commit) {
  const guardado = new Map();
  return async caminho => {
    const p = normalize(caminho).replaceAll('\\', '/').replace(/^(\.\.?\/|\/)+/, '');
    if (!commit) return readFile(join(root, p));
    if (!guardado.has(p)) guardado.set(p, git('show', commit + ':' + p));
    return guardado.get(p);
  };
}
// O número da versão fica em js/base.js desde a v0.87; antes ficava no app.js.
export async function numero(le) {
  for (const f of ['js/base.js', 'app.js']) {
    const m = /APP_BUILD\s*=\s*(\d+),\s*APP_VERSION\s*=\s*'([^']+)'/.exec(await le(f).catch(() => ''));
    if (m) return { build: +m[1], nome: m[2] };
  }
  return { build: 0, nome: '?' };
}
// `ar.le` é a versão publicada: trocar por outra é publicar. `ar.caiu` corta o sinal.
export async function servidor(le) {
  const ar = { le, caiu: false }, s = createServer(async (req, res) => {
    if (ar.caiu) return req.socket.destroy();
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    try { const corpo = await ar.le(p); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(corpo); } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => s.listen(0, 'localhost', r));
  ar.url = `http://localhost:${s.address().port}/`;
  ar.fecha = () => { s.closeAllConnections(); s.close(); };
  return ar;
}
