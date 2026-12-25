// Ligar outro celular (em teste, na tela Desenvolvedor): dois celulares do mesmo dono trocam o que mudou.
// Cada dado vira uma folha com a hora em que mudou. Quando os dois mexem na mesma folha, vale a mais nova; o resto se soma.
// O que sai daqui vai embaralhado com uma chave que só os dois celulares têm. Fotos e ajustes de aparência ficam em cada um.
const LIG_TOPO = ['shifts', 'currentShiftId', 'routes', 'rounds', 'tasks', 'logs', 'trash', 'checks', 'duplaFora', 'duplaLojas', 'routeCats', 'taskCats', 'checkCats', 'presets', 'reportMetrics', 'reportPeople', 'reportPeopleByShift', 'reportPresets', 'reportMonth', 'reportSentAt', 'validadesMinhas', 'shareMsgs'];
const LIG_LISTAS = ['shifts', 'routes', 'rounds', 'tasks', 'logs', 'trash', 'routeCats', 'taskCats', 'checkCats'], LIG_HISTORIA = ['shifts', 'rounds', 'logs', 'trash'], LIG_DENTRO = ['checks', 'duplaFora', 'presets', 'reportPresets'];
const SEP = '\u001f', ORD = '\u001e', LIG_FOLGA = 1200, LIG_LEVA = 100, LIG_PESO = 3e5;
let elo = null, ligT = 0, ligVolta = 0, ligOcupado = null, ligErro = '', ligPausa = 0, ligMexeu = 0, ligTem = true, ligConversa = null, ligCopia = null, ligPinta = false, ligNovas = new Set();
const ligVisto = new Map(), LIG_LINHA = 'ligar:l:';

// ---- Dados do app em folhas, e de volta ----
const ligIgual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b), ligClone = v => v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
const ligNomeOk = k => typeof k === 'string' && k !== '' && !k.includes(SEP) && !k.includes(ORD) && !BAD_KEYS.has(k);
const ligEhLista = s => s.length === 1 ? LIG_LISTAS.includes(s[0]) || /^photo(s|Trash)$/.test(s[0]) : s.length === 2 && LIG_DENTRO.includes(s[0]) || s.length === 3 && (s[2] === 'checkedBy' || s[2] === 'doneBy');
const ligOrdem = s => s.length < 3 && !LIG_HISTORIA.includes(s[0]);
// `pula(linha, item)` deixa de fora o miolo do que não mudou: com meses de plantão, conferir tudo a cada toque pesaria.
function ligPlano(st, pula, topo = LIG_TOPO) {
  const m = new Map(), anda = (s, v) => {
    if (v === undefined) return;
    const p = s.join(SEP);
    if (Array.isArray(v) && ligEhLista(s)) {
      const ids = v.every(x => typeof x === 'string') ? v : v.every(x => x && typeof x.id === 'string') ? v.map(x => x.id) : null;
      if (ids?.every(ligNomeOk)) {
        m.set(p + SEP, 'a');
        v.forEach((x, i) => {
          if (typeof x === 'string') m.set(p + SEP + x, 1);
          else { const e = [...s, ids[i]]; m.set(e.join(SEP) + SEP, 'o'); if (s.length === 1 && pula?.(e.join(SEP), x)) return; for (const k of Object.keys(x)) if (k !== 'id' && ligNomeOk(k)) anda([...e, k], x[k]) }
        });
        if (ligOrdem(s)) m.set(p + SEP + ORD, [...new Set(ids)]);
        return;
      }
    }
    if (v && typeof v === 'object' && !Array.isArray(v) && !(s[0] === 'duplaLojas' && s.length === 3)) {
      m.set(p + SEP, 'o');
      for (const k of Object.keys(v)) if (ligNomeOk(k)) anda([...s, k], v[k]);
    } else m.set(p, v);
  };
  for (const k of topo) anda([k], st[k]);
  return m;
}
// Refaz os dados a partir das folhas. `st` dá a ordem que já estava na tela; o que é novo entra no fim.
// `so` diz quais linhas mudaram; os outros itens ficam como estão.
function ligMonta(m, st, so, topo = LIG_TOPO) {
  const raiz = { f: new Map() };
  for (const [p, v] of m) {
    const s = p.split(SEP), fim = s.at(-1); let n = raiz;
    if (s.some(k => BAD_KEYS.has(k))) continue;
    for (const k of fim === '' || fim === ORD ? s.slice(0, -1) : s) { let q = n.f.get(k); if (!q) n.f.set(k, q = { f: new Map() }); n = q }
    if (fim === '') n.m = v; else if (fim === ORD) n.o = v; else n.v = v;
  }
  const vivo = n => 'v' in n || !!n.m;
  const faz = (n, velho, s) => {
    if ('v' in n) return ligClone(n.v);
    const ks = [...n.f.keys()].filter(k => vivo(n.f.get(k)));
    if (n.m === 'o') {
      const o = {}, v = velho && typeof velho === 'object' && !Array.isArray(velho) ? velho : {};
      for (const k of new Set([...Object.keys(v), ...ks])) if (n.f.has(k) && vivo(n.f.get(k))) o[k] = faz(n.f.get(k), v[k], [...s, k]); else if (!ligNomeOk(k) && !BAD_KEYS.has(k)) o[k] = v[k];
      return o;
    }
    const v = Array.isArray(velho) ? velho : [], id = x => typeof x === 'string' ? x : x?.id, antes = new Map(v.map(x => [id(x), x])), tem = new Set(ks), usa = new Set();
    let novos = false;
    for (const k of Array.isArray(n.o) ? n.o : antes.keys()) if (tem.has(k)) usa.add(k);
    for (const k of ks.sort()) if (!usa.has(k)) { usa.add(k); novos = true }
    const l = [...usa].map(k => { const q = n.f.get(k); return 'v' in q ? k : so && s.length === 1 && antes.has(k) && !so.has(s[0] + SEP + k) ? antes.get(k) : { id: k, ...faz(q, antes.get(k), [...s, k]) } });
    if (novos && LIG_HISTORIA.includes(s[0]) && s.length === 1) { const h = x => String(x.trashedAt || x.at || x.createdAt || ''); l.sort((a, b) => h(a) < h(b) ? -1 : h(a) > h(b) ? 1 : 0) }
    return l;
  };
  for (const k of topo) { const n = raiz.f.get(k); if (n && vivo(n)) st[k] = faz(n, st[k], [k]); else if (st[k] !== undefined) delete st[k] }
  if (Array.isArray(st.checkCats) && st.checks) for (const c of st.checkCats) st.checks[c] ??= [];
  return st;
}

