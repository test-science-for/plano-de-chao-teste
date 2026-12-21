// Leitura dos relatórios por foto (OCR no próprio aparelho, sem enviar nada).
// Carregado só quando alguém toca em "Ler foto" no Editar plantão.
(function () {
  'use strict';
  const BASE = new URL('./ocr/', location.href).href;
  // Teste de SIMD do WebAssembly (o mesmo do wasm-feature-detect).
  const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  const WHITELIST = '0123456789:.,-HoraTCsVendasMACUGSNTotl/ ';
  let worker = null;
  let onStep = null;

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

  async function getWorker() {
    if (worker) return worker;
    await loadLib();
    const simd = WebAssembly.validate(SIMD);
    worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: BASE + 'worker.min.js',
      corePath: BASE + (simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
      langPath: BASE.replace(/\/$/, ''),
      gzip: true,
      workerBlobURL: false,
      logger: m => onStep && onStep(m),
    });
    await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: WHITELIST });
    return worker;
  }

  // Gira, reduz e tira a sombra do papel: sobra texto preto em fundo branco.
  async function prep(file, rot) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const sc = Math.min(1, 2600 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
    const cw = rot % 180 ? h : w, ch = rot % 180 ? w : h;
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.translate(cw / 2, ch / 2); x.rotate(rot * Math.PI / 180); x.drawImage(bmp, -w / 2, -h / 2, w, h);
    x.setTransform(1, 0, 0, 1, 0, 0);
    bmp.close?.();
    const b = document.createElement('canvas');
    b.width = cw; b.height = ch;
    const bx = b.getContext('2d', { willReadFrequently: true });
    bx.filter = 'blur(28px)'; bx.drawImage(c, 0, 0);
    const img = x.getImageData(0, 0, cw, ch), bg = bx.getImageData(0, 0, cw, ch).data, d = img.data;
    const diff = new Uint8Array(cw * ch), hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const g = (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10, gb = (bg[i] * 3 + bg[i + 1] * 6 + bg[i + 2]) / 10;
      const v = gb > g ? Math.min(255, Math.round(gb - g)) : 0;
      diff[p] = v; hist[v]++;
    }
    let acc = 0, p99 = 255;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= diff.length * 0.01) { p99 = v; break } }
    const t = Math.max(12, p99 / 3);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) { const o = diff[p] >= t ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = o; d[i + 3] = 255 }
    x.putImageData(img, 0, 0);
    return c;
  }

  const num = s => parseFloat(String(s).replace(',', '.'));
  const oneDigitOff = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n <= 1 };

  // Corrige hora lida errado usando as vizinhas (as linhas vêm em ordem).
  function fixHours(rows) {
    for (let i = 1; i < rows.length - 1; i++) {
      const p = rows[i - 1].h, n = rows[i + 1].h;
      if (n === p + 2 && rows[i].h !== p + 1) rows[i].h = p + 1;
    }
    const seen = new Set();
    return rows.filter(r => r.h >= 0 && r.h < 24 && !seen.has(r.h) && seen.add(r.h));
  }

  // Vendas por Hora: Hora | TCs | Vendas | TM | Acumulado. GCs = TCs.
  function parseVendas(text) {
    const rows = [];
    for (const line of String(text).split('\n')) {
      if (/total/i.test(line)) continue;
      const m = /(\d{1,2})[:.](\d{2})\s+(\d{1,4})\b(.*)$/.exec(line);
      if (!m || m[2] !== '00') continue;
      let gc = +m[3];
      const money = (m[4].match(/\d+[.,]\d{2}/g) || []).map(num);
      if (money.length >= 2 && money[1] > 5 && money[1] < 500) {
        const e = money[0] / money[1], r = Math.round(e);
        // Vendas ÷ TM = TCs: conserta um dígito lido errado.
        if (r > 0 && r !== gc && Math.abs(e - r) < 0.05 && oneDigitOff(r, gc)) gc = r;
      }
      rows.push({ h: +m[1], gc });
    }
    return fixHours(rows);
  }

  // KVS tempos MFY: Hora | G/C | SN# (produtos) | AVG# | ...
  function parseMFY(text) {
    const rows = [];
    for (const line of String(text).split('\n')) {
      const m = /(\d{1,2})[:.](\d{2})\s*-\s*\d{1,3}[:.]\d{2}\s+(\d{1,4})\s+(\d{1,4})\s+(\d)[.,](\d{2})/.exec(line);
      if (!m || m[2] !== '00') continue;
      const gc = +m[3], avg = num(m[5] + '.' + m[6]);
      let products = +m[4];
      // SN# = G/C × AVG#: se o produto lido não fecha com a média de 1,3 a 3,2 por pedido, usa a conta.
      const ratio = gc ? products / gc : 0;
      if (gc > 0 && avg >= 1 && avg <= 5 && (ratio < 1.3 || ratio > 3.2)) products = Math.round(gc * avg);
      rows.push({ h: +m[1], gc, products });
    }
    return fixHours(rows);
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

  async function read(file, area, period, progress) {
    const w = await getWorker();
    const parse = area === 'Cozinha' ? parseMFY : parseVendas;
    let found = null, tries = 0;
    // Foto deitada: o papel provavelmente está de lado, então tenta girar de lado primeiro.
    const dim = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const order = dim.width > dim.height ? [90, 270, 0, 180] : [0, 180, 90, 270];
    dim.close?.();
    for (const rot of order) {
      tries++;
      onStep = m => progress && progress({ tries, status: m.status, p: m.progress });
      progress && progress({ tries, status: 'preparing', p: 0 });
      const img = await prep(file, rot);
      const { data } = await w.recognize(img);
      const rows = parse(data.text);
      if (!found || rows.length > found.rows.length) found = { rows, text: data.text };
      if (rows.length >= 8) break;
    }
    onStep = null;
    const other = area === 'Cozinha' ? parseVendas(found.text) : parseMFY(found.text);
    const wrongKind = found.rows.length < 3 && other.length >= 3;
    return { ...pickPeak(found.rows, area, period), all: found.rows, wrongKind };
  }

  window.OCR = { read, parseVendas, parseMFY, pickPeak, shiftHours };
})();
