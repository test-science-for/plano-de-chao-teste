// Dupla com voz (em teste, só pela tela Desenvolvedor): a pessoa anda falando "produto e data" e o app acha o item e põe a data.
// Usa as listas da Dupla do app, mas guarda as datas à parte. A Dupla de verdade só muda em "Levar para a Dupla".
// Regra de segurança: na dúvida sobre o item ou sem o ano, não anota nada; pergunta ou espera.
const VOZ_TESTE = 'plano-de-chao:voz-teste';
let vozT = { datas: {}, apelidos: {} }, vozLista = '';
try { const x = JSON.parse(localStorage.getItem(VOZ_TESTE)); if (x && typeof x === 'object') vozT = { datas: { ...x.datas }, apelidos: { ...x.apelidos } }; } catch {}
const vozSalva = () => { try { localStorage.setItem(VOZ_TESTE, JSON.stringify(vozT)); } catch {} };
const vozData = x => vozT.datas[x.id] ?? x.date ?? '';
const vozPor = (id, v) => { if (v === undefined) delete vozT.datas[id]; else vozT.datas[id] = v; };
const vozNovos = () => Object.values(state.checks).flat().filter(x => vozT.datas[x.id]);

const VOZ_ERRO = {
  network: 'Sem internet.',
  'not-allowed': 'O microfone está bloqueado para o app.',
  'service-not-allowed': 'O reconhecimento de voz está bloqueado pelo navegador.',
  'audio-capture': 'Não encontrei um microfone neste celular.',
  'language-not-supported': 'O reconhecimento de voz em português não está disponível.',
};

