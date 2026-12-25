// Celular parado numa versão antiga: enche o app de dados, tira fotos, usa ao acaso, atualiza para a versão desta pasta e confere que nada se perdeu.
// Depois traz o backup da versão antiga para um celular zerado. Uso: npm run test:atualiza (só uma versão: SO=v0.86)
// Precisa do histórico do git, porque as versões antigas vêm de lá.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { git, numero, servidor, versao } from './test-servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const KEY = 'plano-de-chao:data:v6', PASSOS = +(process.env.PASSOS || 250);
const nova = versao(), alvo = await numero(nova);
// Marcos: a primeira com backup como o de hoje, a última com o código num arquivo só, a primeira que atualiza por trás e a última com os tempos iguais em todos os plantões.
const antigas = [['v0.48', 'c931447'], ['v0.86', 'a95d887'], ['v0.94', 'd14b828'], ['v0.109', 'c738f90']];
// E a que está nos celulares hoje: a última do histórico com número diferente do desta pasta.
for (const c of String(await git('log', '--first-parent', '--format=%h', '-60')).trim().split('\n')) {
  const n = await numero(versao(c));
  if (n.build && n.build !== alvo.build) { antigas.push([n.nome, c]); break; }
}
const browser = await chromium.launch();

async function celular(ar, erros) {
  const ctx = await browser.newContext({ viewport: { width: 411, height: 822 }, reducedMotion: 'reduce', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('pdc-tour-visto', '1'); localStorage.setItem('plano-install-dismissed', '1'); navigator.canShare = () => false; navigator.share = async () => {}; });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => erros.push('erro na página: ' + e.message));
  page.on('dialog', d => d.accept('Teste').catch(() => {}));
  page.on('popup', p => p.close().catch(() => {}));
  await page.goto(ar.url);
  await pronto(page);
  return page;
}
const pronto = page => page.waitForFunction(() => typeof state === 'object' && typeof APP_BUILD === 'number' && document.querySelector('#app')?.children.length);
// Espera a versão nova chegar inteira por trás e virar a única guardada. O waitForFunction não espera função assíncrona, por isso o laço.
async function instalada(page) {
  for (let i = 0; i < 75; i++) {
    if (await page.evaluate(async nome => { const l = (await caches.keys()).filter(k => /^plano-de-chao-v/.test(k)); return l.length === 1 && l[0] === nome && (await navigator.serviceWorker.ready).active?.state === 'activated'; }, 'plano-de-chao-v' + alvo.build)) return true;
    await page.waitForTimeout(200);
  }
  return false;
}
const dados = page => page.evaluate(k => { save(); return JSON.parse(localStorage.getItem(k)); }, KEY);
const fechaJanela = page => page.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; });
// Cada foto vira um número feito dos seus bytes: se um byte mudar, o número muda.
const fotos = page => page.evaluate(async () => Object.fromEntries(await Promise.all(state.photos.map(async p => {
  const b = await photoBlob(p).catch(() => null);
  return [p.id, b ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].join('') : 'sem imagem'];
}))));

