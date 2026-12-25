// QR code para ligar outro celular (js/ligar.js). O desenho é feito aqui; a leitura usa o jsQR (pasta qr/), baixado só quando a câmera abre.
// O texto tem sempre 20 letras, "PLANO DE CHAO 482913": cabe exato no menor QR que existe, de quadrados grandes, fácil de ler de longe.
const QR_TEXTO = 'PLANO DE CHAO ', QR_LADO = 21;
const qrCodigo = t => /^PLANO DE CHAO (\d{6})$/.exec(t)?.[1] || '';
// Versão 1, correção média, máscara 0. Devolve 21 linhas de 0 e 1.
function qrMonta(codigo) {
  const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:', t = QR_TEXTO + codigo, n = [...t].map(c => ABC.indexOf(c));
  if (!qrCodigo(t)) throw new Error('código do QR');
  const poe = (v, b) => v.toString(2).padStart(b, '0');
  let bits = '0010' + poe(t.length, 9); for (let i = 0; i < n.length; i += 2) bits += poe(n[i] * 45 + n[i + 1], 11);
  const dados = bits.padEnd(128, '0').match(/.{8}/g).map(b => parseInt(b, 2));
  // Correção de erro (Reed-Solomon): 10 bytes a mais, para ler mesmo com reflexo na tela.
  const vezes = (a, b) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = a << 1 ^ (a & 128 ? 285 : 0) } return r };
  let g = [1]; for (let i = 0, x = 1; i < 10; i++, x = vezes(x, 2)) g = [...g, 0].map((v, j) => v ^ (j ? vezes(g[j - 1], x) : 0));
  const resto = [...dados, ...Array(10).fill(0)]; for (let i = 0; i < 16; i++) { const k = resto[i]; for (let j = 0; j < 11; j++) resto[i + j] ^= vezes(g[j], k) }
  const tudo = [...dados, ...resto.slice(16)].map(b => poe(b, 8)).join(''), m = Array.from({ length: QR_LADO }, () => Array(QR_LADO).fill(null));
  for (const [y, x] of [[0, 0], [0, 14], [14, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) if (m[y + i]?.[x + j] !== undefined) { const d = Math.max(Math.abs(i - 3), Math.abs(j - 3)); m[y + i][x + j] = +(d < 2 || d === 3) }
  for (let i = 8; i < 13; i++) m[6][i] = m[i][6] = +(i % 2 === 0);
  m[13][8] = 1;
  [...'101010000010010'].forEach((b, i) => { const [y, x] = i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i < 9 ? [7, 8] : [14 - i, 8]; m[y][x] = +b; if (i < 7) m[20 - i][8] = +b; else m[8][6 + i] = +b });
  let k = 0, sobe = true;
  for (let x = 20; x > 0; x -= 2, sobe = !sobe) { if (x === 6) x--; for (let i = 0; i < QR_LADO; i++) { const y = sobe ? 20 - i : i; for (const c of [x, x - 1]) if (m[y][c] === null) m[y][c] = tudo[k++] ^ (y + c + 1) % 2 } }
  return m;
}
// Sempre preto no branco, com a margem que o leitor pede, também no tema escuro.
const qrDesenho = codigo => '<svg class="lig-qr" viewBox="-4 -4 29 29" role="img" aria-label="QR code para o outro celular"><rect x="-4" y="-4" width="29" height="29" fill="#fff"/><path fill="#000" d="' + qrMonta(codigo).map((l, y) => l.map((v, x) => v ? 'M' + x + ' ' + y + 'h1v1h-1z' : '').join('')).join('') + '"/></svg>';

let qrLoad;
function loadQr() { return qrLoad ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'qr/jsqr.js?v=' + APP_BUILD; s.onload = ok; s.onerror = () => { qrLoad = null; s.remove(); no(new Error('leitor')) }; document.head.append(s) }) }
// Liga a câmera em `v` e chama `leu(texto)` a cada QR code visto, até ela devolver true ou a janela fechar.
async function qrCamera(v, leu) {
  stopCam();
  const [s] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(s => { if (v.isConnected) camStream = s; else for (const t of s.getTracks()) t.stop(); return s }), loadQr()]);
  if (camStream !== s) return;
  mostraCam(v); v.srcObject = s;
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 480;
  while (camStream === s) {
    if (!v.isConnected) return stopCam();
    if (v.videoWidth) {
      // O mesmo quadrado que aparece na tela.
      const l = Math.min(v.videoWidth, v.videoHeight); x.drawImage(v, (v.videoWidth - l) / 2, (v.videoHeight - l) / 2, l, l, 0, 0, 480, 480);
      const r = jsQR(x.getImageData(0, 0, 480, 480).data, 480, 480, { inversionAttempts: 'dontInvert' });
      if (r?.data && leu(r.data)) return stopCam();
    }
    await new Promise(r => setTimeout(r, 120));
  }
}