// O interpretador e suas tabelas ficam privados; o restante do app usa só ler e limpar.
const { ler: vozLe, limpar: vozLimpa } = (() => {
  const VOZ_NUM = { zero: 0, um: 1, uma: 1, primeiro: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, meia: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40 };
  const VOZ_MES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const VOZ_SOLTA = new Set('a o as os e de do da dos das em no na com para pra que eh ai entao agora proximo proxima data dia validade vence vencimento venceu vencendo aqui esse essa este esta isso ta caixa produto item depois ne ok certo mes ano'.split(' '));
  const VOZ_LIGA = new Set(['do', 'de', 'da', 'dia', 'mes', 'ano', 'barra', 'traco']);

// Quebra a fala em palavras e números. "Vinte e sete" vira 27, "dois mil e vinte e sete" vira 2027, "março" vira mês 3.
  function vozPalavras(texto) {
  const w = fold(texto).match(/[a-z]+|\d+/g) || [], out = [];
  for (let i = 0; i < w.length; i++) {
    const t = w[i];
    if (/^\d+$/.test(t)) {
      // Às vezes "vinte e sete" chega como "20 e 7".
      const u = /^[23]0$/.test(t) && w[i + 1] === 'e' ? w[i + 2] === 'de' ? i + 3 : i + 2 : 0;
      if (u && /^[1-9]$/.test(w[u] || '')) { out.push({ n: +t + +w[u] }); i = u; continue; }
      if (t.length === 8 || t.length === 6) out.push({ n: +t.slice(0, 2) }, { n: +t.slice(2, 4) }, { n: +t.slice(4) });
      else out.push({ n: +t, t });
      continue;
    }
    const mes = VOZ_MES.indexOf(t);
    if (mes >= 0) { out.push({ m: mes + 1, t }); continue; }
    if (VOZ_NUM[t] === undefined) { out.push({ t }); continue; }
    let n = VOZ_NUM[t], j = i;
    const dezena = () => { if (n % 1000 >= 20 && n % 10 === 0) { const k = w[j + 1] === 'e' ? j + 2 : j + 1, u = VOZ_NUM[w[k]]; if (u >= 1 && u <= 9) { n += u; j = k; } } };
    if (n === 2 && w[i + 1] === 'mil') {
      n = 2000; j = i + 1;
      const k = w[j + 1] === 'e' ? j + 2 : j + 1, r = VOZ_NUM[w[k]] ?? (/^\d\d$/.test(w[k] || '') ? +w[k] : undefined);
      if (r !== undefined) { n += r; j = k; if (r >= 20) dezena(); }
    } else dezena();
    // A palavra original fica junto: "um" ou "dois" também pode ser parte do nome do produto.
    out.push({ n, t: w.slice(i, j + 1).join(' ') });
    i = j;
  }
  return out;
}
  const vozAno = n => { const y = n < 100 ? 2000 + n : n, a = new Date().getFullYear(); return y >= a - 2 && y <= a + 10 ? y : 0; };
// Lê a fala inteira. itens: { nome, data } ou { nome, falta: 'ano' }. resto: o que ainda não tem data.
// fim: a fala terminou (servidor). Aí número com ano que não virou data é data mal ouvida, e não espera o resto.
  function vozLeitura(texto, fim) {
  const p = vozPalavras(texto), itens = [], nome = l => l.filter(x => x.t).map(x => x.t).join(' ');
  const pula = i => { while (p[i]?.t && VOZ_LIGA.has(p[i].t)) i++; return i; };
  let ini = 0;
  for (let i = 0; i < p.length; i++) {
    const d = p[i].n;
    if (!(d >= 1 && d <= 31)) continue;
    const a = pula(i + 1), mes = p[a]?.m || (p[a]?.n >= 1 && p[a]?.n <= 12 ? p[a].n : 0);
    if (!mes) continue;
    let b = pula(a + 1), ano = p[b]?.n === undefined ? 0 : vozAno(p[b].n);
    if (!ano && p[b]?.n === 20 && b > a + 1) {
      // "de 20 de 7" ou "de 20 de 27": o ano veio partido em dois.
      let c = b + 1; while (p[c]?.t === 'e' || p[c]?.n === undefined && VOZ_LIGA.has(p[c]?.t)) c++;
      const n = p[c]?.n; ano = n >= 1 && n <= 9 ? vozAno(20 + n) : n > 20 && n < 40 ? vozAno(n) : 0; if (ano) b = c;
    }
    if (ano) {
      const v = [d, mes, ano % 100].map(x => String(x).padStart(2, '0')).join('/');
      itens.push(validDate(v) ? { nome: nome(p.slice(ini, i)), data: v } : { nome: nome(p.slice(ini, i)), falta: 'data certa' });
      ini = b + 1; i = b;
    } else if (p[b]?.t && p[b].n === undefined && (a > i + 1 || p[a].m)) {
      // "12 do 3" e já veio outro produto: faltou o ano, não dá para adivinhar.
      itens.push({ nome: nome(p.slice(ini, i)), falta: 'ano' });
      ini = b; i = b - 1;
    }
  }
  if (fim) {
    const s = p.slice(ini), ns = s.filter(x => x.n !== undefined || x.m);
    if (ns.length > 1 && ns.at(-1) === s.at(-1) && ns.at(-1).n >= 20 && vozAno(ns.at(-1).n)) { itens.push({ nome: nome(s.filter(x => x.n === undefined && !x.m && !VOZ_SOLTA.has(x.t))), falta: 'data certa' }); ini = p.length; }
  }
  return { itens, resto: nome(p.slice(ini)), falta: ini < p.length };
  }

  const vozLimpar = t => fold(t).match(/[a-z]+|\d+/g)?.filter(w => !VOZ_SOLTA.has(w)) || [];
  return { ler: vozLeitura, limpar: vozLimpar };
})();
// Som parecido conta igual: shoyo e shoyu, sachet e sachê, nuggats e nuggets.
const vozSom = w => w.replace(/ch|sh/g, 'x').replace(/ph/g, 'f').replace(/[wy]/g, 'i').replace(/k|qu/g, 'c').replace(/([a-z])\1/g, '$1').replace(/(?<=.{3})s$/, '').replace(/(?<=.{3})t$/, '');
const vozSim = (a, b) => /^\d/.test(a) || /^\d/.test(b) ? +(a === b) : boardSim(vozSom(a), vozSom(b));
function vozNota(fala, item) {
  if (!fala.length || !item.length) return 0;
  const cobre = (x, y) => { let s = 0, t = 0; for (const a of x) { const k = Math.max(...y.map(b => vozSim(a, b))); t += a.length; if (k >= .65) s += a.length * k; } return s / t; };
  const junto = boardSim(vozSom(fala.join('')), vozSom(item.join('')));
  return Math.max(.6 * cobre(fala, item) + .4 * cobre(item, fala), junto >= .7 ? junto : 0);
}
// Procura em todas as listas; a que está aberta leva pequena vantagem quando o nome existe em duas.
function vozAcha(nome) {
  const fala = vozLimpa(nome).slice(-6), chave = fala.join(' ');
  if (!fala.length) return { chave, lista: [] };
  const lista = [];
  for (const c of state.checkCats) for (const x of state.checks[c] || []) {
    const alvo = vozLimpa(x.name);
    let n = 0;
    for (let k = 0; k < fala.length; k++) n = Math.max(n, vozNota(fala.slice(k), alvo) - k * .1);
    lista.push({ c, x, n: n + (c === vozLista ? .07 : 0) });
  }
  lista.sort((a, b) => b.n - a.n);
  const ap = vozT.apelidos, k = ap[chave] ? chave : Object.keys(ap).find(a => boardSim(a, chave) >= .85), sabe = k && lista.find(o => fold(o.x.name) === ap[k]);
  if (sabe) return { chave, certo: sabe, lista };
  const [a, b] = lista, base = a ? a.n - (a.c === vozLista ? .07 : 0) : 0;
  return { chave, lista, novo: base < .72, certo: base >= .72 && (!b || a.n - b.n >= .06) ? a : null };
}