// ---- Folhas com hora: { linha: { folha: [hora, valor] } }. Sem valor quer dizer que foi tirada ----
const ligLinha = p => { const s = p.split(SEP); return s.length < 2 ? p : s[0] + SEP + s[1] };
const ligViva = c => !!c && c.length > 1;
// Relógio que nunca volta: mesmo com a hora de um celular adiantada, a mudança seguinte é sempre a mais nova.
function ligHora() { return elo.hora = Math.max(Date.now(), elo.hora + 1) }
function ligPoda(d) { const r = d[SEP]; if (r && !ligViva(r)) for (const f of Object.keys(d)) if (f !== SEP) delete d[f] }
function ligVivas(so) {
  const m = new Map(), tem = new Set(); if (so) for (const k of LIG_LISTAS) for (const x of state[k] || []) if (x?.id) tem.add(k + SEP + x.id);
  for (const [l, d] of Object.entries(elo.linhas)) if (so && tem.has(l) && !so.has(l)) { if (ligViva(d[SEP])) m.set(l + SEP, 'o') } else if (LIG_TOPO.includes(l.split(SEP)[0])) for (const [f, c] of Object.entries(d)) if (ligViva(c)) m.set(l + f, c[1]);
  return m;
}
const LIG_CONTA = new Set(['shifts', 'routes', 'rounds', 'tasks', 'logs']);
// Compara o app com o que já estava anotado e marca a hora do que mudou. Só depois de o celular ter mesmo guardado.
function ligAnota(hora = 0, certeza = false) {
  if (!elo || apagando) return false;
  if (!ligTem && !certeza) return true;
  try { grava() } catch { ligErro = 'espaco'; return false }
  const visto = new Map(), igual = new Set(), plano = ligPlano(state, (l, x) => { const t = JSON.stringify(x); if (ligVisto.get(l) === t) { igual.add(l); return true } visto.set(l, t); return false }), poe = [], tira = []; let some = 0, total = 0;
  for (const [p, v] of plano) { const l = ligLinha(p), f = p.slice(l.length), c = elo.linhas[l]?.[f]; if (!ligViva(c) || !ligIgual(c[1], v)) poe.push([l, f, v]) }
  for (const [l, d] of Object.entries(elo.linhas)) {
    const topo = l.split(SEP)[0]; if (!LIG_TOPO.includes(topo)) continue;
    const conta = LIG_CONTA.has(topo) && ligViva(d[SEP]); if (conta) total++;
    if (igual.has(l)) continue;
    for (const f of Object.keys(d)) if (ligViva(d[f]) && !plano.has(l + f)) { tira.push([l, f]); if (conta && f === SEP) some++ }
  }
  // Muita coisa sumiu de uma vez: pode ser defeito deste celular. Não apaga no outro sem perguntar.
  if (some > 20 && some > total * .3 && !certeza) { if (!ligPausa) { ligPausa = some; ligPergunta() } return false }
  ligPausa = 0; ligTem = false; for (const [l, t] of visto) ligVisto.set(l, t);
  if (!poe.length && !tira.length) return true;
  const t = hora || ligHora();
  for (const [l, f, v] of poe) { const d = elo.linhas[l] ||= {}; if (f.endsWith(SEP) && !ligViva(d[f])) elo.novos[l + f] = 1; d[f] = [t, ligClone(v)]; elo.sujas[l] = 1; ligNovas.add(l) }
  for (const [l, f] of tira) { elo.linhas[l][f] = [t]; elo.sujas[l] = 1; ligNovas.add(l) }
  for (const [l] of tira) ligPoda(elo.linhas[l]);
  return true;
}
// Junta uma linha que veio do outro celular. Devolve as folhas que mudaram aqui.
function ligJunta(l, r) {
  const d = elo.linhas[l] ||= {}, veio = [], vazio = v => v === '' || v === null || v === false;
  ligNovas.add(l); ligVisto.delete(l);
  for (const [f, c] of Object.entries(r)) {
    if (f !== '' && f[0] !== SEP || !Array.isArray(c) || !Number.isSafeInteger(c[0]) || c.length > 2) continue;
    elo.hora = Math.max(elo.hora, c[0]);
    const m = d[f];
    if (m && ligViva(m) === ligViva(c) && ligIgual(m[1], c[1])) { m[0] = Math.max(m[0], c[0]); continue }
    // Na primeira vez, o celular que mostrou o código manda; o que ele tinha em branco é completado com o deste.
    if (m && m[0] === 1 && ligViva(m) && ligViva(c) && vazio(c[1]) && !vazio(m[1])) { d[f] = [ligHora(), m[1]]; elo.sujas[l] = 1; continue }
    if (m && (m[0] > c[0] || m[0] === c[0] && String(JSON.stringify(m[1])) > String(JSON.stringify(c[1])))) { elo.sujas[l] = 1; continue }
    d[f] = c; veio.push([l + f, c]);
  }
  ligPoda(d);
  for (const f of Object.keys(d)) if (!(f in r)) elo.sujas[l] = 1;
  return veio;
}
// O mesmo item criado nos dois celulares antes de se falarem (plantão do dia, tarefa padrão): vira um só, com as marcações somadas.
function ligGemeos(linhas) {
  const chave = (l, d, base = '') => { const [topo, x] = l.split(SEP), v = f => d[base + SEP + f]?.[1]; if (topo === 'shifts') return v('date') ? topo + '|' + v('date') + '|' + (v('period') || '') : ''; if (topo === 'routes' || topo === 'tasks') return topo + '|' + fold(v('name')) + '|' + [v('categories')].flat().map(fold).sort().join('|'); return topo === 'checks' ? topo + '|' + x + '|' + fold(v('name')) : '' };
  const acha = (l, d) => l.startsWith('checks' + SEP) ? Object.keys(d).filter(f => f.length > 2 && f.endsWith(SEP) && ligViva(d[f])).map(f => [f.slice(1, -1), chave(l, d, f.slice(0, -1))]) : ligViva(d[SEP]) ? [[l.split(SEP)[1], chave(l, d)]] : [];
  const meus = new Map(), aqui = new Set();
  for (const [l, d] of Object.entries(elo.linhas)) for (const [id, k] of acha(l, d)) { aqui.add(l.split(SEP)[0] + id); if (k && (elo.novos[l + SEP] && !l.startsWith('checks') || elo.novos[l + SEP + id + SEP])) meus.set(k, id) }
  const troca = [];
  for (const [l, d] of linhas) for (const [id, k] of acha(l, d)) { const m = meus.get(k); if (m && m !== id && !aqui.has(l.split(SEP)[0] + id)) { troca.push([m, id]); meus.delete(k) } }
  if (!troca.length) return;
  const mapa = new Map(troca), re = /("|\\u001f)([^"\\@]+)(?=["@]|\\u001f)/g, renomeia = x => JSON.parse(JSON.stringify(x).replace(re, (t, a, id) => mapa.has(id) ? a + mapa.get(id) : t));
  const { linhas: L, novos, sujas } = elo; Object.assign(elo, renomeia({ linhas: L, novos, sujas }));
  state = renomeia(state); undoSnap = null; ligVisto.clear(); for (const l of Object.keys(elo.linhas)) ligNovas.add(l);
}
function ligAplica(veio) {
  const so = new Set(veio.map(([k]) => ligLinha(k)));
  // O Desfazer continua valendo: o que veio do outro celular entra também na foto guardada para ele.
  if (undoSnap) { const s = JSON.parse(undoSnap), p = ligPlano(s), valia = undoAfter && undoKey() === undoAfter; for (const [k, c] of veio) if (ligViva(c)) p.set(k, c[1]); else { p.delete(k); if (k.endsWith(SEP)) for (const q of [...p.keys()]) if (q.startsWith(k)) p.delete(q) } undoSnap = JSON.stringify(ligMonta(p, s)); state = ligMonta(ligVivas(so), state, so); if (valia) undoAfter = undoKey() }
  else state = ligMonta(ligVivas(so), state, so);
}

// ---- Chaves ----
const ligEnc = new TextEncoder(), lig64 = b => { let t = ''; for (const x of new Uint8Array(b)) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }, ligDe64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function ligDeriva(mestre, uso = 'ligar') {
  const k = await crypto.subtle.importKey('raw', mestre, 'HKDF', false, ['deriveBits']), tira = async nome => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: ligEnc.encode('plano-de-chao:' + uso + ':' + nome) }, k, 256));
  return { sala: lig64(await tira('sala')), senha: lig64(await tira('senha')), dados: await crypto.subtle.importKey('raw', await tira('dados'), 'AES-GCM', false, ['encrypt', 'decrypt']), nomes: await crypto.subtle.importKey('raw', await tira('nomes'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
}
async function ligFecha(k, texto, ad) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: ligEnc.encode(ad) }, k, typeof texto === 'string' ? ligEnc.encode(texto) : texto)), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return lig64(r) }
async function ligAbreBytes(k, t, ad) { const b = ligDe64(t); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: ligEnc.encode(ad) }, k, b.slice(12)) }
const ligAbreTexto = async (k, t, ad) => new TextDecoder().decode(await ligAbreBytes(k, t, ad));
const ligNomeLinha = async (k, l) => lig64((await crypto.subtle.sign('HMAC', k.nomes, ligEnc.encode(l))).slice(0, 16));
let ligChaves = null;
const ligK = async () => ligChaves ||= await ligDeriva(ligDe64(elo.mestre));