// Três plantões com um pouco de tudo o que a pessoa cria no app.
const enche = page => page.evaluate(async () => {
  const dia = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, hora = n => new Date(Date.now() - n * 864e5).toISOString();
  state.shifts = [2, 1, 0].map(n => ({ id: 'plantao-' + n, date: dia(n), period: n % 2 ? 'noite' : 'dia', createdAt: hora(n), areas: { Cozinha: 'Ana ' + n, Drive: 'Beto ' + n }, notes: 'Anotação do plantão ' + n }));
  state.currentShiftId = 'plantao-0';
  state.routeCats.push('Minha rota'); state.taskCats.push('Minha lista'); state.checkCats.push('Meu quadro'); state.presets['Meu tipo'] = ['Pão brioche', 'Molho especial'];
  for (let i = 0; i < 6; i++) {
    state.routes.push({ id: 'rota-' + i, name: 'Conferir câmara ' + i, categories: ['Minha rota'], notes: 'Observação ' + i, archived: false, checkedBy: i % 2 ? ['plantao-0', 'plantao-1'] : [] });
    state.tasks.push({ id: 'tarefa-' + i, name: 'Trocar óleo ' + i, categories: ['Minha lista', 'Cozinha'], notes: 'Observação ' + i, archived: false, doneBy: i % 2 ? ['plantao-0'] : [], times: ['1' + i + ':30'] });
    state.logs.push({ id: 'lote-' + i, shiftId: 'plantao-' + i % 3, type: i % 2 ? 'Breaks' : 'Meu tipo', items: [{ product: 'Produto ' + i, qty: i + 1 }], dashboard: i % 2 === 0, at: hora(i % 3) });
  }
  state.rounds.push({ id: 'rodada-1', photos: 0, shiftId: 'plantao-1', category: 'Minha rota', number: 1, total: 6, checked: 4, missing: ['Conferir câmara 0'], at: hora(1), createdAt: hora(1) });
  state.checks['Meu quadro'] = [{ id: 'data-1', name: 'Alface', date: '28/12/27', done: false }, { id: 'data-2', name: 'Tomate', date: '29/12/27', done: true }];
  state.trash.push({ id: 'lixo-1', name: 'Tarefa excluída', categories: ['Minha lista'], notes: '', doneBy: [], trashKind: 'task', trashedAt: hora(1) });
  Object.assign(state.reportMetrics, { day: { gcs: '321', tempo: '95' }, shift: { gcs: '123', tempo: '88' } }); state.reportSections.day = state.reportSections.shift = true;
  state.reportPeopleByShift['plantao-1'] = { gp: 'Carla', ga: 'Davi' }; state.reportPresets.gp.push('Carla');
  state.shareMsgs = { 'Rotas|Minha rota': 'Rota feita' }; state.settings.theme = 'dark';
  save();
  for (let i = 0; i < 3; i++) {
    const c = Object.assign(document.createElement('canvas'), { width: 300, height: 400 }), x = c.getContext('2d');
    x.fillStyle = ['#f00', '#0a0', '#00f'][i]; x.fillRect(20 * i, 30, 200, 300);
    await storePhoto(await new Promise(r => c.toBlob(r, 'image/jpeg', .8)), { shiftId: 'plantao-0', context: i ? 'Rotas' : 'Geral', category: i ? 'Minha rota' : '' });
  }
  save(); render();
});

// Toca e digita no que aparecer. Fica de fora o que apaga, envia, instala ou precisa do servidor.
const usa = (page, passos, semente) => page.evaluate(async ([passos, semente]) => {
  let r = semente * 7919;
  const sorte = n => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; }, dorme = t => new Promise(o => setTimeout(o, t)), janela = () => document.querySelector('#modal-root');
  const FORA = /wipe|reset|clear|zera|import|install|update|perm|restore|export|download|share|send|undo|desfaz|archive|del|remove|apag|exclu|trash|cp-|lig-|voz|ri-|theme|relat|report-problem|whats|qd-|camera|scan|notif|avis|dev/i;
  const BOAS = /pq-plus|qty-plus|save-log|toggle-dashboard|toggle-task|toggle-route|row-check|round|finish|add-|save|labor-add|peak-|time-add|area/i;
  const TELAS = ['plantao', 'lancamentos', 'lancamentos', 'rotas', 'rotas', 'tarefas', 'tarefas', 'dupla', 'relatorios', 'config'], NOMES = ['Pão brioche', 'Conferir câmara', 'Trocar óleo', 'Água 500', 'Molho especial', 'Balcão limpo'];
  for (let i = 0; i < passos; i++) {
    if (!janela().innerHTML && i % 9 === 0) { go(TELAS[sorte(TELAS.length)]); await dorme(20); }
    const raiz = janela().innerHTML ? '#modal-root' : '#app', campos = [...document.querySelectorAll(raiz + ' :is(input:not([type=file]),textarea,select)')].filter(x => x.checkVisibility() && !x.disabled && !x.readOnly);
    if (campos.length && sorte(100) < 45) {
      const x = campos[sorte(campos.length)];
      if (/color|range|search/.test(x.type)) continue;
      if (/checkbox|radio/.test(x.type)) x.click();
      else {
        x.focus();
        if (x.tagName === 'SELECT') x.selectedIndex = sorte(x.options.length);
        else if (x.type === 'date') x.value = '2026-12-' + (10 + sorte(18));
        else if (x.type === 'time') x.value = String(6 + sorte(16)).padStart(2, '0') + ':30';
        else if (/date-mask/.test(x.className)) x.value = 10 + sorte(18) + '/0' + (1 + sorte(9)) + '/27';
        else if (x.type === 'number' || /numeric|decimal/.test(x.inputMode)) x.value = String(1 + sorte(40));
        else x.value = NOMES[sorte(NOMES.length)] + ' ' + i % 50;
        for (const e of ['input', 'change']) x.dispatchEvent(new Event(e, { bubbles: true }));
        x.blur();
      }
      await dorme(12); continue;
    }
    const todos = [...document.querySelectorAll(raiz + ' :is(button,summary,[data-action])')].filter(x => x.checkVisibility() && !x.disabled && !FORA.test((x.dataset.action || '') + ' ' + (x.className || ''))), boas = todos.filter(x => BOAS.test(x.dataset.action || x.type || '')), lista = boas.length && sorte(100) < 55 ? boas : todos;
    if (lista.length) lista[sorte(lista.length)].click(); else if (janela().innerHTML) history.back();
    await dorme(18);
  }
  janela().innerHTML = '';
}, [passos, semente]);

