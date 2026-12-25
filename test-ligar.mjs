// Dois celulares de mentira ligados por código, com o servidor de mentira no meio. Uso: npm run test:ligar
// IPHONE=webkit usa o motor do iPhone no segundo celular (no GitHub). SO="parte do nome" roda só um teste.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { nuvem, ORIGEM } from './servidor/falso.mjs';

const root = import.meta.dirname, pw = createRequire(import.meta.url)('playwright'), KEY = 'plano-de-chao:data:v6';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(b) } catch { res.writeHead(404).end() }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`, moto = await pw.chromium.launch(), iphone = process.env.IPHONE === 'webkit' ? await pw.webkit.launch() : moto;
let falhas = 0, falaDe = 0;

async function celular(nav, n, nome) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce', userAgent: nome === 'iPhone' ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : undefined });
  const c = { ctx, nome, rede: true, pedidos: [], erros: [] };
  await ctx.route('**/ligar/*', async r => {
    if (!c.rede) return r.abort();
    if (c.trava) { c.travados = (c.travados || 0) + 1; return } // sinal travado: o pedido sai e a resposta nunca chega
    if (c.defeito) return r.fulfill({ status: c.defeito, contentType: 'text/html', headers: { 'Access-Control-Allow-Origin': '*' }, body: '<h1>Not found</h1>' });
    const q = r.request(), corpo = q.postData(); c.pedidos.push(corpo);
    const x = await n.pede(new URL(q.url()).pathname, corpo, ORIGEM, nome + falaDe), t = await x.text();
    if (c.perde) { c.perde = false; return r.abort() }
    await r.fulfill({ status: x.status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': new URL(url).origin }, body: t }).catch(() => {});
  });
  await ctx.addInitScript(() => { localStorage.setItem('pdc-tour-visto', '1'); localStorage.setItem('plano-install-dismissed', '1') });
  c.p = await ctx.newPage(); c.p.setDefaultTimeout(8000); c.p.on('pageerror', e => c.erros.push(nome + ': ' + e.message));
  await c.p.goto(url); await c.p.waitForTimeout(900); await c.p.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; state.settings.dev = true; save() });
  c.faz = (f, x) => c.p.evaluate(f, x);
  c.sync = () => c.faz(async () => { while (ligOcupado) await ligOcupado; return ligSync() });
  c.dados = () => c.faz(() => JSON.parse(localStorage.getItem('plano-de-chao:data:v6')));
  return c;
}
// Sempre a partir do dia de hoje da loja: num plantão de outro dia o app pergunta se continua nele, e uma janela aberta segura a troca.
const plantao = (c, dias = 0, period = 'dia') => c.faz(([dias, period]) => { const d = new Date(diaLoja() + 'T12:00'); d.setDate(d.getDate() + dias); const s = { id: uid(), date: iso(d), period, areas: {}, createdAt: now(), projection: {} }; state.shifts.push(s); state.currentShiftId = s.id; save(); render(); return s.id }, [dias, period]);
// Sem câmera, o botão de ler cai direto no código digitado.
const digita = async c => { await c.faz(() => { if (!window.cam) Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { throw new Error('sem câmera') } } }) }); await c.p.locator('[data-action="lig-le"]').click(); await c.p.locator('.lig-campo').waitFor() };
// Câmera de mentira: filma a tela do outro celular, torta e com fundo. `cam.png` troca o que ela vê.
const camera = c => c.faz(() => {
  window.cam = { png: '', abertas: [] }; const t = document.createElement('canvas'), x = t.getContext('2d'), i = new Image(); t.width = 1280; t.height = 720; let foi = '';
  setInterval(() => { if (cam.png !== foi) i.src = foi = cam.png; x.fillStyle = '#7a6a55'; x.fillRect(0, 0, 1280, 720); if (cam.png && i.complete && i.width) { x.save(); x.translate(650, 350); x.rotate(.2); x.drawImage(i, -170, -170, 340, 340); x.restore() } }, 50);
  // Trocar o objeto inteiro: no WebKit, a função posta por cima da original pode sumir.
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { const s = t.captureStream(20); cam.abertas.push(s); return s } } });
});
// Espera a imagem chegar e, se não chegar, diz em que ponto parou.
const filmando = async c => { await c.p.waitForFunction(() => camStream && document.querySelector('.lig-cam video')?.videoWidth).catch(async () => { throw new Error('câmera sem imagem: ' + await c.faz(() => { const v = document.querySelector('.lig-cam video'); return JSON.stringify({ ligada: !!camStream, abertas: cam.abertas.length, trilhas: cam.abertas.map(s => s.getTracks().map(t => t.readyState + t.muted)), video: v && [v.videoWidth, v.readyState, v.paused, v.error?.message], aviso: document.querySelector('#toast').textContent }) })) }) };
const filma = async (de, para, onde = '.lig-qr') => { const b = (await de.p.locator(onde).screenshot()).toString('base64'); await para.faz(b => { cam.png = 'data:image/png;base64,' + b }, b) };
const apagada = c => c.faz(() => !camStream && cam.abertas.every(s => s.getTracks().every(t => t.readyState === 'ended')));
const abreLigar = async c => { await c.faz(() => go('desenvolvedor')); await c.p.locator('[data-edit="dev-ligar"] > summary').click() };
async function liga(a, b) {
  for (const c of [a, b]) { await c.faz(() => go('desenvolvedor')); await c.p.locator('[data-edit="dev-ligar"] > summary').click() }
  await a.p.locator('[data-action="lig-mostra"]').click();
  const codigo = (await a.p.locator('.lig-codigo').textContent()).replace(/\D/g, '');
  await digita(b); await b.p.locator('.lig-campo').fill(codigo); await b.p.locator('[data-action="lig-entra"]').click();
  await a.p.locator('[data-action="lig-sim"]').waitFor(); await b.p.getByText('Confira se o outro').waitFor();
  assert.equal(await a.p.locator('.lig-codigo').textContent(), await b.p.locator('.lig-codigo').textContent(), 'Mesmo número nos dois');
  await a.p.locator('[data-action="lig-sim"]').click();
  for (const c of [a, b]) { await c.p.waitForFunction(() => elo && elo.em && !ligConversa && !document.querySelector('#modal-root').innerHTML); await c.p.locator('text=/Ligado com o/').first().waitFor() }
  await troca(a, b);
  return codigo;
}
const troca = async (...cs) => { for (let i = 0; i < 3; i++) for (const c of cs) await c.sync() };
const SO_LIG = ['shifts', 'currentShiftId', 'routes', 'rounds', 'tasks', 'logs', 'trash', 'checks', 'duplaFora', 'routeCats', 'taskCats', 'checkCats', 'presets', 'reportMetrics', 'reportPeople', 'reportMonth'];
async function iguais(a, b, msg) {
  const [x, y] = await Promise.all([a, b].map(c => c.faz(ks => { const m = [...ligPlano(JSON.parse(localStorage.getItem(KEY)))].filter(([k]) => ks.includes(k.split('\u001f')[0])).map(([k, v]) => k + '=' + JSON.stringify(v)); return m.sort() }, SO_LIG)));
  assert.deepEqual(x, y, msg || 'Os dois iguais');
  for (const c of [a, b]) assert.equal(await c.faz(() => Object.keys(elo.sujas).length), 0, 'Nada esperando');
}
async function test(nome, fn) {
  if (process.env.SO && !nome.includes(process.env.SO)) return;
  falaDe++; const n = nuvem(), a = await celular(moto, n, 'Android'), b = await celular(iphone, n, 'iPhone');
  try { await fn(a, b, n); assert.deepEqual([...a.erros, ...b.erros], [], 'erros de JavaScript'); console.log('  ok  ' + nome) }
  catch (e) { falhas++; console.log('  FALHOU  ' + nome + '\n    ' + String(e.stack).split('\n').slice(0, 14).join('\n    ')) }
  await a.ctx.close(); await b.ctx.close();
}
const marca = (c, i) => c.faz(i => { go('rotas'); document.querySelectorAll('#app [data-action="toggle-route"]')[i].click() }, i);
const marcados = async c => { const d = await c.dados(); return d.routes.filter(r => r.checkedBy?.includes(d.currentShiftId)).length };

await test('Liga por código, junta os dois e o toque de um aparece no outro sem ninguém pedir', async (a, b, n) => {
  await plantao(a); await marca(a, 0); await a.faz(() => { state.checks['Estoque seco'][0].date = '10/01/27'; save() });
  await plantao(b); await marca(b, 1); await b.faz(() => { state.tasks.push({ id: uid(), name: 'Só no iPhone', categories: ['Cozinha'], notes: '', archived: false, doneBy: [] }); state.checks['Estoque seco'][0].date = '11/11/27'; state.checks['Estoque seco'][1].date = '12/12/27'; save() });
  const antes = await b.dados(); await liga(a, b); await iguais(a, b);
  const d = await a.dados(), nomes = l => l.map(x => x.name + x.categories);
  assert.equal(d.shifts.length, 1, 'O mesmo plantão nos dois vira um'); assert.equal(await marcados(a), 2, 'Marcações somadas');
  assert.equal(new Set(nomes(d.tasks)).size, d.tasks.length, 'Tarefa padrão não repete'); assert.equal(d.tasks.length, antes.tasks.length); assert.equal(d.routes.length, antes.routes.length);
  assert.equal(d.checks['Estoque seco'][0].date, '10/01/27', 'Quem mostrou o código manda'); assert.equal(d.checks['Estoque seco'][1].date, '12/12/27', 'O que estava em branco é completado');
  const copia = JSON.parse(await b.faz(async () => (await idbGet('ligar:antes')).dados)); assert.deepEqual(copia.checks, antes.checks, 'Cópia de antes guardada');
  // Sem chamar nada: só o toque.
  await b.faz(() => go('rotas')); await marca(a, 3);
  await b.p.waitForFunction(() => document.querySelectorAll('#app [data-action="toggle-route"]')[3].checked, null, { timeout: 15000 });
  // O servidor não lê nada.
  const tudo = [...a.pedidos, ...b.pedidos].join('') + JSON.stringify([...n.env.SALA.l.values()].map(s => s.ctx.storage.sql.exec('SELECT * FROM linhas').toArray()));
  for (const t of ['Só no iPhone', 'Estoque', await a.faz(() => shift().date), 'checkedBy', await a.faz(() => elo.mestre)]) assert.ok(!tudo.includes(t), 'O servidor não vê: ' + t);
  assert.ok(!JSON.stringify(await a.dados()).includes(await a.faz(() => elo.mestre)), 'A chave não entra no backup');
});

await test('QR code: a câmera lê, liga os dois e apaga', async (a, b) => {
  await plantao(a); await marca(a, 0); await camera(b); await a.faz(() => { document.documentElement.dataset.theme = 'dark' });
  for (const c of [a, b]) await abreLigar(c);
  await a.p.locator('[data-action="lig-mostra"]').click(); await a.p.locator('.lig-qr').waitFor();
  // Um QR code qualquer não liga nada: avisa e segue lendo.
  const antes = b.pedidos.length; await b.p.locator('[data-action="lig-le"]').click(); await filmando(b);
  await b.faz(async () => { await loadQr(); window.leitor = jsQR; window.jsQR = () => ({ data: 'https://exemplo.com' }) }); await filma(a, b);
  await b.p.getByText('não é do Plano de Chão').waitFor(); assert.equal(b.pedidos.length, antes, 'nada foi enviado'); await b.faz(() => { window.jsQR = leitor });
  await a.p.locator('[data-action="lig-sim"]').waitFor(); await b.p.getByText('Confira se o outro').waitFor(); assert.ok(await apagada(b), 'câmera apagada depois de ler');
  assert.equal(await a.p.locator('.lig-codigo').textContent(), await b.p.locator('.lig-codigo').textContent(), 'Mesmo número nos dois');
  await a.p.locator('[data-action="lig-sim"]').click();
  for (const c of [a, b]) await c.p.waitForFunction(() => elo && elo.em && !ligConversa && !document.querySelector('#modal-root').innerHTML);
  await troca(a, b); await iguais(a, b); assert.equal(await marcados(b), 1);
});

await test('QR code: fechar, voltar ou digitar apaga a câmera; código velho avisa e deixa ler de novo', async (a, b) => {
  await camera(b); for (const c of [a, b]) await abreLigar(c);
  const abre = async () => { await b.p.locator('[data-action="lig-le"]').click(); await filmando(b) };
  await abre(); await b.p.locator('.modal-close').click(); assert.ok(await apagada(b), 'fechar');
  await abre(); await b.p.goBack(); await b.p.waitForFunction(() => !document.querySelector('#modal-root').innerHTML); assert.ok(await apagada(b), 'voltar');
  await abre(); await b.p.locator('[data-action="lig-digita"]').click(); await b.p.locator('.lig-campo').waitFor(); assert.ok(await apagada(b), 'digitar'); await b.p.locator('.modal-close').click();
  // Fechou antes de a câmera responder: ela não fica acesa.
  await b.faz(() => { const abre = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { await new Promise(r => setTimeout(r, 400)); return abre() } });
  await b.p.locator('[data-action="lig-le"]').click(); await b.p.locator('.modal-close').click(); await b.p.waitForTimeout(700); assert.ok(await apagada(b), 'fechar antes de abrir');
  await a.p.locator('[data-action="lig-mostra"]').click(); await a.p.locator('.lig-qr').waitFor(); await filma(a, b); await a.p.locator('.modal-close').click(); await a.p.waitForTimeout(2000);
  await b.p.locator('[data-action="lig-le"]').click(); await b.p.getByText('venceu ou já foi usado').waitFor(); assert.ok(await apagada(b));
  await a.p.locator('[data-action="lig-mostra"]').click(); await a.p.locator('.lig-qr').waitFor(); await filma(a, b); await b.p.locator('.modal [data-action="lig-le"]').click();
  await a.p.locator('[data-action="lig-sim"]').waitFor(); await b.p.getByText('Confira se o outro').waitFor();
});

await test('Sem internet nos dois: cada um segue, e depois os toques se somam', async (a, b) => {
  await plantao(a); await liga(a, b); a.rede = b.rede = false;
  await marca(a, 0); await marca(a, 1); await marca(b, 1); await marca(b, 2);
  await a.faz(() => { state.routes[5].name = 'Nome do Moto'; save() }); await a.sync(); await b.p.waitForTimeout(30);
  await b.faz(() => { state.routes[5].name = 'Nome do iPhone'; state.logs.push({ id: uid(), shiftId: state.currentShiftId, type: 'Breaks', items: [{ product: 'Água', qty: 2 }], dashboard: false, at: now() }); save() }); await b.sync();
  assert.equal(await a.faz(() => ligErro), 'internet');
  await a.faz(() => { state.logs.push({ id: uid(), shiftId: state.currentShiftId, type: 'Breaks', items: [{ product: 'Refri', qty: 1 }], dashboard: false, at: now() }); save() });
  // Reabrir sem internet não perde nada.
  await a.p.reload(); await a.p.waitForFunction(() => elo); a.rede = b.rede = true; await troca(a, b);
  await iguais(a, b); assert.equal(await marcados(a), 3); const d = await a.dados(); assert.equal(d.logs.length, 2); assert.equal(d.routes[5].name, 'Nome do iPhone', 'Vale a mudança mais nova');
});

await test('Mais nova vale mesmo se quem mudou antes chegar depois ao servidor', async (a, b) => {
  await plantao(a); await liga(a, b); b.rede = false;
  await b.faz(() => { state.tasks[0].notes = 'antiga'; save() }); await b.sync(); await a.p.waitForTimeout(30);
  await a.faz(() => { state.tasks[0].notes = 'nova'; save() }); await a.sync(); b.rede = true; await troca(b, a);
  await iguais(a, b); assert.equal((await b.dados()).tasks[0].notes, 'nova');
});

await test('Resposta perdida no caminho não perde nem repete', async (a, b) => {
  await plantao(a); await liga(a, b); a.perde = true; await marca(a, 0); assert.equal(await a.sync(), false); await marca(b, 1); await b.sync(); await troca(a, b);
  await iguais(a, b); assert.equal(await marcados(b), 2);
});

await test('Sinal travado: desiste sozinho, avisa e volta a trocar quando o sinal volta', async (a, b) => {
  await plantao(a); await liga(a, b);
  // Encurta só o relógio do limite, para o teste não esperar 20 segundos.
  await a.faz(() => { const o = AbortSignal.timeout.bind(AbortSignal); window.prazos = []; AbortSignal.timeout = ms => { prazos.push(ms); return o(ms / 100) } });
  a.trava = true; await marca(a, 0);
  const r = await a.faz(() => Promise.race([(async () => { while (ligOcupado) await ligOcupado; return ligSync() })(), new Promise(r => setTimeout(r, 5000, 'preso'))]));
  assert.equal(r, false, 'não fica esperando para sempre'); assert.equal(await a.faz(() => ligErro), 'internet'); assert.ok(a.travados > 0);
  await a.sync(); const p = await a.faz(() => prazos); assert.ok(p[0] >= 20000 && p.at(-1) > p[0], 'cada tentativa espera mais, para o sinal lento conseguir: ' + p); assert.ok(Math.max(...p) <= 160000);
  assert.equal(await a.faz(() => recentErrors().filter(e => /ligar/.test(e.msg)).length), 0, 'sinal ruim não é erro do app');
  a.trava = false; await troca(a, b); await iguais(a, b); assert.equal(await marcados(b), 1);
});

await test('Falha do servidor não desfaz a ligação', async (a, b) => {
  await plantao(a); await liga(a, b);
  for (const s of [404, 410, 500]) { a.defeito = s; await marca(a, 0); await a.sync(); assert.ok(await a.faz(() => !!elo), 'continua ligado com ' + s); assert.equal(await a.faz(() => ligErro), 'servidor') }
  await a.p.reload(); await a.p.waitForFunction(() => elo, null, { timeout: 3000 });
  a.defeito = 0; await troca(a, b); await iguais(a, b); assert.equal(await marcados(b), 1, 'o que foi marcado durante a falha chega');
});

await test('Excluir, restaurar, ordenar, rodada, categoria e desmarcar passam para o outro', async (a, b) => {
  await plantao(a); await liga(a, b);
  const id = await a.faz(() => { const r = state.routes[4]; keepUndo(); state.routes = state.routes.filter(x => x !== r); trashIt(r, 'route'); save(); return r.id });
  await troca(a, b); assert.ok(!(await b.dados()).routes.some(r => r.id === id)); assert.ok((await b.dados()).trash.some(r => r.id === id)); await iguais(a, b);
  await b.faz(id => { go('backup'); excluidos(); document.querySelector('[data-action="restore-trash"][data-id="' + id + '"]').click() }, id); await troca(b, a);
  assert.ok((await a.dados()).routes.some(r => r.id === id), 'Voltou nos dois'); await iguais(a, b);
  await a.faz(() => { state.routes.reverse(); state.routeCats.push('Nova|/cat'); state.presets['Doces'] = ['B', 'A']; save() }); await troca(a, b); await iguais(a, b);
  assert.deepEqual((await b.dados()).routes.map(r => r.id), (await a.dados()).routes.map(r => r.id), 'Mesma ordem'); assert.deepEqual((await b.dados()).presets.Doces, ['B', 'A']);
  await marca(a, 0); await troca(a, b); assert.equal(await marcados(b), 1); await marca(b, 0); await troca(b, a); assert.equal(await marcados(a), 0, 'Desmarcar também vale');
  await marca(b, 0); await b.faz(() => closeRound()); await troca(b, a); assert.equal((await a.dados()).rounds.length, 1); assert.equal(await marcados(a), 0); await iguais(a, b);
});

await test('Relatório: o número e o que entra no relatório passam para o outro, e plantão novo começa em branco nos dois', async (a, b) => {
  await plantao(a); await liga(a, b);
  await a.faz(() => go('relatorios')); await a.p.locator('.rb-last [data-report-key="MFY"]').fill('49'); await a.p.waitForFunction(k => localStorage.getItem(k).includes('"MFY":"49"'), KEY); await a.faz(() => document.activeElement.blur()); await troca(a, b);
  await b.faz(() => go('relatorios')); assert.match(await b.faz(() => reportText()), /última hora\*\nMFY: 49✅/); assert.equal(await b.p.locator('.rb-last .pill').count(), 1);
  await b.p.locator('.rb-last [data-report-section]').uncheck(); await troca(b, a);
  assert.doesNotMatch(await a.faz(() => reportText()), /MFY/, 'Tirou do relatório num, saiu no outro'); await iguais(a, b);
  const velho = await a.faz(() => state.currentShiftId); await plantao(b, 0, 'noite'); await troca(b, a);
  for (const c of [a, b]) { await c.faz(() => go('relatorios')); assert.notEqual(await c.faz(() => state.currentShiftId), velho); assert.equal(await c.p.locator('.rb-last [data-report-key="MFY"]').inputValue(), '', 'Em branco no ' + c.nome) }
  assert.equal((await b.dados()).shifts.find(s => s.id === velho).tempos.last.MFY, '49', 'O plantão antigo guarda o dele'); await iguais(a, b);
});

await test('Renomear rota num leva os tempos de validade para o outro', async (a, b) => {
  await plantao(a); await liga(a, b);
  const item = await a.faz(() => { const c = state.routeCats[0], r = roundItems(c)[0]; vPoe(c, r.name, '10 min'); save(); return [c, r.name] }); await troca(a, b);
  assert.equal(await b.faz(([c, n]) => vTempo(c, n), item), '10 min');
  await b.faz(([c]) => { renomeiaCat('route', c, 'Rota nova'); save() }, item); await troca(b, a);
  assert.equal(await a.faz(([, n]) => vTempo('Rota nova', n), item), '10 min'); assert.ok(!(await a.dados()).routeCats.includes(item[0])); await iguais(a, b);
});

await test('Desfazer desfaz só o que a pessoa fez, não o que veio do outro', async (a, b) => {
  await plantao(a); await liga(a, b); await marca(b, 3);
  await a.faz(() => { keepUndo(); state.tasks[0].notes = 'erro'; save(); undoToast('Mudou') }); await b.sync(); await a.sync();
  assert.equal(await marcados(a), 1); await a.p.locator('[data-action="undo"]').click(); await troca(a, b);
  await iguais(a, b); assert.equal(await marcados(a), 1, 'A marcação do outro ficou'); assert.notEqual((await a.dados()).tasks[0].notes, 'erro');
});

await test('Não mexe na tela de quem está escrevendo', async (a, b) => {
  await plantao(a); await liga(a, b);
  await b.faz(() => { go('tarefas'); modal('Teste', '<form><input class="input" name="x" id="x"></form>'); document.querySelector('#x').focus() }); await b.p.keyboard.type('meio do te');
  await marca(a, 0); await a.sync(); await b.sync(); assert.equal(await b.p.locator('#x').inputValue(), 'meio do te'); assert.equal(await marcados(b), 0);
  await b.faz(() => { document.querySelector('#modal-root').innerHTML = '' }); await b.sync(); assert.equal(await marcados(b), 1);
});

await test('Muita coisa sumindo de uma vez não apaga no outro sem perguntar', async (a, b) => {
  await plantao(a); await liga(a, b); const n = (await b.dados()).routes.length;
  await a.faz(() => { state = fresh(); save() }); await troca(a, b); assert.equal((await b.dados()).routes.length, n);
  await a.p.locator('.modal [data-action="lig-traz"]').click(); await troca(a, b); assert.equal((await a.dados()).routes.length, n); assert.equal((await a.dados()).shifts.length, 1); await iguais(a, b);
});

await test('Apagar os dados de um celular não apaga os do outro', async (a, b, n) => {
  await plantao(a); await liga(a, b); const antes = (await b.dados()).routes.length;
  await a.faz(() => { go('backup'); document.querySelector('[data-action="wipe-ask"]').click(); document.querySelector('[data-wipe-input]').value = 'APAGAR' });
  await Promise.all([a.p.waitForEvent('load'), a.p.locator('[data-action="wipe-do"]').click()]); await a.p.waitForTimeout(600);
  assert.equal(await a.faz(() => idbGet('ligar:elo')), null); await b.sync();
  assert.equal(await b.faz(() => elo), null, 'O outro fica sabendo'); assert.equal((await b.dados()).routes.length, antes); assert.equal((await b.dados()).shifts.length, 1);
  assert.equal([...n.env.SALA.l.values()][0].ctx.storage.m.size, 0, 'Servidor limpo');
});

await test('Desligar mantém os dados, e a cópia de antes volta e vai', async (a, b) => {
  await plantao(b, -4); await plantao(a); await liga(a, b); await marca(a, 0); await troca(a, b);
  await b.faz(() => go('desenvolvedor')); await b.p.locator('[data-action="lig-solta"]').click(); await b.p.locator('[data-action="ask-yes"]').click(); await b.p.locator('[data-action="lig-mostra"]').waitFor();
  assert.equal(await marcados(b), 1); assert.equal((await b.dados()).shifts.length, 2); await a.sync(); assert.equal(await a.faz(() => elo), null);
  const volta = async () => { await b.p.locator('[data-action="lig-volta"]').click(); await b.p.locator('[data-action="ask-yes"]').click(); await b.p.waitForTimeout(400) };
  await volta(); assert.equal((await b.dados()).shifts.length, 1); await volta(); assert.equal((await b.dados()).shifts.length, 2);
});

await test('Código errado, recusado e janela fechada não ligam nada', async (a, b) => {
  for (const c of [a, b]) { await c.faz(() => go('desenvolvedor')); await c.p.locator('[data-edit="dev-ligar"] > summary').click() }
  await digita(b); await b.p.locator('.lig-campo').fill('123456'); await b.p.locator('[data-action="lig-entra"]').click(); await b.p.locator('#toast.show').getByText('Código errado').waitFor();
  await a.p.locator('[data-action="lig-mostra"]').click(); const cod = (await a.p.locator('.lig-codigo').textContent()).replace(/\D/g, '');
  await b.p.locator('.lig-campo').fill(cod); await b.p.keyboard.press('Enter'); await a.p.locator('[data-action="lig-nao"]').click(); await b.p.getByText('não confirmou').waitFor();
  for (const c of [a, b]) { await c.p.locator('.modal [data-action="close"]').first().click(); assert.equal(await c.faz(() => elo), null); assert.equal(await c.faz(() => idbGet('ligar:elo')), null) }
  await a.p.locator('[data-action="lig-mostra"]').click(); const cod2 = (await a.p.locator('.lig-codigo').textContent()).replace(/\D/g, ''); await a.p.locator('.modal [data-action="close"]').first().click(); await a.p.waitForTimeout(2000);
  await digita(b); await b.p.locator('.lig-campo').fill(cod2); await b.p.locator('[data-action="lig-entra"]').click(); await b.p.locator('#toast.show').getByText('Código errado').waitFor();
});

await test('Celular sem espaço para de trocar e não estraga o outro', async (a, b) => {
  await plantao(a); await liga(a, b); await marca(a, 0); await a.sync();
  await b.faz(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === KEY) throw new Error('cheio'); return o.call(this, k, v) } });
  await b.sync(); await a.sync(); assert.equal(await marcados(a), 1); await b.p.reload(); await b.p.waitForFunction(() => elo); await troca(b, a);
  await iguais(a, b); assert.equal(await marcados(b), 1);
});

await test('Toques ao acaso, com internet caindo: os dois terminam iguais', async (a, b) => {
  await plantao(a); await liga(a, b); let x = 7; const s = n => (x = x * 1103515245 + 12345 & 0x7fffffff) % n;
  for (let i = 0; i < 120; i++) {
    const c = s(2) ? a : b; if (!s(6)) c.rede = !c.rede; if (!s(9)) c.perde = c.rede;
    await c.faz(([q, i, j]) => {
      const r = state.routes[i % state.routes.length], t = state.tasks[i % state.tasks.length], sh = state.currentShiftId, tog = (o, f) => { o[f] ||= []; o[f] = o[f].includes(sh) ? o[f].filter(y => y !== sh) : [...o[f], sh]; markAt(o, f === 'checkedBy' ? 'checkedAt' : 'doneAt', sh, o[f].includes(sh)) };
      if (q < 4) tog(r, 'checkedBy'); else if (q < 6) tog(t, 'doneBy'); else if (q === 6) state.tasks.push({ id: uid(), name: 'T' + i, categories: ['Cozinha'], notes: '', archived: false, doneBy: [] }); else if (q === 7) { state.routes = state.routes.filter(y => y !== r); trashIt(r, 'route') } else if (q === 8) state.routes.unshift(state.routes.splice(j % state.routes.length, 1)[0]); else { const l = state.checks['Estoque seco'], k = l[i % l.length]; k.date = '0' + (j % 9 + 1) + '/01/27'; k.done = !k.done }
      save();
    }, [s(10), s(1000), s(1000)]);
    if (!s(3)) await c.sync();
  }
  a.rede = b.rede = true; a.perde = b.perde = false; await troca(a, b); await iguais(a, b); assert.equal(await a.faz(() => ligPausa), 0);
  assert.deepEqual((await b.dados()).routes.map(r => r.id), (await a.dados()).routes.map(r => r.id), 'Mesma ordem');
});

console.log(falhas ? falhas + ' falharam' : 'Ligação entre dois celulares: tudo certo');
await moto.close(); if (iphone !== moto) await iphone.close(); server.close(); process.exit(falhas ? 1 : 0);
