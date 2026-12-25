// Datas do quadro pela foto (em teste, só pela tela Desenvolvedor): recorta só as datas no celular e a inteligência artificial do servidor lê.
// Nomes, assinatura e o resto da foto não saem do celular.
const QD_LINHAS = 4, QD_L = 816, QD_A = 96, QD_NUM = 92;
// Reta y = a + b·x que passa pelo meio dos pontos, sem se deixar levar por um ponto fora do lugar.
function qdReta(ps) {
  const med = l => l.sort((a, b) => a - b)[l.length >> 1], b = [];
  if (!ps.length) return null;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.abs(ps[j][0] - ps[i][0]) > 1) b.push((ps[j][1] - ps[i][1]) / (ps[j][0] - ps[i][0]));
  const k = b.length ? med(b) : 0, a = med(ps.map(p => p[1] - k * p[0]));
  return x => a + k * x;
}
// Onde está a data de cada linha. A foto quase nunca é reta: a inclinação e as margens da coluna mudam de cima para baixo.
function qdCelulas(ls) {
  const vd = ls[0]?.vd;
  if (!vd || ls.length < 3) return [];
  const linhas = ls.map(l => ({ ...l, x: l.b[1] + l.b[3] / 2, y: l.b[2] + l.b[4] / 2 })).sort((a, b) => a.y - b.y);
  const passos = linhas.slice(1).map((l, i) => l.y - linhas[i].y).sort((a, b) => a - b), passo = passos[passos.length >> 1];
  const datas = (ls.itens || []).flat().filter(a => a[1] > vd[1] - vd[3] * .35 && a[1] + a[3] < vd[1] + vd[3] * 1.25 && a[3] > vd[3] * .6 && a[4] < passo * 1.6).map(a => ({ x0: a[1], x1: a[1] + a[3], x: a[1] + a[3] / 2, y: a[2] + a[4] / 2 }));
  const pares = [];
  for (const d of datas) {
    const l = linhas.reduce((m, l) => Math.abs(l.y - d.y) < Math.abs(m.y - d.y) ? l : m);
    if (Math.abs(l.y - d.y) < passo * .45) pares.push([l.y, (d.y - l.y) / (d.x - l.x)]);
  }
  if (datas.length < 4 || pares.length < 4) return [];
  const incl = qdReta(pares), esq = qdReta(datas.map(d => [d.y, d.x0])), dir = qdReta(datas.map(d => [d.y, d.x1])), alt = qdReta(linhas.slice(1).map((l, i) => [l.y, l.y - linhas[i].y]).filter(p => p[1] < passo * 1.5));
  return linhas.map(l => { const x0 = esq(l.y), x1 = dir(l.y), x = (x0 + x1) / 2, k = incl(l.y); return { t: l.t, hand: l.hand, x, y: l.y + k * (x - l.x), ang: Math.atan(k), w: (x1 - x0) * 1.12, h: alt(l.y) * 1.12 }; });
}
// A linha tem número escrito? Traço é tinta baixinha, número é alto. Medido em 17 fotos: linha com data dá 21 ou mais, sem data quase sempre 0.
// Linha sem data nem sai do celular, e a inteligência artificial não tem como inventar uma ali.
function qdTemTinta(folha, n) {
  const w = QD_L - QD_NUM - 58, h = QD_A - 12, d = folha.getContext('2d', { willReadFrequently: true }).getImageData(QD_NUM + 4, n * QD_A + 6, w, h).data, cor = new Int16Array(w * h);
  for (let i = 0; i < cor.length; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; cor[i] = Math.max(b - r, r - (g + b >> 1)); }
  const papel = [...cor].sort((a, b) => a - b)[cor.length >> 1];
  let altas = 0;
  for (let x = 0; x < w; x++) {
    let q = 0, de = -1, ate = 0;
    for (let y = 0; y < h; y++) if (cor[y * w + x] - papel > 22) { q++; if (de < 0) de = y; ate = y; }
    if (q >= 10 && ate - de >= 27) altas++;
  }
  return altas > 10;
}
// Junta as datas em folhas numeradas, 4 por folha. Com 8 o leitor do servidor troca mais 9 por 8.
function qdFolhas(img, cels, desvio = 0, largura = 1) {
  const folhas = [];
  for (let i = -desvio; i < cels.length; i += QD_LINHAS) {
    const l = cels.slice(Math.max(0, i), i + QD_LINHAS), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.round(QD_L * largura); c.height = l.length * QD_A;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(largura, 1);
    g.font = 'bold 44px Arial, sans-serif'; g.textBaseline = 'middle'; g.imageSmoothingQuality = 'high';
    l.forEach((d, n) => {
      const w = QD_L - QD_NUM - 8, h = QD_A - 6, s = Math.min(w / d.w, h / d.h), cy = n * QD_A + QD_A / 2;
      g.fillStyle = '#000'; g.fillText(n + 1 + ')', 10, cy);
      g.save(); g.beginPath(); g.rect(QD_NUM, cy - h / 2, w, h); g.clip();
      g.translate(QD_NUM + d.w * s / 2, cy); g.rotate(-d.ang); g.scale(s, s); g.translate(-d.x, -d.y); g.drawImage(img, 0, 0); g.restore();
    });
    folhas.push({ canvas: c, ini: Math.max(0, i), n: l.length });
  }
  return folhas;
}