// O que existia antes e não está igual depois. Coisa nova pode aparecer; o que a pessoa tinha não pode sumir nem mudar.
const vazio = v => v == null || v === '' || v === false || typeof v === 'object' && !Object.values(v).some(x => !vazio(x));
const txt = v => (JSON.stringify(v) ?? 'nada').slice(0, 110);
function perdas(a, d, onde, sai) {
  if (vazio(a)) return;
  if (Array.isArray(a)) {
    for (const x of a) {
      if (vazio(x)) continue;
      if (x?.id) { const y = Array.isArray(d) && d.find(z => z?.id === x.id); if (y) perdas(x, y, onde + ' › ' + (x.name || x.id), sai); else sai(onde, x, 'sumiu "' + (x.name || x.id) + '"'); }
      else if (!(Array.isArray(d) && d.some(y => JSON.stringify(y) === JSON.stringify(x)))) sai(onde, x, 'sumiu ' + txt(x));
    }
  } else if (typeof a === 'object') for (const [k, v] of Object.entries(a)) perdas(v, d?.[k], onde ? onde + ' › ' + k : k, sai);
  else if (a !== d) sai(onde, a, 'era ' + txt(a) + ', ficou ' + txt(d));
}
// Mudanças que a pessoa pediu ou que são só anotação do app.
function compara(antes, depois, minhas) {
  const falhas = [], fora = { settings: null, photoTrash: null, checks: null, duplaFora: null };
  // O check-list saiu do app na v0.79, por decisão do dono, e as linhas compridas dele viraram curtas na v0.82.
  const soCheck = r => (r.categories || []).every(c => /^checklist\b/i.test(c));
  // Um item da Dupla que saiu do quadro padrão da loja fica guardado em duplaFora.
  const quadros = d => [...Object.values(d.checks || {}), ...Object.values(d.duplaFora || {}), ...Object.values(d.duplaLojas?.outras || {}).flatMap(l => [...Object.values(l.checks || {}), ...Object.values(l.fora || {})])].flat();
  perdas({ ...antes, ...fora, routes: antes.routes.filter(r => !soCheck(r)), checks_: quadros(antes).filter(x => x.date) }, { ...depois, checks_: quadros(depois) }, '', (onde, x, frase) => {
    // 1 a 13 era o que vinha escrito no relatório do mês até a v0.49.
    if (onde.startsWith('reportMonth') && antes.reportMonth.start === '1' && antes.reportMonth.end === '13') return;
    falhas.push((onde.replace('checks_', 'Dupla') || 'dados') + ': ' + frase);
  });
  if (minhas && antes.settings.theme !== depois.settings.theme) falhas.push('Aparência: era ' + antes.settings.theme + ', ficou ' + depois.settings.theme);
  return falhas;
}