// Últimas frases ouvidas, só neste celular: servem para melhorar o acerto (tela Desenvolvedor › Voz da Dupla).
const VOZ_KEY = 'plano-de-chao:voz';
function vozFrases() { try { const l = JSON.parse(localStorage.getItem(VOZ_KEY)); return Array.isArray(l) ? l : []; } catch { return []; } }
function vozGuarda(it, item) { try { localStorage.setItem(VOZ_KEY, JSON.stringify([...vozFrases(), [it.nome, it.data || 'sem ' + it.falta, item]].slice(-80))); } catch {} }

// Escuta. voz = null quando desligada.
let voz = null;
const VozApi = window.SpeechRecognition || window.webkitSpeechRecognition;
function vozLiga() {
  voz = { texto: '', antes: '', feitos: [], log: [], duvidas: [], campo: false, aviso: '' };
  // Quem não tem reconhecimento no navegador (app instalado no iPhone) grava e pede ao servidor.
  if (vlLigada()) { voz.local = true; vozGrava(); }
  else if (VozApi && !(iOS && isApp())) vozEscuta();
  else if (podeGravar()) vozGrava();
  else voz.campo = true;
  render(); wakeSync(); vozEstado();
  if (voz.campo) document.querySelector('[data-voz-campo]')?.focus();
}
function vozPara() {
  const v = voz;
  if (!v) return;
  voz = null;
  clearTimeout(v.t); clearTimeout(v.volta); vozSolta(v.grava); vlSolta();
  if (v.rec) { v.rec.onend = v.rec.onresult = v.rec.onerror = null; try { v.rec.abort(); } catch {} }
  wakeSync();
}
function vozCampo(aviso) { voz.campo = true; voz.aviso = aviso; voz.texto = ''; voz.feitos = []; render(); }
function vozEscuta() {
  const v = voz, r = v.rec = new VozApi(), inicio = Date.now();
  r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
  r.onresult = e => {
    if (voz !== v) return;
    v.curtas = 0;
    // No Android cada resultado pode repetir o anterior inteiro: fica só o mais completo.
    let t = '';
    for (const x of e.results) { const s = x[0].transcript.trim(); t = !t || fold(s).startsWith(fold(t)) ? s : t + ' ' + s; }
    vozOuve((v.antes + ' ' + t).trim());
  };
  r.onerror = e => {
    if (voz !== v || e.error === 'no-speech' || e.error === 'aborted') return;
    v.rec = null; r.onend = null;
    vozCampo(VOZ_ERRO[e.error] || 'Este navegador não deixa o app ouvir.');
  };
  // O Android desliga a escuta sozinho depois de um silêncio: liga de novo, sem ficar insistindo se falhar.
  r.onend = () => {
    if (voz !== v) return;
    vozAnota();
    v.antes = v.resto || ''; v.texto = ''; v.feitos = [];
    if (Date.now() - inicio < 400 && (v.curtas = (v.curtas || 0) + 1) > 4) { v.rec = null; vozCampo('O microfone não ficou ligado.'); return; }
    v.volta = setTimeout(() => { if (voz === v) vozEscuta(); }, v.curtas > 1 ? 900 : 60);
  };
  try { r.start(); } catch { if (voz === v) { v.rec = null; vozCampo('Este navegador não deixa o app ouvir.'); } }
}
// Na tela, só o fim da fala: a conversa inteira não cabe e não interessa.
const vozFim = t => t.length > 60 ? '…' + t.slice(-60).replace(/^\S*\s/, '') : t || 'Ouvindo…';
// Texto novo: mostra na hora e anota assim que a data para de mudar.
function vozOuve(t) {
  voz.texto = t;
  const el = document.querySelector('#voz-texto');
  if (el) el.textContent = vozFim(t);
  clearTimeout(voz.t);
  voz.t = setTimeout(() => vozAnota(), 450);
}
function vozAnota(fim) {
  const v = voz;
  if (!v) return;
  clearTimeout(v.t);
  const { itens, falta } = vozLe(v.texto, fim);
  let mudou = false;
  itens.forEach((it, i) => {
    const k = it.nome + '|' + (it.data || it.falta), f = v.feitos[i];
    if (f?.k === k) return;
    // O navegador corrigiu o que tinha entendido: desfaz o anterior antes de anotar o certo.
    if (f) vozVolta(f);
    v.feitos[i] = { k, ...vozPoe(it) };
    mudou = true;
  });
  // O que sobrou sem data segue para a próxima escuta, com o texto original.
  v.resto = falta ? vozResto(v.texto, itens.length) : '';
  if (mudou) { vozSalva(); render(); }
}
// Devolve o pedaço do texto depois da última data lida, tirando palavras do começo enquanto as datas não somem.
function vozResto(texto, n) {
  if (!n) return texto.split(/\s+/).slice(-6).join(' ');
  const w = texto.split(/\s+/), alvo = vozLe(texto).resto;
  for (let i = 1; i < w.length; i++) { const r = vozLe(w.slice(i).join(' ')); if (!r.itens.length && r.resto === alvo) return w.slice(i).join(' '); }
  return '';
}
function vozVolta(f) {
  if (f.linha) voz.log = voz.log.filter(l => l !== f.linha);
  if (f.duvida) voz.duvidas = voz.duvidas.filter(d => d !== f.duvida);
  if (f.x && vozT.datas[f.x.id] === f.data) vozPor(f.x.id, f.antes);
}
function vozMarca(o, data) {
  const antes = vozT.datas[o.x.id];
  vozPor(o.x.id, data);
  const linha = { nome: o.x.name, c: o.c, data, id: o.x.id, antes };
  voz.log = [linha, ...voz.log.filter(l => l.id !== o.x.id)].slice(0, 3);
  buzz(60);
  return { x: o.x, antes, data, linha };
}
function vozPoe(it) {
  const r = vozAcha(it.nome);
  vozGuarda(it, r.certo?.x.name || '?');
  if (it.falta) {
    const linha = { nome: r.certo?.x.name || it.nome || 'Produto', falta: it.falta };
    voz.log = [linha, ...voz.log].slice(0, 3);
    buzz([80, 60, 80]);
    return { linha };
  }
  if (r.certo) return vozMarca(r.certo, it.data);
  const duvida = { id: uid(), nome: it.nome, data: it.data, chave: r.chave, novo: r.novo, op: r.lista.slice(0, 3).filter(o => o.n > .3).map(o => ({ c: o.c, id: o.x.id })) };
  voz.duvidas.push(duvida);
  buzz([80, 60, 80]);
  return { duvida };
}
// Resposta do toque. Nome que o app não conhecia fica aprendido; nome que serve a dois itens, não.
function vozEscolhe(id, c, itemId) {
  const d = voz?.duvidas.find(x => x.id === id), x = d && state.checks[c]?.find(y => y.id === itemId);
  if (!x) return;
  if (d.novo && d.chave) vozT.apelidos[d.chave] = fold(x.name);
  voz.duvidas = voz.duvidas.filter(y => y !== d);
  vozMarca({ c, x }, d.data);
  vozSalva(); render();
}
function vozAcao(a, el) {
  if (a === 'voz-liga') vozLiga();
  else if (a === 'voz-para') { if (voz?.grava && !voz.fim) vozTermina(); else { if (!voz?.grava) vozAnota(); vozPara(); render(); } }
  else if (a === 'voz-item') vozEscolhe(el.dataset.d, el.dataset.list, el.dataset.id);
  else if (a === 'voz-pula') { voz.duvidas = voz.duvidas.filter(d => d.id !== el.dataset.d); render(); }
  else if (a === 'voz-volta') {
    const l = voz.log.find(y => y.id === el.dataset.id);
    if (l) { vozPor(l.id, l.antes); vozSalva(); }
    voz.log = voz.log.filter(y => y !== l); render();
  } else if (a === 'voz-lista') { vozLista = el.dataset.filter; render(); }
  else if (a === 'voz-levar') {
    const l = vozNovos();
    keepUndo();
    l.forEach(x => { x.date = vozT.datas[x.id]; x.done = true; });
    save(); vozT.datas = {}; vozSalva(); render();
    undoToast(l.length + (l.length > 1 ? ' datas levadas' : ' data levada') + ' para a Dupla');
  } else if (a === 'voz-zera') perguntar('Zerar o teste?', 'Apaga as datas faladas aqui. A Dupla do app e os nomes aprendidos continuam.', 'Zerar').then(ok => { if (ok) { vozT.datas = {}; vozSalva(); if (voz) voz.log = []; render(); } });
  else return vlAcao(a, el);
  return true;
}
document.addEventListener('input', e => { if (voz && e.target.dataset?.vozCampo !== undefined) vozOuve(e.target.value); });
document.addEventListener('change', e => {
  if (!voz || e.target.dataset?.vozOutro === undefined || !e.target.value) return;
  const [c, id] = JSON.parse(e.target.value);
  vozEscolhe(e.target.dataset.vozOutro, c, id);
});
// Data escrita à mão na lista do teste.
document.addEventListener('change', e => {
  const id = e.target.dataset?.vozData;
  if (id === undefined) return;
  const v = formatDateInput(e.target.value);
  if (v && !validDate(v)) { toast('Data inválida. Use dd/mm/aa'); render(); return; }
  vozPor(id, v || undefined); vozSalva(); render();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && voz && !voz.campo) { if (!voz.grava) vozAnota(); vozPara(); render(); } });