// Casa cada linha com o item da lista só quando não há dúvida: data certa no produto errado é pior que campo vazio.
function qdCasa(cels, lista) {
  const nota = (d, x) => boardSim(boardKey(d.t), boardKey(x.name));
  return cels.map(d => {
    const l = lista.map(x => ({ x, n: nota(d, x) })).sort((a, b) => b.n - a.n), [a, b] = l;
    if (!a || a.n < .8 || b && a.n - b.n < .06) return null;
    return cels.some(o => o !== d && nota(o, a.x) >= a.n) ? null : a.x;
  });
}
// As duas leituras precisam dizer a mesma coisa. Diferente, ilegível ou data que não existe: fica vazio para a pessoa olhar.
// Ano que já passou, ou longe demais, é quase sempre erro de leitura.
const qdAno = v => { const a = +v.slice(6), h = new Date().getFullYear() % 100; return a >= h && a <= h + 5; };
const qdJunta = (a, b) => a && a === b && validDate(a) && qdAno(a) ? { v: a, duvida: false } : { v: '', duvida: a !== '-' || b !== '-' };

let qd = null;
const qdBotao = () => '<label class="button wide voz-btn">' + ic('cam') + '<span>Datas do quadro pela foto</span><input class="photo-capture" type="file" accept="image/*" capture="environment" data-qd-foto aria-label="Foto do quadro para ler as datas"></label>';
// Fechou a janela no meio: para tudo.
const qdVivo = vez => qd === vez && !!document.querySelector('.qd');
const qdMostra = (t, corpo) => { document.querySelector('.qd') ? (document.querySelector('.modal-head h2').textContent = t, document.querySelector('.qd').innerHTML = corpo) : modal(esc(t), '<div class="qd">' + corpo + '</div>'); };

