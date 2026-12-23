// Leitura dos relatórios por foto (OCR no próprio aparelho, sem enviar nada).
// Carregado só quando alguém toca em "Ler foto" no Editar plantão.
(function () {
  'use strict';
  const BASE = new URL('./ocr/', location.href).href;
  // Teste de SIMD do WebAssembly (o mesmo do wasm-feature-detect).
  const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  // P, O, D e L servem para ler o cabeçalho (POS:DLV, POS:TODOS, POS:DT).
  const WHITELIST = '0123456789:.,-HoraTCsVendasMACUGSNTotlPODL/ ';
  // Dois leitores trabalhando juntos quando o aparelho tem núcleos sobrando (quase todo celular).
  const POOL = (navigator.hardwareConcurrency || 2) >= 4 ? 2 : 1;
  const workers = [];
  const onStep = [];

  function loadLib() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = BASE + 'tesseract.min.js';
      s.onload = ok;
      s.onerror = () => fail(new Error('Não deu para carregar o leitor. Abra o app com internet uma vez.'));
      document.head.appendChild(s);
    });
  }

  function makeWorker(i) {
    const simd = WebAssembly.validate(SIMD);
    return loadLib().then(() => window.Tesseract.createWorker('eng', 1, {
      workerPath: BASE + 'worker.min.js',
      corePath: BASE + (simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
      langPath: BASE.replace(/\/$/, ''),
      gzip: true,
      workerBlobURL: false,
      logger: m => onStep[i] && onStep[i](m),
    })).then(async w => {
      await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: WHITELIST, tessedit_do_invert: '0' });
      return w;
    });
  }
  // Abre os leitores uma vez só (também quando "warm" e "read" pedem ao mesmo tempo).
  let idle = 0;
  function getWorkers(n = POOL) {
    clearTimeout(idle);
    for (let i = 0; i < n; i++) if (!workers[i]) workers[i] = makeWorker(i).catch(e => { workers[i] = null; throw e });
    return Promise.all(workers.slice(0, n));
  }
  // Parados por 2 minutos, os leitores são fechados para devolver a memória ao celular.
  function rest() {
    clearTimeout(idle);
    idle = setTimeout(() => workers.splice(0).forEach(p => p && p.then(w => w.terminate()).catch(() => {})), 120000);
  }

  // Leitor novo (PaddleOCR PP-OCRv6 tiny) num Worker: lê a foto como ela é, numa passada só.
  // Precisa de wasm com SIMD, OffscreenCanvas e DecompressionStream (Chrome de celular recente).
  const PADDLE = typeof OffscreenCanvas !== 'undefined' && typeof DecompressionStream !== 'undefined' && WebAssembly.validate(SIMD);
  // O celular guarda os arquivos do leitor para sempre: mudou o leitor.js, suba o número (o npm test cobra).
  const LEITOR = 'paddle/leitor.js?v=3';
  // Núcleos do celular para dividir a leitura (só com a página isolada pelo sw.js). Se não abrir assim, fica em um para sempre neste celular.
  const TH = 'plano-ocr-1nucleo';
  let cores = self.crossOriginIsolated && !localStorage.getItem(TH) ? Math.min(4, (navigator.hardwareConcurrency || 2) >> 1) || 1 : 1;
  let pw = null, pwSeq = 0, pwIdle = 0;
  const pwWait = new Map();
  function paddleCall(bitmap, warm) {
    clearTimeout(pwIdle);
    if (!pw) {
      pw = new Worker(BASE + LEITOR);
      pw.onmessage = e => { const p = pwWait.get(e.data.id); if (!p) return; pwWait.delete(e.data.id); e.data.ok ? p.ok(e.data) : p.no(new Error(e.data.error)) };
      pw.onerror = e => { e.preventDefault && e.preventDefault(); const err = new Error('Leitor novo indisponível'); pwWait.forEach(p => p.no(err)); pwWait.clear(); pw && pw.terminate(); pw = null };
    }
    return new Promise((ok, no) => { const id = ++pwSeq; pwWait.set(id, { ok, no }); pw.postMessage({ id, bitmap, warm, th: cores }, bitmap ? [bitmap] : []) });
  }
  // Abre o leitor; com vários núcleos e sem sucesso, tenta de novo com um.
  const paddleOpen = warm => paddleCall(null, warm).catch(e => {
    if (cores < 2 || /internet|fetch/i.test(e.message)) throw e;
    cores = 1; localStorage.setItem(TH, '1');
    pw && pw.terminate(); pw = null;
    return paddleCall(null, warm);
  });
  // Parado por 2 minutos, o leitor novo também é fechado para devolver a memória.
  function paddleRest() {
    clearTimeout(pwIdle);
    pwIdle = setTimeout(() => { if (pw && !pwWait.size) { pw.terminate(); pw = null } }, 120000);
  }

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c };
  const ctx2d = c => c.getContext('2d', { willReadFrequently: true });

  // 1) Tira a sombra: compara cada ponto com o fundo em volta (em proporção, para valer
  //    também na parte escura da foto) e separa o que é tinta do que é papel.
  function binarize(bmp, maxSide, k = 0.2) {
    const sc = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
    const c = canvas(w, h), x = ctx2d(c);
    x.drawImage(bmp, 0, 0, w, h);
    const sw = Math.max(1, w >> 3), sh = Math.max(1, h >> 3), small = canvas(sw, sh), sx = ctx2d(small);
    sx.drawImage(c, 0, 0, sw, sh);
    // Fundo = maior brilho perto (papel), depois suavizado.
    const sd = sx.getImageData(0, 0, sw, sh), sp = sd.data, tmp = new Uint8ClampedArray(sp.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx++) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = Math.min(sw - 1, Math.max(0, xx + dx)), Y = Math.min(sh - 1, Math.max(0, yy + dy)), k = (Y * sw + X) * 4;
          const g = sp[k] * .3 + sp[k + 1] * .59 + sp[k + 2] * .11; if (g > m) m = g;
        }
        const k = (yy * sw + xx) * 4; tmp[k] = tmp[k + 1] = tmp[k + 2] = m; tmp[k + 3] = 255;
      }
      sp.set(tmp);
    }
    sx.putImageData(sd, 0, 0);
    const bgc = canvas(w, h), bx = ctx2d(bgc);
    bx.filter = 'blur(' + Math.max(2, Math.round(Math.max(w, h) / 200)) + 'px)';
    bx.drawImage(small, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, bg = bx.getImageData(0, 0, w, h).data;
    const n = w * h, v = new Uint8Array(n), hist = new Uint32Array(256);
    for (let i = 0, p = 0; p < n; i += 4, p++) {
      const g = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, b = Math.max(bg[i], g, 24);
      const r = Math.min(255, Math.round((b - g) / b * 420));
      v[p] = r; hist[r]++;
    }
    let acc = 0, p99 = 255;
    for (let k = 255; k >= 0; k--) { acc += hist[k]; if (acc >= n * 0.01) { p99 = k; break } }
    const t = Math.max(24, p99 * k), bin = new Uint8Array(n);
    for (let p = 0; p < n; p++) bin[p] = v[p] >= t ? 1 : 0;
    return { w, h, bin, v, p99 };
  }

  // 2) Acha as letras (manchas do tamanho de um número) e joga fora o resto (granito, sombra, borda).
  function components(w, h, bin) {
    const lab = new Int32Array(w * h), parent = [0];
    const find = a => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a] } return a };
    let next = 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x; if (!bin[p]) continue;
      const l = x ? lab[p - 1] : 0, u = y ? lab[p - w] : 0;
      if (l && u) { const a = find(l), b = find(u); lab[p] = Math.min(a, b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b) }
      else if (l || u) lab[p] = l || u;
      else { lab[p] = next; parent.push(next); next++ }
    }
    const box = new Map();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x; if (!lab[p]) continue;
      const r = find(lab[p]); lab[p] = r;
      let b = box.get(r); if (!b) box.set(r, b = { x0: x, y0: y, x1: x, y1: y, n: 0 });
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; b.n++;
    }
    return { lab, boxes: [...box.entries()].map(([id, b]) => ({ id, ...b, bw: b.x1 - b.x0 + 1, bh: b.y1 - b.y0 + 1 })) };
  }

  // 0) Confere a foto antes de ler: luz do papel, foco das letras e se o relatório aparece.
  //    Olha só os pedaços claros com tinta (o papel), para o granito do balcão não enganar.
  function quality(bmp) {
    const S = 720, sc = Math.min(1, S / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
    const c = canvas(w, h), x = ctx2d(c);
    x.drawImage(bmp, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
    for (let i = 0, p = 0; p < g.length; i += 4, p++) g[p] = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
    const B = 12, blocks = [];
    for (let by = 1; by + B < h - 1; by += B) for (let bx = 1; bx + B < w - 1; bx += B) {
      let mn = 255, mx = 0, sum = 0, lap = 0;
      for (let y = by; y < by + B; y++) for (let xx = bx; xx < bx + B; xx++) {
        const p = y * w + xx, v = g[p];
        if (v < mn) mn = v; if (v > mx) mx = v; sum += v;
        const l = 4 * v - g[p - 1] - g[p + 1] - g[p - w] - g[p + w]; lap += l * l;
      }
      blocks.push({ mean: sum / (B * B), con: mx - mn, lap: Math.sqrt(lap / (B * B)), mx });
    }
    const q = (a, f) => { const s = a.slice().sort((m, n) => m - n); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : 0 };
    const paper = q(blocks.map(b => b.mx), 0.9);
    // Pedaços com letra: claros (papel) e com contraste (tinta). O corte acompanha a luz do papel e
    // o chiado da câmera (o papel liso também "treme" no escuro), para valer com pouca luz.
    const lit = blocks.filter(b => b.mx >= paper * 0.75), noise = q(lit.map(b => b.con), 0.1);
    const text = lit.filter(b => b.con >= Math.max(8, paper * 0.18, noise * 1.5));
    const sharp = text.length ? q(text.map(b => b.lap / b.con), 0.5) : 0;
    return { light: Math.round(paper), noise: Math.round(noise), sharp: Math.round(sharp * 100) / 100, text: Math.round(text.length / blocks.length * 1000) / 1000 };
  }

  const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] };
  // Engrossa a tinta (rx para os lados, ry para cima e para baixo).
  function dilate(w, h, src, rx, ry) {
    const t = new Uint8Array(w * h), o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { const row = y * w; let run = -1e9;
      for (let x = 0; x < w; x++) if (src[row + x]) { const a = Math.max(0, x - rx), b = Math.min(w - 1, x + rx); for (let k = Math.max(a, run + 1); k <= b; k++) t[row + k] = 1; run = b } }
    for (let x = 0; x < w; x++) { let run = -1e9;
      for (let y = 0; y < h; y++) if (t[y * w + x]) { const a = Math.max(0, y - ry), b = Math.min(h - 1, y + ry); for (let k = Math.max(a, run + 1); k <= b; k++) o[k * w + x] = 1; run = b } }
    return o;
  }

  // 3) Prepara a foto: tira a sombra, junta os pontinhos da impressora em números, acha se o
  //    papel está em pé ou deitado, endireita a inclinação, recorta só a tabela e deixa os
  //    números num tamanho bom para ler.
  async function analyze(file, opt = {}) {
    const bmp = file instanceof ImageBitmap ? file : await createImageBitmap(file, { imageOrientation: 'from-image' });
    const { w, h, bin, v, p99 } = binarize(bmp, opt.side || 2000, opt.k || 0.2);
    bmp.close?.();
    const big = Math.max(w, h), r = Math.max(2, Math.round(big / 650));
    const { lab, boxes } = components(w, h, dilate(w, h, bin, r, r));
    const minS = Math.max(6, Math.round(big / 250)), maxS = Math.round(big / 22);
    const blobs = boxes.filter(b => Math.min(b.bw, b.bh) >= minS && Math.min(b.bw, b.bh) <= maxS && Math.max(b.bw, b.bh) <= big / 2);
    // Números viram traços compridos: deitados na foto em pé, em pé na foto deitada.
    // Em pé ou deitado: engrossando só para os lados, os números de uma linha se juntam (sobram
    // menos manchas) se o papel está em pé; engrossando só para cima, se está deitado.
    const count = m => components(w, h, m).boxes.filter(b => Math.max(b.bw, b.bh) >= minS).length;
    const lying = count(dilate(w, h, bin, 3 * r, 1)) > count(dilate(w, h, bin, 1, 3 * r));
    const keep = new Uint8Array(boxes.reduce((m, b) => Math.max(m, b.id), 0) + 1);
    for (const b of blobs) keep[b.id] = 1;
    const midN = median(blobs.map(b => b.n)), solid = blobs.filter(b => b.n >= midN && Math.max(b.bw, b.bh) < big / 8);
    const lineH = Math.max(8, median((solid.length > 10 ? solid : blobs).map(b => lying ? b.bw : b.bh)) - 2 * r);
    // Inclinação: testa ângulos e fica com o que deixa as linhas mais "retas" (projeção mais marcada).
    const pts = blobs.map(b => lying ? [b.y0 + b.bh / 2, -(b.x0 + b.bw / 2), b.n] : [b.x0 + b.bw / 2, b.y0 + b.bh / 2, b.n]);
    let bestA = 0, bestS = -1;
    for (let a = -12; a <= 12; a += 0.5) {
      const rad = a * Math.PI / 180, sn = Math.sin(rad), cs = Math.cos(rad), bins = new Map();
      for (const [px, py, n] of pts) { const k = Math.round((py * cs - px * sn) / (lineH / 2)); bins.set(k, (bins.get(k) || 0) + n) }
      let sc = 0; for (const c of bins.values()) sc += c * c;
      if (sc > bestS + 1e-6 * sc || (sc === bestS && Math.abs(a) < Math.abs(bestA))) { bestS = sc; bestA = a }
    }
    // Imagem limpa: só a tinta que faz parte de números (preto no branco).
    const clean = canvas(w, h), cx = ctx2d(clean), id = cx.createImageData(w, h), dd = id.data;
    for (let p = 0, i = 0; p < lab.length; p++, i += 4) { const on = bin[p] && keep[lab[p]]; dd[i] = dd[i + 1] = dd[i + 2] = on ? 0 : 255; dd[i + 3] = 255 }
    cx.putImageData(id, 0, 0);
    const xs = blobs.map(b => b.x0 + b.bw / 2), ys = blobs.map(b => b.y0 + b.bh / 2);
    const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * f)))] || 0 };
    const pad = lineH * 4;
    const crop = blobs.length > 10 ? { x0: Math.max(0, q(xs, 0.01) - pad), y0: Math.max(0, q(ys, 0.01) - pad), x1: Math.min(w, q(xs, 0.99) + pad), y1: Math.min(h, q(ys, 0.99) + pad) } : { x0: 0, y0: 0, x1: w, y1: h };
    const scale = Math.min(1.6, Math.max(0.4, (opt.target || 32) / lineH));
    // De cabeça para baixo? O ponto dos centavos (3788.92) fica embaixo da linha quando o papel está certo.
    const fine = components(w, h, dilate(w, h, bin, 1, 1)).boxes;
    const H = b => lying ? b.bw : b.bh, Y0 = b => lying ? b.x0 : b.y0, X0 = b => lying ? b.y0 : b.x0, W = b => lying ? b.bh : b.bw;
    const tallB = fine.filter(b => H(b) >= lineH * 0.6 && H(b) <= lineH * 1.6 && W(b) <= lineH * 1.2);
    const dots = fine.filter(b => H(b) <= lineH * 0.3 && W(b) <= lineH * 0.3 && H(b) >= 2);
    let low = 0, high = 0;
    if (tallB.length > 20 && dots.length) {
      const grid = new Map(), cell = lineH * 2, key = (gx, gy) => gx + ',' + gy;
      for (const b of tallB) { const k = key(Math.floor(X0(b) / cell), Math.floor(Y0(b) / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(b) }
      for (const d of dots) {
        const cx = X0(d) + W(d) / 2, cy = Y0(d) + H(d) / 2, gx = Math.floor(cx / cell), gy = Math.floor(cy / cell);
        let near = null, dist = 1e9;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grid.get(key(gx + i, gy + j)) || []) {
          if (cy < Y0(b) - 1 || cy > Y0(b) + H(b) + 1) continue;
          const dx = Math.max(X0(b) - cx, cx - (X0(b) + W(b)), 0);
          if (dx < lineH * 0.6 && dx < dist) { dist = dx; near = b }
        }
        if (!near) continue;
        const rel = (cy - Y0(near)) / H(near);
        if (rel > 0.72) low++; else if (rel < 0.28) high++;
      }
    }
    const flipped = lying ? low > high * 1.3 : high > low * 1.3;
    return { clean, crop, lying, flipped, votes: [low, high], skew: bestA, scale, glyphs: blobs.length, lineH, r, w, h, v, p99, lab, keep };
  }

  // Mesma foto com a tinta mais fina (corte mais alto): ajuda quando os números saem grudados.
  // Aproveita o que já foi achado (posição, inclinação, recorte), então sai quase de graça.
  function thinner(a, k) {
    const { w, h, v, lab, keep } = a, t = Math.max(24, a.p99 * k);
    const clean = canvas(w, h), cx = ctx2d(clean), id = cx.createImageData(w, h), dd = id.data;
    for (let p = 0, i = 0; p < lab.length; p++, i += 4) { const on = v[p] >= t && keep[lab[p]]; dd[i] = dd[i + 1] = dd[i + 2] = on ? 0 : 255; dd[i + 3] = 255 }
    cx.putImageData(id, 0, 0);
    return { ...a, clean };
  }

  // Desenha a tabela girada (rot = 0/90/180/270 mais a inclinação) para o leitor.
  function render(a, rot, mult = 1, soft = a.soft) {
    const { clean, crop } = a, scale = a.scale * mult;
    const cw = (crop.x1 - crop.x0) * scale, ch = (crop.y1 - crop.y0) * scale;
    const ang = (rot - a.skew) * Math.PI / 180;
    const sn = Math.abs(Math.sin(ang)), cs = Math.abs(Math.cos(ang));
    const W = Math.round(cw * cs + ch * sn), H = Math.round(cw * sn + ch * cs);
    const c = canvas(W, H), x = ctx2d(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.translate(W / 2, H / 2); x.rotate(ang);
    if (soft) x.filter = 'blur(' + soft + 'px)';
    x.drawImage(clean, crop.x0, crop.y0, crop.x1 - crop.x0, crop.y1 - crop.y0, -cw / 2, -ch / 2, cw, ch);
    return c;
  }

  const num = s => parseFloat(String(s).replace(',', '.'));
  const oneDigitOff = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n <= 1 };

  // Corrige hora lida errado usando as vizinhas (as linhas vêm em ordem; de 04 a 07 a loja fica fechada).
  // As linhas do relatório vêm em ordem (00h, 01h… 23h), uma por hora. No de vendas a loja fica
  // fechada de 04 a 07 (closed). Hora lida errado (21 lida "2", 09 lida "03") é consertada pela ordem.
  function fixHours(rows, closed) {
    const valid = h => h >= 0 && h < 24;
    const nh = h => closed && h === 3 ? 8 : h + 1;
    const steps = (a, b) => { let n = 0; for (let h = a; h < b && n < 30; h = nh(h)) n++; return n };
    // a) As duas vizinhas concordam sobre a hora do meio.
    for (let i = 1; i < rows.length - 1; i++) {
      const p = rows[i - 1].h, n = rows[i + 1].h;
      if (valid(p) && valid(n) && n === nh(nh(p)) && rows[i].h !== nh(p)) rows[i].h = nh(p);
    }
    // b) Maior sequência em ordem, preferindo a que bate uma linha por hora.
    const sc = [], from = [];
    for (let i = 0; i < rows.length; i++) {
      sc[i] = valid(rows[i].h) ? 10 : -1e9; from[i] = -1;
      if (sc[i] < 0) continue;
      for (let j = 0; j < i; j++) {
        if (sc[j] < 0 || rows[j].h >= rows[i].h) continue;
        const v = sc[j] + 10 - Math.abs((i - j) - steps(rows[j].h, rows[i].h));
        if (v > sc[i]) { sc[i] = v; from[i] = j }
      }
    }
    const chain = new Set();
    let e = -1; for (let i = 0; i < rows.length; i++) if (sc[i] >= 0 && (e < 0 || sc[i] > sc[e])) e = i;
    for (let i = e; i >= 0; i = from[i]) chain.add(i);
    // c) As outras linhas vão para a hora livre entre as vizinhas certas; sem hora livre, saem.
    let last = -1;
    for (let i = 0; i < rows.length; i++) {
      if (chain.has(i)) { last = rows[i].h; continue }
      let j = i + 1; while (j < rows.length && !chain.has(j)) j++;
      const nx = j < rows.length ? rows[j].h : 24, g = last < 0 ? 0 : nh(last);
      rows[i].h = g < nx ? g : NaN;
      if (g < nx) last = g;
    }
    // Hora repetida: fica a linha mais confiável.
    const by = new Map();
    for (const r of rows) { if (!(r.h >= 0 && r.h < 24)) continue; const o = by.get(r.h); if (!o || r.ok > o.ok) by.set(r.h, r) }
    return plausible([...by.values()], closed);
  }

  // Número não conferido e muito acima das horas vizinhas: provavelmente lido errado, fica de fora.
  function plausible(out, closed) {
    const nh = h => closed && h === 3 ? 8 : h + 1;
    const key = out.some(r => 'products' in r) ? 'products' : 'gc';
    return out.filter(r => {
      if (r.ok) return true;
      const nb = out.filter(o => o !== r && (o.h === nh(r.h) || nh(o.h) === r.h)).map(o => o[key]);
      return !nb.length || r[key] <= 2.5 * Math.max(...nb) + 10;
    });
  }

  const tokens = s => (s.match(/\d+(?:[.,]\d+)?/g) || []);
  const isMoney = t => /[.,]\d{2}$/.test(t);

  // Vendas por Hora: Hora | TCs | Vendas | TM | Acumulado. GCs = TCs.
  // Confere com as outras colunas: Vendas ÷ TM = TCs e Acumulado anterior + Vendas = Acumulado.
  function parseVendas(text) {
    const raw = [];
    for (const line of String(text).split('\n')) {
      if (/total/i.test(line)) continue;
      const m = /^(?:\S{0,2}\s+|[^\d\s]{1,2})?(\d{1,2})(?::\d{2}|\.00)\b(.*)$/.exec(line);
      if (!m) continue;
      const money = tokens(m[2]).filter(isMoney).map(num);
      // TCs = primeira palavra só de dígitos; número grudado em letra ("3M") foi lido pela metade.
      let tc = null;
      for (const w of m[2].trim().split(/\s+/)) { const t = w.replace(/[.,:;]+$/, ''); if (/^\d{1,4}$/.test(t)) { tc = +t; break } if (/\d/.test(w)) break }
      raw.push({ h: +m[1], tc, v: money[0], tm: money[1], acc: money[2] });
    }
    const rows = [];
    for (let i = 0; i < raw.length; i++) {
      const r = raw[i], prev = raw[i - 1];
      const vOk = r.v > 0 && r.acc > 0 && (Math.abs((prev?.acc || 0) + r.v - r.acc) < 0.05);
      let gc = r.tc, ok = 0;
      if (r.v > 0 && r.tm >= 5 && r.tm <= 500) {
        // O TM vem arredondado no centavo, então Vendas ÷ TM só pode errar um tiquinho.
        const e = r.v / r.tm, k = Math.round(e), exact = k >= 1 && Math.abs(e - k) <= k * 0.006 / r.tm + 0.005;
        if (exact && k === r.tc) ok = 2;
        else if (exact && (r.tc == null || (k >= 10 && oneDigitOff(k, r.tc)))) { gc = k; ok = vOk ? 2 : 1 }
      }
      if (gc == null) continue;
      rows.push({ h: r.h, gc, ok });
    }
    return fixHours(rows, true);
  }

  // KVS tempos MFY: Hora | G/C | SN# (produtos) | AVG# (produtos por pedido) | ...
  // Confere: SN# = G/C × AVG#.
  function parseMFY(text) {
    const rows = [];
    for (const line of String(text).split('\n')) {
      const m = /^(?:\S{0,2}\s+|[^\d\s]{1,2})?(\d{1,2})[:.](\d{2})\s*[-–]?\s*(?:\d{1,3}(?:[:.]\d{0,2})?)?\s+(.*)$/.exec(line);
      if (!m || m[2] !== '00') continue;
      const tk = tokens(m[3].replace(/(\d)[:;](\d{2})\b/g, '$1.$2'));
      if (tk.length < 2) continue;
      const isAvg = t => /^\d[.,]\d{2}$/.test(t);
      // Sumiu um número antes da média (papel apagado): o que sobrou é o de produtos (SN#).
      if (!isAvg(tk[0]) && isAvg(tk[1]) && num(tk[1]) >= 1) {
        const products = parseInt(tk[0], 10), avg = num(tk[1]);
        rows.push({ h: +m[1], gc: Math.round(products / avg), products, ok: 0 });
        continue;
      }
      let gc = parseInt(tk[0], 10), products = parseInt(tk[1], 10), ok = 0;
      let avg = tk[2] ? (/[.,]/.test(tk[2]) ? num(tk[2]) : /^\d{3}$/.test(tk[2]) ? +tk[2] / 100 : NaN) : NaN;
      if (gc === 0 && products === 0) ok = 2;
      else if (avg >= 1 && avg <= 5 && gc > 0) {
        const exp = gc * avg, p2 = Math.round(exp), g2 = Math.round(products / avg);
        const fixP = oneDigitOff(p2, products), fixG = g2 >= 10 && Math.abs(products - g2 * avg) <= g2 * 0.006 + 0.6 && (oneDigitOff(g2, gc) || String(g2).includes(String(gc)));
        if (Math.abs(products - exp) <= gc * 0.006 + 0.6) ok = 2;
        else if (Math.abs(products - exp) <= Math.max(2, exp * 0.03)) ok = 1;
        // Os dois consertos servem: não dá para saber qual número saiu errado, fica sem conferir.
        else if (fixP && fixG) ok = 0;
        else if (fixP) { products = p2; ok = 1 }
        else if (fixG) { gc = g2; ok = 1 }
        else if (products / gc < 1.3 || products / gc > 3.2) products = p2;
      }
      // Produtos nunca são menos que pedidos (média ≥ 1): o G/C sumiu e o número lido é o de produtos.
      if (!ok && gc > products) { products = gc; gc = avg >= 1 ? Math.round(products / avg) : null }
      rows.push({ h: +m[1], gc, products, ok });
    }
    return fixHours(rows);
  }

  const score = rows => rows.reduce((s, r) => s + 1 + r.ok * 2, 0);
  // Junta várias leituras da mesma foto: em cada hora fica a conferida; entre as não conferidas,
  // o número que mais leituras viram (empate: a primeira leitura).
  function combine(lists, closed) {
    const by = new Map();
    lists.forEach((rows, pi) => rows.forEach(r => (by.get(r.h) || by.set(r.h, []).get(r.h)).push({ r, pi })));
    const key = lists.some(l => l.some(r => 'products' in r)) ? 'products' : 'gc';
    const out = [];
    for (const c of by.values()) {
      const top = Math.max(...c.map(x => x.r.ok)), votes = new Map();
      for (const x of c) votes.set(x.r[key], (votes.get(x.r[key]) || 0) + 1);
      const pick = c.filter(x => x.r.ok === top).sort((a, b) => votes.get(b.r[key]) - votes.get(a.r[key]) || a.pi - b.pi)[0];
      out.push({ ...pick.r, votes: votes.get(pick.r[key]) });
    }
    out.sort((x, y) => ((x.h + 20) % 24) - ((y.h + 20) % 24));
    return plausible(out, closed);
  }

  // Horas do plantão: diurno 07–17, noturno 18–04.
  const shiftHours = period => period === 'noite' ? [18, 19, 20, 21, 22, 23, 0, 1, 2, 3] : [7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

  function pickPeak(rows, area, period) {
    const key = area === 'Cozinha' ? 'products' : 'gc';
    const hours = shiftHours(period);
    const inShift = hours.map(h => rows.find(r => r.h === h)).filter(Boolean);
    let best = null;
    for (const r of inShift) if (!best || r[key] > best[key]) best = r;
    return { rows: inShift, best, key };
  }

  // Versões da mesma foto que o leitor lê (cada uma erra em lugares diferentes; juntas, votam).
  const VERSIONS = {
    suave: { soft: 1 },            // tinta normal, levemente desfocada (bom para impressora de pontinhos)
    fina: { k: 0.35 },             // tinta mais fina (bom para papel apagado ou números grudados)
    menor: { m: 0.8 },             // números um pouco menores
    finaMaior: { k: 0.35, m: 1.25 },
  };
  const FIRST = ['suave', 'fina'], MORE = ['finaMaior', 'menor'];

  async function read(file, area, period, progress, opt = {}) {
    try { return await readPhoto(file, area, period, progress, opt) } finally { onStep.length = 0; rest() }
  }

  // Problema da foto que impede a leitura: tremida ou relatório pequeno demais (longe).
  // Medido nas fotos de teste: as que ainda dão para ler ficam bem acima destes limites.
  function photoIssue(q) {
    if (q.glyphs < 150 || q.lineH < 14) return q.light < 90 ? 'dark' : 'far';
    if (q.light >= 60 && q.sharp < 0.11) return 'blur';
    return null;
  }
  // Leitura fraca: diz o motivo mais provável (limites mais folgados que os de cima).
  function weakReason(q) {
    return photoIssue(q) || (q.light >= 60 && q.sharp < 0.16 ? 'blur' : q.light < 70 ? 'dark' : q.glyphs < 250 ? 'far' : null);
  }

  // De qual área é o papel, pelo cabeçalho: POS:DLV = Delivery, POS:DT = Drive, POS:TODOS = Balcão.
  function paperOf(text) {
    const t = String(text).replace(/\s+/g, ' ');
    if (/POS ?\W? ?D[LI1][VU]/.test(t)) return 'Delivery';
    if (/POS ?\W? ?DT\b/.test(t)) return 'Drive';
    if (/POS ?\W? ?[T1][O0U][D0O][O0U]S/.test(t)) return 'Balcão';
    if (/G\/C|AVG/.test(t) && !/Vendas|ACUMU/.test(t)) return 'Cozinha';
    return null;
  }

  // Horas do plantão ainda sem conferir (nem pela conta, nem por duas leituras iguais), entre a primeira e a última lidas.
  const checked = r => r.ok || r.votes >= 2;
  function missing(rows, want) {
    const got = rows.filter(r => want.includes(r.h)).map(r => want.indexOf(r.h));
    if (!got.length) return want;
    const i0 = Math.min(...got), i1 = Math.max(...got);
    return want.filter((h, i) => i >= i0 && i <= i1 && !rows.some(r => r.h === h && checked(r)));
  }

  // Resultado que o app mostra: o pico do plantão, as horas em volta e o que avisar.
  function report(rows, text, area, period, q, info, issue) {
    const other = area === 'Cozinha' ? parseVendas(text) : parseMFY(text), wrongKind = rows.length < 3 && other.length >= 3;
    const peak = pickPeak(rows, area, period), paper = paperOf(text);
    const poor = !peak.best || rows.filter(checked).length < 3;
    return { ...peak, all: rows, wrongKind, paper: paper !== area ? paper : null, quality: q, issue: poor ? weakReason(q) : issue || null, tries: info.trace.length, info };
  }

  // Quantos graus as linhas estão tortas: testa ângulos numa cópia pequena e fica com o que deixa a tinta em faixas mais marcadas.
  function tilt(c) {
    const w = 360, h = Math.round(w * c.height / c.width), x = ctx2d(canvas(w, h));
    x.drawImage(c, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h), ink = [];
    for (let p = 0; p < g.length; p++) g[p] = d[p * 4] * .3 + d[p * 4 + 1] * .59 + d[p * 4 + 2] * .11;
    // Tinta = mais escuro que os vizinhos de cima e de baixo (traço fino); borda de papel e sombra não entram.
    for (let y = 5; y < h - 5; y++) for (let k = y * w + 2; k < y * w + w - 2; k++) {
      const up = g[k - 5 * w], dn = g[k + 5 * w], v = Math.min(up, dn) - g[k];
      if (v > Math.max(8, g[k] * .12) && Math.abs(up - dn) < v) ink.push(k % w - w / 2, y - h / 2, v);
    }
    let best = 0, top = -1; const all = [];
    for (let a = -12; a <= 12; a += .5) {
      const sn = Math.sin(a * Math.PI / 180), cs = Math.cos(a * Math.PI / 180), bins = new Float32Array(h * 2 + w);
      for (let k = 0; k < ink.length; k += 3) bins[Math.round(ink[k + 1] * cs - ink[k] * sn + h / 2 + w / 2)] += ink[k + 2];
      let v = 0; for (let k = 1; k < bins.length; k++) v += (bins[k] - bins[k - 1]) ** 2;
      all.push(v); if (v > top * 1.001) { top = v; best = a }
    }
    // rows: o quanto as faixas aparecem. Texto em linhas passa de 2; granito e bagunça ficam perto de 1.
    return ink.length > 900 ? { deg: best, rows: top / median(all) } : { deg: 0, rows: 0 };
  }

  // Leitura ao vivo: a câmera fica aberta, cada quadro nítido é lido inteiro e as horas vão se juntando até completar.
  function live(area, period) {
    const parse = area === 'Cozinha' ? parseMFY : parseVendas, other = area === 'Cozinha' ? parseVendas : parseMFY, closed = area !== 'Cozinha';
    const want = shiftHours(period), core = want.filter(h => h >= 8), good = rows => rows.filter(r => r.ok === 2).length;
    const lists = [], texts = [], trace = [];
    let rot = 0, before = -1, rows = [];
    const turn = (c, deg) => {
      const t = deg * Math.PI / 180, sn = Math.abs(Math.sin(t)), cs = Math.abs(Math.cos(t)), o = canvas(Math.round(c.width * cs + c.height * sn), Math.round(c.width * sn + c.height * cs)), x = o.getContext('2d');
      x.fillStyle = '#777'; x.fillRect(0, 0, o.width, o.height);
      x.translate(o.width / 2, o.height / 2); x.rotate(t); x.drawImage(c, -c.width / 2, -c.height / 2);
      return o;
    };
    const hourOf = l => { const m = /^\W{0,3}([012]?\d)[:.]00\b/.exec(l.map(a => a[0]).join(' ')); return m ? +m[1] : -1 };
    const boxOf = ls => { const a = ls.flat(), x = Math.min(...a.map(b => b[1])), y = Math.min(...a.map(b => b[2])); return [x, y, Math.max(...a.map(b => b[1] + b[3])) - x, Math.max(...a.map(b => b[2] + b[4])) - y] };
    return {
      ready: () => PADDLE ? paddleOpen(true) : Promise.reject(new Error('Leitor novo indisponível')),
      async frame(c) {
        let img = rot ? turn(c, rot) : c;
        const lean = tilt(img).deg;
        if (lean) img = turn(c, rot - lean);
        const { text, items = [] } = await paddleCall(await createImageBitmap(img)), now = parse(text), n = good(now);
        trace.push(rot + (lean ? '/' + lean : '') + 'vivo:' + n);
        // Relatório de outro tipo (vendas no lugar do de tempos, ou o contrário): não adianta insistir.
        if (!now.length && good(other(text)) >= 3) { texts.push(text); return { ok: true, done: true, missing: [] } }
        if (n < 3 && now.length < 8) {
          // Tem letra, mas não forma linhas com hora: papel deitado ou de cabeça para baixo. O próximo quadro já vai virado.
          const words = items.flat(), tall = words.filter(b => b[4] > b[3]).length * 2 > words.length;
          if (words.length >= 12) rot = tall !== (rot % 180 === 90) ? (rot === 90 ? 270 : 90) : (rot === 0 ? 180 : 0);
          return { ok: false, words: words.length };
        }
        lists.push(now); texts.push(text); rows = combine(lists, closed);
        const { best, key } = pickPeak(rows, area, period), got = rows.filter(r => want.includes(r.h)).length;
        // Hora em dúvida que não chega perto do pico (as vizinhas são bem menores) não segura a leitura: sai com "?".
        const val = h => rows.find(r => r.h === h)?.[key] ?? -1, near = h => { const i = want.indexOf(h); return Math.max(val(h), val(want[i - 1]), val(want[i + 1])) };
        const miss = missing(rows, want).filter(h => !best || !checked(best) || near(h) < 0 || near(h) >= best[key] * .6);
        // Pronto: as horas cheias do plantão lidas; ou, se o papel tem menos horas, outra leitura sem nada novo.
        const done = !miss.length && got > 0 && (core.every(h => val(h) >= 0) || got === before);
        before = miss.length ? -1 : got;
        const hours = items.filter(l => hourOf(l) >= 0), line = best && hours.find(l => hourOf(l) === best.h);
        // Altura de uma linha: distância entre uma hora e a próxima.
        const mids = hours.map(l => { const b = boxOf([l]); return b[1] + b[3] / 2 }), pitch = median(mids.slice(1).map((m, i) => m - mids[i]));
        // Do papel endireitado de volta para o quadro da câmera: centro, tamanho e inclinação.
        const back = ls => {
          const [x, y, w, u] = boxOf(ls), h = ls.length > 1 ? u : Math.min(u, pitch || u), t = (lean - rot) * Math.PI / 180, dx = x + w / 2 - img.width / 2, dy = y + u / 2 - img.height / 2;
          return { x: dx * Math.cos(t) - dy * Math.sin(t) + c.width / 2, y: dx * Math.sin(t) + dy * Math.cos(t) + c.height / 2, w, h, deg: lean - rot };
        };
        return { ok: true, done, missing: miss, good: n, box: hours.length > 2 ? back(hours) : null, line: line ? back([line]) : null };
      },
      result: q => report(rows, texts.join('\n'), area, period, q, { paddle: true, live: true, workers: 0, rot, trace }),
      close: paddleRest,
    };
  }

  async function readPhoto(file, area, period, progress, opt) {
    // Com o leitor novo, o Tesseract só abre se alguma hora ficar sem conferir.
    let usePaddle = PADDLE && !opt.tesseract;
    let pool = null;
    const tess = () => pool || (pool = getWorkers());
    if (usePaddle) paddleOpen().catch(() => {}); else tess().catch(() => {});
    const parse = area === 'Cozinha' ? parseMFY : parseVendas, closed = area !== 'Cozinha';
    progress && progress({ tries: 1, status: 'preparing', p: 0 });
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const q = quality(bmp);
    // Foto como ela é (sem tirar a sombra), no mesmo tamanho da análise: é o que o leitor novo lê.
    let photo = null;
    if (usePaddle) { const sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)); photo = canvas(Math.round(bmp.width * sc), Math.round(bmp.height * sc)); photo.getContext('2d').drawImage(bmp, 0, 0, photo.width, photo.height) }
    const good = rows => rows.filter(r => r.ok === 2).length;
    const want = shiftHours(period);
    const trace = [], done = [], thin = {};
    // Posição errada quase não forma linhas com hora.
    const fits = r => good(r.rows) >= 3 || r.rows.length >= 8;
    const weak = rows => missing(rows, want).length;
    const paddle = async (img, rot, v) => {
      progress && progress({ tries: 1, status: 'recognizing text', p: done.length ? 0.5 : 0.1 });
      const { text } = await paddleCall(await createImageBitmap(img));
      const rows = parse(text), r = { rows, text, rot, v };
      trace.push(rot + v + ':' + good(rows));
      done.push(r);
      return r;
    };
    const finish = (rows, text, info, issue) => report(rows, text, area, period, q, { paddle: usePaddle, workers: 0, ...info, trace }, issue);
    // 1) O caso comum: papel de pé na câmera. Uma faixa do meio diz se está de pé (linha que começa com
    //    hora); aí o leitor novo lê a foto inteira, sem preparo nenhum. Se as horas conferirem, acabou.
    let words = [];
    if (usePaddle) {
      try {
        progress && progress({ tries: 1, status: 'loading', p: 0 });
        await paddleOpen();
        const band = canvas(photo.width, Math.round(photo.height * .16));
        band.getContext('2d').drawImage(photo, 0, -Math.round(photo.height * .42));
        const probe = await paddleCall(await createImageBitmap(band));
        words = (probe.items || []).flat();
        const up = /^\W{0,3}[012]?\d[:.]00\b.*\d/m.test(probe.text), r = up && await paddle(photo, 0, 'inteira'), rows = up ? combine([r.rows], closed) : [];
        // Relatório de outro tipo (vendas no lugar do de tempos, ou o contrário): diz logo.
        const swapped = up && !rows.length && good((area === 'Cozinha' ? parseVendas : parseMFY)(r.text)) >= 3;
        if (swapped || (up && fits(r) && !weak(rows))) { bmp.close?.(); paddleRest(); return finish(rows, r.text, { rot: 0 }) }
      } catch { usePaddle = false } // sem o leitor novo (ex.: sem internet na 1ª vez): segue com o Tesseract
    }
    // 2) Papel deitado, de cabeça para baixo, torto ou com hora sem conferir: prepara a foto.
    const a = await analyze(bmp);
    q.glyphs = a.glyphs; q.lineH = Math.round(a.lineH);
    // Foto ruim: avisa, sem gastar tempo com o Tesseract (a pessoa pode pedir para ler assim mesmo).
    // O leitor novo tenta antes: ele é rápido e lê foto escura ou com chiado que esta régua reprova.
    const issue = !opt.force && photoIssue(q);
    const stop = () => ({ rows: [], all: [], best: null, key: area === 'Cozinha' ? 'products' : 'gc', quality: q, issue, stop: true, tries: 0 });
    if (issue && !usePaddle) return stop();
    let round = 0, ws = [];
    const view = v => { const o = VERSIONS[v]; return o.k ? (thin[o.k] || (thin[o.k] = thinner(a, o.k))) : a };
    // Lê várias versões da foto ao mesmo tempo, uma por leitor.
    const runAll = async jobs => {
      round++;
      const prog = ws.map(() => 0);
      let next = 0;
      await Promise.all(ws.map(async (w, i) => {
        while (next < jobs.length) {
          const j = jobs[next++], o = VERSIONS[j.v];
          onStep[i] = m => {
            if (/recogn/.test(m.status)) prog[i] = m.progress;
            progress && progress({ tries: round, status: m.status, p: prog.reduce((x, y) => x + y, 0) / Math.min(ws.length, jobs.length) });
          };
          const { data } = await w.recognize(render(view(j.v), j.rot, o.m || 1, o.soft || 0));
          onStep[i] = null;
          const rows = parse(data.text);
          trace.push(j.rot + j.v + ':' + good(rows));
          done.push({ rows, text: data.text, rot: j.rot, v: j.v });
        }
      }));
    };
    const best = () => done.reduce((m, r) => !m || score(r.rows) > score(m.rows) ? r : m, null);
    // Posição provável da foto: em pé ou deitada (pela forma das linhas) e se está de cabeça para
    // baixo (o ponto dos centavos fica embaixo dos números quando o papel está certo).
    const [lo, hi] = a.votes, sure = lo + hi >= 12 && (Math.max(lo, hi) + 1) / (Math.min(lo, hi) + 1) >= 1.6;
    const up = hi > lo;
    // Deitado ou em pé: a forma das palavras que o leitor novo achou vale mais que a análise (o chiado engana a análise).
    const tall = words.filter(b => b[4] > b[3]).length, lying = words.length > 5 ? tall * 2 > words.length : a.lying;
    const order = lying ? (up ? [270, 90, 0, 180] : [90, 270, 0, 180]) : (up ? [180, 0, 90, 270] : [0, 180, 90, 270]);
    if (usePaddle) {
      try {
        // Já leu de pé: lê de novo endireitada e recortada, para a segunda opinião. Senão, as outras posições.
        const pa = { ...a, clean: photo, soft: 0 }, turn = done[0] && fits(done[0]) ? [0] : order.slice(0, 2);
        for (const rot of turn) if (fits(await paddle(render(pa, rot), rot, 'paddle'))) break;
      } catch { usePaddle = false }
      paddleRest();
    }
    const pad = done.find(fits), same = () => done.filter(r => r.rot === pad.rot);
    // Foto ruim: vale só o que o leitor novo leu; o Tesseract levaria vários segundos à toa.
    if (issue && !pad) return stop();
    // Tudo conferido pelo leitor novo: pronto, sem abrir o Tesseract.
    if (!pad || (!issue && weak(combine(same().map(r => r.rows), closed)))) {
      ws = await tess();
      // Posição já achada pelo leitor novo: lê nela. Com certeza da posição: as duas primeiras
      // versões nela. Na dúvida: a mesma versão nas duas posições.
      if (pad) await runAll(FIRST.map(v => ({ rot: pad.rot, v })));
      else if (sure) await runAll(FIRST.map(v => ({ rot: order[0], v })));
      else await runAll([order[0], order[1]].map(rot => ({ rot, v: 'fina' })));
    }
    // Se nenhuma posição serviu, tenta as outras.
    for (const pair of [[order[0], order[1]], [order[2], order[3]]]) {
      if (fits(best())) break;
      if (!ws.length) ws = await tess();
      const jobs = [];
      for (const rot of pair) for (const v of FIRST) if (!done.some(r => r.rot === rot && r.v === v)) jobs.push({ rot, v });
      await runAll(jobs.slice(0, Math.max(2, ws.length)));
    }
    const rot = best().rot;
    // Na posição certa; a versão que mais conferiu nesta foto desempata.
    const versions = () => done.filter(r => r.rot === rot).sort((x, y) => good(y.rows) - good(x.rows));
    const join = () => combine(versions().map(r => r.rows), closed);
    // Hora ainda sem conferir: lê mais versões.
    let rows = join();
    for (let n = 0; n < 2 && !issue && weak(rows); n++) {
      if (!ws.length) ws = await tess();
      const missing = [...FIRST, ...MORE].filter(v => !done.some(r => r.rot === rot && r.v === v));
      if (!missing.length) break;
      await runAll(missing.slice(0, Math.max(2, ws.length)).map(v => ({ rot, v })));
      rows = join();
    }
    return finish(rows, versions().map(r => r.text).join('\n'), { lying, votes: a.votes, sure, skew: a.skew, scale: a.scale, rot, rounds: round, workers: ws.length }, issue && weak(rows) ? issue : null);
  }

  // Baixa os arquivos do leitor para o aparelho (o app chama no Wi-Fi), sem abrir o leitor.
  function prefetch() {
    const core = WebAssembly.validate(SIMD) ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js';
    const files = ['tesseract.min.js', 'worker.min.js', core, 'eng.traineddata.gz'];
    if (PADDLE) files.push(LEITOR, 'paddle/ort-wasm-simd-threaded.mjs', 'paddle/dict.txt', 'paddle/det.ort.gz', 'paddle/ort.wasm.gz', 'paddle/rec.ort.gz');
    return Promise.all(files.map(f => fetch(BASE + f).then(r => r.ok && r.blob())));
  }

  // Quadro de validades da Dupla checagem: devolve as palavras lidas com a posição de cada uma.
  async function readBoard(file) {
    if (!PADDLE) throw new Error('Este celular não consegue ler o quadro pela foto.');
    let bmp = await createImageBitmap(file);
    const sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    if (sc < 1) { const c = new OffscreenCanvas(Math.round(bmp.width * sc), Math.round(bmp.height * sc)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); bmp = await createImageBitmap(c) }
    const w = bmp.width, h = bmp.height, cv = new OffscreenCanvas(w, h), cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0);
    let items;
    try { items = (await paddleCall(bmp)).items || [] } finally { paddleRest() }
    // Cor da tinta de cada palavra: impresso é preto; escrito à mão no quadro é azul ou vermelho.
    for (const l of items) for (const a of l) {
      const [, x, y, bw, bh] = a; if (bw < 2 || bh < 2) { a.push(0); continue }
      // Só o começo da palavra: no quadro, o escrito à mão costuma vir colado depois do nome impresso.
      const d = cx.getImageData(Math.max(0, x), Math.max(0, y), Math.max(1, Math.min(Math.round(bw * .35), w - x)), Math.max(1, Math.min(bh, h - y))).data, px = [];
      for (let i = 0; i < d.length; i += 4) px.push([d[i] + d[i + 1] + d[i + 2], d[i], d[i + 1], d[i + 2]]);
      px.sort((p, q) => p[0] - q[0]);
      const n = Math.max(1, px.length >> 3); let r = 0, g = 0, b = 0;
      for (let i = 0; i < n; i++) { r += px[i][1]; g += px[i][2]; b += px[i][3] }
      r /= n; g /= n; b /= n;
      a.push(Math.round(Math.max(b - (r + g) / 2, r - (g + b) / 2)));
    }
    return { items, w, h }
  }

  window.OCR = { readBoard, read, live, tilt, quality, paperOf, prefetch, parseVendas, parseMFY, combine, pickPeak, shiftHours, analyze, thinner, render, warm: () => (PADDLE ? paddleOpen(true).then(paddleRest) : getWorkers(1).then(rest)).catch(() => {}) };
})();
