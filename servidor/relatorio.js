// Leitura do relatório impresso por hora (em teste, só para o dono). Recebe a foto do papel, recortada no celular.
import { ehJpeg, falhou, lerFoto } from './ia.js';
import { ehDono, gasta } from './porta.js';

export const MAX_RELATORIO = 900000;
// Uma foto gasta uns 13 neurons dos 10 mil grátis do dia, que são divididos com a voz e o quadro.
const FOTOS_POR_DIA = 150;
// As horas do plantão e a de antes: com ela dá para conferir a conta do acumulado desde a primeira.
export const HORAS = { dia: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], noite: [0, 1, 2, 3, 17, 18, 19, 20, 21, 22, 23] };
const dd = n => String(n).padStart(2, '0');
const COPIE = (tipo, colunas, horas, exemplo) => `This is a photo of a printed ${tipo}. Each row has: ${colunas} Do not guess: if a digit is not clear, write ? in its place. If a row is unreadable, skip it.
Answer with one line per row and nothing else, like this:
${exemplo}`.replace('HH', horas.map(dd).join(', ').replace(/, (\d\d)$/, ' and $1'));
export const pedido = (cozinha, horas) => cozinha
  ? COPIE('kitchen report', `HORA (hour range), G/C (whole number), SN# (whole number), AVG# (decimal), TTS, 035, 050.
Copy only the rows that start at the hours HH, in the order they are printed, only HORA, G/C, SN# and AVG#, exactly as printed.`, horas, '07:00-08:00 12 25 2.08')
  : COPIE('sales report from a cash register', `Hora (hour), TCs (whole number), Vendas (money), TM (average ticket), ACUMU (running total).
Copy only the rows for the hours HH, in the order they are printed, all five columns, exactly as printed.`, horas, '07:00 12 345.67 28.81 4021.90');

// Só passam horas pedidas e números. Cada linha vira [hora, coluna, coluna...]; coluna que não deu para ler é null. Hora repetida não vale.
export function lerLinhas(texto, cozinha, horas) {
  const col = cozinha ? 3 : 4, out = [], vezes = {};
  for (const l of String(texto || '').split('\n')) {
    const m = /^\W*(\d{1,2}):00(?:\s*[-–]\s*\d{1,2}:00)?\s+(.+)$/.exec(l), h = m && +m[1];
    if (!m || !horas.includes(h)) continue;
    vezes[h] = (vezes[h] || 0) + 1;
    const n = m[2].trim().split(/\s+/).slice(0, col).map(x => /^\d{1,7}(\.\d{1,2})?$/.test(x = x.replace(/,/g, '')) ? +x : null);
    while (n.length < col) n.push(null);
    out.push([h, ...n]);
  }
  return out.filter(l => vezes[l[0]] === 1);
}

export async function relatorio(req, env, diz) {
  if (!await ehDono(req, env)) return diz({ erro: 'senha' }, 401);
  const p = new URL(req.url).searchParams, tipo = p.get('tipo'), periodo = p.get('periodo');
  if (!['vendas', 'cozinha'].includes(tipo) || !Object.hasOwn(HORAS, periodo)) return diz({ erro: 'formato' }, 400);
  const b = new Uint8Array(await req.arrayBuffer());
  if (b.length > MAX_RELATORIO) return diz({ erro: 'grande demais' }, 413);
  if (!ehJpeg(b)) return diz({ erro: 'formato' }, 400);
  if (!await gasta(env, 'relatorio', FOTOS_POR_DIA)) return diz({ erro: 'limite do dia' }, 429);
  const cozinha = tipo === 'cozinha', horas = HORAS[periodo];
  try { return diz({ linhas: lerLinhas(await lerFoto(env, b, pedido(cozinha, horas), 480), cozinha, horas) }); } catch (e) { return falhou(e, 'relatorio', diz); }
}