async function qdFoto(file) {
  if (!chaveDono()) return toast('Entre com a senha do dono em Quem usa o app');
  const vez = qd = { linhas: [] };
  qdMostra('Datas do quadro', '<p class="muted">Procurando as datas na foto…</p>');
  try {
    await loadOcr();
    const r = await OCR.readBoard(file), ls = boardParse(r.items, r.w); ls.itens = r.items;
    const cels = qdCelulas(ls);
    if (!cels.length) throw new Error('Não achei as datas. Tire a foto de frente, com o quadro inteiro.');
    // A lista é a que mais combina com os nomes do quadro.
    const op = state.checkCats.map(c => ({ c, casa: qdCasa(cels, state.checks[c] || []) })).sort((a, b) => b.casa.filter(Boolean).length - a.casa.filter(Boolean).length)[0];
    const n = op ? op.casa.filter(Boolean).length : 0;
    if (n < 3) throw new Error('Os nomes do quadro não batem com a sua lista da Dupla.');
    const img = await createImageBitmap(file), k = img.width / r.w;
    if (!qdVivo(vez)) return img.close();
    vez.c = op.c; vez.fora = cels.length - n;
    const usa = cels.map((d, i) => ({ ...d, x: d.x * k, y: d.y * k, w: d.w * k, h: d.h * k, item: op.casa[i] })).filter(d => d.item);
    const todas = qdFolhas(img, usa);
    vez.linhas = usa.map((d, i) => ({ id: d.item.id, nome: d.item.name, foto: qdRecorte(todas, i), tem: qdTemTinta(todas[Math.floor(i / QD_LINHAS)].canvas, i % QD_LINHAS), v: '', duvida: false }));
    // Duas leituras. Na segunda, as datas vão espremidas e em outra folha: se a imagem for igual, o leitor repete o mesmo erro nas duas.
    const com = usa.filter((_, i) => vez.linhas[i].tem);
    vez.folhas = [qdFolhas(img, com), qdFolhas(img, com, QD_LINHAS / 2, .62)];
    if (!vez.folhas[0].length) { img.close(); throw new Error('Não vi nenhuma data escrita neste quadro.'); }
    img.close();
    qdMostra(vez.c, '<p class="muted">Achei ' + n + ' itens da sua lista, ' + vez.linhas.filter(l => l.tem).length + ' com data.' + (vez.fora ? ' ' + vez.fora + (vez.fora > 1 ? ' linhas do quadro ficaram' : ' linha do quadro ficou') + ' de fora.' : '') + ' Vão para o servidor só estes recortes, sem nome nem assinatura, e nada fica guardado lá.</p><div class="qd-lista">' + vez.linhas.filter(l => l.tem).map(l => '<div class="qd-linha"><b>' + esc(nice(l.nome)) + '</b><img src="' + l.foto + '" alt=""></div>').join('') + '</div>' + btn('Ler as datas', 'qd-ler', '', 'primary wide'));
  } catch (e) { if (qdVivo(vez)) { qd = null; qdMostra('Datas do quadro', '<p>' + esc(e.message || 'Não deu para ler o quadro') + '</p>'); } }
}
function qdRecorte(folhas, i) {
  const f = folhas[Math.floor(i / QD_LINHAS)], c = document.createElement('canvas');
  c.width = QD_L - QD_NUM; c.height = QD_A;
  c.getContext('2d').drawImage(f.canvas, -QD_NUM, -(i % QD_LINHAS) * QD_A);
  return c.toDataURL('image/jpeg', .8);
}
async function qdEnvia(f) {
  const foto = await new Promise(r => f.canvas.toBlob(r, 'image/jpeg', .85));
  const r = await fetch(SERVIDOR_AVISOS + '/quadro?n=' + f.n, { method: 'POST', headers: cabecaDono(), body: foto, signal: AbortSignal.timeout?.(6e4) });
  if (!r.ok) throw new Error({ 401: 'A senha do dono mudou. Entre de novo em Quem usa o app.', 429: 'Acabou o grátis de hoje. Volta amanhã.' }[r.status] || 'O leitor não respondeu. Tente de novo.');
  const { linhas } = await r.json();
  if (!Array.isArray(linhas) || linhas.length !== f.n) throw new Error('O leitor não respondeu direito. Tente de novo.');
  return linhas;
}
async function qdLer() {
  const vez = qd, lido = [[], []], fila = vez.folhas.flatMap((l, k) => l.map(f => [k, f])), total = fila.length;
  let feitas = 0, parou = null;
  const conta = () => qdMostra(vez.c, '<p class="muted" role="status">Lendo as datas… ' + Math.round(feitas / total * 100) + '%</p>');
  conta();
  const trabalha = async () => { while (fila.length && !parou && qdVivo(vez)) { const [k, f] = fila.shift(); try { (await qdEnvia(f)).forEach((v, i) => { lido[k][f.ini + i] = v; }); feitas++; if (qdVivo(vez) && !parou) conta(); } catch (e) { parou = e; } } };
  await Promise.all([trabalha(), trabalha(), trabalha()]);
  if (!qdVivo(vez)) return;
  if (parou) return qdMostra(vez.c, '<p>' + esc(parou instanceof TypeError ? 'Sem internet ou servidor fora do ar.' : parou.name === 'TimeoutError' ? 'O leitor demorou demais. Tente de novo.' : parou.message) + '</p>' + btn('Tentar de novo', 'qd-ler', '', 'primary wide'));
  vez.linhas.filter(l => l.tem).forEach((l, i) => Object.assign(l, qdJunta(lido[0][i], lido[1][i])));
  const n = vez.linhas.filter(l => l.duvida).length;
  qdMostra(vez.c, '<p class="muted">Confira com o recorte.' + (n ? ' <b>' + n + (n > 1 ? ' ficaram vazias' : ' ficou vazia') + ' por dúvida.</b>' : '') + '</p><div class="qd-lista">' + vez.linhas.map((l, i) => '<div class="qd-linha' + (l.duvida ? ' is-duvida' : '') + '"><b>' + esc(nice(l.nome)) + '</b><img src="' + l.foto + '" alt="Recorte da foto"><input class="input" inputmode="numeric" maxlength="10" placeholder="' + (l.duvida ? 'Qual é?' : 'sem data') + '" data-qd-data="' + i + '" value="' + l.v + '" aria-label="Validade de ' + esc(nice(l.nome)) + '"></div>').join('') + '</div>' + btn('Levar para a Dupla', 'qd-levar', '', 'primary wide'));
}
// Campo vazio não apaga a data que já estava na Dupla.
function qdLevar() {
  const ruim = qd.linhas.findIndex(l => l.v && !validDate(l.v));
  if (ruim >= 0) { document.querySelector('[data-qd-data="' + ruim + '"]')?.focus(); return toast('Data inválida. Use dia/mês/ano, como 05/03/27.'); }
  const lista = state.checks[qd.c] || [], l = qd.linhas.filter(x => x.v && lista.some(y => y.id === x.id));
  if (!l.length) return toast('Nenhuma data para levar');
  keepUndo();
  l.forEach(x => { const y = lista.find(o => o.id === x.id); y.date = x.v; y.done = true; });
  qd = null; save(); history.back();
  setTimeout(() => { render(); undoToast(l.length + (l.length > 1 ? ' datas levadas' : ' data levada') + ' para a Dupla'); }, 60);
}
function qdAcao(a) { if (a === 'qd-ler' && qd) qdLer(); else if (a === 'qd-levar' && qd) qdLevar(); else return false; return true; }
document.addEventListener('change', e => { if (e.target?.dataset?.qdFoto === undefined) return; const f = e.target.files?.[0]; e.target.value = ''; if (f) qdFoto(f); });
document.addEventListener('input', e => { const i = e.target?.dataset?.qdData; if (i === undefined || !qd) return; const v = formatDateInput(e.target.value); if (v !== e.target.value) e.target.value = v; qd.linhas[i].v = v; });