async function testa([nome, commit], i) {
  const erros = [], falhas = [], ar = await servidor(versao(commit));
  try {
    const page = await celular(ar, erros);
    await page.waitForTimeout(1200); // o padrão da loja entra logo depois de abrir
    await fechaJanela(page); await enche(page); await usa(page, PASSOS, i + 1); await page.waitForTimeout(600); await fechaJanela(page);
    await page.evaluate(() => { go('backup'); document.querySelectorAll('details').forEach(d => { d.open = true; }); });
    const [baixa] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-backup"]').first().click()]), arquivo = await readFile(await baixa.path());
    const antes = await dados(page), fotosAntes = await fotos(page), noArquivo = JSON.parse(arquivo).data;
    if (Object.keys(fotosAntes).length < 3) falhas.push('as fotos de teste não foram guardadas na ' + nome);
    await page.waitForFunction(() => navigator.serviceWorker.controller);

    // A versão nova é publicada. A pessoa fecha e abre o app até ela aparecer.
    ar.le = nova;
    let abriu = 0, build = 0;
    while (build !== alvo.build && abriu++ < 5) {
      await page.goto(ar.url); await pronto(page);
      build = await page.evaluate(() => APP_BUILD);
      if (build !== alvo.build) await instalada(page);
    }
    if (build !== alvo.build) throw new Error('não atualizou: abriu ' + (abriu - 1) + ' vezes e continuou na versão ' + build);
    await page.waitForFunction(() => state.settings.padraoLoja).catch(() => falhas.push('o padrão da loja não chegou'));
    await page.waitForTimeout(1000);
    falhas.push(...compara(antes, await dados(page), true));
    const fotosDepois = await fotos(page);
    for (const id of Object.keys(fotosAntes)) if (fotosDepois[id] !== fotosAntes[id]) falhas.push('foto: ' + (!fotosDepois[id] ? 'sumiu da lista' : fotosDepois[id] === 'sem imagem' ? 'perdeu a imagem' : 'a imagem mudou'));

    // Todas as telas abrem com os dados antigos, e o app abre sem internet.
    for (const v of ['plantao', 'lancamentos', 'rotas', 'tarefas', 'dupla', 'validades', 'relatorios', 'historico', 'fotos', 'config', 'backup', 'mais']) {
      await fechaJanela(page); await page.evaluate(v => go(v), v);
      if (!(await page.locator('#app').innerText()).trim()) falhas.push('tela vazia: ' + v);
    }
    if (!await instalada(page)) falhas.push('a versão nova não ficou inteira no celular');
    ar.caiu = true;
    await page.goto(ar.url).then(() => pronto(page)).catch(() => falhas.push('não abriu sem internet depois de atualizar'));
    ar.caiu = false;
    await page.context().close();

    // Celular zerado, já na versão nova, com o arquivo antigo.
    const outro = await celular(ar, erros);
    await outro.waitForFunction(() => state.settings.padraoLoja && state.settings.inicio);
    await fechaJanela(outro); await outro.evaluate(() => { go('backup'); document.querySelectorAll('details').forEach(d => { d.open = true; }); });
    await outro.setInputFiles('#import-file', { name: 'backup.json', mimeType: 'application/json', buffer: arquivo });
    await outro.waitForFunction(() => { try { return state.shifts.some(s => s.id === 'plantao-1') && document.querySelector('#app')?.children.length; } catch { return false; } });
    await outro.waitForTimeout(1500);
    falhas.push(...compara({ ...noArquivo, photos: null }, await dados(outro)).map(f => 'backup em celular zerado, ' + f));
    await outro.context().close();
  } catch (e) { falhas.push(String(e.message).split('\n')[0]); }
  ar.fecha();
  falhas.push(...new Set(erros));
  console.log((falhas.length ? '  FALHOU  ' : '  ok  ') + `Celular na ${nome} atualiza para a ${alvo.nome} com os dados, as fotos e o backup` + falhas.slice(0, 12).map(f => '\n        ' + f).join('') + (falhas.length > 12 ? '\n        e mais ' + (falhas.length - 12) : ''));
  return falhas.length;
}
console.log(`Atualização de versões antigas para a ${alvo.nome} (${alvo.build}):`);
const ruins = (await Promise.all(antigas.filter(a => !process.env.SO || a[0] === process.env.SO).map(testa))).filter(Boolean).length;
await browser.close();
console.log(ruins ? `\n${ruins} versão(ões) com problema.` : '\nNada se perdeu.');
process.exit(ruins ? 1 : 0);