// ---- Conversa com o servidor ----
// Com o sinal travado, desiste em 20 segundos. A cada desistência espera o dobro, para o sinal lento conseguir passar; quando dá certo, volta aos poucos.
const LIG_PRAZO = 2e4;
let ligPrazo = LIG_PRAZO;
const ligDemorou = e => e.name === 'TimeoutError' || e.name === 'AbortError';
async function ligFala(caminho, dados, solta = false) {
  const body = JSON.stringify(dados);
  try {
    const r = await fetch(SERVIDOR_AVISOS + '/ligar/' + caminho, { method: 'POST', body, keepalive: solta && body.length < 6e4, signal: AbortSignal.timeout?.(ligPrazo) });
    if (r.ok) { const x = await r.json(); ligPrazo = Math.max(LIG_PRAZO, ligPrazo / 2); return x }
    const e = new Error('servidor ' + r.status); e.status = r.status; e.motivo = (await r.json().catch(() => null))?.erro; throw e;
  } catch (e) { if (ligDemorou(e)) ligPrazo = Math.min(LIG_PRAZO * 8, ligPrazo * 2); throw e }
}
// Guarda junto, de uma vez só, a ligação e as linhas que mudaram. Se falhar, ficam para a próxima.
async function ligGuarda() {
  if (!elo) return true;
  const { linhas, ...resto } = elo, vai = ligNovas; ligNovas = new Set();
  const ok = await idbTx('readwrite', s => { for (const l of vai) if (linhas[l]) s.put({ id: LIG_LINHA + l, blob: linhas[l] }); else s.delete(LIG_LINHA + l); return s.put({ id: 'ligar:elo', blob: resto }) });
  if (!ok) for (const l of vai) ligNovas.add(l);
  return !!ok;
}
const ligFaixa = () => IDBKeyRange.bound(LIG_LINHA, LIG_LINHA + '\uffff');
// Não mexe na tela enquanto a pessoa escreve, arrasta ou está com uma janela, a câmera ou uma foto aberta.
const ligLivre = () => !drag && !pswp && !camStream && !document.querySelector('#modal-root').innerHTML && !document.activeElement?.matches?.('input:not([type=checkbox]):not([type=radio]),textarea,select');
const ligEscrito = () => [...document.querySelectorAll('#app form input,#app form textarea')].some(i => /^(text|search|tel|textarea|number)$/.test(i.type) && i.value !== i.defaultValue);
function ligDesenha() { if (!ligPinta || !ligLivre() || ligEscrito()) return; ligPinta = false; render() }

