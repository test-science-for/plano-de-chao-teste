// Scanner do relatório, como o leitor de QR do iPhone: não tira foto, lê o que a câmera está vendo.
// Os cantos grudam no papel, o quadro nítido congela enquanto é lido e as horas vão se juntando até completar.
// Sem o leitor novo (celular antigo, ou sem internet na primeira vez), tira a foto sozinho e lê depois.
// Com IA (formulário aberto pelo Desenvolvedor), a câmera não lê sozinha: espera o toque em Ler com IA, manda o papel e mostra a resposta igual.
let acam = null;

function acamClose() {
  if (!acam) return;
  clearInterval(acam.t); acam.s?.getTracks().forEach(t => t.stop()); acam.vivo?.close(); acam.el.remove();
  removeEventListener('popstate', acamClose); acam = null;
}
// Lanterna: só o botão acende. A câmera sempre abre com ela apagada.
function acamLuz(on) {
  const c = acam, tr = c?.s?.getVideoTracks()[0];
  if (!tr) return;
  c.luz = on; c.luzAt = Date.now(); c.novo = true;
  const b = c.el.querySelector('.acam-luz');
  b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on);
  tr.applyConstraints({ advanced: [{ torch: on }] }).catch(() => { if (acam === c) { c.luz = false; c.semLuz = true; b.hidden = true } });
}
const tela = (w = 0, h = 0) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c };

// Acha o papel com letras numa amostra pequena em cinza (blocos de 8x8): claro como papel e com tinta. Devolve a caixa em fração do quadro.
// inteiro: numa foto parada, junta todos os pedaços da folha (letra apagada separa a coluna das horas) e aceita papel longe.
function acharPapel(q, tx, bw, bh, claro, inteiro) {
  const on = new Uint8Array(bw * bh), k = 170 / claro, lisos = [];
  for (let i = 0; i < q.length; i++) if (q[i] > claro * .5) lisos.push(tx[i] * k);
  lisos.sort((a, b) => a - b);
  const corte = Math.max(4.5, (lisos[lisos.length >> 3] || 0) * 2);
  for (let i = 0; i < q.length; i++) on[i] = q[i] > claro * .5 && tx[i] * k > corte ? 1 : 0;
  // Junta blocos vizinhos (2 para os lados, 1 para cima e para baixo) e fica com o maior grupo: a tabela, não o balcão.
  const visto = new Uint8Array(bw * bh), grupos = []; let maior = null;
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || visto[i]) continue;
    const xs = [], ys = [], fila = [i]; visto[i] = 1;
    while (fila.length) {
      const p = fila.pop(), x = p % bw, y = p / bw | 0; xs.push(x); ys.push(y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
        const X = x + dx, Y = y + dy, n = Y * bw + X;
        if (X >= 0 && Y >= 0 && X < bw && Y < bh && on[n] && !visto[n]) { visto[n] = 1; fila.push(n) }
      }
    }
    grupos.push({ xs, ys });
    if (!maior || xs.length > maior.xs.length) maior = grupos.at(-1);
  }
  if (!maior || maior.xs.length < q.length * (inteiro ? .01 : .06)) return null;
  if (inteiro) { const l = grupos.filter(g => g.xs.length >= Math.max(6, maior.xs.length * .08)); maior = { xs: l.flatMap(g => g.xs), ys: l.flatMap(g => g.ys) } }
  const f = (a, p) => a.sort((m, n) => m - n)[Math.min(a.length - 1, a.length * p | 0)];
  const x0 = f(maior.xs, .01), x1 = f(maior.xs, .99) + 1, y0 = f(maior.ys, .01), y1 = f(maior.ys, .99) + 1;
  return x1 - x0 < bw * (inteiro ? .15 : .3) ? null : { x: x0 / bw, y: y0 / bh, w: (x1 - x0) / bw, h: (y1 - y0) / bh };
}