function duplavoz() {
  vozLista = fcat(vozLista, state.checkCats);
  const l = state.checks[vozLista] || [], n = vozNovos().length;
  return head('Dupla com voz') + '<p class="list-stat">Teste. A Dupla do app não muda.</p>' + catPick(vozLista, state.checkCats.length, chips(state.checkCats, vozLista, 'voz-lista', undefined, true), 'listas')
    + (voz ? '' : vlEscolha() + vlBotao())
    + (l.length ? '<div class="item-box">' + l.map(x => { const v = vozData(x), d = dueInfo(v), novo = !!vozT.datas[x.id]; return '<div class="compact-row' + checkedClass(novo) + (d?.cls ? ' ' + d.cls : '') + '"><div class="row-main"><b>' + esc(nice(x.name)) + '</b><small class="due-txt">' + (novo && !(d?.diff < 0) ? '✓ ' : '') + (d ? d.txt : '') + '</small></div><input class="input date-cell date-mask" inputmode="numeric" maxlength="10" placeholder="dd/mm/aa" value="' + esc(v) + '" data-voz-data="' + x.id + '" aria-label="Validade de ' + esc(x.name) + '"></div>'; }).join('') + '</div>' : empty('Lista vazia', 'Coloque os itens em Dupla checagem › Editar lista.'))
    + vozPainel() + (n && !voz ? '<div class="photo-bar pb-2 voz-fim-tela">' + btn('Zerar teste', 'voz-zera', '', 'big') + btn('Levar ' + n + ' para a Dupla', 'voz-levar', '', 'big') + '</div>' : '');
}
function vozDuvida(d) {
  const op = d.op.map(o => { const x = state.checks[o.c]?.find(y => y.id === o.id); return x ? '<button type="button" class="button" data-action="voz-item" data-d="' + d.id + '" data-list="' + esc(o.c) + '" data-id="' + x.id + '">' + esc(nice(x.name)) + '</button>' : ''; }).join('');
  const outros = state.checkCats.map(c => '<optgroup label="' + esc(c) + '">' + (state.checks[c] || []).map(x => '<option value="' + esc(JSON.stringify([c, x.id])) + '">' + esc(nice(x.name)) + '</option>').join('') + '</optgroup>').join('');
  return '<div class="voz-duvida"><b>Qual é "' + esc(d.nome || '?') + '"? <span>' + d.data + '</span></b><div class="voz-op">' + op + '</div><div class="voz-op voz-fim"><select class="select" data-voz-outro="' + d.id + '" aria-label="Escolher outro item"><option value="">Outro item</option>' + outros + '</select>' + btn('Pular', 'voz-pula', 'data-d="' + d.id + '"') + '</div></div>';
}
function vozPainel() {
  if (!voz) return '';
  const d = voz.duvidas[0], n = voz.duvidas.length;
  return '<section class="voz-bar" aria-label="Voz">' + (d ? vozDuvida(d) + (n > 1 ? '<small class="muted">Mais ' + (n - 1) + ' para escolher</small>' : '') : '')
    + (d ? [] : voz.log).map(l => '<div class="voz-linha' + (l.falta ? ' is-falta' : '') + '"><span>' + esc(nice(l.nome)) + (l.c && l.c !== vozLista ? '<small>' + esc(l.c) + '</small>' : '') + '</span><b>' + (l.falta ? 'Faltou ' + (l.falta === 'ano' ? 'o ano' : 'a ' + l.falta) : l.data) + '</b>' + (l.falta ? '' : '<button type="button" class="icon-button" data-action="voz-volta" data-id="' + l.id + '" aria-label="Desfazer ' + esc(l.nome) + '">' + ic('x') + '</button>') + '</div>').join('')
    + (voz.campo ? '<label class="voz-campo">' + (voz.aviso ? esc(voz.aviso) + ' ' : '') + 'Toque no microfone do teclado e fale.<textarea class="input" rows="2" data-voz-campo placeholder="Batata doce, 12 do 3 de 27">' + esc(voz.texto) + '</textarea></label>' : '<p class="voz-ouve"><i aria-hidden="true"></i><span id="voz-texto" role="status" aria-live="polite" aria-atomic="true">' + esc(voz.grava ? '' : vozFim(voz.texto)) + '</span></p>')
    + (voz.log.length || d || voz.campo ? '' : '<p class="mini muted">Fale o produto e a data com o ano: "batata doce, 12 do 3 de 27". ' + (voz.local ? 'O próprio celular transforma a voz em texto. Nada sai dele.' : voz.grava ? 'O nosso servidor transforma a voz em texto, pela internet, e não guarda o som.' : 'O Google ou a Apple transforma a voz em texto, pela internet.') + '</p>')
    + btn(voz.fim ? 'Sair sem esperar' : 'Parar', 'voz-para', '', 'wide') + '</section>';
}