function ligSync(solta = false) { return elo && !ligConversa ? ligOcupado ||= ligTroca(solta).finally(() => { ligOcupado = null; ligAgenda() }) : Promise.resolve(false) }
async function ligTroca(solta) {
  const dono = elo, antes = ligErro + ligPausa + Object.keys(elo.sujas).length;
  try {
    if (!ligAnota()) return false;
    const k = await ligK();
    for (let i = 0; i < 400; i++) {
      const lote = [], foi = new Map(); let peso = 0;
      for (const l of Object.keys(elo.sujas)) {
        const d = elo.linhas[l]; if (!d) { delete elo.sujas[l]; continue }
        const t = JSON.stringify(d); if (lote.length && (lote.length >= LIG_LEVA || peso + t.length > LIG_PESO)) break;
        peso += t.length; foi.set(l, t); const nome = await ligNomeLinha(k, l); lote.push([nome, await ligFecha(k.dados, JSON.stringify({ l, d }), nome)]);
        if (elo !== dono) return false;
      }
      const r = await ligFala('troca', { sala: k.sala, senha: k.senha, desde: elo.vez, muda: lote }, solta);
      if (elo !== dono) return false;
      if (r.ok) {
        elo.vez = r.vez;
        for (const [l, t] of foi) { for (const f of Object.keys(JSON.parse(t))) delete elo.novos[l + f]; if (JSON.stringify(elo.linhas[l]) === t) delete elo.sujas[l] }
      } else {
        const linhas = [];
        for (const [nome, c] of r.novos) { const x = JSON.parse(await ligAbreTexto(k.dados, c, nome)); if (typeof x.l === 'string' && x.d && typeof x.d === 'object' && /^[a-zA-Z]+$/.test(x.l.split(SEP)[0]) && !BAD_KEYS.has(x.l)) linhas.push([x.l, x.d]) }
        if (elo !== dono) return false;
        if (!ligLivre()) { ligVolta = 4000; return false }
        // Anota de novo: a pessoa pode ter tocado em algo enquanto a internet respondia.
        if (!ligAnota()) return false;
        ligGemeos(linhas);
        const veio = linhas.flatMap(([l, d]) => ligJunta(l, d));
        elo.vez = r.vez;
        if (veio.length) {
          ligAplica(veio); save();
          if (localStorage.getItem(KEY) !== JSON.stringify(state)) { ligErro = 'espaco'; elo = null; return false }
          ligPinta = true; ligDesenha();
        }
        // Ordem e listas vazias que a junção completou.
        ligAnota();
      }
      elo.em = Date.now(); await ligGuarda();
      if (elo !== dono) return false;
      if (r.ok && !Object.keys(elo.sujas).length) break;
    }
    ligErro = ''; return true;
  } catch (e) {
    if (elo !== dono) return false;
    // Só vale como desligado quando o servidor diz que a sala fechou. Um 404 sem isso é defeito dele, e a ligação continua.
    if (e.status === 404 && e.motivo === 'fechada') { await ligEsquece(); toast('O outro celular desligou a ligação. Seus dados continuam aqui.'); if (view === 'desenvolvedor') render(); return false }
    ligErro = e.status ? 'servidor' : 'internet'; if (e.status !== undefined || e.name !== 'TypeError' && !ligDemorou(e)) logError('ligar: ' + e.message); await ligGuarda(); return false;
  } finally { if (view === 'desenvolvedor' && ligLivre() && !ligEscrito() && antes !== ligErro + ligPausa + Object.keys(elo?.sujas || {}).length) render() }
}
// De 8 em 8 segundos com o app em uso; de 30 em 30 quando ninguém toca. Fechado, não faz nada.
function ligAgenda() {
  clearTimeout(ligT); if (!elo || document.visibilityState !== 'visible') return;
  const t = ligVolta || (ligErro ? 20000 : Date.now() - ligMexeu < 3e5 ? 8000 : 30000); ligVolta = 0;
  ligT = setTimeout(() => { ligDesenha(); ligSync() }, t);
}
// Chamado a cada save(): junta os toques seguidos e manda logo depois.
function ligMudou() { ligTem = true; if (!elo || apagando) return; ligVolta = LIG_FOLGA; if (!ligOcupado) ligAgenda() }
document.addEventListener('click', () => { ligMexeu = Date.now() }, true);
document.addEventListener('visibilitychange', () => { if (!elo) return; if (document.visibilityState === 'visible') { ligMexeu = Date.now(); ligSync() } else { clearTimeout(ligT); ligSync(true) } });
window.addEventListener('online', () => ligSync());

