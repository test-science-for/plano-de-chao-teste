// Leitura das datas escritas à mão no quadro da Dupla (em teste, só para o dono). Recebe uma folha com até 8 datas recortadas, sem nome de produto nem assinatura.
// A foto passa pela memória, vai para a inteligência artificial da própria Cloudflare e some: nada é guardado aqui.
import { ehJpeg, falhou, lerFoto } from './ia.js';
import { ehDono, gasta } from './porta.js';

export const MAX_FOLHA = 300000;
// Uma folha gasta uns 5 neurons dos 10 mil grátis do dia, que são divididos com a voz. O quadro maior usa 27 folhas, porque cada data é lida duas vezes.
const FOLHAS_POR_DIA = 400;
const PEDIDO = `Each numbered row of the image is one handwritten date from a board in Brazil, written as day / month / year over printed lines and slashes.
Copy the digits you see in each row. The number 1 may have a base line, 7 may have a crossbar, 9 may look like an S with a closed top.
If a row has only dashes or is blank, write -. If any digit is not clear, write ? in its place.
Answer with one line per row and nothing else, like this:
1) 03/11/27
2) -`;

// Uma resposta por linha: 'dd/mm/aa', '-' (sem data) ou '?' (não deu para ler). Linha que não veio, ou que veio duas vezes, é '?'.
export function lerResposta(texto, n) {
  const out = Array(n).fill('');
  for (const l of String(texto || '').split('\n')) {
    const m = /^\W*(\d{1,2})\s*[).:]\s*(.*)$/.exec(l), i = m ? m[1] - 1 : -1;
    if (i < 0 || i >= n) continue;
    const d = /^(\d{2})\s*\/\s*(\d{2})\s*\/\s*(?:20)?(\d{2})\W*$/.exec(m[2]);
    out[i] = out[i] ? '?' : d ? d.slice(1).join('/') : /^[\s\-–—_/.*]*$/.test(m[2]) ? '-' : '?';
  }
  return out.map(x => x || '?');
}

export async function quadro(req, env, diz) {
  if (!await ehDono(req, env)) return diz({ erro: 'senha' }, 401);
  const n = +new URL(req.url).searchParams.get('n');
  if (!Number.isInteger(n) || n < 1 || n > 8) return diz({ erro: 'formato' }, 400);
  const b = new Uint8Array(await req.arrayBuffer());
  if (b.length > MAX_FOLHA) return diz({ erro: 'grande demais' }, 413);
  if (!ehJpeg(b)) return diz({ erro: 'formato' }, 400);
  if (!await gasta(env, 'quadro', FOLHAS_POR_DIA)) return diz({ erro: 'limite do dia' }, 429);
  try { return diz({ linhas: lerResposta(await lerFoto(env, b, PEDIDO, 200), n) }); } catch (e) { return falhou(e, 'quadro', diz); }
}
