// Horário de pico com IA (em teste, só pela tela Desenvolvedor): o mesmo formulário e a mesma câmera do plantão, mas quem lê o papel é a inteligência artificial do servidor.
// A foto só sai do celular no toque em Ler com IA, e vai só o papel recortado. O leitor do celular não entra na conta: a ideia é comparar os dois na loja.
const comIA = f => f?.dataset?.ia !== undefined;

function riAbre() {
  if (!chaveDono()) return toast('Entre com a senha do dono em Quem usa o app');
  const s = shift(), t = 'Horário de pico com IA';
  if (s) editaPlantao(s, t); else modal(t, shiftForm());
  document.querySelector('[data-shift-form]').dataset.ia = '';
}

const riTela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
// Só o papel, com folga. Se não achar o papel, vai a foto inteira.
function riRecorta(img) {
  const B = 8, bw = 52, W = bw * B, bh = Math.max(4, Math.round(W * img.height / img.width / B)), H = bh * B, p = riTela(W, H), x = p.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H), q = new Float32Array(bw * bh), tx = new Float32Array(bw * bh), bloco = (X, Y) => (Y >> 3) * bw + (X >> 3);
  for (let i = 0; i < g.length; i++) { g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; q[bloco(i % W, i / W | 0)] += g[i] / 64; }
  for (let Y = 1; Y < H - 1; Y++) for (let X = 1; X < W - 1; X++) { const i = Y * W + X; tx[bloco(X, Y)] += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W]) / 64; }
  const claro = Math.max(20, [...q].sort((a, b) => b - a)[q.length >> 3]), c = acharPapel(q, tx, bw, bh, claro, true) || { x: 0, y: 0, w: 1, h: 1 };
  const x0 = Math.max(0, c.x - c.w * .08 - 1 / bw), y0 = Math.max(0, c.y - c.h * .05 - 1 / bh), x1 = Math.min(1, c.x + c.w * 1.08 + 1 / bw), y1 = Math.min(1, c.y + c.h * 1.05 + 1 / bh);
  const w = (x1 - x0) * img.width, h = (y1 - y0) * img.height, k = Math.min(1, 1500 / Math.min(w, h), 2200 / Math.max(w, h)), o = riTela(w * k, h * k), y = o.getContext('2d');
  y.imageSmoothingQuality = 'high'; y.drawImage(img, x0 * img.width, y0 * img.height, w, h, 0, 0, o.width, o.height);
  return o;
}

// Foto muito tremida ou muito escura não é enviada: nela a IA erra ou inventa os números, às vezes de um jeito que fecha a conta do papel.
// Medido nas fotos de teste: onde ela errou o pico ou inventou, a régua de letra deu até 0,15; nas que ela leu sem erro, 0,22 ou mais.
const riRuim = papel => { const q = OCR.quality(papel); return q.text < .18 ? q.light < 60 ? 'dark' : 'blur' : null; };

// Confere cada hora com a conta do próprio papel. Vendas: Vendas ÷ TM = TCs e o acumulado de antes + Vendas = acumulado. Cozinha: produtos ÷ pedidos = média.
// Pega dígito trocado. Não pega foto ilegível: ali a IA inventa até o acumulado fechando, e quem segura é a trava de riRuim.
function riConfere(linhas, cozinha) {
  const perto = (a, b, f) => Math.abs(a - b) <= f + 1e-6;
  if (cozinha) return linhas.filter(l => l[2] != null).map(([h, gc, sn, md]) => ({ h, gc, products: sn, ok: gc === 0 ? sn === 0 : gc > 0 && md != null && perto(sn / gc, md, .0051) }));
  const l = [...linhas].sort((a, b) => a[0] - b[0]), dia = h => h < 5 ? 0 : 1;
  const conta = ([, tc, v, tm]) => tc > 0 && v > 0 && tm > 0 && perto(v / tc, tm, .0051);
  // A linha de antes é da mesma parte do dia: madrugada e noite não se emendam.
  const soma = i => { const a = l[i - 1], b = l[i]; if (!b || b[2] == null || b[4] == null) return false; if (a && dia(a[0]) === dia(b[0])) return a[4] != null && perto(a[4] + b[2], b[4], .011); return b[0] < 5 && perto(b[2], b[4], .011); };
  const comeca = i => l[i][0] >= 5 && (!l[i - 1] || dia(l[i - 1][0]) !== dia(l[i][0]));
  return l.map((x, i) => ({ h: x[0], gc: x[1], ok: conta(x) && (soma(i) || comeca(i) && soma(i + 1)) })).filter(x => x.gc != null);
}

// Manda o papel e devolve o resultado no formato do leitor do celular (ocr.js): o formulário e a câmera mostram os dois do mesmo jeito.
async function riLe(papel, ar, per) {
  const coz = ar === 'Cozinha', foto = await new Promise(r => papel.toBlob(r, 'image/jpeg', .85));
  let linhas;
  try {
    const r = await fetch(SERVIDOR_AVISOS + '/relatorio?tipo=' + (coz ? 'cozinha' : 'vendas') + '&periodo=' + per, { method: 'POST', headers: cabecaDono(), body: foto, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error({ 401: 'A senha do dono mudou. Entre de novo em Quem usa o app.', 413: 'A foto ficou grande demais.', 429: 'Acabou o grátis de hoje. Volta às 21h.' }[r.status] || 'O leitor não respondeu. Tente de novo.');
    linhas = (await r.json()).linhas;
    if (!Array.isArray(linhas)) throw new Error('O leitor não respondeu direito. Tente de novo.');
  } catch (e) { throw e.name === 'Error' ? e : new Error(e instanceof TypeError ? 'Sem internet ou servidor fora do ar.' : e.name === 'TimeoutError' ? 'O leitor demorou demais. Tente de novo.' : 'O leitor não respondeu. Tente de novo.'); }
  return riResultado(riConfere(linhas, coz), ar, per);
}
function riResultado(todas, ar, per) {
  const p = OCR.pickPeak(todas, ar, per), horas = OCR.shiftHours(per), val = h => p.rows.find(x => x.h === h)?.[p.key] ?? -1, i = p.rows.map(x => horas.indexOf(x.h));
  // Hora sem ler, ou que não fecha a conta, perto do tamanho do pico: o pico de verdade pode ser ela. Mesma régua da câmera ao vivo.
  const perto = h => { const k = horas.indexOf(h); return Math.max(val(h), val(horas[k - 1]), val(horas[k + 1])) >= val(p.best.h) * .6; };
  const falta = horas.slice(Math.min(...i), Math.max(...i) + 1).filter(h => val(h) < 0 && perto(h));
  return { ...p, all: todas, ia: true, falta, duvida: !!falta.length || p.rows.some(x => !x.ok && perto(x.h)) };
}
// Foto da câmera do celular ou da galeria, sem passar pela câmera do app.
async function riFoto(file, ar, per) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), papel = riRecorta(img);
  img.close(); await loadOcr();
  const issue = riRuim(papel);
  return issue ? { stop: true, issue, ia: true } : riLe(papel, ar, per);
}