async function ligAbre() { ligCopia = await idbGet('ligar:antes'); const e = await idbGet('ligar:elo'); if (e && !elo) { const l = await idbTx('readonly', s => s.getAll(ligFaixa())); if (!Array.isArray(l)) return; elo = { ...e, linhas: Object.fromEntries(l.map(x => [x.id.slice(LIG_LINHA.length), x.blob])) }; ligVisto.clear(); ligMexeu = Date.now(); await ligSync() } }
async function ligEsquece() { elo = null; ligChaves = null; ligErro = ''; ligPausa = 0; ligVisto.clear(); ligNovas = new Set(); clearTimeout(ligT); await idbTx('readwrite', s => { s.delete(ligFaixa()); return s.delete('ligar:elo') }) }
// Desliga dos dois lados e apaga o que estava no servidor. Os dados ficam nos dois celulares.
async function ligSolta() { if (!elo) return true; const k = await ligK(); try { await ligFala('sair', { sala: k.sala, senha: k.senha }) } catch { return false } await ligEsquece(); return true }
async function ligCopiar() { save(); const c = { em: Date.now(), dados: JSON.stringify({ ...state, photos: [], photoTrash: [] }) }; if (!await idbPut('ligar:antes', c)) throw new Error('sem espaço'); ligCopia = c }

async function ligComeca(mestre, nome, primeiro) {
  ligChaves = null; const k = await ligDeriva(mestre);
  if (primeiro) await ligFala('sala', { sala: k.sala, senha: k.senha });
  await ligCopiar();
  elo = { mestre: lig64(mestre), nome, vez: 0, hora: 2, linhas: {}, sujas: {}, novos: {}, em: 0 }; ligErro = ''; ligPausa = 0; ligVisto.clear(); ligNovas = new Set();
  // Quem mostrou o código manda no que os dois têm; o outro completa.
  if (!ligAnota(primeiro ? 2 : 1, true)) { elo = null; throw new Error('sem espaço') }
  await ligGuarda();
}