async function autoCam(f, ar, input) {
  if (acam) acamClose();
  const el = document.createElement('div'), nome = doArea(ar).replace(/^d[ao] /, ''), ia = comIA(f);
  el.className = 'acam scan'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ler o relatório ' + ar);
  el.innerHTML = '<div class="acam-w"><video class="acam-v" autoplay playsinline muted></video><canvas class="scan-fundo" aria-hidden="true"></canvas>'
    + '<div class="scan-mira" aria-hidden="true"><canvas class="scan-papel"></canvas><span class="scan-linha" hidden></span><span class="scan-luz"><b></b></span><i></i><i></i><i></i><i></i></div></div>'
    + '<div class="scan-top">' + '<button type="button" class="icon-button" data-action="acam-cancel" aria-label="Fechar">' + ic('x') + '</button>' + '<b class="acam-msg" aria-live="polite">' + esc(nome) + '</b></div>'
    + '<div class="scan-bot"><button type="button" class="icon-button acam-luz" data-action="acam-luz" aria-label="Lanterna" aria-pressed="false" hidden>' + ic('lanterna') + '</button>'
    + (ia ? '<div class="scan-foto">' + btn('Ler com IA', 'scan-ia', '', 'primary') : '<div class="scan-foto" hidden>' + btn(ic('cam') + '<span>Tirar foto</span>', 'acam-shot')) + '</div></div>';
  document.body.append(el);
  const eu = acam = { el, f, ar, input }, vale = () => acam === eu;
  addEventListener('popstate', acamClose);
  try {
    eu.s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false });
  } catch { if (vale()) { acamClose(); toast('Câmera indisponível. Abrindo a câmera do celular.'); input?.click() } return }
  if (!vale()) { eu.s.getTracks().forEach(t => t.stop()); return }
  const $ = s => el.querySelector(s), v = $('video'), area = $('.acam-w'), mira = $('.scan-mira'), msg = $('.acam-msg'), lb = $('.acam-luz'), tr = eu.s.getVideoTracks()[0];
  mostraCam(v); v.srcObject = eu.s;
  const per = f?.querySelector?.('[name="period"]')?.value || curPeriod();
  // O leitor abre junto com a câmera: quando o papel aparece, ele já está pronto.
  let pronto = false, semVivo = false;
  const abre = loadOcr().then(() => { if (vale() && !ia) eu.vivo = OCR.live(ar, per); return eu.vivo?.ready() }).then(() => { pronto = true }, () => { semVivo = true });

  const diz = t => { if (msg.textContent !== t) msg.textContent = t };
  const c = tela(), x = c.getContext('2d', { willReadFrequently: true }), t0 = Date.now(), hist = [];
  let melhor = tela(), agora = tela(), best = 0, prev = null, visto = 0, longe = t0, caixa = null, qFail = 0, lendo = false, gelo = false, parou = false, faixas = 0, conferiu = 0, toque = 0, lidas = 0, falhas = 0, inicio = 0, ultima = null;
  const guarda = d => { const vw = v.videoWidth, vh = v.videoHeight; if (d.width !== vw || d.height !== vh) { d.width = vw; d.height = vh } d.getContext('2d').drawImage(v, 0, 0); d.caixa = caixa };
  // Pedaço do quadro que vai para o leitor: o papel com folga. Se a leitura falhar, o próximo vai inteiro.
  const pedaco = q => {
    const b = falhas % 2 ? null : q.caixa, W = q.width, H = q.height, fx = W * .1, fy = H * .05;
    const X = b ? Math.max(0, b.x * W - fx) : 0, Y = b ? Math.max(0, b.y * H - fy) : 0, L = (b ? Math.min(W, (b.x + b.w) * W + fx) : W) - X, A = (b ? Math.min(H, (b.y + b.h) * H + fy) : H) - Y;
    const k = Math.min(1, 2000 / Math.max(L, A)), t = tela(Math.round(L * k), Math.round(A * k));
    t.getContext('2d').drawImage(q, X, Y, L, A, 0, 0, t.width, t.height);
    return { t, X, Y, k };
  };
  // Régua de foco do leitor, só no papel (ou no miolo, se ele ainda não foi achado).
  const regua = q => {
    const b = q.caixa || { x: .15, y: .15, w: .7, h: .7 }, t = tela(q.width * b.w | 0, q.height * b.h | 0);
    t.getContext('2d').drawImage(q, q.width * b.x, q.height * b.y, t.width, t.height, 0, 0, t.width, t.height);
    return window.OCR?.quality?.(t);
  };
  // Do quadro da câmera para a tela (o vídeo enche a tela e corta a sobra).
  const lugar = (b, W, H) => {
    const cw = area.clientWidth, ch = area.clientHeight, s = Math.max(cw / W, ch / H), g = 12;
    const X0 = Math.max(g, (b.x - W / 2) * s + cw / 2 - g), Y0 = Math.max(g, (b.y - H / 2) * s + ch / 2 - g), X1 = Math.min(cw - g, (b.x + b.w - W / 2) * s + cw / 2 + g), Y1 = Math.min(ch - g, (b.y + b.h - H / 2) * s + ch / 2 + g);
    return { x: X0, y: Y0, w: Math.max(40, X1 - X0), h: Math.max(40, Y1 - Y0), volta: r => ({ x: (r.x - cw / 2) / s + W / 2, y: (r.y - ch / 2) / s + H / 2, w: r.w / s, h: r.h / s }) };
  };
  const cantos = r => {
    const cw = area.clientWidth, ch = area.clientHeight, l = Math.min(cw, ch) * .66, m = r || { x: (cw - l) / 2, y: cw > ch ? (ch - l) / 2 : ch * .3, w: l, h: l };
    for (const [p, n] of [['left', m.x], ['top', m.y], ['width', m.w], ['height', m.h]]) mira.style[p] = Math.round(n) + 'px';
    mira.classList.toggle('is-achou', !!r);
  };
  cantos(null);
  const px = q => q.caixa && { x: q.caixa.x * q.width, y: q.caixa.y * q.height, w: q.caixa.w * q.width, h: q.caixa.h * q.height };
  // Achou: o papel fica parado e nítido, o resto embaça. A pessoa já pode baixar a mão.
  const congela = (q, b = px(q)) => {
    const W = q.width, H = q.height, fd = $('.scan-fundo'), pp = $('.scan-papel'), r = lugar(b || { x: W * .1, y: H * .2, w: W * .8, h: H * .6 }, W, H), o = r.volta(r), d = Math.min(2, devicePixelRatio || 1);
    fd.width = 36; fd.height = Math.round(36 * H / W); fd.getContext('2d').drawImage(q, 0, 0, fd.width, fd.height);
    pp.width = Math.round(r.w * d); pp.height = Math.round(r.h * d); pp.getContext('2d').drawImage(q, o.x, o.y, o.w, o.h, 0, 0, pp.width, pp.height);
    cantos(r); gelo = true; el.classList.add('is-parado');
    return o;
  };
  const solta = () => { gelo = false; el.classList.remove('is-parado') };
  const horas = l => l.length > 3 ? 'Faltam ' + l.length + ' horas' : (l.length > 1 ? 'Faltam ' : 'Falta ') + l.map(h => String(h).padStart(2, '0') + 'h').join(', ').replace(/, ([^,]*)$/, ' e $1');

  // Terminou: marca no papel a linha do pico e mostra o resultado aqui mesmo.
  const fim = (q, p, r) => {
    clearInterval(eu.t); eu.s.getTracks().forEach(t => t.stop());
    const res = eu.vivo.result(OCR.quality(p.t)), o = congela(q), ln = $('.scan-linha'), l = r.line;
    if (l) {
      // Centro da linha no quadro, em fração do pedaço que está na tela.
      const pc = n => n * 100 + '%', cx = (p.X + l.x / p.k - o.x) / o.w, cy = (p.Y + l.y / p.k - o.y) / o.h, w = (l.w + l.h * .8) / p.k / o.w, h = l.h * 1.15 / p.k / o.h;
      for (const [k, n] of [['left', cx - w / 2], ['top', cy - h / 2], ['width', w], ['height', h]]) ln.style[k] = pc(n);
      ln.style.transform = 'rotate(' + l.deg + 'deg)'; ln.hidden = false;
    }
    entrega(q, res);
  };
  // Mostra a resposta na própria câmera, ou no formulário quando tem dúvida.
  const entrega = (img, res) => {
    el.classList.add('is-pronto'); buzz(60); eu.busy = true;
    img.toBlob(blob => {
      if (!vale()) return;
      const pn = ocrMostra(f, ar, per, res, blob), usar = pn?.querySelector('[data-action="ocr-use"].primary');
      // Papel de outra área, número em dúvida no pico ou nada achado: a resposta fica no formulário, com as opções.
      if (!usar || res.paper || ocrUnsure(res.best) || res.duvida) { acamClose(); pn?.scrollIntoView({ block: 'nearest' }); return }
      const bst = res.best, hh = String(bst.h).padStart(2, '0');
      diz(nome);
      $('.scan-bot').innerHTML = '<div class="scan-fim" role="status"><b>Pico ' + peakOf(hh) + '</b><p class="ocr-sum">' + (ar === 'Cozinha' ? '<span>' + bst.products + ' produtos</span>' : '') + (bst.gc != null ? '<span>' + bst.gc + ' GCs</span>' : '') + '<span>' + laborFor(ar, bst[res.key]) + ' pessoas</span></p>'
        + '<div class="button-row">' + btn('Ver as horas', 'scan-ver') + btn('Usar', 'scan-usar', '', 'primary') + '</div></div>';
    }, 'image/jpeg', .9);
  };

  const ler = async (q, firme) => {
    lendo = true;
    if (!pronto && !semVivo) diz('Abrindo o leitor…');
    if (firme && !lidas && !parou) { congela(q); buzz(25) } else mira.classList.add('is-lendo');
    await abre;
    if (!vale() || eu.busy) return;
    if (semVivo) { acamShot(q); return }
    diz('Lendo…');
    const p = pedaco(q);
    let r;
    try { r = await eu.vivo.frame(p.t) } catch { if (vale() && !eu.busy) acamShot(q); return }
    if (!vale() || eu.busy) return;
    lendo = false; mira.classList.remove('is-lendo');
    // Não era relatório (outra coisa na frente da lente): segue procurando. Era papel com letra, mas não formou horas várias vezes: lê como foto.
    if (!r.ok) { solta(); diz(nome); best = 0; parou = true; if (r.words >= 12 && ++falhas >= 5) acamShot(ultima?.q || q); return }
    lidas++; inicio ||= Date.now();
    if (!ultima || r.good >= ultima.r.good) ultima = { q, p, r };
    // Terminou, ou já insistiu bastante: o que ficou em dúvida vai com "?".
    if (r.done || lidas >= 6 || Date.now() - inicio > 12000) { fim(ultima.q, ultima.p, r.done && !r.missing.length ? { ...ultima.r, line: ultima.q === q ? r.line : ultima.r.line } : ultima.r); return }
    solta(); best = 0; diz(r.missing.length ? horas(r.missing) : 'Conferindo…');
  };

  // Com IA: manda só o papel recortado. Se não der, a câmera continua aberta para tentar de novo.
  const lerIA = async q => {
    const volta = t => { lendo = false; best = 0; solta(); $('.scan-foto').hidden = false; eu.aviso = t; eu.avisoAte = Date.now() + 4000; diz(t) };
    lendo = true; eu.quer = 0; $('.scan-foto').hidden = true; congela(q); buzz(25); diz('Lendo com IA…');
    try {
      await abre;
      if (semVivo) throw new Error('Sem internet ou servidor fora do ar.');
      const papel = riRecorta(q), ruim = riRuim(papel);
      if (ruim) return vale() && volta(ruim === 'dark' ? 'Escuro demais. Acenda a lanterna.' : 'Tremida. Espere focar e toque de novo.');
      const res = await riLe(papel, ar, per);
      if (!vale()) return;
      clearInterval(eu.t); eu.s.getTracks().forEach(t => t.stop());
      entrega(papel, res);
    } catch (e) { const aviso = e?.name === 'Error'; if (!aviso) logError('IA: ' + (e?.message || e)); if (vale()) volta(aviso ? e.message : 'O leitor não respondeu. Tente de novo.') }
  };

  // Amostra do quadro inteiro, 8 vezes por segundo. Nitidez: laplaciano em proporção à luz do papel. Movimento: média de blocos 8x8, que não se assusta com o tremor da mão.
  eu.t = setInterval(() => {
    if (!vale() || eu.busy || !v.videoWidth) return;
    const now = Date.now(), vw = v.videoWidth, vh = v.videoHeight, B = 8, W = 208, bw = W / B, bh = Math.max(4, Math.round(W * vh / vw / B)), H = bh * B;
    if (lb.hidden && !eu.semLuz && tr.getCapabilities?.().torch) lb.hidden = false;
    if (eu.novo) { eu.novo = false; hist.length = 0; prev = null; visto = 0; best = 0 }
    if (eu.luzAt && now - eu.luzAt < 450) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; prev = null }
    x.drawImage(v, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H), q = new Float32Array(bw * bh), tx = new Float32Array(bw * bh);
    for (let i = 0; i < g.length; i++) { g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; q[((i / W | 0) >> 3) * bw + ((i % W) >> 3)] += g[i] / 64 }
    const x0 = Math.round(bw * .15), y0 = Math.round(bh * .15), dentro = (bx, by) => bx >= x0 && bx < bw - x0 && by >= y0 && by < bh - y0;
    const miolo = [...q].filter((_, i) => dentro(i % bw, i / bw | 0)).sort((a, b) => b - a), claro = Math.max(20, miolo[miolo.length >> 3]), k = 170 / claro;
    let sh = 0, n = 0, mo = 0;
    for (let y = 1; y < H - 1; y++) for (let i = y * W + 1; i < y * W + W - 1; i++) {
      const l = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W]), bx = (i % W) >> 3, by = y >> 3;
      tx[by * bw + bx] += l / 64; if (dentro(bx, by)) { sh += l; n++ }
    }
    sh *= k / n;
    if (prev) { for (let i = 0; i < q.length; i++) if (dentro(i % bw, i / bw | 0)) mo += Math.abs(q[i] - prev[i]); mo *= k / miolo.length } else mo = 99;
    prev = q; hist.push(sh); if (hist.length > 16) hist.shift();
    const papel = acharPapel(q, tx, bw, bh, claro), far = sh <= 2 && !papel;
    caixa = papel;
    // Tem linhas de texto ali? Granito, teclado e bagunça não têm: os cantos só grudam no que parece relatório.
    if (!papel) faixas = 0;
    else if (window.OCR && now - conferiu > 350) {
      conferiu = now; const t = tela(360, Math.max(60, Math.round(360 * papel.h * vh / (papel.w * vw))));
      t.getContext('2d').drawImage(v, papel.x * vw, papel.y * vh, papel.w * vw, papel.h * vh, 0, 0, t.width, t.height);
      const r = OCR.tilt(t); faixas = Math.abs(r.deg) < 12 ? r.rows : 0;
    }
    const folha = papel && faixas > 1.8;
    if (!gelo) cantos(folha && lugar({ x: papel.x * vw, y: papel.y * vh, w: papel.w * vw, h: papel.h * vh }, vw, vh));
    if (far) { visto = 0; best = 0 } else { visto ||= now; longe = now }
    if (!lendo && !lidas) diz(eu.quer ? 'Segure firme…' : now < eu.avisoAte ? eu.aviso : now - longe > 2500 ? 'Aponte para as horas do relatório' : claro < 95 && !eu.luz && now - t0 > 1500 ? 'Pouca luz' : now - qFail < 900 ? 'Focando…' : nome);
    if (now - t0 > 7000 && !lidas) $('.scan-foto').hidden = false;
    if (ia && eu.quer && eu.quer !== toque) { toque = eu.quer; best = 0 }
    if (!far && mo < 4 && sh > best * 1.03) { best = sh; guarda(melhor) }
    if (ia) {
      // O toque balança o celular: espera ele parar e fica com o quadro mais nítido de quase 1 segundo.
      const ha = eu.quer && !lendo ? now - eu.quer : 0;
      if (ha > 250 && folha && mo < 3 && sh >= Math.max(...hist) * .85) {
        guarda(agora); const r = regua(agora);
        if (r?.sharp >= .22 && r.text >= .2) { const a = agora; agora = tela(); lerIA(a); return }
      }
      if (ha > 900 && best && faixas > 1.25) { const a = melhor; melhor = tela(); lerIA(a) }
      else if (ha > 900) { eu.quer = 0; eu.aviso = best || far ? 'Aponte para as horas do relatório' : 'Segure firme e toque de novo'; eu.avisoAte = now + 2500 }
      return;
    }
    if (lendo || far) return;
    // Lê na hora se achou o papel e a letra está nítida. Se o foco não fecha, tenta com o quadro mais nítido que passou: a conta do papel confere os números.
    if (folha && now - t0 > 450 && mo < 3 && sh >= Math.max(...hist) * .85) {
      guarda(agora); const r = regua(agora);
      if (!r || (r.sharp >= .22 && r.text >= .2)) { const a = agora; agora = tela(); best = 0; ler(a, true); return }
      qFail = now;
    }
    if (best && (faixas > 1.25 || !window.OCR) && now - visto > (eu.luz ? 900 : 1500)) {
      const r = regua(melhor), a = melhor;
      melhor = tela(); best = 0; visto = now;
      if (!r || (r.sharp >= .1 && r.text >= .08)) ler(a, false); else qFail = now;
    }
  }, 120);
}

// Caminho antigo: guarda o quadro como foto e lê com todos os recursos (papel torto, leitor antigo).
async function acamShot(c) {
  if (!acam || acam.busy) return;
  const { el, f, ar } = acam, v = el.querySelector('video');
  if (!c) { if (!v?.videoWidth) return; c = tela(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0) }
  acam.busy = true; clearInterval(acam.t); el.querySelector('.acam-msg').textContent = 'Foto tirada'; buzz(40);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
  acamClose();
  if (blob && f?.isConnected) runOcr(f, ar, blob);
}

// Resultado na câmera: Usar preenche a área; Ver as horas abre o quadro com as horas em volta.
function scanFim(usar) {
  const { f, ar } = acam || {};
  acamClose();
  const pn = f?.querySelector('.ocr-panel[data-area="' + ar + '"]');
  if (usar) pn?.querySelector('[data-action="ocr-use"].primary')?.click(); else pn?.scrollIntoView({ block: 'center' });
}
