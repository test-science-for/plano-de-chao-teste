// Relatório com IA (em teste, só pela tela Desenvolvedor): a mesma foto lida pelo celular e pela inteligência artificial do servidor, lado a lado.
// A foto só sai do celular no toque em Ler com IA, e vai só o papel recortado.
const RI_TIPOS = ['Vendas', 'Cozinha'], RI_PER = { Diurno: 'dia', Noturno: 'noite' };
let ri = null;
const riVivo = vez => ri === vez && !!document.querySelector('.ri');
const riMostra = corpo => { const d = document.querySelector('.ri'); if (d) d.innerHTML = corpo; else modal('Relatório com IA', '<div class="ri">' + corpo + '</div>'); };
const riEscolha = (t, icone, camera) => '<label class="button">' + ic(icone) + '<span>' + t + '</span><input class="photo-capture" type="file" accept="image/*"' + (camera ? ' capture="environment"' : '') + ' data-ri-foto aria-label="' + t + ' do relatório"></label>';

function riAbre() {
  if (!chaveDono()) return toast('Entre com a senha do dono em Quem usa o app');
  ri = { tipo: ri?.tipo || 'Vendas', per: ri?.per || curPeriod() };
  riInicio();
}
function riInicio() {
  riMostra(chips(RI_TIPOS, ri.tipo, 'ri-tipo', t => t === 'Cozinha' ? 'Tempos (Cozinha)' : 'Vendas por hora', true) + chips(Object.keys(RI_PER), periodName(ri.per), 'ri-per', undefined, true)
    + '<div class="button-row">' + riEscolha('Tirar foto', 'cam', true) + riEscolha('Escolher foto', 'image') + '</div>');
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
function riGira(c, graus) {
  const o = graus % 180 ? riTela(c.height, c.width) : riTela(c.width, c.height), x = o.getContext('2d');
  x.translate(o.width / 2, o.height / 2); x.rotate(graus * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

async function riFoto(file) {
  const vez = ri = { tipo: ri.tipo, per: ri.per };
  riMostra('<p class="muted">Abrindo a foto…</p>');
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    vez.papel = riRecorta(img); img.close();
  } catch { if (riVivo(vez)) { riInicio(); toast('Não deu para abrir essa foto'); } return; }
  if (!riVivo(vez)) return;
  const t = performance.now(), abriu = loadOcr();
  // Foto muito tremida ou muito escura não é enviada: nela a IA erra ou inventa os números, às vezes de um jeito que fecha a conta do papel.
  // Medido nas fotos de teste: onde ela errou o pico ou inventou, a régua de letra deu até 0,15; nas que ela leu sem erro, 0,22 ou mais.
  abriu.then(() => { const q = OCR.quality(vez.papel); vez.ruim = q.text < .18 ? OCR_TIP[q.light < 60 ? 'dark' : 'blur'] : null; if (riVivo(vez)) riPrevia(); }, () => { if (riVivo(vez)) riPrevia(); });
  // O leitor do celular já vai lendo. Se achar o papel virado, a imagem também vira.
  abriu.then(() => OCR.read(file, vez.tipo === 'Cozinha' ? 'Cozinha' : 'Balcão', vez.per)).then(r => {
    vez.cel = { s: performance.now() - t, l: (r.rows || []).map(x => ({ h: x.h, v: x[r.key], ok: !ocrUnsure(x) })) };
    if (r.info?.rot && !vez.virou && !vez.ia && !vez.lendo && !vez.ruim) { vez.papel = riGira(vez.papel, r.info.rot); if (riVivo(vez)) riPrevia(); }
  }).catch(e => { logError('OCR: ' + (e?.message || e)); vez.cel = { s: 0, l: [] }; }).then(() => { if (riVivo(vez) && vez.ia) riTabela(); });
}
function riPrevia() {
  if (ri.ruim) riMostra('<div class="ri-foto"></div><p><b>' + ri.ruim[0] + '.</b> ' + ri.ruim[1] + '</p>' + btn('Outra foto', 'ri-outra', '', 'primary wide'));
  else riMostra('<div class="ri-foto"></div><p class="mini muted">Só esta imagem vai para o servidor. Nada fica guardado lá.</p><div class="button-row">' + btn('Girar', 'ri-gira') + btn('Ler com IA', 'ri-ler', '', 'primary') + '</div>');
  document.querySelector('.ri-foto').append(ri.papel);
}

// Confere cada hora com a conta do próprio papel. Vendas: Vendas ÷ TM = TCs e o acumulado de antes + Vendas = acumulado. Cozinha: produtos ÷ pedidos = média.
// Pega dígito trocado. Não pega foto ilegível: ali a IA inventa até o acumulado fechando, e quem segura é a trava de riFoto.
function riConfere(linhas, cozinha) {
  const perto = (a, b, f) => Math.abs(a - b) <= f + 1e-6;
  if (cozinha) return linhas.filter(l => l[2] != null).map(([h, gc, sn, md]) => ({ h, v: sn, ok: gc === 0 ? sn === 0 : gc > 0 && md != null && perto(sn / gc, md, .0051) }));
  const l = [...linhas].sort((a, b) => a[0] - b[0]), dia = h => h < 5 ? 0 : 1;
  const conta = ([, tc, v, tm]) => tc > 0 && v > 0 && tm > 0 && perto(v / tc, tm, .0051);
  // A linha de antes é da mesma parte do dia: madrugada e noite não se emendam.
  const soma = i => { const a = l[i - 1], b = l[i]; if (!b || b[2] == null || b[4] == null) return false; if (a && dia(a[0]) === dia(b[0])) return a[4] != null && perto(a[4] + b[2], b[4], .011); return b[0] < 5 && perto(b[2], b[4], .011); };
  const comeca = i => l[i][0] >= 5 && (!l[i - 1] || dia(l[i - 1][0]) !== dia(l[i][0]));
  return l.map((x, i) => ({ h: x[0], v: x[1], ok: conta(x) && (soma(i) || comeca(i) && soma(i + 1)) })).filter(x => x.v != null);
}

async function riLer() {
  const vez = ri; vez.lendo = true;
  riMostra('<p class="muted" role="status">Lendo com IA…</p>');
  try {
    const foto = await new Promise(r => vez.papel.toBlob(r, 'image/jpeg', .85)), t = performance.now();
    const r = await fetch(SERVIDOR_AVISOS + '/relatorio?tipo=' + (vez.tipo === 'Cozinha' ? 'cozinha' : 'vendas') + '&periodo=' + vez.per, { method: 'POST', headers: cabecaDono(), body: foto, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error({ 401: 'A senha do dono mudou. Entre de novo em Quem usa o app.', 413: 'A foto ficou grande demais.', 429: 'Acabou o grátis de hoje. Volta às 21h.' }[r.status] || 'O leitor não respondeu. Tente de novo.');
    const { linhas } = await r.json();
    if (!Array.isArray(linhas)) throw new Error('O leitor não respondeu direito. Tente de novo.');
    vez.ia = { s: performance.now() - t, l: riConfere(linhas, vez.tipo === 'Cozinha') };
    if (riVivo(vez)) riTabela();
  } catch (e) {
    vez.lendo = false;
    if (riVivo(vez)) { riPrevia(); toast(e instanceof TypeError ? 'Sem internet ou servidor fora do ar.' : e.name === 'TimeoutError' ? 'O leitor demorou demais. Tente de novo.' : e.message); }
  }
}
function riTabela() {
  const { cel, ia, per } = ri, horas = OCR.shiftHours(per), por = x => new Map((x?.l || []).map(y => [y.h, y])), A = por(cel), B = por(ia);
  const maior = m => horas.map(h => m.get(h)).filter(Boolean).reduce((a, b) => !a || b.v > a.v ? b : a, null), pa = maior(A), pb = maior(B), seg = x => (x.s / 1000).toFixed(1).replace('.', ',') + ' s';
  const cel1 = (x, pico, dif) => '<span class="' + [pico ? 'is-peak' : '', dif ? 'is-dif' : ''].filter(Boolean).join(' ') + '">' + (x ? x.v + (x.ok ? '' : '?') : '—') + '</span>';
  riMostra('<div class="ri-tab"><b>Hora</b><b>Celular</b><b>IA</b>' + horas.filter(h => A.has(h) || B.has(h)).map(h => { let a = A.get(h), b = B.get(h); const dif = a && b && a.v !== b.v; /* os dois leram igual: não é mais dúvida */ if (a && b && !dif) { a = { ...a, ok: true }; b = { ...b, ok: true }; } return '<span>' + String(h).padStart(2, '0') + 'h</span>' + (cel ? cel1(a, a && pa?.h === h, dif) : '<span>…</span>') + cel1(b, b && pb?.h === h, dif); }).join('') + '<small>Tempo</small><small>' + (cel ? seg(cel) : 'lendo…') + '</small><small>' + seg(ia) + '</small></div>'
    + (B.size || A.size ? '' : '<p>Nenhum dos dois achou as horas do plantão.</p>') + btn('Outra foto', 'ri-outra', '', 'primary wide'));
}
function riAcao(a, el) {
  if (!a.startsWith('ri-')) return false;
  if (a === 'ri-abre') riAbre();
  else if (!ri) return true;
  else if (a === 'ri-tipo') { ri.tipo = el.dataset.filter; riInicio(); }
  else if (a === 'ri-per') { ri.per = RI_PER[el.dataset.filter]; riInicio(); }
  else if (a === 'ri-gira') { ri.virou = true; ri.papel = riGira(ri.papel, 90); riPrevia(); }
  else if (a === 'ri-ler') riLer();
  else if (a === 'ri-outra') riInicio();
  return true;
}
document.addEventListener('change', e => { if (e.target?.dataset?.riFoto === undefined) return; const f = e.target.files?.[0]; e.target.value = ''; if (f && ri) riFoto(f); });