// ---- Código de 6 números, em QR code ou digitado ----
const P256 = { name: 'ECDH', namedCurve: 'P-256' }, ligEspera = ms => new Promise(r => setTimeout(r, ms)), ligMeu = () => iOS ? 'iPhone' : 'Android';
const ligResumo = async t => lig64(await crypto.subtle.digest('SHA-256', ligEnc.encode(t)));
// Os dois celulares calculam este número com as duas chaves. Se for igual, ninguém entrou no meio.
async function ligConfere(a, b) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', ligEnc.encode('confere:' + a + ':' + b))); return String(((h[0] << 16 | h[1] << 8 | h[2]) % 9000) + 1000) }
async function ligSegredo(par, pub) { const o = await crypto.subtle.importKey('raw', ligDe64(pub), P256, false, []), b = await crypto.subtle.deriveBits({ name: 'ECDH', public: o }, par.privateKey, 256); return (await ligDeriva(b)).dados }
async function ligPar() { const par = await crypto.subtle.generateKey(P256, false, ['deriveBits']); return { par, pub: lig64(await crypto.subtle.exportKey('raw', par.publicKey)) } }
const ligTela = html => { const x = document.querySelector('#lig-passo'); if (x) x.innerHTML = html; return !!x };
const ligBotoes = (...b) => '<div class="button-row modal-actions">' + b.join('') + '</div>', ligFim = t => ligTela('<p role="alert">' + t + '</p>' + ligBotoes(btn('Fechar', 'close', '', 'primary')));
const ligMotivo = e => e.message === 'sem espaço' ? 'Este celular está sem espaço para guardar a cópia de segurança.' : e.status === 429 ? 'Muitas tentativas. Espere 10 minutos.' : e.status === 404 ? 'O código venceu. Comece de novo.' : e.status ? 'O servidor não respondeu. Tente de novo mais tarde.' : 'Não consegui falar com o servidor. Confira a internet.';
async function ligPasso(c, mais = {}) { return ligFala('passo', { codigo: c.codigo, bilhete: c.bilhete, ...mais }) }
// Espera a vez do outro celular. Para se a janela fechar, o código vencer ou o outro desistir.
async function ligAte(c, tem) {
  for (;;) {
    if (ligConversa !== c) return null;
    if (ligLargou()) return null;
    let r; try { r = await ligPasso(c); c.falhas = 0 } catch (e) { if (e.status || ++c.falhas > 10) throw e }
    if (ligConversa !== c) return null;
    if (r?.nao) { ligConversa = null; ligFim('O outro celular não confirmou. Nada mudou.'); return null }
    if (r && tem(r)) return r;
    await ligEspera(1500);
  }
}
// Fechou a janela no meio: avisa o outro celular e começa do zero.
function ligLargou() { const c = ligConversa; if (c && !c.sim && !document.querySelector('#lig-passo')) { ligConversa = null; ligPasso(c, { nao: true }).catch(() => {}) } return !ligConversa }
async function ligMostra() {
  modal('Ligar outro celular', '<div id="lig-passo"><p class="muted">Pedindo o código…</p></div>');
  const c = ligConversa = { falhas: 0 };
  try {
    const { par, pub } = await ligPar(); Object.assign(c, await ligFala('codigo', { h: await ligResumo(pub) }));
    ligTela(qrDesenho(c.codigo) + '<p>No outro celular, abra o Plano de Chão, toque 7 vezes no número da versão, no fim do Menu, e entre em Desenvolvedor › Ligar outro celular › Ler QR code.</p><p class="muted">Se a câmera não ler, digite lá:</p><p class="lig-codigo" aria-label="Código ' + c.codigo.split('').join(' ') + '">' + c.codigo.slice(0, 3) + ' ' + c.codigo.slice(3) + '</p><p class="mini muted">Vale por 5 minutos e para um celular só. Mostre só para quem vai ver seu plantão.</p>');
    const r = await ligAte(c, x => x.pub); if (!r) return;
    await ligPasso(c, { pub });
    c.chave = await ligSegredo(par, r.pub); c.nome = r.nome === 'iPhone' ? 'iPhone' : 'Android';
    ligTela('<p>Um <b>' + c.nome + '</b> leu o código. Ele deve estar mostrando este número:</p><p class="lig-codigo">' + await ligConfere(pub, r.pub) + '</p><p class="mini muted">Os dados dos dois se juntam. O app guarda antes uma cópia de cada um.</p>' + ligBotoes(btn('Não é igual', 'lig-nao'), btn('É igual, ligar', 'lig-sim', '', 'primary')));
    // Se a janela fechar antes da resposta, o outro celular fica sabendo.
    while (ligConversa === c && !c.sim) { ligLargou(); await ligEspera(500) }
  } catch (e) { if (ligConversa === c) { ligConversa = null; ligFim(ligMotivo(e)) } }
}
async function ligSim() {
  const c = ligConversa; if (!c?.chave || c.sim) return; c.sim = true; ligTela('<p class="muted">Ligando…</p>');
  try {
    const mestre = crypto.getRandomValues(new Uint8Array(32));
    await ligComeca(mestre, c.nome, true);
    // Os dados deste vão primeiro: assim o outro junta os dele por cima, e não o contrário.
    if (!await ligTroca(false)) throw Object.assign(new Error('primeira troca'), { status: ligErro === 'servidor' ? 500 : 0 });
    await ligPasso(c, { pacote: await ligFecha(c.chave, JSON.stringify({ mestre: lig64(mestre), nome: ligMeu() }), 'pacote') });
    ligConversa = null; await ligPronto();
  } catch (e) { ligConversa = null; if (elo && !await ligSolta()) await ligEsquece(); ligFim(ligMotivo(e)) }
}
// Lê o QR code dentro do app: pela câmera do iPhone abriria o Safari, que não vê os dados do app instalado.
async function ligLe() {
  if (!navigator.mediaDevices?.getUserMedia) return ligDigita();
  modal('Ler QR code', '<div id="lig-passo"><div class="lig-cam"><video class="acam-v" autoplay playsinline muted></video></div><p id="lig-dica" role="status">Aponte para o QR code do outro celular.</p>' + btn('Digitar o código', 'lig-digita', '', 'wide') + '</div>');
  const v = document.querySelector('.lig-cam video');
  try { await qrCamera(v, t => { const k = qrCodigo(t); if (!k) { const d = document.querySelector('#lig-dica'); if (d) d.textContent = 'Este QR code não é do Plano de Chão.'; return false } buzz(50); ligCom(k, true); return true }) }
  catch (e) { if (!v.isConnected) return; stopCam(); ligDigita(); toast(e.message === 'leitor' ? 'Sem internet para abrir o leitor. Digite o código.' : 'Câmera indisponível. Digite o código.') }
}
function ligDigita() { stopCam(); modal('Digitar código', '<div id="lig-passo"><form class="form" data-lig-form><label class="field"><span>Código que aparece no outro celular</span><input class="input lig-campo" name="codigo" inputmode="numeric" autocomplete="off" maxlength="7" placeholder="000 000"></label>' + btn('Continuar', 'lig-entra', '', 'primary wide') + '</form></div>'); document.querySelector('.lig-campo')?.focus() }
async function ligEntra(form) {
  const codigo = String(read(form).codigo || '').replace(/\D/g, ''); if (codigo.length !== 6) { toast('O código tem 6 números'); return }
  return ligCom(codigo);
}
async function ligCom(codigo, lido = false) {
  if (ligConversa) return;
  const c = ligConversa = { codigo, falhas: 0 };
  if (lido) ligTela('<p class="muted">Falando com o outro celular…</p>');
  try {
    const { par, pub } = await ligPar(); let r;
    try { r = await ligFala('entrar', { codigo, pub, nome: ligMeu() }) } catch (e) { if (e.status !== 404) throw e; ligConversa = null; if (lido) ligTela('<p role="alert">Este QR code venceu ou já foi usado. No outro celular, feche e toque em Mostrar QR code de novo.</p>' + ligBotoes(btn('Fechar', 'close'), btn('Ler de novo', 'lig-le', '', 'primary'))); else toast('Código errado ou vencido. Confira no outro celular.'); return }
    c.bilhete = r.bilhete; document.activeElement?.blur?.(); ligTela('<p class="muted">Falando com o outro celular…</p>');
    const h = r.h, o = await ligAte(c, x => x.pub); if (!o) return;
    if (await ligResumo(o.pub) !== h) { ligConversa = null; ligPasso(c, { nao: true }).catch(() => {}); ligFim('A conferência não bateu. Comece de novo.'); return }
    const chave = await ligSegredo(par, o.pub);
    ligTela('<p>Confira se o outro celular mostra este número e toque em “É igual, ligar” lá:</p><p class="lig-codigo">' + await ligConfere(o.pub, pub) + '</p>');
    const p = await ligAte(c, x => x.pacote); if (!p) return;
    const x = JSON.parse(await ligAbreTexto(chave, p.pacote, 'pacote'));
    ligTela('<p class="muted">Juntando os dados…</p>');
    await ligComeca(ligDe64(x.mestre), x.nome === 'iPhone' ? 'iPhone' : 'Android', false);
    ligConversa = null; await ligPronto();
  } catch (e) { if (ligConversa === c) { ligConversa = null; ligFim(ligMotivo(e)) } }
}
async function ligPronto() {
  document.querySelector('#modal-root').innerHTML = ''; render();
  const nome = elo.nome, ok = await ligSync(); if (!elo) return;
  render(); toast(ok ? 'Ligado com o ' + nome : 'Ligado com o ' + nome + '. Os dados vão quando a internet voltar.');
}
function ligPergunta() {
  modal('Trocas paradas', '<p>' + ligPausa + ' itens sumiram de uma vez neste celular. Por segurança, nada foi apagado no outro.</p><p class="muted">O que você quer fazer?</p>' + ligBotoes(btn('Apagar nos dois', 'lig-apaga', '', 'danger'), btn('Trazer de volta', 'lig-traz', '', 'primary')));
}
function ligFalhaSalvar(antes, pausa, desfazer) {
  state = antes; ligPausa = pausa; undoSnap = desfazer; render();
  toast('Celular sem espaço. Nada mudou. Apague fotos antigas e esvazie a lixeira em Menu › Fotos.');
}

