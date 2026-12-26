// Voz sem internet na Dupla com voz (em teste, só pela tela Desenvolvedor). A gravação é a do js/voz-grava.js;
// quem transforma o som em texto é a peça separada da pasta tinyasr/, com licença própria: aqui só vai WAV e volta texto.
// Os arquivos só baixam no toque, ficam em cache próprio e continuam no celular quando o app atualiza.
const VL_CACHE = 'plano-tinyasr', VL_USA = 'plano-de-chao:voz-local', VL_MB = 35;
const VL_ARQ = [['tinyasr-relaxed.wasm', 881201], ['en-es-it-pt.tzf.gz', 32201841], ['silero_vad.onnx.gz', 1936861]];
const VL_TODO = VL_ARQ.reduce((s, x) => s + x[1], 0), vlUrl = n => new URL('tinyasr/' + n, location.href).href;
const vlPode = () => !!(temMicrofone() && window.caches && window.Worker && window.WebAssembly && window.DecompressionStream);
let vlTem = false, vlBaixa = null, vlOuvinte = null, vlSem = false, vlViu = false;
try { vlSem = localStorage.getItem(VL_USA) === '1'; } catch {}
const vlLigada = () => vlSem && vlTem && vlPode();
const vlMostra = () => { if (view === 'duplavoz') render(); };

async function vlConfere() {
  try {
    const c = await caches.has(VL_CACHE) && await caches.open(VL_CACHE), tem = c && await Promise.all(['motor.wasm', VL_ARQ[1][0], VL_ARQ[2][0]].map(n => c.match(vlUrl(n))));
    vlTem = !!tem && tem.every(Boolean);
  } catch { vlTem = false; }
  vlMostra();
}
async function vlPega(nome, tamanho, sinal, andou) {
  const r = await fetch(vlUrl(nome), { signal: sinal, cache: 'no-store' });
  if (!r.ok) throw new Error('arquivo');
  const partes = [], l = r.body.getReader();
  for (let x = await l.read(); !x.done; x = await l.read()) { partes.push(x.value); andou(x.value.length); }
  const b = new Blob(partes);
  // Pela metade ou trocado por uma página de erro: não guarda. O .gz pode chegar já aberto, e aí é maior.
  if (b.size < tamanho) throw new Error('arquivo');
  return b;
}
async function vlBaixar() {
  if (vlBaixa) return;
  const b = vlBaixa = { feito: 0, para: new AbortController() };
  vlMostra();
  const andou = n => { b.feito += n; const p = document.querySelector('#vl-barra'); if (p) p.value = b.feito; };
  try {
    const c = await caches.open(VL_CACHE);
    for (const [nome, tamanho] of VL_ARQ) {
      const motor = nome.endsWith('.wasm'), url = vlUrl(motor ? 'motor.wasm' : nome);
      if (await c.match(url)) { andou(tamanho); continue; }
      let x = await vlPega(nome, tamanho, b.para.signal, andou);
      // Celular sem as contas mais novas do navegador usa o motor comum.
      if (motor && !WebAssembly.validate(await x.arrayBuffer())) x = await vlPega('tinyasr.wasm', 885977, b.para.signal, () => {});
      await c.put(url, new Response(x));
    }
  } catch (e) {
    if (!b.para.signal.aborted) toast(e?.name === 'QuotaExceededError' ? 'O celular está sem espaço para baixar a voz.' : 'Não baixou. Confira a internet e toque de novo.');
  }
  vlBaixa = null;
  await vlConfere();
}
function vlSolta() { const o = vlOuvinte; vlOuvinte = null; if (!o) return; o.w.terminate(); for (const p of o.espera.values()) p.no(new Error('parou')); }
// Um pedido por fala. Se a peça travar, o pedido desiste e a tela oferece o teclado.
function vlOuve(wav) {
  if (!vlOuvinte) {
    const o = vlOuvinte = { w: new Worker('tinyasr/ouvinte.js?v=' + APP_BUILD), espera: new Map(), n: 0 };
    o.w.onmessage = ({ data: d }) => { const p = o.espera.get(d.id); o.espera.delete(d.id); if (d.erro) p?.no(new Error(d.erro)); else p?.ok(vlArruma(d.texto)); };
    o.w.onerror = () => { if (vlOuvinte === o) vlSolta(); };
  }
  const o = vlOuvinte, id = ++o.n;
  return new Promise((ok, no) => {
    const t = setTimeout(() => { if (vlOuvinte === o) vlSolta(); }, 40000);
    o.espera.set(id, { ok: x => { clearTimeout(t); ok(x); }, no: x => { clearTimeout(t); no(x); } });
    o.w.postMessage({ id, wav });
  });
}
// Jeitos como esta voz costuma escrever a data: "7 do 8 D26", "9 dos 5", "7 no 6, 26", "23 do 7 e 27".
function vlArruma(t) {
  return t.replace(/(\d)\s*d\s*(\d)/gi, '$1 de $2').replace(/\bd(\d)/gi, 'de $1').replace(/(\d),?\s+(?:dos|no|o)\s+(?=\d)/g, '$1 do ')
    .replace(/(\d),?\s+e\s+(?:de\s+)?(?=[23]\d\b)/g, '$1 de ').replace(/(\d),\s+(?=[23]\d\b)/g, '$1 de ');
}

function vlEscolha() {
  if (!vlPode()) return '';
  // Só olha o que já foi baixado quando a tela abre pela primeira vez.
  if (!vlViu) { vlViu = true; vlConfere(); }
  return '<div class="vl-escolha">' + chips(['Com internet', 'Sem internet'], vlSem ? 'Sem internet' : 'Com internet', 'voz-modo', undefined, true) + '</div>';
}
// O botão principal da tela: falar, ou baixar a voz antes da primeira vez.
function vlBotao() {
  if (!vlSem || !vlPode() || vlTem) return btn(ic('mic') + '<span>Falar as datas</span>', 'voz-liga', '', 'primary wide big voz-btn') + (vlLigada() ? btn('Apagar a voz baixada · ' + VL_MB + ' MB', 'voz-apaga', '', 'wide voz-btn vl-apaga') : '');
  if (vlBaixa) return '<div class="vl-baixa" role="status"><b>Baixando a voz…</b><progress class="pbar" id="vl-barra" max="' + VL_TODO + '" value="' + vlBaixa.feito + '" aria-label="Quanto já baixou"></progress>' + btn('Parar de baixar', 'voz-baixa-para', '', 'wide') + '</div>';
  return btn('Baixar a voz · ' + VL_MB + ' MB', 'voz-baixa', '', 'primary wide big voz-btn');
}
function vlAcao(a, el) {
  if (a === 'voz-modo') {
    vlSem = el.dataset.filter === 'Sem internet';
    try { localStorage.setItem(VL_USA, vlSem ? '1' : '0'); } catch {}
    vozPara(); render();
  } else if (a === 'voz-baixa') vlBaixar();
  else if (a === 'voz-baixa-para') vlBaixa?.para.abort();
  else if (a === 'voz-apaga') perguntar('Apagar a voz baixada?', 'Libera ' + VL_MB + ' MB no celular. Para usar sem internet de novo, é preciso baixar outra vez.', 'Apagar').then(async ok => { if (ok) { vozPara(); await caches.delete(VL_CACHE).catch(() => {}); await vlConfere(); } });
  else return false;
  return true;
}