// ---- Caixa na tela Desenvolvedor ----
function ligBox() {
  const copia = ligCopia ? '<p class="mini muted">Cópia guardada em ' + dateTimeBR(ligCopia.em) + ', sem as fotos.</p>' + btn('Voltar para essa cópia', 'lig-volta', '', 'wide') : '';
  if (!elo) return '<p class="mini muted">O que você marcar em um celular aparece no outro, com internet. As fotos e a aparência ficam em cada um. Quem não tem o seu código não recebe nada seu.</p>' + (ligErro === 'espaco' ? '<p class="mini">Este celular ficou sem espaço, e as trocas pararam. Libere espaço e abra o app de novo.</p>' : '') + '<div class="btn-stack">' + btn('Mostrar QR code', 'lig-mostra') + btn('Ler QR code', 'lig-le') + '</div>' + copia;
  const n = Object.keys(elo.sujas).length, falta = n ? n + (n === 1 ? ' mudança esperando' : ' mudanças esperando') : '';
  const como = ligPausa ? 'Trocas paradas' : ligErro === 'internet' ? 'Sem internet' : ligErro === 'espaco' ? 'Celular sem espaço' : ligErro ? 'Servidor sem resposta' : elo.em ? 'Em dia' : 'Primeira troca';
  return '<div class="uso-row"><span><b>Ligado com o ' + esc(elo.nome) + '</b><small>' + (elo.em ? 'Última troca ' + dateTimeBR(elo.em) : 'Ainda sem troca') + (falta ? ' · ' + falta : '') + '</small></span><b>' + como + '</b></div>' + (ligPausa ? btn('Resolver', 'lig-resolve', '', 'primary wide') : '') + '<div class="button-row">' + btn('Desligar', 'lig-solta') + btn('Trocar agora', 'lig-agora') + '</div>' + copia;
}
// Devolve true quando o toque era daqui.
function ligAction(a, el) {
  if (!a.startsWith('lig-')) return false;
  const fecha = () => { document.querySelector('#modal-root').innerHTML = '' };
  if (a === 'lig-mostra') { if (ligLargou()) ligMostra() }
  if (a === 'lig-le') { if (ligLargou()) ligLe() }
  if (a === 'lig-digita') { if (ligLargou()) ligDigita() }
  if (a === 'lig-entra') ligEntra(el.closest('form'));
  if (a === 'lig-sim') ligSim();
  if (a === 'lig-nao') { const c = ligConversa; ligConversa = null; if (c) ligPasso(c, { nao: true }).catch(() => {}); ligFim('Nada foi ligado. Se quiser, comece de novo com outro código.') }
  if (a === 'lig-agora') ligSync().then(ok => { if (elo) { render(); toast(ok ? 'Os dois estão em dia' : ligPausa ? 'As trocas estão paradas' : 'Não consegui trocar agora. Tento de novo sozinho.') } });
  if (a === 'lig-solta') perguntar('Desligar os dois celulares?', 'Cada um fica com os dados que tem agora. O que estava no servidor é apagado.', 'Desligar').then(async ok => { if (!ok) return; const foi = await ligSolta(); render(); toast(foi ? 'Desligados. Nada foi apagado neste celular.' : 'Sem internet para desligar. Tente de novo.') });
  if (a === 'lig-volta') perguntar('Voltar para a cópia?', 'Os dados de agora viram a cópia, então dá para voltar atrás.' + (elo ? ' A ligação é desligada antes.' : ''), 'Voltar').then(async ok => {
    if (!ok) return; if (elo && !await ligSolta()) { toast('Sem internet para desligar. Tente de novo.'); return }
    const velha = ligCopia, { photos, photoTrash } = state, antes = state, pausa = ligPausa, desfazer = undoSnap;
    try { await ligCopiar() } catch { toast('Celular sem espaço. Nada mudou.'); return }
    state = { ...JSON.parse(velha.dados), photos, photoTrash }; undoSnap = null;
    if (!save()) { ligCopia = velha; await idbPut('ligar:antes', velha); ligFalhaSalvar(antes, pausa, desfazer); return }
    render(); toast('Dados da cópia de volta');
  });
  if (a === 'lig-resolve') ligPergunta();
  if (a === 'lig-traz') {
    fecha(); const antes = JSON.parse(JSON.stringify(state)), pausa = ligPausa, desfazer = undoSnap, p = ligPlano(state);
    for (const [k, v] of ligVivas()) if (!p.has(ligLinha(k) + SEP)) p.set(k, v);
    state = ligMonta(p, JSON.parse(JSON.stringify(state))); ligPausa = 0;
    if (!save()) { ligFalhaSalvar(antes, pausa, desfazer); return }
    render(); toast('Itens de volta');
  }
  if (a === 'lig-apaga') { fecha(); if (ligAnota(0, true)) ligSync(); render() }
  return true;
}
document.addEventListener('submit', e => { if (e.target.matches?.('[data-lig-form]')) { e.preventDefault(); ligEntra(e.target) } }, true);
