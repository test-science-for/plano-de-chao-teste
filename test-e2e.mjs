// Testes de ponta a ponta: abrem o app num navegador do tamanho do Moto G34 (360 x 780)
// e usam as telas como o coordenador usa. Rodar com: npm run test:e2e
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.txt': 'text/plain', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let preso = false, pedidos = []; // preso: sinal que não responde
let futuro = null; // finge que a próxima versão foi publicada: { de, para, velha: página antiga ainda no ar, trava: arquivo onde o sinal cai }
const server = createServer(async (req, res) => {
  pedidos.push(req.url);
  if (preso) return;
  if (futuro?.trava && req.url.includes(futuro.trava)) return;
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (/[/\\]$/.test(path)) path += 'index.html'; // no Windows, normalize troca / por \
  try {
    let body = await readFile(join(root, path));
    if (futuro && /\.(html|js|json)$/.test(path) && !(futuro.velha && path.endsWith('index.html'))) body = String(body).replaceAll('v=' + futuro.de, 'v=' + futuro.para).replaceAll('-v' + futuro.de, '-v' + futuro.para).replace('APP_BUILD=' + futuro.de, 'APP_BUILD=' + futuro.para);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const KEY = 'plano-de-chao:data:v6';
let failed = 0;

// Cada teste começa num celular "novo", sem dados, com o tour fechado e um plantão aberto.
async function fresh({ shift = true, padrao = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  if (process.env.ESPERA) page.setDefaultTimeout(+process.env.ESPERA); // ESPERA=5000 desiste mais cedo, para quando o teste ainda está sendo escrito
  // O padrão da loja entra sozinho no app de verdade; nos testes ele fica de fora, menos no teste dele.
  if (!padrao) await page.route('**/padrao-loja.json*', r => r.fulfill({ status: 404 }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.locator('.modal [data-action="close"]').click();
  if (shift) await page.locator('[data-action="start-shift"]').click();
  return { ctx, page, errors };
}
const data = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const nav = (page, v) => page.locator(`nav [data-view="${v}"]`).click();
const more = async (page, v) => { await nav(page, 'mais'); await page.locator(`.quick[data-view="${v}"]`).click(); };
// Em Dados e backup tudo fica em caixas fechadas: abre a caixa e toca no que está dentro.
const noBackup = async (page, caixa, acao) => { await more(page, 'backup'); const c = page.locator(`details[data-edit="${caixa}"]`); if (await c.getAttribute('open') === null) await c.locator('summary').click(); const b = c.locator(`[data-action="${acao}"]`); if (acao) await b.click(); return c; };
const voltaCel = async page => { await page.evaluate(() => setTimeout(() => history.back())); await page.waitForTimeout(120); return page.evaluate(() => view + (document.querySelector('#modal-root').innerHTML ? ' + janela' : '')) };
// Datas contadas a partir do dia do plantão, no formato da Dupla.
const naDupla = (page, itens, abriu = '17:40') => page.evaluate(([itens, abriu]) => {
  const sh = shift(), [y, m, d] = sh.date.split('-').map(Number), [h, mi] = abriu.split(':').map(Number); sh.period = 'noite'; sh.createdAt = new Date(y, m - 1, d, h, mi, 20).toISOString();
  const br = n => { const t = new Date(y, m - 1, d + n); return [t.getDate(), t.getMonth() + 1, t.getFullYear() % 100].map(x => String(x).padStart(2, '0')).join('/') }, c = state.checkCats[0];
  state.checkCats.forEach(k => { state.checks[k] = [] }); state.checks[c] = itens.map(([name, n], i) => ({ id: 'v' + i, name, date: n === null ? '' : br(n), done: false }));
  Object.assign(state.settings, { remindPeak: false, remindHourly: false, remindReport: false, remindTasks: false, remindDue: true }); save();
  return { c, l: agenda(new Date(y, m - 1, d, 18).getTime()).map(x => [x.tipo, timeBR(new Date(x.at)), x.title, x.body, x.go]) };
}, [itens, abriu]);

// Arrasta a linha pela alça ≡, como o dedo faria: segura, desce aos poucos e solta.
async function dragRow(page, row, by) {
  const h = page.locator(row + ' .drag-h');
  await h.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const b = await h.boundingBox(), step = (await page.locator(row).boundingBox()).height + 5;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + (by * step + Math.sign(by) * 12) * k / 8);
  await page.mouse.up();
}

// SO="parte do nome" roda só os testes com esse nome.
// PARTE=2/4 roda só a segunda de quatro partes (o GitHub roda as quatro ao mesmo tempo).
const [parte, partes] = (process.env.PARTE || '1/1').split('/').map(Number);
let ordem = 0;
async function test(name, fn) {
  if (process.env.SO) { if (!name.includes(process.env.SO)) return; } else if (ordem++ % partes !== parte - 1) return;
  const t = await fresh(fn.options);
  try {
    await fn(t.page);
    assert.deepEqual(t.errors, [], 'Erros de JavaScript na tela');
    console.log('  ok  ' + name);
  } catch (e) {
    failed++;
    console.log('  FALHOU  ' + name + '\n        ' + String(e.message).split('\n')[0]);
  } finally { await t.ctx.close(); }
}

console.log('Testes de uso (360 x 780):');

// Editar uma tarefa fica dentro de Editar tarefas (a linha da lista só marca).
const openTask = async page => {
  await nav(page, 'tarefas');
  for (const k of ['Editar tarefas', 'Editar tarefas-itens']) await page.locator(`details[data-edit="${k}"] > summary`).click();
  return page.locator('[data-action="task-notes"]').first();
};
const askYes = page => page.locator('.modal [data-action="ask-yes"]').click();

await test('Passar o app para alguém mostra o QR code com o endereço certo, sem levar dados', async page => {
  await nav(page, 'mais'); await page.locator('[data-action="passa-app"]').click(); await page.waitForFunction(() => document.querySelector('.modal .lig-qr')?.naturalWidth);
  // Lê o que está na tela com o mesmo leitor do app.
  const png = (await page.locator('.modal .lig-qr').screenshot()).toString('base64');
  const lido = await page.evaluate(async b => { await loadQr(); const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = i.width; c.height = i.height; x.drawImage(i, 0, 0); return jsQR(x.getImageData(0, 0, i.width, i.height).data, i.width, i.height)?.data }, png);
  assert.equal(lido, 'https://test-science-for.github.io/plano-de-chao-teste/');
});

await test('Tarefas: a mensagem do Compartilhar é a da última tarefa marcada', async page => {
  await nav(page, 'tarefas');
  const first = page.locator('[data-action="toggle-task"]').first();
  const name = (await first.getAttribute('aria-label')).replace(/ \d\d:\d\d$/, '');
  await first.check();
  assert.ok((await page.evaluate(() => savedMsg('Tarefas'))).startsWith(name));
});

await test('Abrir o plantão mostra a data, o Agora e o Resumo', async page => {
  await page.locator('.hero h2').waitFor();
  assert.equal(await page.locator('.now-tile').count(), 3, 'sem atalho do Check-list (em teste)');
  assert.ok(await page.locator('text=Resumo da operação').isVisible());
});

{
  const t = async page => {
    await nav(page, 'tarefas');
    const c = page.locator('.check[data-action="toggle-task"]').first();
    await page.evaluate(() => { window.vibrou = 0; navigator.vibrate = () => { window.vibrou++; return true; }; });
    await c.click();
    assert.equal(await c.isChecked(), false, 'o que não é guardado não fica marcado');
    assert.match(await page.locator('.modal').textContent(), /Nenhum plantão aberto/);
    assert.equal(await page.evaluate(() => window.vibrou), 0);
    assert.ok((await data(page)).tasks.every(x => !x.doneBy.length));
    await page.locator('.modal [data-action="open-shift"]').click();
    await page.locator('.modal [data-action="start-shift"]').click();
    assert.equal(await page.evaluate(() => view), 'tarefas', 'continua em Tarefas');
    await c.click(); assert.equal(await c.isChecked(), true);
    assert.equal((await data(page)).tasks.filter(x => x.doneBy.length).length, 1);
  };
  t.options = { shift: false };
  await test('Tarefas sem plantão aberto: avisa em vez de marcar, e abre o plantão ali mesmo', t);
}

await test('Marcar um item de rota avança a barra e fica salvo', async page => {
  await nav(page, 'rotas');
  const first = page.locator('.check[data-action="toggle-route"]').first();
  const id = await first.getAttribute('data-id');
  await first.click();
  assert.equal(await page.locator('.progline small').first().textContent().then(t => t.startsWith('1/')), true);
  const d = await data(page);
  assert.ok(d.routes.find(r => r.id === id).checkedBy.includes(d.currentShiftId));
});

await test('Trocar de categoria nas Rotas pela caixa que abre', async page => {
  await nav(page, 'rotas');
  await page.locator('details.cat-pick summary').first().click();
  const chip = page.locator('details.cat-pick .chip:not(.is-active)').first();
  const name = await chip.textContent();
  await chip.click();
  assert.equal((await page.locator('details.cat-pick summary b').first().textContent()).trim(), name.trim());
});

await test('Limpar grava a rodada, zera os checks e dá para desfazer', async page => {
  await nav(page, 'rotas');
  await page.locator('.check[data-action="toggle-route"]').first().click();
  await page.locator('[data-action="clear-rounds"]').click();
  await page.locator('[data-action="confirm-clear"]').click();
  assert.equal(await page.locator('.round-card').count(), 1);
  assert.equal(await page.locator('.check[data-action="toggle-route"]:checked').count(), 0);
  await page.locator('[data-action="undo"]').click();
  assert.equal(await page.locator('.round-card').count(), 0);
  assert.equal(await page.locator('.check[data-action="toggle-route"]:checked').count(), 1);
});

await test('Lançar: quantidade com + e digitada entram no lote', async page => {
  await nav(page, 'lancamentos');
  await page.locator('[data-action="pq-plus"]').first().click();
  await page.locator('[data-pqi]').nth(1).fill('5');
  await page.locator('[data-action="save-log"]').click();
  const log = (await data(page)).logs[0];
  assert.deepEqual(log.items.map(i => i.qty), [1, 5]);
});

await test('Editar categoria e salvar o mesmo nome não apaga nada', async page => {
  await nav(page, 'lancamentos');
  const before = Object.values((await data(page)).presets)[0].length;
  await page.locator('details[data-edit="Editar lançamentos"] > summary').click();
  await page.locator('details[data-edit="Editar lançamentos-cats"] > summary').click();
  await page.locator('[data-action="edit-log-category"]').first().click();
  await page.locator('[data-action="rename-category"]').click();
  assert.equal(Object.values((await data(page)).presets)[0].length, before);
});

await test('Tocar no nome marca o item; renomear fica em Editar rotas', async page => {
  await nav(page, 'rotas');
  const id = await page.locator('.item-box .compact-row .check').first().getAttribute('data-id');
  await page.locator('.item-box .compact-row .name-btn').first().click();
  assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), true, 'tocar no nome marca');
  assert.equal(await page.locator('#modal-root .modal').count(), 0, 'sem janela de renomear');
  await page.locator('details[data-edit="Editar rotas"] > summary').click();
  await page.locator('details[data-edit="Editar rotas-itens"] > summary').click();
  await page.locator('.edit-box [data-action="rename-item"]').first().click();
  await page.locator('#modal-root input[name=name]').fill('Item renomeado no teste');
  await page.locator('[data-action="save-rename"]').click();
  assert.ok(await page.locator('text=Item renomeado no teste').first().isVisible());
});

await test('Excluir tarefa e desfazer', async page => {
  const t = await openTask(page), n = (await data(page)).tasks.length;
  await t.click();
  await page.locator('[data-action="delete-task"]').click();
  assert.equal((await data(page)).tasks.length, n - 1);
  await page.locator('[data-action="undo"]').click();
  assert.equal((await data(page)).tasks.length, n);
});

await test('Ordenar tarefas: descer a primeira e trocar a ordem das categorias', async page => {
  await nav(page, 'tarefas');
  const d0 = await data(page);
  const of = c => d0.tasks.filter(t => !t.archived && (t.categories || []).includes(c)).map(t => t.id);
  const cat = d0.taskCats.find(c => of(c).length >= 2);
  assert.ok(cat, 'precisa de uma categoria com 2 tarefas');
  await page.locator('details.cat-pick summary').first().click();
  await page.locator(`[data-action="task-filter"][data-filter="${cat}"]`).first().click();
  const ids = of(cat);
  await page.locator('.progline [data-action="order-toggle"]').click();
  await dragRow(page, `.order-row[data-id="${ids[0]}"]`, 1);
  let d = await data(page);
  const now = d.tasks.filter(t => !t.archived && (t.categories || []).includes(cat)).map(t => t.id);
  assert.deepEqual(now.slice(0, 2), [ids[1], ids[0]]);
  const c0 = d.taskCats[0], c1 = d.taskCats[1];
  assert.equal(await page.locator('.order-row[data-cat]').count(), 0, 'uma lista por vez');
  await page.locator('[data-action="order-tab"][data-v="cats"]').click();
  await page.locator(`.order-row[data-cat="${c0}"] .drag-h`).focus();
  await page.keyboard.press('ArrowDown');
  d = await data(page);
  assert.deepEqual(d.taskCats.slice(0, 2), [c1, c0]);
  await page.locator('.order-box [data-action="order-toggle"]').click();
  assert.equal(await page.locator('.compact-row b').first().textContent(), d.tasks.find(t => t.id === ids[1]).name);
});

await test('Dupla checagem: Categorias mostra as listas da Dupla', async page => {
  await more(page, 'dupla');
  const names = await page.locator('details[data-edit="Editar lista-cats"] [data-action="edit-check-category"] span').allTextContents();
  assert.deepEqual(names, (await data(page)).checkCats);
});

await test('Relatórios: abrir bloco, preencher e ver na prévia', async page => {
  await more(page, 'relatorios');
  await page.locator('details.rb-day summary').click();
  await page.locator('details.rb-day [data-report-section]').check();
  await page.locator('details.rb-day [data-report-key="MFY"]').fill('45');
  assert.match(await page.locator('#report-preview').textContent(), /MFY: 45✅/);
});

await test('Restaurar backup com itens quebrados não trava o app', async page => {
  await more(page, 'backup');
  const file = { name: 'ruim.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'plano-de-chao-backup', data: { routes: [{ id: 'sem-nome' }, null, { id: 'bom', name: 'Rota do backup', categories: ['Cozinha'], checkedBy: [] }], presets: { __proto__: ['x'] } } })) };
  await page.locator('#import-file').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Backup restaurado'));
  const ids = (await data(page)).routes.map(r => r.id);
  assert.ok(ids.includes('bom') && !ids.includes('sem-nome'));
  await nav(page, 'rotas');
  await nav(page, 'plantao');
});

await test('Falha de espaço ao restaurar não anuncia sucesso nem troca os dados', async page => {
  const r = await page.evaluate(() => {
    state.routes.push({ id: 'local', name: 'Rota local', categories: ['Cozinha'], checkedBy: [] });
    state.settings.inicio = '';
    save();
    const antes = JSON.stringify(state), backup = JSON.stringify({ format: 'plano-de-chao-backup', createdAt: now(), data: { ...state, routes: [...state.routes, { id: 'importada', name: 'Rota importada', categories: ['Cozinha'] }] } });
    const particular = JSON.stringify({ format: 'plano-de-chao-particular', validades: { itens: [{ rota: 'Cozinha', item: 'Batata', validade: '24h' }] } });
    const proto = Object.getPrototypeOf(localStorage), original = proto.setItem;
    proto.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
    let normal, privado;
    try { normal = restoreBackup(backup); const aposNormal = JSON.stringify(state); privado = restoreBackup(particular); return { normal, privado, mesmoAposNormal: antes === aposNormal, mesmoAposPrivado: antes === JSON.stringify(state), aviso: document.querySelector('#toast').textContent }; }
    finally { proto.setItem = original; }
  });
  assert.deepEqual(r, { normal: false, privado: false, mesmoAposNormal: true, mesmoAposPrivado: true, aviso: 'Celular sem espaço. Apague fotos antigas e esvazie a lixeira em Menu › Fotos.' });
});

await test('Celular cheio: "Lote salvo" não cobre o aviso de que nada foi guardado', async page => {
  await nav(page, 'lancamentos');
  await page.evaluate(k => {
    const proto = Object.getPrototypeOf(localStorage), original = proto.setItem;
    window.__sobrou = () => { proto.setItem = original; };
    proto.setItem = function (c, v) { if (c === k) throw new DOMException('cheio', 'QuotaExceededError'); return original.call(this, c, v); };
  }, KEY);
  await page.locator('[data-action="pq-plus"]').first().click();
  await page.locator('[data-action="save-log"]').click();
  assert.match(await page.locator('#toast').textContent(), /sem espaço/);
  assert.equal((await data(page)).logs.length, 0);
  // Sobrou espaço: o próximo lote leva junto o que tinha falhado, e o aviso de sempre volta.
  await page.evaluate(() => window.__sobrou());
  await page.waitForTimeout(900);
  await page.locator('[data-action="pq-plus"]').first().click();
  await page.locator('[data-action="save-log"]').click();
  assert.match(await page.locator('#toast').textContent(), /Lote salvo/);
  assert.equal((await data(page)).logs.length, 2);
});

{
  // A versão nova do padrão chega sozinha. Sem espaço, ela não pode ficar marcada como recebida.
  const t = async page => {
    await page.waitForFunction(() => state.settings.padraoLoja);
    await page.route('**/padrao-loja.json*', r => r.fulfill({ json: { format: 'plano-de-chao-particular', versao: 99, validades: { itens: [{ rota: 'Cozinha', item: 'Item novo do padrão', validade: '24h' }] } } }));
    await page.evaluate(async k => {
      const proto = Object.getPrototypeOf(localStorage), original = proto.setItem;
      proto.setItem = function (c, v) { if (c === k) throw new DOMException('cheio', 'QuotaExceededError'); return original.call(this, c, v); };
      try { await padraoLoja(); } finally { proto.setItem = original; }
      save(); // sobrou espaço, e outra coisa foi gravada
    }, KEY);
    assert.notEqual((await data(page)).settings.padraoLoja, 99, 'o que não entrou não conta como recebido');
    await page.evaluate(() => padraoLoja());
    const d = await data(page);
    assert.equal(d.settings.padraoLoja, 99);
    assert.deepEqual(d.validades.itens.map(i => i.item), ['Item novo do padrão']);
  };
  t.options = { padrao: true };
  await test('Padrão da loja que chega com o celular cheio entra depois, quando houver espaço', t);
}

await test('Ligação: falta de espaço ao trazer dados não altera o celular', async page => {
  const r = await page.evaluate(() => {
    state.routes.push({ id: 'local-link', name: 'Rota local', categories: ['Cozinha'] }); save();
    const antes = JSON.stringify(state), pausa = 3;
    elo = { linhas: { ['routes' + SEP + 'remote-link']: { [SEP]: [1, 'o'], [SEP + 'name']: [1, 'Rota remota'], [SEP + 'categories']: [1, ['Cozinha']] } } };
    ligPausa = pausa;
    const proto = Object.getPrototypeOf(localStorage), original = proto.setItem;
    proto.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
    try { ligAction('lig-traz'); return { antes, depois: JSON.stringify(state), pausa: ligPausa, aviso: document.querySelector('#toast').textContent }; }
    finally { proto.setItem = original; }
  });
  assert.equal(r.depois, r.antes);
  assert.equal(r.pausa, 3);
  assert.match(r.aviso, /Nada mudou/);
  assert.doesNotMatch(r.aviso, /Itens de volta/);
});

await test('Ligação: falta de espaço ao voltar para a cópia mantém os dados atuais e a cópia', async page => {
  await page.evaluate(async () => {
    state.routes.push({ id: 'local-link', name: 'Rota local', categories: ['Cozinha'] }); save();
    window.__estadoAntesDaCopia = JSON.stringify(state);
    ligCopia = { em: Date.now(), dados: JSON.stringify({ ...state, routes: [{ id: 'old-link', name: 'Rota antiga', categories: ['Cozinha'] }] }) };
    await idbPut('ligar:antes', ligCopia);
    window.__copia = async () => [ligCopia, await idbGet('ligar:antes')].map(c => JSON.parse(c.dados).routes.map(r => r.id).join());
    const proto = Object.getPrototypeOf(localStorage); window.__setItemOriginal = proto.setItem;
    proto.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
    ligAction('lig-volta');
  });
  await askYes(page);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Nada mudou'));
  const r = await page.evaluate(async () => {
    Object.getPrototypeOf(localStorage).setItem = window.__setItemOriginal;
    return { antes: window.__estadoAntesDaCopia, depois: JSON.stringify(state), aviso: document.querySelector('#toast').textContent, copia: await window.__copia() };
  });
  assert.equal(r.depois, r.antes);
  assert.match(r.aviso, /Nada mudou/);
  assert.doesNotMatch(r.aviso, /Dados da cópia de volta/);
  assert.deepEqual(r.copia, ['old-link', 'old-link'], 'a cópia continua lá, para tentar de novo');
  // Sem espaço nem para guardar os dados de agora: a cópia que o app oferece ainda é a antiga.
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('cheio', 'QuotaExceededError'); };
    document.querySelector('#toast').textContent = ''; ligAction('lig-volta');
  });
  await askYes(page);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Nada mudou'));
  assert.deepEqual(await page.evaluate(() => window.__copia()), ['old-link', 'old-link']);
});

await test('Cópia com digital: cancelamento e chave incompatível não alteram os dados', async page => {
  const r = await page.evaluate(async () => {
    class Plataforma { static async isUserVerifyingPlatformAuthenticatorAvailable() { return true } }
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: Plataforma });
    const antes = JSON.stringify(state);
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: { get: async () => { throw new DOMException('Cancelado', 'NotAllowedError'); } } });
    await cpTraz(); const cancelado = document.querySelector('#toast').textContent;
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: { get: async () => ({ getClientExtensionResults: () => ({}) }) } });
    await cpTraz(); const semPrf = document.querySelector('#toast').textContent;
    return { antes, depois: JSON.stringify(state), cancelado, semPrf, copia: cpLe() };
  });
  assert.equal(r.depois, r.antes);
  assert.match(r.cancelado, /Nada foi trazido.*mesma conta/);
  assert.match(r.semPrf, /gerenciador de senhas deste celular não serve/);
  assert.equal(r.copia, null);
});

await test('Cópia com digital: avisa quando não há cópia guardada', async page => {
  await page.route('**/copia/listar', route => route.fulfill({ status: 410, headers: { 'Access-Control-Allow-Origin': '*' }, json: {} }));
  const r = await page.evaluate(async () => {
    class Plataforma { static async isUserVerifyingPlatformAuthenticatorAvailable() { return true } }
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: Plataforma });
    Object.defineProperty(navigator, 'credentials', { configurable: true, value: { get: async () => ({ id: 'credencial-teste', getClientExtensionResults: () => ({ prf: { results: { first: new Uint8Array(32).buffer } } }) }) } });
    const antes = JSON.stringify(state);
    await cpTraz();
    return { antes, depois: JSON.stringify(state), copia: cpLe(), aviso: document.querySelector('#toast').textContent };
  });
  assert.equal(r.depois, r.antes);
  assert.equal(r.copia, null);
  assert.match(r.aviso, /Nenhuma cópia guardada com esta digital/);
});

await test('Restaurar backup em celular novo traz as datas da Dupla checagem', async page => {
  await more(page, 'backup');
  const local = (await data(page)).checks;
  const cat = Object.keys(local)[0], [a, b] = local[cat];
  const checks = { [cat]: [{ ...a, date: '09/10/27', done: true }, { ...b, date: '', done: false }] };
  const file = { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'plano-de-chao-backup', data: { checks } })) };
  await page.locator('#import-file').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Backup restaurado'));
  let l = (await data(page)).checks[cat];
  assert.equal(l.find(x => x.id === a.id).date, '09/10/27', 'A data do backup entra no item vazio');
  assert.equal(l.find(x => x.id === a.id).done, true);
  await page.evaluate(([k, c, id]) => { const d = JSON.parse(localStorage.getItem(k)); d.checks[c].find(x => x.id === id).date = '01/01/28'; localStorage.setItem(k, JSON.stringify(d)); }, [KEY, cat, a.id]);
  await page.reload();
  await more(page, 'backup');
  await page.locator('#import-file').setInputFiles(file);
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Backup restaurado'));
  l = (await data(page)).checks[cat];
  assert.equal(l.find(x => x.id === a.id).date, '01/01/28', 'Data já preenchida no celular não é trocada');
});

await test('Avisos no Plantão: vermelho perto de vencer, amarelo pela lista do turno', async page => {
  await page.evaluate(() => {
    const d = n => { const x = new Date(Date.now() + n * 864e5); return String(x.getDate()).padStart(2, '0') + '/' + String(x.getMonth() + 1).padStart(2, '0') + '/' + String(x.getFullYear()).slice(2); };
    const c1 = state.checkCats.find(c => !/resfriad/i.test(c)), res = state.checkCats.find(c => /resfriad/i.test(c));
    state.checks[c1][0].date = d(5);
    state.checks[res][0].date = d(5);
    const cat = periodList(shift());
    state.tasks = state.tasks.filter(t => !t.categories.includes(cat));
    for (const n of ['Lançar desperdício', 'Relatório de tempos', 'Ambientar pães']) state.tasks.push({ id: 'av-' + n.length, name: n, categories: [cat], notes: '', archived: false, doneBy: [], doneAt: {}, times: [] });
    shift().createdAt = new Date(Date.now() - 3 * 36e5).toISOString();
    save(); go('plantao');
  });
  const rows = page.locator('#avisos-slot .av-row');
  assert.equal(await page.locator('#avisos-slot .av-row.is-red').count(), 2, 'Vence em 5 dias: vermelho também nos resfriados (7 dias para todos)');
  assert.match(await page.locator('#avisos-slot .av-row.is-red').first().textContent(), /vence em 5 dias/);
  assert.equal(await page.locator('#avisos-slot > section > .av-row:not(.is-red)').count(), 2, 'Mostra 2 amarelos');
  assert.match(await page.locator('.av-more summary').textContent(), /Ver mais 1/);
  await page.locator('.av-row:not(.is-red) .check-hit').first().click();
  assert.equal(await rows.count(), 4, 'O aviso feito some');
  await page.evaluate(() => { state.reportSentAt = new Date().toISOString(); save(); });
  await page.evaluate(() => paintAvisos());
  assert.equal(await rows.count(), 3, 'Relatório enviado agora some no próximo repintar');
});

{
  const t = async page => {
    await page.waitForFunction(() => state.settings.padraoLoja >= 1);
    const d = await data(page);
    assert.ok(d.validades?.itens?.length > 50, 'validades das rotas já no app');
    assert.ok(d.tasks.some(x => (x.categories || []).includes('Preventivas')), 'Preventivas já no app');
    const ck = d.routes.filter(r => (r.categories || []).includes('Checklist Cozinha'));
    assert.equal(ck[0].name, 'Timer de sanitização programado', 'check-list curto: ' + ck[0].name);
    assert.equal(ck.length, 28, 'só a versão curta (sem as linhas longas)');
    assert.ok(!d.routes.some(r => /funcionando corretamente|^Verifique /.test(r.name)), 'nenhuma linha longa sobra');
    assert.equal(d.settings.ckCurto, 1);
    const n = d.routes.length;
    await page.reload();
    await page.waitForTimeout(1200);
    assert.equal((await data(page)).routes.length, n, 'não repete ao abrir de novo');
    // Celular que já tinha o padrão 1 (curta em cima da longa): a versão nova do check-list tira a longa e guarda a marcação.
    const id = await page.evaluate(() => { const r = state.routes.find(x => x.name === 'Vaporizador: 151ºC em 12"'); state.routes.splice(state.routes.indexOf(r) + 1, 0, { id: 'longa', name: 'Vaporizador ligado e funcionando corretamente com a temperatura de 151°C em 12".', categories: ['Checklist Cozinha'], checkedBy: ['s1'] }); state.routes.push({ id: 'minha', name: 'Linha que eu criei', categories: ['Checklist Cozinha'], checkedBy: [] }); state.settings.ckCurto = 0; save(); return r.id; });
    await page.reload();
    await page.waitForFunction(() => state.settings.ckCurto === 1);
    const d2 = await data(page), ck2 = d2.routes.filter(r => r.categories.includes('Checklist Cozinha'));
    assert.equal(ck2.length, 29, '28 curtas + a linha que ele criou');
    assert.ok(!d2.routes.some(r => r.id === 'longa'), 'a longa saiu');
    assert.deepEqual(d2.routes.find(r => r.id === id).checkedBy, ['s1'], 'a marcação da longa passa para a curta');
    assert.equal(ck2.at(-1).name, 'Linha que eu criei', 'o que ele criou continua');
    await more(page, 'validades');
    assert.ok(await page.locator('.v-row, .vt, #app li, #app .compact-row').count() > 10, 'tela Validades com itens');
  };
  t.options = { padrao: true };
  await test('Padrão da loja: validades, check-list só na versão curta e Preventivas entram sozinhos, uma vez', t);
}

await test('Arquivo particular: validade ao lado do item, check-list curto no lugar do longo e Preventivas sem repetir', async page => {
  const long = await page.evaluate(() => state.routes.find(r => r.categories.includes('Checklist Bebidas')).name);
  const file = JSON.stringify({ format: 'plano-de-chao-particular', versao: 1,
    validades: { itens: [{ rota: 'Rota hora a hora', item: 'Molho Cheddar', validade: '2h', confirmar: 'teste' }], produtos: [{ nome: 'Produto teste', horas: 0.5 }] },
    checklists: { 'Checklist Bebidas': [[long, 'Linha curta de teste']] },
    tarefas: { categoria: 'Preventivas', itens: [{ nome: 'Tarefa de teste semanal', notas: 'x' }] } });
  for (let i = 0; i < 2; i++) {
    await more(page, 'backup');
    await page.locator('#import-file').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(file) });
    await page.waitForFunction(() => /Arquivo particular/.test(document.querySelector('#toast')?.textContent || ''));
  }
  const d = await data(page);
  assert.equal(d.tasks.filter(t => t.name === 'Tarefa de teste semanal').length, 1, 'Importar de novo não repete tarefa');
  assert.equal(d.routes.filter(r => r.name === 'Linha curta de teste').length, 1, 'Item curto entra uma vez só');
  assert.ok(!d.routes.some(r => r.name === long), 'Só a versão curta: a longa sai');
  await page.evaluate(() => { go('rotas'); routeFilter = 'Rota hora a hora'; render(); });
  const row = page.locator('.vt-box .compact-row', { hasText: 'Molho Cheddar' }).first();
  assert.match(await row.locator('.vt').textContent(), /^2h\?$/);
  assert.notEqual(await row.evaluate(e => getComputedStyle(e).backgroundColor), await row.evaluate(e => { const d = document.createElement('div'); d.style.background = 'var(--accent)'; e.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c }), 'validade curta não pinta a linha de limão');
  await more(page, 'validades');
  assert.match(await page.locator('.v-row').first().textContent(), /Produto teste.*30 min/);
});

await test('Validades: uma caixa para cada faixa de tempo, sem linha entre os produtos e com os tempos alinhados', async page => {
  await page.evaluate(() => applyPrivate({ format: 'plano-de-chao-particular', versao: 1, validades: { itens: [], produtos: [{ nome: 'Tomate', horas: 2 }, { nome: 'Alface', horas: 2, confirmar: 'x' }, { nome: 'Queijo', horas: 12 }, { nome: 'Ovo', horas: 1 / 3 }, { nome: 'Pão', horas: 1 }, { nome: 'Peito de frango com legumes', horas: 4, confirmar: 'x' }] } }, 'Teste'));
  await more(page, 'validades');
  const faixas = () => page.locator('#app section').evaluateAll(l => l.map(s => [s.querySelector('.kicker').textContent, ...[...s.querySelectorAll('.item-box .v-row')].map(x => x.textContent)]));
  assert.deepEqual(await faixas(), [['Até 1h', 'Ovo20 min', 'Pão1h'], ['2h', 'Alface2h?', 'Tomate2h'], ['4h a 6h', 'Peito de frango com legumes4h?'], ['8h a 23h', 'Queijo12h']]);
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 780 });
    const m = await page.evaluate(() => {
      const r = e => e.getBoundingClientRect(), cx = r(document.querySelector('.v-box')), l = [...document.querySelectorAll('.v-row')];
      return { caixas: document.querySelectorAll('.v-box').length, titulo: [...document.querySelectorAll('#app section')].every(s => r(s.querySelector('.kicker')).bottom <= r(s.querySelector('.v-box')).top), esquerda: [...new Set(l.map(e => Math.round(r(e.firstChild).left)))].length, direita: [...new Set(l.map(e => Math.round(r(e.querySelector('.vt')).right)))].length, dentro: Math.max(...[...document.querySelectorAll('.vq')].map(e => r(e).right)) < cx.right - 4, altura: Math.min(...l.map(e => e.offsetHeight)), linhas: l.some(e => parseFloat(getComputedStyle(e).borderTopWidth) || parseFloat(getComputedStyle(e).borderBottomWidth)), sai: document.documentElement.scrollWidth > innerWidth };
    });
    assert.deepEqual(m, { caixas: 4, titulo: true, esquerda: 1, direita: 1, dentro: true, altura: 40, linhas: false, sai: false }, 'em ' + width + ' px');
  }
});

await test('Topo: o nome da tela fica preso ao rolar, e no Plantão continua o nome do app', async page => {
  const topo = page.locator('.topo-tela'), marca = page.locator('.brand');
  assert.equal(await marca.isVisible(), true); assert.equal(await topo.isVisible(), false);
  for (const [v, nome] of [['rotas', 'Rotas'], ['lancamentos', 'Lançamentos'], ['tarefas', 'Tarefas'], ['mais', 'Menu']]) {
    await nav(page, v); assert.equal(await topo.textContent(), nome); assert.equal(await marca.isVisible(), false);
    assert.equal(await page.locator('#app h1').textContent(), nome, 'o leitor de tela ainda acha o título');
  }
  await more(page, 'dupla'); await page.evaluate(() => scrollTo(0, 900));
  assert.ok(await topo.evaluate(e => { const r = e.getBoundingClientRect(); return scrollY > 500 && r.top >= 0 && r.bottom < 70 }), 'à vista depois de rolar');
  await nav(page, 'plantao'); assert.equal(await marca.isVisible(), true);
});

await test('Janela: puxar para baixo fecha, puxar pouco volta, e o que está embaixo não some', async page => {
  const cd = await page.context().newCDPSession(page), dedo = (type, y) => cd.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 150, y }] });
  const puxa = async (de, quanto) => { await dedo('touchStart', de); for (let i = 1; i <= 15; i++) { await dedo('touchMove', de + quanto * i / 15); await page.waitForTimeout(16) } await page.waitForTimeout(120); await dedo('touchEnd'); await page.waitForTimeout(400) };
  const topo = () => page.evaluate(() => document.querySelector('.modal')?.getBoundingClientRect().top ?? null);
  await nav(page, 'mais'); await page.locator('[data-action="open-feedback"]').click(); await page.waitForTimeout(400);
  await page.locator('#fb-text').fill('Texto que não pode sumir'); const y = await topo();
  await puxa(y + 8, 40); assert.equal(await topo(), y, 'puxou pouco: volta para o lugar');
  await puxa(y + 200, 200); assert.equal(await topo(), y, 'puxar pelo meio da janela não fecha');
  await puxa(y + 8, 200); assert.equal(await topo(), null); assert.equal(await page.evaluate(() => view), 'mais');
  await page.locator('[data-action="open-feedback"]').click(); assert.equal(await page.locator('#fb-text').inputValue(), 'Texto que não pode sumir');
  // Pergunta de Cancelar ou Apagar: puxar vale como Cancelar.
  await page.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; perguntar('Apagar?', 'Teste', 'Apagar').then(r => { window.resposta = r }) }); await page.waitForTimeout(400);
  await puxa(await topo() + 8, 160); assert.equal(await page.evaluate(() => window.resposta), false);
});

await test('Dupla: data posta fica sem caixa, com risco embaixo, e um toque corrige', async page => {
  await more(page, 'dupla'); const c = page.locator('#check-box .date-cell').first(), borda = () => c.evaluate(e => getComputedStyle(e).borderTopColor), sem = 'rgba(0, 0, 0, 0)';
  assert.notEqual(await borda(), sem, 'vazia tem caixa');
  await c.fill('130727'); await page.locator('#check-q').focus(); assert.equal(await c.inputValue(), '13/07/27'); assert.equal(await borda(), sem);
  assert.match(await c.evaluate(e => getComputedStyle(e).backgroundImage), /gradient/);
  await c.click(); assert.notEqual(await borda(), sem, 'no toque a caixa volta'); await page.waitForTimeout(50);
  await page.keyboard.type('140827'); await page.locator('#check-q').focus(); assert.equal(await c.inputValue(), '14/08/27');
});

await test('Seta de voltar: nas telas que abrem pelo Menu, e volta para onde a pessoa estava', async page => {
  const seta = page.locator('.topbar [data-action="voltar"]'), em = v => page.waitForFunction(x => view === x && !!document.querySelector('#app h1'), v);
  await page.evaluate(() => { state.settings.dev = true; applyPrivate({ format: 'plano-de-chao-particular', versao: 1, validades: { itens: [], produtos: [{ nome: 'Tomate', horas: 2 }] } }, 'Teste') });
  for (const v of ['plantao', 'lancamentos', 'rotas', 'tarefas', 'mais']) { await nav(page, v); assert.equal(await seta.isVisible(), false, v + ' já está na barra de baixo'); }
  const telas = await page.locator('.quick[data-view]').evaluateAll(l => l.map(x => x.dataset.view));
  assert.ok(telas.length >= 7, telas.join());
  for (const v of telas) {
    await more(page, v);
    assert.equal(await seta.isVisible(), true, 'seta em ' + v);
    await seta.click(); await em('mais');
    assert.equal(await seta.isVisible(), false);
  }
  // Mesma linha e mesmo tamanho do botão do outro lado, sem tirar o nome do meio.
  await more(page, 'validades');
  const p = await page.evaluate(() => ['.voltar', '#theme-btn', '.topo-tela'].map(s => { const r = document.querySelector('.topbar ' + s).getBoundingClientRect(); return [r.left, innerWidth - r.right, r.top, r.width, r.height].map(Math.round) }));
  assert.equal(p[0][0], p[1][1], 'mesma distância da borda'); assert.deepEqual(p[0].slice(2), p[1].slice(2)); assert.ok(Math.abs(p[2][0] - p[2][1]) <= 1, 'nome no meio: ' + p[2]);
  assert.equal(await seta.getAttribute('aria-label'), 'Voltar');
  // De onde abriu é para onde volta, com a tela na mesma altura.
  await nav(page, 'plantao');
  await page.evaluate(() => { document.querySelector('#app').insertAdjacentHTML('beforeend', '<button data-action="go" data-view="historico" id="t-ir">ir</button>') });
  await page.locator('#t-ir').click(); await em('historico'); await seta.click(); await em('plantao');
  await page.setViewportSize({ width: 360, height: 420 });
  await nav(page, 'mais');
  // O toque sai daqui mesmo: o clique do Playwright rola a página para alcançar o botão, e às vezes parava em 147.
  await page.evaluate(() => { scrollTo(0, 150); document.querySelector('.quick[data-view="historico"]').click() }); await em('historico');
  assert.equal(await page.evaluate(() => scrollY), 0, 'tela nova abre no começo');
  await seta.click(); await em('mais');
  await page.waitForFunction(() => Math.abs(scrollY - 150) < 3);
  // Dentro da Dupla, volta para a Dupla.
  await more(page, 'dupla'); await page.evaluate(() => go('quadro'));
  await seta.click(); await em('dupla'); await seta.click(); await em('mais');
  // Aberta direto pelo atalho do ícone ou por um aviso, não há para onde voltar: vai ao Menu.
  await page.goto(url + '?go=dupla'); await em('dupla');
  await seta.click(); await em('mais');
});

await test('Mudar tempo de validade: em Editar rotas e em Validades, o ? some e um padrão novo não apaga', async page => {
  const pad = v => ({ format: 'plano-de-chao-particular', versao: v,
    validades: { itens: [{ rota: 'Rota hora a hora', item: 'Molho Cheddar', validade: '2h', confirmar: 'teste' }, { rota: 'Rota hora a hora', item: 'Molho Cheddar novo', validade: '6h' }], produtos: [{ nome: 'Produto teste', horas: 0.5, onde: 'UHC', confirmar: 'x' }] } });
  await page.evaluate(x => applyPrivate(x, 'Teste'), pad(1));
  await page.evaluate(() => { go('rotas'); routeFilter = 'Rota hora a hora'; render(); });
  const vt = name => page.locator('.vt-box .compact-row', { hasText: name }).first().locator('.vt').textContent();
  assert.equal(await vt('Molho Cheddar'), '2h?');
  await page.locator('details[data-edit="Editar rotas"] > summary').click();
  await page.locator('details[data-edit="Editar rotas-itens"] > summary').click();
  const open = name => page.locator('.edit-box [data-action="rename-item"]', { hasText: name }).first().click();
  await open('Molho Cheddar');
  assert.equal(await page.locator('#modal-root h2').textContent(), 'Editar item');
  assert.equal(await page.locator('#modal-root input[name=validade]').inputValue(), '2h');
  assert.match(await page.locator('#modal-root .modal').textContent(), /A confirmar: teste/);
  await page.locator('#modal-root input[name=validade]').fill('dois');
  await page.locator('[data-action="save-rename"]').click();
  assert.match(await page.locator('#toast').textContent(), /2h, 30 min ou 3 dias/, 'tempo que não dá para entender não salva');
  await page.locator('#modal-root input[name=validade]').fill('3');
  await page.locator('[data-action="save-rename"]').click();
  assert.equal(await vt('Molho Cheddar'), '3h', 'tempo novo, sem o ?');
  // Renomear leva o tempo dele junto, mesmo que o padrão tenha outro tempo para o nome novo.
  await open('Molho Cheddar');
  await page.locator('#modal-root input[name=name]').fill('Molho Cheddar novo');
  await page.locator('[data-action="save-rename"]').click();
  assert.equal(await vt('Molho Cheddar novo'), '3h');
  // Padrão da loja numa versão nova não apaga o que ele mudou.
  await page.evaluate(x => { applyPrivate(x, 'Teste'); render() }, pad(2));
  assert.equal(await vt('Molho Cheddar novo'), '3h', 'padrão novo não apaga o tempo dele');
  // Apagar o tempo tira a validade do item.
  await open('Molho Cheddar novo');
  await page.locator('#modal-root input[name=validade]').fill('');
  await page.locator('[data-action="save-rename"]').click();
  assert.equal(await page.locator('.vt-box .compact-row', { hasText: 'Molho Cheddar novo' }).locator('.vt').count(), 0);
  // Tela Validades: tocar no produto muda o tempo.
  await more(page, 'validades');
  await page.locator('.v-row', { hasText: 'Produto teste' }).click();
  assert.equal(await page.locator('#modal-root input[name=validade]').inputValue(), '30 min');
  assert.match(await page.locator('#modal-root .modal').textContent(), /UHC/);
  await page.locator('#modal-root input[name=validade]').fill('45 min');
  await page.locator('[data-action="save-vprod"]').click();
  assert.match(await page.locator('.v-row', { hasText: 'Produto teste' }).textContent(), /45 min$/, 'tempo novo, sem o ?');
  // No celular novo, o backup traz os tempos dele.
  const m = await page.evaluate(() => mergeData({ ...state, validadesMinhas: { itens: {}, produtos: {} } }, JSON.parse(JSON.stringify(state))).validadesMinhas);
  assert.equal(m.itens['rota hora a hora|molho cheddar novo'], '');
  assert.equal(m.produtos['produto teste'], 0.75);
});

await test('Próximo trabalho (em teste): um cartão no lugar dos amarelos, com o mais atrasado primeiro', async page => {
  await page.evaluate(() => {
    const cat = periodList(shift()), x = new Date(Date.now() + 5 * 864e5), z = n => String(n).padStart(2, '0');
    state.checks[state.checkCats[0]][0].date = z(x.getDate()) + '/' + z(x.getMonth() + 1) + '/' + String(x.getFullYear()).slice(2);
    state.tasks = state.tasks.filter(t => !t.categories.includes(cat));
    ['Ambientar pães', 'Lançar desperdício', 'Relatório de tempos'].forEach((name, i) => state.tasks.push({ id: 'px-' + i, name, categories: [cat], notes: '', archived: false, doneBy: [], doneAt: {}, times: [] }));
    shift().createdAt = new Date(Date.now() - 185 * 6e4).toISOString(); state.reportSentAt = new Date(Date.now() - 65 * 6e4).toISOString();
    state.settings.proximo = true; save(); go('plantao');
  });
  const card = page.locator('.prox'), amarelos = page.locator('#avisos-slot > section > .av-row:not(.is-red)');
  assert.equal(await card.count(), 0, 'Sem o modo Desenvolvedor, a chave não vale'); assert.equal(await amarelos.count(), 2);
  await page.evaluate(() => { state.settings.dev = true; state.settings.proximo = false; save(); go('desenvolvedor') });
  await page.locator('[data-action="prox-liga"]').click(); assert.equal((await data(page)).settings.proximo, true);
  await page.evaluate(() => go('plantao'));
  assert.equal(await amarelos.count(), 0, 'O cartão entra no lugar dos amarelos'); assert.equal(await page.locator('#avisos-slot .av-row.is-red').count(), 1, 'O vermelho continua');
  assert.equal(await page.evaluate(() => !!(document.querySelector('.now-tiles').compareDocumentPosition(document.querySelector('.prox')) & 4)), true, 'Fica embaixo dos três quadros');
  assert.equal(await card.locator('h2').textContent(), 'Lançar desperdício'); assert.match(await card.locator('.prox-tag').textContent(), /^Atrasado 1 h 5 min$/);
  await card.locator('summary').click(); assert.deepEqual(await card.locator('.av-row b').allTextContents(), ['Relatório de tempos', 'Ambientar pães']);
  await card.locator('.button.primary').click(); assert.equal(await page.evaluate(() => view), 'lancamentos', 'Começar abre a tela do trabalho');
  await page.evaluate(() => go('plantao')); await card.locator('.button', { hasText: 'Já fiz' }).click();
  assert.equal(await card.locator('h2').textContent(), 'Relatório de tempos'); assert.equal(await card.locator('.prox-tag').textContent(), 'Atrasado 5 min'); assert.match(await card.locator('p').textContent(), /^Última às \d\d:\d\d$/);
  await page.locator('[data-action="undo"]').click(); assert.equal(await card.locator('h2').textContent(), 'Lançar desperdício', 'Desfazer traz de volta');
  await page.evaluate(() => { state.tasks.forEach(t => { if (/^px-[12]/.test(t.id)) { (t.doneBy = [shift().id]); t.doneAt = { [shift().id]: new Date().toISOString() } } }); save(); render() });
  assert.equal(await card.locator('h2').textContent(), 'Ambientar pães'); assert.equal(await card.locator('.prox-tag').textContent(), 'Próximo trabalho');
  await card.locator('.button', { hasText: 'Já fiz' }).click(); assert.equal(await card.count(), 0, 'Tudo feito: o cartão some');
});

await test('Avisos por turno: Diurno e Noturno têm listas próprias, sem misturar', async page => {
  const d = await data(page);
  const list = c => d.tasks.filter(t => t.categories.includes(c)).map(t => t.name);
  assert.deepEqual(list('Diurno'), ['Rota de validades', 'Estocagem']);
  assert.deepEqual(list('Noturno'), ['Rota de validades', 'Estocagem', 'Ambientar pães (se necessário)', 'Atualizar Tabela Chart', 'Relatório de tempos']);
  const r = await page.evaluate(() => { const sh = shift(); sh.period = 'dia'; return [periodList(sh), shiftNotices(sh).map(n => n.t)]; });
  assert.equal(r[0], 'Diurno');
  assert.ok(!r[1].includes('Check-list') && !r[1].includes('Ambientar pães (se necessário)'), 'Diurno não mostra itens do Noturno');
});

await test('Dados danificados ganham uma cópia antes de recomeçar', async page => {
  await page.evaluate(k => localStorage.setItem(k, '{quebrado'), KEY);
  await page.reload();
  const copies = await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes(':recuperar-')).map(k => localStorage.getItem(k)));
  assert.deepEqual(copies, ['{quebrado']);
}, );

await test('Histórico: tocar no plantão mostra o resumo e as opções', async page => {
  await more(page, 'historico');
  await page.locator('[data-action="hist-open"]').first().click();
  assert.deepEqual((await page.locator('.modal .hist-acts .button').allTextContents()).map(x => x.trim()), ['Ir para o plantão', 'Editar', 'Excluir']);
});

await test('Dupla › Editar lista: item novo, categoria nova e loja nova, sem perder o quadro da outra loja', async page => {
  await more(page, 'dupla');
  const abre = async k => { const d = page.locator(`details[data-edit="${k}"]`); if (!(await d.evaluate(e => e.open))) await d.locator(':scope > summary').click(); await page.waitForTimeout(300) };
  await abre('Editar lista');
  await page.locator('[name=checkName]').fill('Item do teste');
  await page.locator('[data-action="add-check-batch"]').click();
  assert.ok(await page.evaluate(() => state.checks[checkFilter].some(x => x.name === 'Item do teste')), 'entrou na lista aberta');
  await abre('Editar lista-cats');
  await page.locator('[data-action="add-check-category"]').click();
  await page.locator('#modal-root [name=category]').fill('Balcão gelado');
  await page.locator('[data-action="save-category"]').click();
  await page.waitForFunction(() => state.checkCats.includes('Balcão gelado'));
  await abre('lojas');
  assert.equal(await page.locator('[data-loja]').count(), 0, 'com uma loja só, não há o que escolher');
  await page.locator('[data-action="new-loja"]').click();
  await page.locator('#modal-root [name=loja]').fill('Loja de lá');
  await page.locator('[data-action="save-loja"]').click();
  await page.waitForFunction(() => lojaDe().atual === 'Loja de lá');
  assert.ok(await page.evaluate(() => state.checkCats.every(c => !(state.checks[c] || []).length)), 'loja nova começa vazia');
  await page.locator('[data-loja]').selectOption({ index: await page.evaluate(() => lojaNomes().findIndex(n => n !== lojaDe().atual)) });
  await page.waitForFunction(() => lojaDe().atual !== 'Loja de lá');
  assert.ok(await page.evaluate(() => Object.values(state.checks).flat().some(x => x.name === 'Item do teste')), 'o quadro da primeira loja volta inteiro');
});

await test('Dupla: Passar a limpo na ordem do quadro, vermelho no prazo escolhido, linha da vez avança', async page => {
  await page.evaluate(() => {
    const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return dateBR(x.toISOString().slice(0, 10)); };
    state.checks['Estoque seco'] = [['a', 'Arroz', 200], ['b', 'Azeite', 40], ['c', 'Biju', 5]].map(([id, name, n]) => ({ id, name, date: d(n), done: false }));
    save();
  });
  await more(page, 'dupla');
  await page.locator('[data-action="limpo-open"]').click();
  const linhas = page.locator('.limpo-row');
  assert.deepEqual(await linhas.locator('span').allTextContents(), ['Arroz', 'Azeite', 'Biju']);
  const vermelhos = () => page.locator('.limpo-row.is-red span').allTextContents();
  assert.deepEqual(await vermelhos(), ['Biju'], 'padrão: até 30 dias');
  await page.locator('[data-warn-days]').fill('60');
  await page.locator('[data-warn-days]').blur();
  assert.deepEqual(await vermelhos(), ['Azeite', 'Biju'], 'até 60 dias');
  await linhas.nth(0).click();
  assert.equal(await page.locator('.limpo-row.is-now span').textContent(), 'Azeite', 'tocar na linha da vez avança');
  await linhas.nth(2).click();
  assert.equal(await page.locator('.limpo-row.is-now span').textContent(), 'Biju', 'tocar em outra pula para ela');
  await linhas.nth(2).click();
  await page.locator('[data-action="limpo-next"]').click();
  assert.match(await page.locator('.cat-pick summary').textContent(), /resfriados/);
});

// Voz de mentira: guarda o que o celular falaria. `muda` é o celular sem voz, que nunca começa a falar.
const comDitado = async (page, muda = false) => {
  await page.addInitScript(muda => {
    window.__ditas = [];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    let atual = null;
    const s = { speaking: false, pending: false, cancel() { this.speaking = false; const u = atual; atual = null; setTimeout(() => u?.onerror?.({ error: 'canceled' }), 5); }, speak(u) { this.speaking = true; if (muda) return; atual = u; window.__ditas.push(u.text); setTimeout(() => { if (atual === u) u.onstart?.(); }, 5); setTimeout(() => { if (atual === u) { atual = null; this.speaking = false; u.onend?.(); } }, 40); } };
    Object.defineProperty(window, 'speechSynthesis', { value: s, configurable: true });
  }, muda);
  await page.reload();
  await page.evaluate(() => {
    const d = n => { const x = new Date(refToday() + 'T12:00:00'); x.setDate(x.getDate() + n); return dateBR(iso(x)); };
    state.checkCats.forEach(c => { state.checks[c] = []; });
    state.checks['Estoque seco'] = [['a', 'MOLHO TASTY', d(200)], ['b', 'Picles', d(5)], ['c', 'Biju', '']].map(([id, name, date]) => ({ id, name, date, done: false }));
    state.checks['Câmara de resfriados'] = [{ id: 'd', name: 'Leite', date: d(-2), done: false }];
    state.settings.ditado = 'normal';
    DITA_RITMO.normal.espera = 150;
    checkFilter = 'Estoque seco'; save(); go('dupla');
  });
};
const ditas = page => page.evaluate(() => window.__ditas);
const frase = (page, id) => page.evaluate(id => { const x = Object.values(state.checks).flat().find(y => y.id === id), [d, m, a] = x.date.split('/').map(Number); return d + ' do ' + m + ' de ' + a; }, id);

await test('Ditado: a Dupla dita produto e data duas vezes, na ordem, e segue para a próxima lista', async page => {
  await comDitado(page);
  await page.evaluate(() => go('plantao'));
  assert.equal(await page.locator('[data-action="dita-abre"]').count(), 0, 'o botão não fica no Plantão');
  await page.evaluate(() => go('dupla'));
  await page.locator('[data-action="dita-abre"]').click();
  await page.locator('.dita-vez', { hasText: 'Fim de Estoque seco' }).waitFor();
  const a = 'Molho tasty, ' + await frase(page, 'a'), b = 'Picles, ' + await frase(page, 'b') + ', vermelho';
  assert.deepEqual(await ditas(page), ['Estoque seco. ' + a, a, b, b, 'Biju, sem data', 'Fim de Estoque seco']);
  await page.locator('.dita-bar [data-action="limpo-next"]').click();
  await page.locator('.dita-vez', { hasText: 'Fim de Câmara de resfriados' }).waitFor();
  assert.ok((await ditas(page)).includes('Câmara de resfriados. Leite, ' + await frase(page, 'd') + ', vencido'));
  await page.locator('[data-action="dita-para"]').click();
  assert.equal(await page.evaluate(() => dita), null);
});

await test('Ditado: Pausar segura, Próximo e Repetir falam uma vez, e sair da tela cala', async page => {
  await comDitado(page);
  await page.evaluate(() => { DITA_RITMO.normal.espera = 400; });
  await page.locator('[data-action="dita-abre"]').click();
  await page.locator('[data-action="dita-pausa"]').click();
  await page.waitForTimeout(700);
  const n = (await ditas(page)).length;
  assert.equal(n, 1, 'pausado não segue');
  await page.locator('[data-action="dita-proximo"]').click();
  await page.waitForTimeout(700);
  assert.match((await ditas(page)).at(-1), /^Picles/);
  await page.locator('[data-action="dita-repete"]').click();
  await page.waitForTimeout(700);
  assert.equal((await ditas(page)).length, n + 2, 'uma fala por toque');
  await page.locator('.limpo-row').nth(0).click();
  await page.waitForTimeout(300);
  assert.match((await ditas(page)).at(-1), /^Molho tasty/, 'tocar na linha dita aquela linha');
  await page.locator('[data-action="dita-pausa"]').click();
  await page.evaluate(() => go('plantao'));
  await page.waitForTimeout(100);
  const m = (await ditas(page)).length;
  await page.waitForTimeout(900);
  assert.equal((await ditas(page)).length, m, 'fora da tela não fala');
  assert.equal(await page.evaluate(() => dita), null);
});

await test('Ditado: celular sem voz avisa em vez de andar calado', async page => {
  await comDitado(page, true);
  await page.locator('[data-action="dita-abre"]').click();
  await page.locator('#toast.show', { hasText: 'O celular não falou' }).waitFor({ timeout: 9000 });
  assert.equal(await page.evaluate(() => dita), null);
  assert.equal(await page.locator('.limpo-row.is-now span').textContent(), 'Molho tasty', 'não pulou item');
});

await test('Pergunta do app: Cancelar não apaga nada', async page => {
  const r = page.evaluate(() => perguntar('Apagar?', 'Teste', 'Apagar'));
  await page.locator('.modal [data-action="ask-no"]').click();
  assert.equal(await r, false);
  assert.equal(await page.locator('.modal').count(), 0);
});

await test('Uso do app: conta só telas e botões, nada do que foi digitado', async page => {
  await nav(page, 'rotas');
  await nav(page, 'tarefas');
  const txt = await page.evaluate(() => usoTexto());
  assert.match(txt, /\nUSO1;\d{4}-\d\d-\d\d;/);
  assert.match(txt, /rotas=\d+\.\d+/);
  assert.match(txt.split('USO1;')[1], /^[\w.;,=|-]+$/, 'só códigos, sem texto da pessoa');
  await nav(page, 'mais');
  for (let i = 0; i < 7; i++) await page.locator('[data-action="dev-tap"]').click();
  await page.evaluate(() => go('desenvolvedor'));
  assert.equal(await page.locator('details[data-edit="cfg-uso"]').count(), 1, 'Uso do app fica aqui');
  await page.locator('details[data-edit="cfg-uso"] > summary').click();
  for (const [aba, tem] of [['Botões', /Use o app|em |Trocar|Menu|toques/], ['Sem uso', /Lanterna/], ['Equipe', /Somar/], ['Telas', /Rotas/]]) {
    await page.locator('[data-action="uso-aba"][data-filter="' + aba + '"]').click();
    assert.match(await page.locator('details[data-edit="cfg-uso"]').textContent(), tem, 'aba ' + aba);
  }
  assert.ok(await page.locator('[data-action="uso-enviar"]').isVisible(), 'a caixa continua aberta ao trocar de aba');
  await page.locator('details[data-edit="dev-ap"] > summary').click();
  await page.waitForFunction(() => document.querySelectorAll('details[data-edit="dev-ap"] .uso-row').length > 15);
  await page.evaluate(() => { logError('erro de teste'); navigator.share = async d => { window.__ap = d.text } });
  await page.locator('[data-action="ap-enviar"]').click();
  const ap = await page.evaluate(() => window.__ap);
  assert.match(ap, /APARELHO1\nVersão: v\d+\.\d\d \(\d+\)\nCelular: /);
  assert.match(ap, /Tempo para abrir: \d+,\d s/);
  assert.match(ap, /Erro: erro de teste/);
  await page.evaluate(() => go('config'));
  assert.equal(await page.locator('details[data-edit="cfg-uso"]').count(), 0, 'Uso do app saiu de Configurações');
});

await test('Remover categoria de rota leva os itens dela e dá para desfazer', async page => {
  await nav(page, 'rotas');
  await page.locator('details[data-edit="Editar rotas"] > summary').click();
  await page.locator('details[data-edit="Editar rotas-cats"] > summary').click();
  await page.locator('[data-action="edit-route-category"]').first().click();
  const cat = await page.locator('.modal [data-action="delete-category"][data-type="route"]').getAttribute('data-category');
  const before = await data(page);
  const only = before.routes.filter(r => r.categories.length === 1 && r.categories[0] === cat).length;
  await page.locator('.modal [data-action="delete-category"][data-type="route"]').click();
  await askYes(page);
  assert.equal(await page.locator('.modal').count(), 0, 'janela fecha');
  const after = await data(page);
  assert.ok(!after.routeCats.includes(cat));
  assert.equal(after.routes.length, before.routes.length - only);
  assert.ok(after.routes.every(r => !r.categories.includes(cat)));
  await page.locator('[data-action="undo"]').click();
  assert.equal((await data(page)).routes.length, before.routes.length);
});

await test('Com animações ligadas, tocar em + ou marcar não repete a animação da tela', async page => {
  const views = () => page.evaluate(() => document.getAnimations().filter(a => a.animationName === 'viewIn').length);
  await nav(page, 'lancamentos');
  await page.locator('details.edit-box > summary').first().click();
  await page.waitForTimeout(700);
  await page.locator('[data-action="pq-plus"]').first().click();
  assert.equal(await views(), 0, 'a tela piscou ao tocar em +');
  await nav(page, 'rotas');
  await page.waitForTimeout(700);
  await page.locator('#app .check').first().click();
  assert.equal(await views(), 0, 'a tela piscou ao marcar');
});

await test('A área de toque para marcar tem 44 px e marca uma vez só', async page => {
  for (const v of ['rotas', 'tarefas']) {
    await nav(page, v);
    const id = await page.locator('.compact-row .check').first().getAttribute('data-id');
    const hit = page.locator(`.check-hit:has(.check[data-id="${id}"])`);
    const box = await hit.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `área ${box.width}x${box.height}`);
    await page.mouse.click(box.x + 3, box.y + 3);
    await page.waitForTimeout(120); // a linha muda na hora; o resto da tela é redesenhado logo depois
    assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), true, v + ': marcar pela borda');
    const b2 = await hit.boundingBox();
    await page.mouse.click(b2.x + b2.width - 3, b2.y + b2.height - 3);
    assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), false, v + ': desmarcar pela borda');
  }
});

// Foto pequena de verdade (JPEG 1x1) para os testes de fotos.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const addPhotos = async (page, n) => {
  await more(page, 'fotos');
  await page.locator('input.photo-capture').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: `f${i}.jpg`, mimeType: 'image/jpeg', buffer: JPEG })));
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length >= 1, KEY);
};
const lastToast = page => page.locator('#toast').textContent();

await test('Compartilhar: foto que sumiu do aparelho é avisada e não fica marcada como enviada', async page => {
  await addPhotos(page, 2);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
  const gone = (await data(page)).photos[0].id;
  await page.evaluate(id => new Promise(r => { const q = indexedDB.open('plano-de-chao-fotos', 1); q.onsuccess = () => { const t = q.result.transaction('photos', 'readwrite'); t.objectStore('photos').delete(id); t.oncomplete = r; }; }), gone);
  await page.locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).some(p => p.sharedAt), KEY);
  const ph = (await data(page)).photos;
  assert.ok(!ph.find(p => p.id === gone).sharedAt, 'a foto que sumiu não pode ficar como enviada');
  assert.match(await lastToast(page), /não encontrada/);
});

await test('Relatório: se o compartilhar falhar, o texto é copiado e avisa', async page => {
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('x', 'NotAllowedError'); }; navigator.clipboard.writeText = async t => { window.__copied = t; }; });
  await more(page, 'relatorios');
  await page.locator('[data-action="share-report"]').click();
  await page.waitForFunction(() => window.__copied);
  assert.match(await lastToast(page), /copiado/i);
});

await test('Sem espaço para a foto: avisa e não enche os dados do app', async page => {
  await page.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('cheio', 'QuotaExceededError'); }; });
  await more(page, 'fotos');
  await page.locator('input.photo-capture').setInputFiles([{ name: 'f.jpg', mimeType: 'image/jpeg', buffer: JPEG }]);
  await page.locator('#toast', { hasText: /espaço/ }).waitFor();
  const d = await data(page);
  assert.ok(!(d.photos || []).some(p => p.data), 'foto não pode ir para os dados do app');
});

await test('Vibração: marcar e + vibram, e o botão em Configurações desliga', async page => {
  await page.evaluate(() => { window.__v = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => (window.__v.push(p), true) }); });
  const v = () => page.evaluate(() => window.__v);
  await nav(page, 'rotas');
  const id = await page.locator('[data-action="toggle-route"]').first().getAttribute('data-id');
  await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  assert.deepEqual(await v(), [60]);
  await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  assert.deepEqual(await v(), [60], 'desmarcar não vibra');
  await nav(page, 'lancamentos');
  const plus = page.locator('[data-action="pq-plus"]').first();
  await plus.click();
  assert.deepEqual(await v(), [60, 30]);
  await more(page, 'config');
  assert.equal(await page.locator('[data-action="toggle-haptics"]').isVisible(), false, 'caixa começa fechada');
  await page.locator('details[data-edit="cfg-tq"] summary').click();
  await page.locator('[data-action="toggle-haptics"]').click();
  assert.equal((await data(page)).settings.haptics, false);
  await nav(page, 'lancamentos');
  await page.locator('[data-action="pq-plus"]').first().click();
  assert.deepEqual(await v(), [60, 30], 'desligado não vibra');
  await more(page, 'config');
  await page.locator('[data-action="test-haptics"]').click();
  assert.deepEqual((await v()).at(-1), [200, 100, 200], 'testar vibra mesmo desligado');
});

await test('Lista completa: painel embaixo com Foto, Compartilhar e Salvar, que grava a rodada', async page => {
  await nav(page, 'rotas');
  assert.equal(await page.locator('.progline [data-action="order-toggle"]').count(), 1);
  assert.equal(await page.locator('.done-sheet').count(), 0);
  const ids = await page.locator('[data-action="toggle-route"]').evaluateAll(l => l.map(e => e.dataset.id));
  for (const id of ids) await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  await page.locator('.done-sheet').waitFor();
  const box = await page.locator('.done-sheet').boundingBox();
  assert.ok(box.y > 400, 'painel fica embaixo, perto do dedo');
  assert.equal(await page.locator('.done-sheet [data-action="share-photos"][data-context="Rotas"]').count(), 1);
  await page.locator(`[data-action="toggle-route"][data-id="${ids[0]}"]`).click();
  await page.locator('.done-sheet').waitFor({ state: 'detached', timeout: 2000 });
  await page.locator(`[data-action="toggle-route"][data-id="${ids[0]}"]`).click();
  await page.locator('.done-sheet [data-action="save-round"]').click();
  assert.equal(await page.locator('.round-card').count(), 1, 'rodada salva');
  assert.equal(await page.locator('.check[data-action="toggle-route"]:checked').count(), 0, 'checks zerados');
  assert.equal(await page.locator('.done-sheet').count(), 0);
});

await test('Ordenar arrastando: levar o 1º item da rota para 3º e voltar com o teclado', async page => {
  await nav(page, 'rotas');
  await page.locator('.progline [data-action="order-toggle"]').click();
  const ids = await page.locator('.order-row[data-move="move-item"]').evaluateAll(l => l.map(e => e.dataset.id));
  await dragRow(page, `.order-row[data-id="${ids[0]}"]`, 2);
  let now = await page.locator('.order-row[data-move="move-item"]').evaluateAll(l => l.map(e => e.dataset.id));
  assert.deepEqual(now.slice(0, 3), [ids[1], ids[2], ids[0]]);
  const d = await data(page);
  assert.ok(d.routes.findIndex(r => r.id === ids[0]) > d.routes.findIndex(r => r.id === ids[2]), 'ficou salvo');
  await page.locator(`.order-row[data-id="${ids[0]}"] .drag-h`).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  now = await page.locator('.order-row[data-move="move-item"]').evaluateAll(l => l.map(e => e.dataset.id));
  assert.deepEqual(now.slice(0, 3), ids.slice(0, 3));
});

await test('Desfazer não apaga o que foi mudado depois', async page => {
  await nav(page, 'rotas');
  await page.locator('.check[data-action="toggle-route"]').first().click();
  await page.locator('[data-action="clear-rounds"]').click();
  await page.locator('[data-action="confirm-clear"]').click();
  await page.locator('.check[data-action="toggle-route"]').nth(1).click();
  await page.locator('[data-action="undo"]').click();
  assert.equal(await page.locator('.round-card').count(), 1, 'a rodada continua gravada');
  assert.match(await lastToast(page), /Não deu para desfazer/);
});

await test('Cada check de rota guarda a hora, sem mostrar embaixo do item (a linha não cresce)', async page => {
  await nav(page, 'rotas');
  const first = page.locator('.check[data-action="toggle-route"]').first(), id = await first.getAttribute('data-id');
  const row = page.locator(`[data-id="${id}"]`).first().locator('xpath=ancestor::*[contains(@class,"compact-row")][1]');
  const h0 = (await row.boundingBox()).height;
  await first.click();
  const r = (await data(page)).routes.find(x => x.id === id);
  assert.ok(Object.values(r.checkedAt || {})[0], 'hora salva');
  assert.equal(await page.locator('#app .chk-time').count(), 0, 'sem a hora na linha');
  await page.waitForTimeout(500);
  assert.ok(Math.abs((await row.boundingBox()).height - h0) < 1, 'a linha marcada tem a mesma altura');
});

await test('Tarefa com horários vira uma linha por rodada e marca cada uma', async page => {
  const id = await page.evaluate(() => { const t = state.tasks[0]; t.times = ['10:00', '15:00']; taskFilter = t.categories[0]; save(); render(); return t.id; });
  await nav(page, 'tarefas');
  const rows = page.locator(`.check[data-action="toggle-task"][data-id="${id}"]`);
  assert.equal(await rows.count(), 2);
  await page.locator(`.check[data-action="toggle-task"][data-id="${id}"][data-time="10:00"]`).click();
  const t = (await data(page)).tasks.find(x => x.id === id);
  assert.ok((t.doneBy || []).some(k => k.endsWith('@10:00')), 'rodada das 10:00 marcada');
  assert.ok(!(t.doneBy || []).some(k => k.endsWith('@15:00')), 'a das 15:00 continua aberta');
  assert.match(await page.locator('.task-time').first().textContent(), /1ª rodada · 10:00/);
});

await test('Pico que passa da meia-noite não aparece como encerrado', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T22:00:00'));
  await page.evaluate(() => { Object.keys(shift().areas).forEach(a => shift().areas[a].peak = ''); shift().areas[Object.keys(shift().areas)[0]].peak = '01 - 02'; save(); render(); });
  assert.match(await page.locator('.pq-row.is-next').textContent(), /em 3h01 - 02/);
  assert.doesNotMatch(await page.locator('.now-card').textContent(), /encerrad/);
});

await test('Erro do app entra no Relatar problema', async page => {
  const mandou = await servidorFalso(page); await nav(page, 'mais');
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'teste-erro' })));
  await page.locator('[data-action="open-feedback"]').click(); await page.locator('#fb-text').fill('x'); await page.locator('[data-action="fb-envia"]').click();
  await page.locator('.modal').waitFor({ state: 'detached' });
  assert.match(mandou[0][1].erros[0].msg, /teste-erro/);
});

// Pedido do dono (25/12): "muita coisa, muito save e muito botão". Fica a situação numa linha e o resto em caixas fechadas.
await test('Dados e backup: a situação numa linha, três caixas fechadas e nenhum botão à mostra', async page => {
  const ve = sel => page.locator('#app ' + sel).evaluateAll(l => l.filter(x => x.checkVisibility()).map(x => x.innerText.trim().replace(/\n+/g, ' · '))), abertas = () => page.locator('#app details[open]').count();
  await more(page, 'backup'); assert.deepEqual(await ve('.button'), ['Ligar a cópia no servidor'], 'Sem a cópia ligada, só o botão que resolve'); assert.equal(await abertas(), 0);
  await page.evaluate(() => { cpPoe({ mestre: 'a'.repeat(43), cred: 'x', celular: 'b'.repeat(22), em: Date.now(), marca: 'z', peso: 63000 }); cpTentou = Date.now(); trashIt({ id: 'z1', name: 'Tarefa excluída', categories: ['Tarefas'] }, 'task'); state.photos.push({ id: 'f1', context: 'Geral' }); save(); render() });
  assert.deepEqual(await ve('.button, .quick, input'), []); assert.deepEqual(await ve('summary'), [await page.evaluate(() => 'Backup em dia · No servidor · hoje, ' + timeBR(cpLe().em)), 'Cópia em arquivo', 'Trazer de volta', 'Apagar dados']);
  assert.ok(await page.locator('#app').evaluate(x => x.lastElementChild.getBoundingClientRect().bottom < document.querySelector('.bottom-nav').getBoundingClientRect().top), 'cabe na tela do Moto sem rolar');
  // Cada caixa com o que é dela. A linha das fotos só existe se há fotos.
  for (const d of await page.locator('#app details').all()) await d.locator('summary').click();
  assert.deepEqual(await ve('.button'), ['Desligar', 'Guardar agora', 'Apagar tudo deste celular']);
  assert.deepEqual(await ve('.quick'), ['Mandar para Drive ou WhatsApp', 'Salvar no celular', 'Baixar as fotos · não vão no arquivo', 'Do servidor', 'De um arquivo', 'Excluídos nos últimos 7 dias · 1']);
  await page.evaluate(() => { state.photos = []; state.trash = []; save(); render() }); assert.deepEqual(await ve('.quick'), ['Mandar para Drive ou WhatsApp', 'Salvar no celular', 'Do servidor', 'De um arquivo', 'Excluídos nos últimos 7 dias']);
  assert.equal(await page.locator('.perm-row').count(), 0, 'Permissões ficam em Configurações');
  // A caixa do arquivo abre a escolha do celular.
  const [escolhe] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.quick', { hasText: 'De um arquivo' }).click()]); assert.equal(escolhe.isMultiple(), false);
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-pm"] summary').click();
  await page.waitForFunction(() => document.querySelector('[data-perm-state]')?.textContent !== '…');
  assert.equal(await page.locator('.perm-row').count(), 4, 'Câmera, Notificações, Downloads e Som');
  await page.locator('[data-action="perm-help"][data-perm="sound"]').click();
  assert.match(await page.locator('.modal h2').textContent(), /Som/);
});

await test('Mais: Relatórios no Turno e Relatar problema num lugar só', async page => {
  await nav(page, 'mais');
  assert.equal(await page.locator('.mais-group[aria-label="Turno"] [data-view="relatorios"]').count(), 1);
  assert.equal(await page.locator('.mais-group[aria-label="Registros"] [data-view="fotos"]').count(), 1, 'Fotos em Registros');
  assert.equal(await page.locator('.mais-group[aria-label="App"] a.quick[href="sobre.html"]').count(), 1, 'Sobre o app em Mais');
  await page.locator('.quick[data-view="config"]').click();
  assert.equal(await page.locator('[data-action="open-feedback"]').count(), 0, 'não repete em Configurações');
  assert.equal(await page.locator('a[href="sobre.html"]').count(), 0, 'Sobre não repete em Configurações');
  await nav(page, 'mais');
  await page.locator('[data-action="open-feedback"]').click();
  // Pedido do dono (25/12): sem WhatsApp e limpa. Só a escolha, a caixa de texto, um botão e uma linha.
  const cada = sel => page.locator('.modal ' + sel).evaluateAll(l => l.map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] })), larg = await page.locator('.modal form').evaluate(x => x.clientWidth);
  assert.deepEqual(await page.locator('.modal button').allTextContents(), ['', 'Problema', 'Ideia', 'Enviar']); assert.doesNotMatch(await page.locator('.modal').innerText(), /whats/i);
  const [[p, ph], [i, ih]] = await cada('.seg-btn'); assert.ok(Math.abs(p - i) <= 1 && ph === ih && ph <= 48, 'as duas opções iguais e baixas'); assert.equal(await page.locator('.modal input').count(), 0, 'sem bolinha de escolher');
  const [[t, th]] = await cada('#fb-text'); assert.ok(t >= larg - 1 && th >= 120, 'cabe o que a pessoa vai contar'); assert.equal(await page.locator('#fb-text').evaluate(x => getComputedStyle(x).resize), 'none', 'sem a alça no canto');
  const [[e]] = await cada('[data-action="fb-envia"]'); assert.ok(e >= larg - 1, 'botão sozinho na largura toda');
  // A pergunta muda com a escolha, e o que já foi escrito fica.
  assert.match(await page.locator('#fb-text').getAttribute('placeholder'), /aconteceu/); await page.locator('#fb-text').fill('Teste do relato'); await page.locator('.modal .seg-btn', { hasText: 'Ideia' }).click();
  assert.match(await page.locator('#fb-text').getAttribute('placeholder'), /quer/); assert.equal(await page.locator('#fb-text').inputValue(), 'Teste do relato'); assert.deepEqual(await page.locator('.modal .seg-btn').evaluateAll(l => l.map(x => [x.classList.contains('is-active'), x.getAttribute('aria-checked')])), [[false, 'false'], [true, 'true']]);
});

await test('Backup: salvar no celular guarda o arquivo e a situação avisa que a cópia é só dali', async page => {
  await Promise.all([page.waitForEvent('download'), noBackup(page, 'bk-arq', 'download-backup')]);
  assert.equal((await data(page)).settings.lastBackupWhere, 'celular');
  assert.match(await page.locator('.upd-card').textContent(), /Cópia só no celular/);
});

await test('Backup: a cópia no servidor é um dos tipos e conta como backup em dia', async page => {
  const selo = async () => (await page.locator('.upd-card .upd-main').innerText()).replace(/\n+/g, ' · '), limao = () => page.locator('#app .button.primary').allInnerTexts(), menu = async () => /has-dot/.test(await page.locator('.nav-item[data-view="mais"]').getAttribute('class'));
  const poe = (dias, peso = 63000, erro = '') => page.evaluate(([dias, peso, erro]) => { cpPoe({ mestre: 'a'.repeat(43), cred: 'x', celular: 'b'.repeat(22), em: Date.now() - dias * 864e5, marca: 'z', peso }); cpErro = erro; cpTentou = Date.now(); render() }, [dias, peso, erro]);
  const plantao = async () => { await nav(page, 'plantao'); const n = await page.locator('#app', { hasText: 'Fazer backup' }).count(); await more(page, 'backup'); return n };
  await page.evaluate(() => { if (!state.shifts.length) { state.shifts.push({ id: 'bk', date: diaLoja(), period: 'dia', areas: {}, createdAt: now() }); state.currentShiftId = 'bk' } state.settings.lastBackup = null; save(); }); await more(page, 'backup');
  // Desligada: um botão principal só, o que resolve de vez.
  assert.equal(await selo(), 'Sem backup · Seus dados estão só neste celular'); assert.deepEqual(await limao(), ['Ligar a cópia no servidor']); assert.equal(await menu(), true); assert.equal(await plantao(), 1);
  await poe(0, 0); assert.equal(await selo(), 'Cópia ligada · Ainda não guardou nada', 'A primeira ainda não foi');
  await poe(0); assert.match(await selo(), /^Backup em dia · No servidor · hoje, \d\d:\d\d$/); assert.deepEqual(await limao(), [], 'Tudo certo: nada pede atenção'); assert.equal(await menu(), false); assert.equal(await plantao(), 0, 'Não cobra backup de quem já tem');
  // Nada mudou há dias: continua em dia. Se está dando erro ou sem internet, avisa.
  await poe(9); assert.equal(await selo(), await page.evaluate(() => 'Backup em dia · No servidor · ' + dateTimeBR(Date.now() - 9 * 864e5))); assert.equal(await plantao(), 0);
  await poe(3, 63000, 'internet'); assert.match(await selo(), /Backup em dia/, 'Erro de hoje não assusta'); await poe(9, 63000, 'servidor'); assert.match(await selo(), /Backup atrasado/); assert.equal(await menu(), true); assert.equal(await plantao(), 1);
  // Cópia que não cabe mais no servidor não vai sozinha nunca mais: avisa logo, sem esperar os 7 dias.
  await poe(1, 63000, 'grande'); assert.match(await selo(), /^Cópia parada · .*Use a cópia em arquivo/);
  // Arquivo mais novo, só no celular: a do servidor continua valendo.
  await poe(1); await page.evaluate(() => { state.settings.lastBackup = now(); state.settings.lastBackupWhere = 'celular'; save(); render() }); assert.match(await selo(), /Backup em dia/);
  await page.evaluate(() => { cpPoe(null); cpErro = ''; render() }); assert.match(await selo(), /Cópia só no celular/);
  // Saiu do Desenvolvedor.
  await page.evaluate(() => { state.settings.dev = true; save(); go('desenvolvedor') }); assert.equal(await page.locator('[data-action^="cp-"]').count(), 0);
});

await test('Backup restaurado num celular novo traz rotas, tarefas e ordem', async page => {
  await nav(page, 'rotas');
  await page.locator('.check[data-action="toggle-route"]').first().click();
  await page.evaluate(() => { state.tasks.push({ ...state.tasks[0], id: 'do-backup', name: 'Tarefa do backup', doneBy: [], times: ['10:00'] }); save(); });
  const before = await data(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), noBackup(page, 'bk-arq', 'download-backup')]);
  const buffer = Buffer.from(await (await dl.createReadStream()).toArray().then(c => Buffer.concat(c)));
  const other = await fresh();
  try {
    await more(other.page, 'backup');
    await other.page.locator('#import-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
    await other.page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Backup restaurado'));
    const after = await data(other.page);
    assert.deepEqual(after.routes.map(r => r.id), before.routes.map(r => r.id), 'mesmas rotas na mesma ordem');
    assert.ok(after.tasks.some(t => t.name === 'Tarefa do backup' && t.times?.[0] === '10:00'), 'tarefa nova veio junto, com horário');
    assert.equal(after.shifts.length >= 1, true);
    assert.deepEqual(other.errors, []);
  } finally { await other.ctx.close(); }
});

// Arquivo de backup igual ao que o app cria, a partir do celular `page`.
const fazBackup = async page => { const t = await page.evaluate(() => JSON.stringify({ format: 'plano-de-chao-backup', createdAt: now(), data: { ...state, photos: [], photoTrash: [] } })); return { name: 'backup.txt', mimeType: 'text/plain', buffer: Buffer.from(t) } };
const restaura = async (page, file) => { await more(page, 'backup'); await page.evaluate(() => { document.querySelector('#toast').textContent = '' }); await page.locator('#import-file').setInputFiles(file); await page.waitForFunction(() => /restaurado/.test(document.querySelector('#toast')?.textContent || '')); };

// O celular do backup já tem o padrão da loja, como todo celular de verdade. Sem isso, ele entraria de novo 0,6 s depois de restaurar, e o recado dele podia cobrir o "Backup restaurado" antes de o teste ver.
await test('Backup em celular sem uso: fica igual ao do arquivo, com configurações, textos e lojas', Object.assign(async page => {
  await page.waitForFunction(() => state.settings.padraoLoja);
  await page.evaluate(() => {
    Object.assign(state.settings, { theme: 'dark', warnDays: 12, labor: { Cozinha: [[10, 1], [null, 2]] }, remindHourlyMin: 20 });
    state.shareMsgs = { 'Rotas|Cozinha': 'Texto dele' }; lojaDe().atual = 'Loja A'; state.duplaLojas.outras['Loja B'] = { cats: ['Seco'], checks: { Seco: [{ id: 'b1', name: 'ARROZ', date: '01/02/28', done: true }] }, fora: {} };
    state.routes = state.routes.slice(3); state.routes[0].name = 'Nome trocado por ele'; state.routes[0].checkedBy = [shift().id]; state.tasks[0].times = ['10:00'];
    state.checks[state.checkCats[0]][0].date = '05/06/28'; save();
  });
  const antes = await data(page), file = await fazBackup(page);
  // O padrão da loja entra sozinho, e um plantão vazio também não é uso.
  const outro = await fresh({ padrao: true });
  try {
    await outro.page.waitForFunction(() => state.settings.padraoLoja);
    assert.equal(await outro.page.evaluate(() => semUso()), true);
    await restaura(outro.page, file);
    const depois = await data(outro.page);
    for (const k of Object.keys(antes)) if (!['settings', 'shifts', 'photos'].includes(k)) assert.deepEqual(depois[k], antes[k], k + ' voltou igual');
    assert.ok(depois.shifts.some(s => s.id === antes.currentShiftId));
    for (const k of ['theme', 'warnDays', 'labor', 'remindHourlyMin']) assert.deepEqual(depois.settings[k], antes.settings[k], k);
    assert.equal(await outro.page.evaluate(() => document.documentElement.dataset.theme || document.documentElement.className).then(t => /dark/.test(t)), true, 'a aparência também');
    assert.ok(await outro.page.evaluate(k => JSON.parse(localStorage.getItem(k + ':antes-restaurar')).routes.length, KEY), 'guarda uma cópia do que havia');
    // Agora está em uso: restaurar de novo junta, sem trocar o que ele mudou aqui.
    await outro.page.evaluate(() => { state.settings.theme = 'light'; state.routes[0].name = 'Mudou depois'; save(); });
    await restaura(outro.page, file);
    const fim = await data(outro.page);
    assert.equal(fim.settings.theme, 'light'); assert.equal(fim.routes[0].name, 'Mudou depois');
    assert.deepEqual(outro.errors, []);
  } finally { await outro.ctx.close(); }
}, { options: { padrao: true } }));

await test('Backup em celular já usado: junta textos, lojas e marcações, sem repetir tarefa', async page => {
  const velho = await page.evaluate(() => {
    const s = shift(); state.shareMsgs = { 'Rotas|Cozinha': 'Do backup', 'Tarefas|SMP': 'Só no backup' };
    lojaDe().outras['Loja B'] = { cats: [], checks: {}, fora: {} };
    state.routes[0].checkedBy = [s.id]; state.routes[0].checkedAt = { [s.id]: now() };
    const t = state.tasks.find(x => x.name === 'Estocagem' && x.categories[0] === 'Diurno'); t.doneBy = [s.id]; t.times = ['09:00']; save(); return s.id;
  });
  const file = await fazBackup(page), outro = await fresh();
  try {
    const meu = await outro.page.evaluate(() => { const s = shift(); state.shareMsgs = { 'Rotas|Cozinha': 'Deste celular' }; state.settings.theme = 'dark'; state.routes[1].checkedBy = [s.id]; state.logs.push({ id: 'l1', shiftId: s.id, type: 'Breaks', items: [], at: now() }); save(); return s.id; });
    const n = (await data(outro.page)).tasks.length;
    await restaura(outro.page, file);
    const d = await data(outro.page), est = d.tasks.filter(t => t.name === 'Estocagem' && t.categories[0] === 'Diurno');
    assert.equal(d.tasks.length, n, 'nenhuma tarefa em dobro'); assert.equal(est.length, 1);
    assert.deepEqual(est[0].doneBy, [velho]); assert.deepEqual(est[0].times, ['09:00'], 'o que estava em branco vem do backup');
    assert.deepEqual(d.routes[0].checkedBy, [velho], 'as marcações do plantão que voltou vêm junto'); assert.ok(d.routes[0].checkedAt[velho]);
    assert.deepEqual(d.routes[1].checkedBy, [meu]); assert.equal(d.currentShiftId, meu);
    assert.deepEqual(d.shareMsgs, { 'Rotas|Cozinha': 'Deste celular', 'Tarefas|SMP': 'Só no backup' });
    assert.ok(d.duplaLojas.outras['Loja B']); assert.equal(d.settings.theme, 'dark'); assert.equal(d.logs.length, 1);
    // Rodada salva zera as marcações: o mesmo backup, restaurado de novo, não marca o plantão que já está aqui.
    await outro.page.evaluate(id => { state.routes[0].checkedBy = []; save(); }, velho);
    await restaura(outro.page, file);
    assert.deepEqual((await data(outro.page)).routes[0].checkedBy, []);
  } finally { await outro.ctx.close(); }
});

await test('Backup com lembrete ligado: no celular novo, pede a permissão que falta', async page => {
  await page.evaluate(() => { state.settings.remindPeak = true; save(); });
  const file = await fazBackup(page), outro = await fresh({ shift: false });
  try {
    await outro.page.addInitScript(() => { window.pediu = 0; Object.defineProperty(Notification, 'permission', { get: () => window.pediu ? 'granted' : 'default' }); Notification.requestPermission = async () => { window.pediu++; return 'granted'; }; });
    await outro.page.reload();
    await restaura(outro.page, file);
    await outro.page.locator('[data-action="permite-avisos"]').click();
    await outro.page.waitForFunction(() => window.pediu === 1 && !document.querySelector('#modal-root').innerHTML);
    assert.deepEqual(outro.errors, []);
  } finally { await outro.ctx.close(); }
});

await test('Convite de instalar espera a janela fechar', async page => {
  const janela = () => page.evaluate(() => document.querySelector('#modal-root h2')?.textContent || '');
  await page.evaluate(() => { editaPlantao(shift()); const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => {}; window.dispatchEvent(e) });
  const gc = page.locator('#modal-root input[name="gc-Cozinha"]'); await gc.fill('123'); await page.waitForTimeout(2600);
  assert.equal(await janela(), 'Editar plantão'); assert.equal(await gc.inputValue(), '123');
  await page.locator('#modal-root [data-action="save-shift"]').click();
  await page.locator('#modal-root h2', { hasText: 'Instalar app' }).waitFor({ timeout: 5000 });
  assert.equal(await page.evaluate(() => shift().areas.Cozinha.gc), '123');
  await page.locator('[data-action="dismiss-install"]').click(); await page.waitForTimeout(2000); assert.equal(await janela(), '');
});

await test('Fotos recebidas da galeria vão para o lugar escolhido', async page => {
  await page.evaluate(async b64 => { const c = await caches.open('plano-share'); const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)); await c.put('./shared/1-0', new Response(new Blob([bin], { type: 'image/jpeg' }), { headers: { 'content-type': 'image/jpeg', 'x-name': 'galeria.jpg' } })); }, JPEG.toString('base64'));
  await page.goto(url + '?share=1');
  await page.locator('#share-dest').waitFor();
  const opt = await page.locator('#share-dest option').nth(1).getAttribute('value');
  await page.locator('#share-dest').selectOption(opt);
  await page.locator('[data-action="save-shared"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length === 1, KEY);
  const ph = (await data(page)).photos[0];
  assert.equal(ph.category, opt.split('|').slice(1).join('|'));
  assert.equal(await page.evaluate(async () => (await (await caches.open('plano-share')).keys()).length), 0, 'cache limpo');
});

await test('Envios de fotos ficam no histórico e dá para reenviar', async page => {
  await addPhotos(page, 2);
  await page.evaluate(() => { navigator.canShare = () => true; window.__sent = 0; navigator.share = async () => { window.__sent++; }; });
  await page.locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).shareLog || []).length === 1, KEY);
  await page.locator('details.share-log summary').click();
  await page.locator('[data-action="share-again"]').first().click();
  await page.waitForFunction(() => window.__sent >= 2);
});

await test('Tarefa que repete: aparece no dia dela, espera ser feita e só volta no próximo dia', async page => {
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00')); // segunda
  const id = await page.evaluate(() => { const t = state.tasks[0]; state.taskCats.push('Semanais'); state.tasks.push({ id: 'coifas', name: 'Coifas', categories: ['Semanais'], notes: '', archived: false, doneBy: ['velho'], doneAt: { velho: '2026-12-15T12:00:00' }, times: [] }); state.tasks = state.tasks.filter(x => x !== t); shift().date = '2026-12-21'; taskFilter = 'Semanais'; save(); view = 'tarefas'; render(); return 'coifas'; });
  const linha = page.locator(`.check[data-action="toggle-task"][data-id="${id}"]`);
  const plantao = (date, sh = date) => page.evaluate(([date, sh]) => { let s = state.shifts.find(x => x.id === sh); if (!s) state.shifts.push(s = { ...shift(), id: sh, date }); state.currentShiftId = s.id; save(); render(); }, [date, sh]);
  assert.equal(await linha.count(), 1, 'sem escolher, vale para todo plantão');
  for (const k of ['Editar tarefas', 'Editar tarefas-itens']) await page.locator(`details[data-edit="${k}"] > summary`).click();
  await page.locator(`[data-action="task-notes"][data-id="${id}"]`).click();
  await page.locator('.rep-pick >> text=Toda semana').click();
  assert.equal(await page.locator('.rep-dias .is-active').getAttribute('aria-label'), 'segunda', 'começa no dia de hoje');
  await page.locator('.rep-dias [aria-label="segunda"]').click();
  assert.equal(await page.locator('.rep-dias .is-active').count(), 1, 'fica sempre um dia');
  await page.locator('.rep-dias [aria-label="terça"]').click();
  await page.locator('.rep-dias [aria-label="segunda"]').click();
  await page.locator('[data-action="save-notes"]').click();
  assert.equal(await page.locator('#toast').textContent(), 'Próxima vez: terça, 22/12');
  assert.equal(await linha.count(), 0, 'segunda não é dia dela');
  assert.match(await page.locator('#app .empty').textContent(), /Nada para hoje.*Coifas, terça, 22\/12/);
  assert.match(await page.locator(`[data-action="task-notes"][data-id="${id}"]`).textContent(), /toda terça/);
  await plantao('2026-12-22');
  assert.equal(await linha.count(), 1, 'terça aparece');
  await plantao('2026-12-24');
  assert.match(await page.locator('.compact-row .late').textContent(), /era terça, 22\/12/, 'não foi feita: continua à vista');
  assert.match(await page.locator('.compact-row small').textContent(), /última vez: terça, 15\/12/, 'plantão que já saiu do Histórico: vale a hora guardada');
  await linha.click();
  assert.equal(await linha.count(), 1, 'feita neste plantão fica à vista');
  await page.waitForFunction(() => { const x = document.querySelector('.compact-row small').textContent; return /✓/.test(x) && !/última vez/.test(x); }); // a linha se redesenha logo depois do toque: marcada agora, mostra só a hora
  await plantao('2026-12-24', 'noite-24');
  assert.equal(await linha.count(), 0, 'feita: sai do outro plantão do mesmo dia');
  await plantao('2026-12-28');
  assert.equal(await linha.count(), 0);
  await plantao('2026-12-29');
  assert.equal(await linha.count(), 1, 'na outra terça, volta');
  assert.match(await page.locator('.compact-row small').textContent(), /toda terça · última vez: quinta, 24\/12/, 'mostra o dia em que foi feita de verdade');
  await page.locator(`[data-action="task-notes"][data-id="${id}"]`).click();
  assert.match(await page.locator('.modal').textContent(), /Última vez: quinta, 24\/12/);
  await page.locator('.modal [data-action="close"]').first().click();
  assert.equal(await page.evaluate(() => ultimaVez({ repete: '', doneBy: ['velho'], doneAt: { velho: '2026-12-15T12:00:00' } }) + ultimaVez({ repete: 's:2', doneBy: ['sem-hora'] })), '', 'só na que repete, e só com data');
  assert.ok((await data(page)).tasks.find(t => t.id === id).doneBy.includes('velho'), 'as marcações antigas ficam');
  // Mês: dia 31 vira o último dia dos meses curtos; valor estragado vale como todo plantão.
  assert.deepEqual(await page.evaluate(() => [diaRepete(lerRepete('m:31'), '2027-02-10', 1), diaRepete(lerRepete('m:31'), '2027-03-30', -1), lerRepete('s:9'), lerRepete('m:0'), lerRepete('x'), lerRepete({}), repeteTxt(lerRepete('s:6')), repeteTxt(lerRepete('s:5,1,3'))]), ['2027-02-28', '2027-02-28', null, null, null, null, 'todo sábado', 'seg, qua e sex']);
  // Plantão, avisos e lembretes usam a mesma lista.
  assert.deepEqual(await page.evaluate(() => { const s = shift(), t = state.tasks.find(x => x.id === 'coifas'), l = periodList(s) || (state.taskCats.push(periodName(s.period)), periodName(s.period)); state.tasks = [t]; t.categories = [l]; const ve = () => [shiftNotices(s).length, /Tarefas<\/small><b>✓/.test(quadrosAgora(s))]; const a = ve(); t.repete = 's:3'; t.repeteDesde = '2026-12-29'; return [a, ve()]; }), [[1, false], [0, true]]);
});

await test('Tarefa: escolher horário no seletor, sem digitar', async page => {
  const t = await openTask(page), id = await t.getAttribute('data-id');
  await t.click();
  await page.locator('[data-time-new]').fill('10:00');
  await page.locator('[data-time-new]').fill('15:30');
  await page.locator('[data-time-new]').fill('15:30');
  assert.equal(await page.locator('.time-chip').count(), 2);
  await page.locator('.time-chip[data-t="10:00"]').click();
  await page.locator('[data-action="save-notes"]').click();
  assert.deepEqual((await data(page)).tasks.find(t => t.id === id).times, ['15:30']);
});

await test('Pico escolhido pela hora vira a faixa do Resumo', async page => {
  await page.locator('[data-action="edit-shift"]').click();
  await page.locator('[data-action="peak-pick"][data-area="Cozinha"]').click();
  assert.equal(await page.locator('.hour-btn').count(), 24, 'só horas cheias, sem botão Sem pico');
  assert.deepEqual(await page.locator('.hour-btn').evaluateAll(b => [b[0].textContent, b[22].textContent, b[23].textContent]), ['01', '23', '00'], 'de 01 a 00');
  await page.locator('.hour-btn[data-h="12"]').click();
  assert.equal(await page.locator('[data-action="peak-pick"][data-area="Cozinha"]').textContent(), '12 - 13');
  await page.locator('[data-action="save-shift"]').click();
  assert.equal((await data(page)).shifts[0].areas.Cozinha.peak, '12 - 13');
  await page.locator('[data-action="edit-shift"]').click();
  await page.locator('[data-action="peak-pick"][data-area="Cozinha"]').click();
  await page.locator('.hour-btn.is-on').click();
  await page.locator('[data-action="save-shift"]').click();
  assert.equal((await data(page)).shifts[0].areas.Cozinha.peak || '', '', 'tocar de novo na hora marcada apaga');
});

await test('Compartilhar manda só as fotos novas; se todas já foram, oferece enviar de novo', async page => {
  await nav(page, 'rotas');
  await page.evaluate(() => { navigator.canShare = () => true; window.foi = []; navigator.share = async d => { window.foi.push(d.files.length); }; });
  const poe = async n => { const ha = (await data(page)).photos.length; await page.locator('input.photo-capture').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: `f${i}.jpg`, mimeType: 'image/jpeg', buffer: JPEG }))); await page.waitForFunction(([k, q]) => JSON.parse(localStorage.getItem(k)).photos.length === q, [KEY, ha + n]); };
  const manda = async (alvo, foi) => { await page.locator(alvo).click(); await page.waitForFunction(f => JSON.stringify(window.foi) === JSON.stringify(f) && !document.querySelector('#modal-root').innerHTML, foi); };
  const bar = '.photo-bar [data-action="share-photos"]';
  await poe(2); await manda(bar, [2]);
  await poe(1); await manda(bar, [2, 1]);
  await page.locator(bar).click();
  assert.match(await page.locator('.modal').textContent(), /3 fotos daqui já foram enviadas/);
  await manda('.modal [data-action="reenvia"][data-q="ult"]', [2, 1, 1]);
  await page.locator(bar).click();
  await manda('.modal [data-action="reenvia"][data-q="todas"]', [2, 1, 1, 3]);
  // Em Fotos, o grupo do plantão segue a mesma regra e diz quantas já foram.
  await poe(2); await more(page, 'fotos');
  assert.match(await page.locator('.foto-grupo summary').first().textContent(), /5 fotos · 3 enviadas/);
  await manda('[data-action="fotos-share"]', [2, 1, 1, 3, 2]);
  await page.locator('[data-action="fotos-share"]').click();
  await page.locator('.modal [data-action="close"]').first().click();
  assert.equal(await page.evaluate(() => window.foi.length), 5, 'fechar não envia nada');
});

await test('Reenviar o mesmo lote soma no histórico em vez de duplicar', async page => {
  await addPhotos(page, 2);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
  await page.locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).shareLog || []).length === 1, KEY);
  await page.locator('details.share-log summary').click();
  await page.locator('[data-action="share-again"]').first().click();
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).shareLog || [])[0]?.times === 2, KEY);
  assert.equal((await data(page)).shareLog.length, 1);
  assert.match(await page.locator('.share-log .log-row small').first().textContent(), /enviado 2x/);
});

await test('Apagar dados pede APAGAR e deixa o app como novo', async page => {
  await noBackup(page, 'bk-apaga', 'wipe-ask');
  await page.locator('[data-action="wipe-do"]').click();
  assert.match(await lastToast(page), /APAGAR/);
  assert.ok(await data(page), 'nada apagado sem confirmar');
  await page.locator('[data-wipe-input]').fill('apagar');
  await Promise.all([page.waitForNavigation(), page.locator('[data-action="wipe-do"]').click()]);
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.modal .tour, .modal [data-action="tour-next"]').count(), 0, 'tour não volta: este celular já viu');
  assert.equal((await data(page)).shifts.length, 0);
});

await test('Legenda vai junto do primeiro lote, sem opção separada', async page => {
  await nav(page, 'rotas');
  await page.locator('input.photo-capture').setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPEG }]);
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length === 1, KEY);
  await page.evaluate(() => { navigator.canShare = () => true; window.__shares = []; navigator.share = async d => { window.__shares.push(d); }; });
  await page.locator('.photo-bar [data-action="share-photos"]').click();
  await page.waitForFunction(() => window.__shares.length === 1);
  const sh = await page.evaluate(() => window.__shares.map(d => ({ text: d.text || '', files: (d.files || []).length })));
  assert.ok(sh[0].text && sh[0].files === 1, 'legenda e foto no mesmo envio');
  await more(page, 'config');
  assert.equal(await page.locator('[data-action="toggle-capfirst"]').count(), 0);
});

await test('Agora: caixa com a fila dos picos, próximo primeiro', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T09:00:00'));
  await page.evaluate(() => { const a = shift().areas; a.Cozinha.peak = '12 - 13'; a.Balcão.peak = '13 - 14'; a.Drive.peak = '13 - 14'; a.Delivery.peak = '07 - 08'; save(); render(); });
  const rows = await page.locator('.peak-queue .pq-row').evaluateAll(r => r.map(x => x.className + '|' + x.textContent));
  assert.deepEqual(rows, ['pq-row is-next|em 3h12 - 13Cozinha', 'pq-row|em 4h13 - 14Balcão, Drive', 'pq-row is-past|✓07 - 08Delivery']);
  await page.clock.setFixedTime(new Date('2026-12-18T11:35:00'));
  await page.evaluate(() => paintPico());
  assert.deepEqual(await page.locator('.pq-row i').allTextContents(), ['em 25 min', 'em 1h25', '✓'], 'o tempo anda sem redesenhar a tela');
  await page.clock.setFixedTime(new Date('2026-12-18T12:20:00'));
  await page.evaluate(() => paintPico());
  assert.match(await page.locator('.pq-row.is-live').textContent(), /Agora12 - 13Cozinha/);
  assert.doesNotMatch(await page.locator('.now-card').textContent(), /encerrad/);
});

await test('Lançar: menu de tipos e linhas compactas', async page => {
  await nav(page, 'lancamentos');
  await page.locator('details.cat-pick summary').first().click();
  await page.locator('details.cat-pick [data-action="preset-filter"][data-filter="Breaks"]').first().click();
  assert.equal((await page.locator('details.cat-pick summary b').first().textContent()).trim(), 'Breaks');
  const h = (await page.locator('.preset-row').first().boundingBox()).height;
  assert.ok(h <= 60, 'linha de produto com até 60 px (era ~110): ' + h);
});

await test('Lançar: resumo com caixinha por produto, sem lista de lotes; Plantão conta o que falta', async page => {
  await page.evaluate(() => { const sh = shift(); for (let k = 0; k < 2; k++) state.logs.push({ id: 'L' + k, shiftId: sh.id, type: 'Breaks', at: new Date().toISOString(), dashboard: false, items: [{ product: 'Coca', qty: 2 }, { product: 'Água ' + k, qty: 1 }] }); save(); render(); });
  const tile = () => page.locator('.now-tile').first().textContent();
  assert.match(await tile(), /Lançar\s*3\s*Faltam/);
  await nav(page, 'lancamentos');
  assert.equal(await page.locator('details.lot-row, [data-action="pick-sum"]').count(), 0, 'sem lista de lotes nem Todos/Falta lançar');
  assert.equal(await page.locator('details.sum-type').count(), 1);
  assert.match(await page.locator('details.sum-type summary').textContent(), /Breaksfaltam 3 · 6 un\./);
  assert.equal(await page.locator('details.sum-type[open]').count(), 0, 'começa fechado');
  await page.locator('details.sum-type summary').click();
  await page.locator('[data-action="toggle-dashboard"][data-product="Coca"]').click();
  let d = await data(page);
  assert.ok(d.logs.every(l => l.items.find(i => i.product === 'Coca').dash), 'Coca marcada nos dois lotes');
  assert.equal(await page.locator('details.sum-type[open]').count(), 1, 'continua aberto depois de marcar');
  await page.locator('[data-action="toggle-dashboard"][data-product="Água 0"]').click();
  await page.locator('[data-action="toggle-dashboard"][data-product="Água 1"]').click();
  d = await data(page);
  assert.ok(d.logs.every(l => l.dashboard), 'lote todo marcado conta como lançado');
  await page.evaluate(() => { state.logs.push({ id: 'L9', shiftId: shift().id, type: 'Breaks', at: new Date().toISOString(), dashboard: false, items: [{ product: 'Coca', qty: 1 }] }); save(); render(); });
  assert.match(await page.locator('[data-action="toggle-dashboard"][data-product="Coca"]').locator('xpath=ancestor::div[contains(@class,"sum-row")]').textContent(), /falta 1/);
  await nav(page, 'plantao');
  assert.match(await tile(), /Lançar\s*1\s*Falta$/);
});

await test('Lançar: Outro produto sempre abre outra linha e salva todos', async page => {
  await nav(page, 'lancamentos');
  await page.locator('[name=product]').nth(0).fill('Molho');
  assert.equal(await page.locator('[name=product]').count(), 2, 'surgiu linha nova');
  await page.locator('[name=product]').nth(1).fill('Sachê');
  await page.locator('[data-action="qty-plus"][data-i="1"]').click();
  assert.equal(await page.locator('[name=product]').count(), 3);
  assert.equal(await page.locator('[name=product]').nth(1).inputValue(), 'Sachê', 'o + não apaga o que foi digitado');
  await page.locator('[data-action="save-log"]').click();
  const items = (await data(page)).logs.at(-1).items;
  assert.deepEqual(items.map(i => i.product + ':' + i.qty), ['Molho:1', 'Sachê:2']);
  assert.equal(await page.locator('[name=product]').count(), 1, 'depois de salvar volta a uma linha');
});

await test('Editar: categoria no topo, listas fechadas, toque no nome edita', async page => {
  await nav(page, 'lancamentos');
  await page.locator('details.edit-box > summary').click();
  const box = page.locator('details.edit-box');
  assert.match(await box.locator('.cat-pick summary').textContent(), /Categoria/);
  assert.equal(await box.locator('details.edit-list[open]').count(), 0, 'listas fechadas');
  assert.equal(await box.locator('.icon-button, .check-label').count(), 0, 'sem lápis, lixeira e caixinhas de categoria');
  assert.doesNotMatch(await box.textContent(), /Produtos salvos|Mensagem ao compartilhar ·/);
  assert.equal(await box.locator('input[name=presetName]').count(), 1);
  await box.locator('input[name=presetName]').fill('Teste A');
  assert.equal(await box.locator('input[name=presetName]').count(), 2, 'surge outro campo');
  await box.locator('[data-action="add-preset-batch"]').click();
  const cat = await page.evaluate(() => presetCategory);
  assert.ok((await data(page)).presets[cat].includes('Teste A'), 'salvou na categoria do topo');
  await page.locator('details.edit-box details.edit-list summary').first().click();
  await page.locator('.edit-line', { hasText: 'Teste A' }).click();
  await page.locator('.modal [data-action="delete-preset"]').click();
  assert.ok(!(await data(page)).presets[cat].includes('Teste A'), 'excluiu');
  assert.equal(await page.locator('.modal').count(), 0, 'fechou a janela');
  for (const v of ['rotas', 'tarefas']) {
    await nav(page, v);
    await page.locator('details.edit-box > summary').click();
    assert.equal(await page.locator('details.edit-box details.edit-list[open]').count(), 0);
    assert.equal(await page.locator('details.edit-box .icon-button').count(), 0);
  }
  await page.locator('details.edit-box input[name=taskName]').fill('Tarefa nova');
  await page.locator('[data-action="add-task-batch"]').click();
  const tf = await page.evaluate(() => taskFilter);
  assert.deepEqual((await data(page)).tasks.find(t => t.name === 'Tarefa nova').categories, [tf]);
});

await test('Visual v0.60: sem quadradinho no título, sem Salvo neste aparelho, botões e pico', async page => {
  assert.equal(await page.locator('.page-head h1').first().evaluate(e => getComputedStyle(e, '::after').content), 'none');
  assert.equal(await page.locator('#save-status').count(), 0);
  assert.deepEqual(await page.locator('.now-tile small').allTextContents().then(l => l.map(x => x.trim())), ['Lançar', 'Tarefas', 'Rotas']);
  for (const v of ['lancamentos', 'rotas', 'tarefas']) {
    await nav(page, v);
    assert.deepEqual(await page.locator('.photo-bar .button').allTextContents().then(l => l.map(x => x.trim())), ['Baixar', 'Compartilhar', 'Foto']);
  }
  await page.evaluate(() => { state.settings.radius = 'reto'; save(); render(); });
  await nav(page, 'mais');
  assert.equal(await page.locator('.quick-list').first().evaluate(e => getComputedStyle(e).borderTopLeftRadius), '4px', 'Cantos Retos valem no Mais');
  await page.evaluate(() => { state.settings.radius = 'redondo'; save(); render(); });
  assert.equal(await page.locator('.quick-list').first().evaluate(e => getComputedStyle(e).borderTopLeftRadius), '26px', 'Cantos Redondos valem no Mais');
});

await test('Relatórios: sem botão Salvar, o que digita fica salvo', async page => {
  await more(page, 'relatorios');
  assert.equal(await page.locator('[data-action="save-report"]').count(), 0);
  await page.locator('details.rb-last [data-report-key="MFY"]').fill('45');
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).shifts[0].tempos?.last?.MFY === '45', KEY);
});

await test('Relatórios: quem sai do app logo depois de digitar não perde o número', async page => {
  await more(page, 'relatorios');
  // Tudo de uma vez, antes do meio segundo que o app espera para salvar.
  const ficou = await page.evaluate(k => {
    const i = document.querySelector('details.rb-last [data-report-key="MFY"]'); i.value = '45'; i.dispatchEvent(new Event('input', { bubbles: true }));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState;
    return JSON.parse(localStorage.getItem(k)).shifts[0].tempos?.last?.MFY;
  }, KEY);
  assert.equal(ficou, '45');
});

await test('Backup: Mandar envia .txt; se o celular recusar, salva e a situação fica certa', async page => {
  await noBackup(page, 'bk-arq');
  await page.evaluate(() => { window.__sh = []; navigator.canShare = d => d.files.every(f => !/\.json$/.test(f.name)); navigator.share = async d => { window.__sh.push(d.files.map(f => f.name + '|' + f.type)); }; });
  await page.locator('[data-action="export-backup"]').click();
  await page.waitForFunction(() => window.__sh.length === 1);
  assert.match((await page.evaluate(() => window.__sh[0][0])), /^plano-de-chao-backup-.*\.txt\|text\/plain$/);
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).settings.lastBackupWhere === 'fora', KEY);
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('x', 'NotAllowedError'); }; });
  const dl = page.waitForEvent('download');
  await page.locator('[data-action="export-backup"]').click();
  await dl;
  assert.match(await lastToast(page), /salvo na pasta Downloads/);
  assert.equal((await data(page)).settings.lastBackupWhere, 'celular');
  await page.evaluate(() => { navigator.share = async () => { throw new DOMException('x', 'AbortError'); }; });
  await page.locator('[data-action="export-backup"]').click();
  await page.waitForFunction(() => /cancelado/.test(document.querySelector('#toast').textContent));
  assert.equal(await page.locator('#import-file').getAttribute('accept'), null, 'escolhe qualquer arquivo: o app confere o conteúdo');
});

await test('Restaurar aceita o backup salvo como .txt', async page => {
  await page.evaluate(() => { state.routes.push({ id: 'rx', name: 'Item do txt', categories: ['Rota cozinha'], checkedBy: [] }); save(); });
  const bk = await page.evaluate(() => JSON.stringify({ format: 'plano-de-chao-backup', createdAt: new Date().toISOString(), data: state }));
  const { page: p2, ctx } = await fresh();
  await more(p2, 'backup');
  await p2.locator('#import-file').setInputFiles([{ name: 'plano-de-chao-backup.txt', mimeType: 'text/plain', buffer: Buffer.from(bk) }]);
  await p2.waitForFunction(() => /restaurado/.test(document.querySelector('#toast').textContent));
  assert.ok((await data(p2)).routes.some(r => r.id === 'rx'));
  await ctx.close();
});

await test('Permissões: passos curtos e Som sem falar de vibração', async page => {
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-pm"] summary').click();
  assert.doesNotMatch(await page.locator('details[data-edit="cfg-pm"]').textContent(), /vibra/i);
  await page.locator('[data-action="perm-help"][data-perm="sound"]').click();
  assert.equal(await page.locator('.modal .steps-list li').count(), 2);
});

// v50 ------------------------------------------------------------------
const putShared = (page, name, type, text) => page.evaluate(async ([name, type, text]) => {
  const c = await caches.open('plano-share');
  await c.put('./shared/9-0', new Response(new Blob([text], { type }), { headers: { 'content-type': type, 'x-name': encodeURIComponent(name) } }));
}, [name, type, text]);

await test('Backup aberto pelo Compartilhar (WhatsApp): pergunta, restaura e limpa', async page => {
  await page.evaluate(() => { state.routes.push({ id: 'zap', name: 'Item do WhatsApp', categories: ['Rota cozinha'], checkedBy: [] }); save(); });
  const bk = await page.evaluate(() => JSON.stringify({ format: 'plano-de-chao-backup', createdAt: new Date().toISOString(), data: state }));
  const { page: p2, ctx } = await fresh();
  await putShared(p2, 'plano-de-chao-backup-2026-12-18.txt', 'text/plain', bk);
  await p2.goto(url + '?share=1');
  await p2.locator('[data-action="shared-backup-ok"]').waitFor();
  assert.match(await p2.locator('.modal').textContent(), /Backup recebido[\s\S]*fica igual ao do arquivo/, 'celular sem uso: diz o que vai acontecer');
  assert.ok(!(await data(p2)).routes.some(r => r.id === 'zap'), 'não restaura antes do toque');
  await p2.locator('[data-action="shared-backup-ok"]').click();
  await p2.waitForFunction(() => /restaurado/.test(document.querySelector('#toast').textContent));
  assert.ok((await data(p2)).routes.some(r => r.id === 'zap'));
  assert.equal(await p2.evaluate(async () => (await (await caches.open('plano-share')).keys()).length), 0, 'cache limpo');
  await ctx.close();
});

await test('Backup pelo Compartilhar: Agora não deixa tudo como está; arquivo errado avisa', async page => {
  const before = JSON.stringify((await data(page)).routes);
  await putShared(page, 'backup.json', 'application/json', JSON.stringify({ format: 'plano-de-chao-backup', createdAt: new Date().toISOString(), data: { routes: [{ id: 'nao', name: 'Não entra', categories: ['X'], checkedBy: [] }] } }));
  await page.goto(url + '?share=1');
  await page.locator('[data-action="shared-backup-skip"]').click();
  assert.equal(JSON.stringify((await data(page)).routes), before);
  assert.equal(await page.evaluate(async () => (await (await caches.open('plano-share')).keys()).length), 0);
  await putShared(page, 'lista.txt', 'text/plain', 'só um texto');
  await page.goto(url + '?share=1');
  await page.waitForFunction(() => /não é um backup/.test(document.querySelector('#toast').textContent));
  assert.equal(await page.locator('.modal').count(), 0);
});

await test('Relatório do mês: período automático até o dia anterior ao plantão (24 h fechadas); o 1 a 13 antigo sai', async page => {
  await page.evaluate(() => { localStorage.setItem('plano-de-chao:data:v6', JSON.stringify({ ...JSON.parse(localStorage.getItem('plano-de-chao:data:v6')), reportMonth: { start: '1', end: '13' }, settings: { ...state.settings, monthAutoV50: undefined } })); });
  await page.reload();
  await more(page, 'relatorios');
  const day = await page.evaluate(d => { const y = new Date(d + 'T12:00:00'); y.setDate(y.getDate() - 1); return String(y.getDate()); }, (await data(page)).shifts.at(-1).date);
  assert.deepEqual(await page.evaluate(() => state.reportMonth), { start: '', end: '' }, 'padrão antigo virou automático');
  await page.locator('details.rb-month summary').click();
  assert.equal(await page.locator('[data-month="end"]').inputValue(), day, 'caixa já vem preenchida');assert.equal(await page.locator('[data-month="start"]').inputValue(), '1');
  await page.locator('details.rb-month [data-report-section]').check();
  await page.locator('details.rb-month [data-report-key="MFY"]').fill('49');
  assert.match(await page.locator('#report-preview').textContent(), new RegExp('do mês 1 a ' + day + '(?!\\d)'));
  await page.locator('[data-month="end"]').fill('10');
  assert.match(await page.locator('#report-preview').textContent(), /do mês 1 a 10(?!\d)/);
});

await test('Permissões: quatro linhas iguais, Download, selo só quando o app sabe', async page => {
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-pm"] summary').click();
  const box = page.locator('details[data-edit="cfg-pm"]');
  assert.equal(await box.locator('.perm-row').count(), 4);
  assert.equal(await box.locator('.perm-row .pill').count(), 2, 'selo só em Câmera e Notificações');
  assert.doesNotMatch(await box.textContent(), /No Chrome|Downloads automáticos/);
  assert.equal((await box.locator('.perm-row[data-perm="downloads"] b').textContent()).trim(), 'Download');
  const rows = await box.locator('.perm-row').evaluateAll(l => l.map(r => { const a = r.getBoundingClientRect(), c = r.closest('details').getBoundingClientRect(); return { h: Math.round(a.height), fora: a.right > c.right + 0.5 }; }));
  assert.ok(rows.every(r => !r.fora), 'nada sai do cartão');
  assert.ok(Math.max(...rows.map(r => r.h)) - Math.min(...rows.map(r => r.h)) <= 4, 'mesma altura: ' + rows.map(r => r.h));
});

await test('Configurações: chave nunca cobre o texto, minuto junto da chave, testes à direita', async page => {
  await page.evaluate(() => { Object.assign(state.settings, { remindHourly: true, remindReport: true }); save(); });
  await more(page, 'config');
  await page.evaluate(() => document.documentElement.style.setProperty('font-size', '130%'));
  await page.evaluate(() => document.querySelectorAll('details.set-box').forEach(d => d.open = true));
  const bad = await page.evaluate(() => [...document.querySelectorAll('.setting')].filter(r => { const s = r.querySelector('.switch'), t = r.firstElementChild; return s && t.getBoundingClientRect().right > s.getBoundingClientRect().left; }).map(r => r.innerText.slice(0, 20)));
  assert.deepEqual(bad, []);
  assert.equal(await page.locator('.setting + .remind-min').count(), 2, 'minuto logo abaixo da sua chave');
  const right = await page.evaluate(() => ['test-haptics', 'test-notify'].map(a => { const b = document.querySelector('[data-action="' + a + '"]').getBoundingClientRect(), box = document.querySelector('[data-action="' + a + '"]').closest('details').getBoundingClientRect(); return box.right - b.right < 40; }));
  assert.deepEqual(right, [true, true]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral');
});

await test('Dupla checagem: menu de listas igual ao de Rotas', async page => {
  await more(page, 'dupla');
  await page.locator('.cat-pick > summary').first().click();
  await page.locator('.cat-pick [data-action="check-filter"][data-filter="Câmara de congelados"]').first().click();
  assert.match(await page.locator('.cat-pick > summary').first().textContent(), /Câmara de congelados/);
  assert.match(await page.locator('.ref-box summary').textContent(), /vence em até \d+ dias/);
});

await test('Dupla checagem: data válida marca sozinha, pula para o próximo, desfazer e buscar', async page => {
  await page.evaluate(() => { const c = state.checkCats[0]; state.checks[c] = ['Leite integral', 'Queijo prato', 'Pão de queijo', 'Água'].map((n, k) => ({ id: 'q' + k, name: n, date: '', done: false })); checkFilter = c; save(); });
  await more(page, 'dupla');
  assert.equal(await page.locator('#check-box .check').count(), 0, 'sem caixinha na Dupla');
  const done = async () => (await data(page)).checks[(await data(page)).checkCats[0]].filter(x => x.done).length;
  const d = new Date(Date.now() + 10 * 864e5), br = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(2);
  await page.locator('[data-check-date][data-id="q0"]').pressSequentially(br.replace(/\//g, ''));
  assert.equal(await done(), 1, 'data completa marca o item');
  assert.match(await page.locator('#toast').textContent(), /Marcado: Leite integral/);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), 'q1', 'vai para o próximo item');
  assert.match(await page.locator('#check-box .compact-row').first().getAttribute('class'), /is-done/);
  await page.locator('#toast [data-action="undo"]').click();
  assert.equal(await done(), 0, 'desfazer volta o item');
  await page.locator('[data-check-date][data-id="q1"]').pressSequentially('3102');
  assert.equal(await done(), 0, 'data pela metade não marca');
  await page.locator('#check-q').fill('QUEIJO');
  assert.equal(await page.locator('#check-box .compact-row').count(), 2, 'busca sem diferenciar maiúscula');
  assert.match(await page.locator('#check-stat').textContent(), /^2\s+de\s+4\s+itens/);
  await page.locator('#check-all').click();
  assert.equal(await done(), 2, 'marca só os que aparecem');
  assert.equal((await page.locator('#check-all').textContent()).trim(), 'Desmarcar todos');
  await page.locator('#toast [data-action="undo"]').click();
  assert.equal(await done(), 0);
  await page.locator('#check-q').fill('xyz');
  assert.match(await page.locator('#check-box').textContent(), /Nada encontrado/);
  await page.locator('#check-q').fill('água');
  assert.equal(await page.locator('#check-box .compact-row').count(), 1, 'acento não atrapalha');
});

await test('Dupla checagem: datas ficam salvas, contam os dias e Limpar começa de novo', async page => {
  await page.evaluate(() => { const c = state.checkCats[0]; state.checks[c] = ['Leite integral', 'Queijo prato'].map((n, k) => ({ id: 'z' + k, name: n, date: '', done: false })); checkFilter = c; save(); });
  await more(page, 'dupla');
  const d = new Date(Date.now() + 10 * 864e5), br = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(2);
  await page.locator('[data-check-date][data-id="z0"]').fill(br);
  await page.locator('[data-check-date][data-id="z0"]').press('Tab');
  await page.reload();
  await more(page, 'dupla');
  assert.equal(await page.locator('[data-check-date][data-id="z0"]').inputValue(), br, 'a data continua depois de fechar o app');
  assert.ok((await data(page)).checks[(await data(page)).checkCats[0]][0].done, 'ficou marcado');
  assert.match(await page.locator('#check-box .compact-row').filter({ hasText: 'Leite integral' }).textContent(), /em 10 d/);
  await page.locator('[data-action="check-clear"]').click(); await askYes(page);
  const l = async () => { const s = await data(page); return s.checks[s.checkCats[0]]; };
  assert.equal((await l()).length, 2, 'os itens continuam');
  assert.ok((await l()).every(x => !x.date && !x.done), 'datas e marcas zeradas');
  await page.locator('#toast [data-action="undo"]').click();
  assert.equal((await l())[0].date, br, 'desfazer traz as datas de volta');
});

await test('Papel suave é o padrão: fundo, cantos de 22 px e sombra só no que se toca; escuro em carvão', async page => {
  await page.evaluate(() => { state.settings.theme = 'light'; save(); });
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.skin), 'papel');
  assert.equal(await bg(), 'rgb(242, 240, 233)', 'fundo papel suave no claro');
  const card = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.card:not(.hero)')); return { sh: c.boxShadow, bd: c.borderTopColor, r: c.borderRadius }; });
  assert.equal(card.sh, 'none', 'caixa que só mostra não tem sombra');
  assert.equal(card.bd, 'rgb(221, 217, 206)', 'caixa que só mostra tem linha fina e clara');
  const tile = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.now-tile')); return { sh: c.boxShadow, bd: c.borderTopColor }; });
  assert.match(tile.sh, /^rgb\(26, 26, 24\) 1px 1px 0px 0px, .*rgb\(26, 26, 24\) 4px 4px 0px 0px$/, 'o que se toca mantém a sombra dura contínua');
  assert.equal(tile.bd, 'rgb(26, 26, 24)', 'o que se toca mantém o contorno de tinta');
  assert.equal(card.r, await page.evaluate(() => CSS.supports('corner-shape', 'squircle')) ? '34px' : '22px', 'cantos suaves (estilo iPhone onde o navegador desenha squircle)');
  assert.equal(await page.evaluate(() => document.querySelector('meta[name=theme-color]').content), '#F2F0E9');
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-ap"] > summary').click();
  assert.equal(await page.locator('.tone-row').count(), 0, 'sem Cor do app');
  await page.locator('[data-action="pick-theme"][data-v="dark"]').click();
  assert.equal(await bg(), 'rgb(17, 17, 16)', 'fundo carvão no escuro');
  assert.equal(await page.evaluate(() => document.querySelector('meta[name=theme-color]').content), '#111110');
  await page.locator('[data-action="pick-theme"][data-v="light"]').click();
  await page.locator('details[data-edit="cfg-ap2"] > summary').click();
  await page.locator('[data-action="pick-radius"][data-v="reto"]').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.card:not(.hero)')).borderRadius), '4px', 'Cantos Retos continua valendo');
  assert.equal(await bg(), 'rgb(242, 240, 233)', 'mesmo fundo dos Médios em todos os cantos');
  await page.locator('[data-action="pick-radius"][data-v="redondo"]').click();
  assert.equal(await bg(), 'rgb(242, 240, 233)');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.brand-mark')).borderRadius), '50%', 'Redondos chega até a marca do topo');
  assert.equal(await page.locator('details[data-edit="cfg-ap2"]').getAttribute('open'), '', 'Mais ajustes continua aberto');
});

await test('Aparência sem Estilo: tudo no Carimbo, e a caixinha marcada afunda', async page => {
  await page.evaluate(() => { state.settings.theme = 'light'; save(); });
  await nav(page, 'rotas');
  const id = await page.locator('.compact-row:not(.is-done) .check').first().getAttribute('data-id');
  const box = () => page.locator(`.check[data-id="${id}"]`);
  const look = () => box().evaluate(e => { const c = getComputedStyle(e); return { ap: c.appearance, bg: c.backgroundColor, tf: c.translate, sh: c.boxShadow, r: c.borderRadius }; });
  const side = await page.locator('.compact-row:not(.is-done)').first().evaluate(row => { const b = row.querySelector('.check').getBoundingClientRect(), n = row.querySelector('.row-main').getBoundingClientRect(); return b.left > n.left; });
  assert.ok(side, 'caixinha no lado direito');
  let c = await look();
  assert.equal(c.ap, 'none', 'caixinha desenhada pelo app');
  assert.match(c.sh, /2px 2px 0px/, 'caixinha com sombra dura');
  await box().check();
  c = await look();
  assert.equal(c.bg, 'rgb(200, 245, 96)', 'marcada fica limão');
  assert.equal(c.tf, '2px 2px', 'marcada afunda');
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-ap"] > summary').click();
  const caixa = page.locator('details[data-edit="cfg-ap"]');
  assert.deepEqual(await caixa.locator('.set-label:visible').allTextContents(), ['Tema'], 'à vista fica só o Tema');
  assert.doesNotMatch(await caixa.textContent(), /Estilo|Cápsula|Carimbo/, 'a escolha de estilo saiu');
  const sg = await caixa.locator('[data-action="pick-theme"].is-active').evaluate(e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, tf: c.transform }; });
  assert.equal(sg.bg, 'rgb(26, 26, 24)', 'escolhido em tinta');
  assert.equal(sg.tf, 'matrix(1, 0, 0, 1, 2, 2)', 'escolhido afunda');
});

await test('Sobre o app segue o Tema escolhido', async page => {
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const cta = () => page.evaluate(() => getComputedStyle(document.querySelector('.cta')).backgroundColor);
  const sobre = async () => { await page.goto(url + 'sobre.html'); await page.waitForLoadState(); };
  await page.evaluate(() => { state.settings.theme = 'light'; save(); });
  await sobre();
  assert.equal(await bg(), 'rgb(242, 240, 233)', 'Papel claro');
  assert.equal(await cta(), 'rgb(200, 245, 96)', 'botão limão do Papel');
  await page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k)); d.settings.skin = 'capsula'; localStorage.setItem(k, JSON.stringify(d)); }, KEY);
  await sobre();
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.cta')).borderRadius), '14px', 'quem usava o Cápsula vê o mesmo Sobre que todos');
  await page.goto(url);
  await more(page, 'config');
  await page.locator('details[data-edit="cfg-ap"] > summary').click();
  await page.locator('[data-action="pick-theme"][data-v="dark"]').click();
  await sobre();
  assert.equal(await bg(), 'rgb(17, 17, 16)', 'Papel escuro mesmo com o celular no claro');
});

await test('O app e o Sobre não dão zoom de pinça nem de dois toques', async page => {
  const vp = () => page.evaluate(() => document.querySelector('meta[name=viewport]').content);
  assert.match(await vp(), /maximum-scale=1, user-scalable=no/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction), 'manipulation');
  await page.goto(url + 'sobre.html');
  assert.match(await vp(), /maximum-scale=1, user-scalable=no/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction), 'manipulation');
});

await test('Quem usava Cápsula, Clássico ou Atual fica no Carimbo, com os outros ajustes iguais', async page => {
  const jeito = () => page.locator('.compact-row .check').first().evaluate(e => { const b = getComputedStyle(document.querySelector('.photo-bar .button')); return [getComputedStyle(e).borderRadius, b.borderRadius, b.boxShadow] });
  await nav(page, 'rotas');
  const carimbo = await jeito();
  assert.match(carimbo[2], /2px 2px 0px/, 'botão do Carimbo tem sombra');
  for (const v of ['capsula', 'classico', 'atual']) {
    await page.evaluate(([k, v]) => { const s = JSON.parse(localStorage.getItem(k)); Object.assign(s.settings, { skin: v, density: 'normal' }); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, v]);
    await page.reload();
    await nav(page, 'rotas');
    assert.deepEqual(await jeito(), carimbo, v + ' vira Carimbo');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.density), 'normal', 'a densidade escolhida continua');
  }
});

await test('Mais: aviso de backup atrasado; Ordenar sem a frase; sem seleção de texto', async page => {
  await page.evaluate(() => { state.settings.lastBackup = null; save(); render(); });
  assert.match(await page.locator('.nav-item[data-view="mais"]').getAttribute('class'), /has-dot/, 'pontinho no Mais');
  await page.evaluate(() => { state.settings.lastBackup = new Date().toISOString(); save(); render(); });
  assert.doesNotMatch(await page.locator('.nav-item[data-view="mais"]').getAttribute('class'), /has-dot/, 'backup em dia, sem pontinho');
  await nav(page, 'rotas');
  assert.ok((await page.locator('[data-action="order-toggle"]').first().boundingBox()).height >= (await page.evaluate(() => document.documentElement.dataset.density === 'compacta' ? 40 : 44)), 'Ordenar com 44 px (40 na Compacta)');
  await page.locator('[data-action="order-toggle"]').first().click();
  assert.doesNotMatch(await page.locator('.order-box').textContent(), /Segure/);
  await nav(page, 'tarefas');
  await page.evaluate(() => { document.querySelector('details.edit-box').open = true; });
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).userSelect), 'none', 'sem seleção de texto');
  assert.equal(await page.locator('input[name=taskName]').first().evaluate(e => getComputedStyle(e).userSelect), 'text', 'campos continuam editáveis');
});

await test('Relatórios: Limpar tempos apaga só os tempos e dá para desfazer', async page => {
  await more(page, 'relatorios');
  await page.locator('details.rb-last [data-report-section]').check();
  const cb = await page.locator('details.rb-last [data-report-section]').boundingBox(), lb = await page.locator('details.rb-last .rb-include').boundingBox();
  assert.ok(cb.x + cb.width > lb.x + lb.width - 4, 'caixinha na direita');
  await page.locator('details.rb-last [data-report-key="MFY"]').fill('45');
  await page.locator('[data-action="clear-report"]').click();
  let d = await data(page);
  assert.equal(d.shifts[0].tempos.last.MFY, '');
  assert.equal(d.shifts[0].tempos.last.on, true, 'seção continua marcada');
  await page.locator('[data-action="undo"]').click();
  assert.equal((await data(page)).shifts[0].tempos.last.MFY, '45');
});

await test('Sobre: Instalar app no final (navegador) e blocos surgem ao descer', async page => {
  await page.goto(url + 'sobre.html');
  assert.equal(await page.locator('.hero .cta').count(), 0, 'sem botão no topo');
  assert.equal(await page.locator('main > :last-child .cta').count(), 1, 'botão no final');
  await page.evaluate(() => sessionStorage.setItem('plano-current-view', 'mais'));
  assert.equal(await page.locator('main > :last-child .cta').innerText(), 'Instalar app', 'no navegador o botão do fim instala');
  await page.locator('main > :last-child .cta').click();
  await page.waitForSelector('nav [data-view="mais"].is-active');
  await page.goto(url + 'sobre.html');
  assert.ok(await page.locator('.backup-tip').isVisible());
  const end = page.locator('.end-cta');
  assert.match(await end.getAttribute('class'), /reveal/);
  await end.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.end-cta').classList.contains('is-in'));
});

await test('Lançar: Salvar lote fixo embaixo diz quantos produtos vão', async page => {
  await nav(page, 'lancamentos');
  const b = page.locator('#lot-save-btn');
  assert.equal((await b.textContent()).trim(), 'Salvar lote');
  await page.locator('[data-action="pq-plus"]').first().click();
  await page.waitForFunction(() => document.querySelector('#lot-save-btn').textContent.trim() === 'Salvar lote · 1 produto');
  await page.locator('[name=product]').first().fill('Molho');
  await page.locator('[name=qty]').first().fill('2');
  await page.waitForFunction(() => document.querySelector('#lot-save-btn').textContent.includes('2 produtos'));
  assert.equal(await page.locator('.lot-save').evaluate(e => getComputedStyle(e).position), 'sticky');
});

await test('Tarefas atrasadas em destaque e contadas no Plantão; Lançar vazio diz Nada ainda', async page => {
  const dia = await page.evaluate(() => { shift().period = 'dia'; save(); return shift().date; });
  await page.clock.setFixedTime(new Date(dia + 'T12:00:00'));
  await page.evaluate(() => { state.tasks.unshift({ id: 'fei', name: 'Tarefa feita', categories: ['Diurno'] }); state.tasks.push({ id: 'atr', name: 'Tarefa atrasada', categories: ['Diurno'], times: ['11:00'] }); save(); render(); });
  const tiles = page.locator('.now-tile');
  assert.match(await tiles.nth(0).textContent(), /Lançar\s*—\s*Nada ainda/);
  assert.equal(await tiles.nth(0).locator('i.is-late').count(), 0, 'Nada ainda não fica vermelho');
  assert.match(await tiles.nth(1).textContent(), /1 atrasada/);
  await nav(page, 'tarefas');
  assert.ok(await page.locator('.compact-row.is-late').first().isVisible());
  await page.evaluate(() => { state.tasks[0].doneBy = [shift().id]; save(); render(); });
  const box = sel => page.locator(sel).first().boundingBox();
  const [late, done] = [await box('.compact-row.is-late'), await box('.compact-row.is-done')];
  assert.equal(Math.round(late.x), Math.round(done.x), 'atrasada começa onde a feita começa');
  assert.equal(Math.round(late.width), Math.round(done.width), 'mesma largura da feita');
});

await test('Fotos: Câmera e Galeria no topo, Baixar e Compartilhar em cada plantão', async page => {
  await addPhotos(page, 1);
  await page.locator('.foto-grupo').waitFor();
  const l = await page.locator('.photo-bar.pb-2 .button').allTextContents();
  assert.deepEqual(l.map(x => x.trim()), ['Câmera', 'Galeria', 'Baixar', 'Compartilhar']);
});

// Fotos de verdade (desenhadas aqui), em dois plantões.
const fotosEmDoisPlantoes = page => page.evaluate(async () => {
  const mk = async (n, cat, sid, em) => { for (let i = 1; i <= n; i++) { const k = document.createElement('canvas'); k.width = 1200; k.height = 1600; k.getContext('2d').fillRect(0, 0, 600, 900); const p = await storePhoto(await new Promise(r => k.toBlob(r, 'image/jpeg', .8)), { context: 'Rotas', category: cat, shiftId: sid, name: `${cat} ${i} · 0${i}:10` }); p.createdAt = em + i } };
  state.shifts.push({ id: 'velho', date: '2026-12-01', period: 'dia', areas: {}, createdAt: '2026-12-01T12:00:00Z' });
  await mk(2, 'Balcão', 'velho', '2026-12-01T12:00:0'); await mk(3, 'Salão', state.currentShiftId, '2026-12-24T12:00:0');
  save(); go('fotos');
});

await test('Fotos: um grupo por plantão, só o mais novo aberto, com miniatura leve', async page => {
  await fotosEmDoisPlantoes(page);
  const g = page.locator('.foto-grupo');
  assert.equal(await g.count(), 2);
  assert.deepEqual(await g.evaluateAll(l => l.map(d => d.open + ':' + d.querySelectorAll('.photo').length)), ['true:3', 'false:0']);
  assert.match(await g.nth(1).locator('summary').textContent(), /01\/12\/26.*Diurno.*2 fotos/);
  await page.waitForFunction(() => [...document.querySelectorAll('img[data-mini]')].every(i => i.naturalWidth === 320), null, { timeout: 5000 });
  const [mini, inteira] = await page.evaluate(async () => { const id = state.photos.at(-1).id; return [(await idbGet('mini-' + id)).size, (await idbGet(id)).size] });
  assert.ok(mini < inteira, 'a miniatura é menor que a foto');
  await g.nth(1).locator('summary').click();
  await g.nth(1).locator('.photo').first().waitFor();
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.__n = d.files.length }; });
  await g.nth(1).locator('[data-action="fotos-share"]').click();
  await page.waitForFunction(() => window.__n === 2);
});

await test('Fotos: abrir, passar para a próxima, zoom, observação e Voltar', async page => {
  await fotosEmDoisPlantoes(page);
  await page.locator('.photo-open').first().click();
  const nome = page.locator('.pswp__pe b').first();
  await nome.waitFor();
  assert.equal(await nome.textContent(), 'Salão 3');
  await page.waitForFunction(() => pswp.opener.isOpen);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.pswp__pe b').textContent === 'Salão 2');
  const naTela = () => page.waitForFunction(() => { const i = document.querySelector('.pswp__item[aria-hidden="false"] .pswp__img'); return i && i.naturalWidth === 1200 && i.getBoundingClientRect().width > 200 && !document.querySelector('.pswp__error-msg') });
  await naTela();
  const antes = await page.evaluate(() => { const z = pswp.currSlide.currZoomLevel; pswp.toggleZoom(); return z });
  await page.waitForFunction(z => pswp.currSlide.currZoomLevel > z * 1.5, antes);
  await page.locator('.pswp [data-action="foto-nota"]').click();
  await page.locator('[data-foto-nota] input').fill('Sem sachê');
  await page.locator('[data-action="foto-nota-ok"]').click();
  assert.equal((await data(page)).photos.find(p => p.name.startsWith('Salão 2')).note, 'Sem sachê');
  assert.equal(await page.locator('.photo figcaption b').textContent(), 'Sem sachê');
  await page.locator('.photo-open').first().click();
  await nome.waitFor();
  await naTela();
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector('.pswp'));
  // Voltar durante a abertura também fecha, e foto que sumiu do celular avisa.
  await page.evaluate(() => idbDel(state.photos.at(-1).id));
  await page.locator('.photo-open').first().click();
  await page.locator('.pswp__error-msg', { hasText: 'não foi encontrada' }).waitFor();
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector('.pswp'));
  assert.equal(await page.evaluate(() => view), 'fotos', 'Voltar fecha só a foto');
});

await test('Fotos: apagar vai para a lixeira, com Desfazer, Restaurar e saída depois de 7 dias', async page => {
  await fotosEmDoisPlantoes(page);
  const n = async () => { const d = await data(page); return d.photos.length + '/' + (d.photoTrash || []).length };
  await page.locator('.photo-del').first().click();
  assert.equal(await n(), '4/1');
  await page.locator('[data-action="undo"]').click();
  assert.equal(await n(), '5/0');
  await page.locator('.photo-del').first().click();
  await page.locator('.foto-lixo summary').click();
  await page.locator('[data-action="foto-volta"]').click();
  assert.equal(await n(), '5/0');
  await page.locator('.photo-del').first().click();
  await page.evaluate(() => { state.photoTrash[0].trashedAt = '2026-12-01T00:00:00Z'; save() });
  const id = (await data(page)).photoTrash[0].id;
  await page.reload();
  await page.waitForFunction(k => !JSON.parse(localStorage.getItem(k)).photoTrash.length, KEY);
  await page.waitForFunction(async id => !(await idbGet(id)), id);
});

await test('Fechar o app não perde as quantidades do Lançar nem a rota aberta', async page => {
  await nav(page, 'lancamentos');
  for (let i = 0; i < 3; i++) await page.locator('[data-action="pq-plus"]').first().click();
  await nav(page, 'rotas');
  await page.evaluate(() => { routeFilter = 'Rota hora a hora' });
  await page.evaluate(() => guardaAgora());
  await page.reload();
  await nav(page, 'rotas');
  assert.equal(await page.evaluate(() => routeFilter), 'Rota hora a hora');
  await nav(page, 'lancamentos');
  assert.equal(await page.locator('[data-pqi]').first().inputValue(), '3');
  await page.evaluate(() => { state.currentShiftId = 'outro'; state.shifts.push({ id: 'outro', date: '2026-12-25', areas: {} }); save(); apagando = true });
  await page.reload();
  assert.equal(await page.evaluate(() => Object.keys(presetQty).length), 0, 'contagem de um plantão não entra em outro');
});

// Microfone de mentira: o teste diz o que o navegador "ouviu".
const comVoz = async (page, api = true, falhaAoIniciar = false) => {
  await page.addInitScript(([tem, falha]) => {
    const fala = class { start() { if (falha) throw new Error('microfone indisponível'); window.__voz = this; window.__inicios = (window.__inicios || 0) + 1 } abort() {} };
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    if (tem) window.webkitSpeechRecognition = fala;
  }, [api, falhaAoIniciar]);
  await page.reload();
  await page.evaluate(() => { vozLista = 'Estoque seco'; go('duplavoz') });
  await page.locator('[data-action="voz-liga"]').click();
};
const ouve = async (page, ...partes) => { await page.evaluate(l => window.__voz.onresult({ results: l.map(t => [{ transcript: t }]) }), partes); await page.waitForTimeout(600); };
const dataDe = (page, nome) => page.evaluate(n => { const x = Object.values(state.checks).flat().find(y => y.name === n); return [vozData(x), vozT.datas[x.id] !== undefined] }, nome);

await test('Voz: falar produto e data preenche o item certo, em qualquer lista', async page => {
  await comVoz(page);
  await ouve(page, 'batata doce 12 do 3 de 27');
  assert.deepEqual(await dataDe(page, 'BATATA DOCE'), ['12/03/27', true]);
  assert.equal(await page.locator('.voz-linha b').first().textContent(), '12/03/27');
  assert.equal(await page.locator('[aria-label="Validade de BATATA DOCE"]').inputValue(), '12/03/27', 'a lista mostra na hora');
  await ouve(page, 'batata doce 12 do 3 de 27', 'batata doce 12 do 3 de 27 suco de laranja vinte de abril de vinte e sete');
  assert.deepEqual(await dataDe(page, 'SUCO LARANJA'), ['20/04/27', true], 'item de outra lista');
  await ouve(page, 'batata doce 12 do 3 de 27 suco de laranja 21 de abril de 27');
  assert.deepEqual(await dataDe(page, 'SUCO LARANJA'), ['21/04/27', true], 'o navegador corrigiu, o app corrige');
  await page.locator('[data-action="voz-volta"]').first().click();
  assert.deepEqual(await dataDe(page, 'SUCO LARANJA'), ['', false], 'desfaz só aquele');
  assert.deepEqual(await dataDe(page, 'BATATA DOCE'), ['12/03/27', true]);
  const real = () => page.evaluate(() => { const x = state.checks['Estoque seco'].find(y => y.name === 'BATATA DOCE'); return [x.date, x.done] });
  assert.deepEqual(await real(), ['', false], 'a Dupla do app não muda sozinha');
  await page.locator('[data-action="voz-para"]').click();
  await page.locator('[data-action="voz-levar"]').click();
  assert.deepEqual(await real(), ['12/03/27', true], 'só muda com o toque');
});

await test('Voz: na dúvida ou sem o ano, não anota; nome novo é aprendido', async page => {
  await comVoz(page);
  await ouve(page, 'batata 12 do 3 de 27');
  assert.equal(await page.locator('.voz-duvida').count(), 1, 'batata serve a dois itens: pergunta');
  assert.deepEqual(await dataDe(page, 'BATATA DOCE'), ['', false]);
  await page.locator('.voz-op .button', { hasText: /tempero/i }).click();
  assert.deepEqual(await dataDe(page, 'BATATA COM TEMPERO'), ['12/03/27', true]);
  assert.equal(await page.evaluate(() => Object.keys(vozT.apelidos).length), 0, 'nome que serve a dois não é aprendido');
  await page.evaluate(() => window.__voz.onend()); await page.waitForTimeout(200);
  await ouve(page, 'óleo especial 1 do 5 de 27');
  await page.locator('[data-voz-outro]').selectOption({ label: await page.evaluate(() => nice('GORDURA')) });
  assert.deepEqual(await dataDe(page, 'GORDURA'), ['01/05/27', true]);
  await page.evaluate(() => window.__voz.onend()); await page.waitForTimeout(200);
  await ouve(page, 'óleo especial 2 do 6 de 27');
  assert.deepEqual(await dataDe(page, 'GORDURA'), ['02/06/27', true], 'da segunda vez já sabe');
  await page.evaluate(() => window.__voz.onend()); await page.waitForTimeout(200);
  await ouve(page, 'azeite 12 do 3 vinagre 10 do 4 de 27');
  assert.deepEqual(await dataDe(page, 'AZEITE'), ['', false], 'sem ano não adivinha');
  assert.ok(await page.locator('.voz-linha.is-falta', { hasText: 'Faltou o ano' }).isVisible());
  assert.deepEqual(await dataDe(page, 'VINAGRE'), ['10/04/27', true]);
});

await test('Voz: a escuta volta sozinha, junta a frase cortada e para ao sair da tela', async page => {
  await comVoz(page);
  await ouve(page, 'azeite 12 do 3');
  await page.evaluate(() => window.__voz.onend()); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__inicios), 2, 'ligou de novo');
  await ouve(page, 'de 27');
  assert.deepEqual(await dataDe(page, 'AZEITE'), ['12/03/27', true], 'o ano veio na escuta seguinte');
  await nav(page, 'rotas');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => voz), null, 'microfone desligado fora da Dupla');
});

await test('Voz: sem reconhecimento no navegador ou sem internet, usa o microfone do teclado', async page => {
  await comVoz(page, false);
  await page.locator('[data-voz-campo]').fill('molho tasty 10 do 4 de 27');
  await page.waitForTimeout(600);
  assert.deepEqual(await dataDe(page, 'MOLHO TASTY'), ['10/04/27', true]);
  await page.locator('[data-action="voz-para"]').click();
  assert.equal(await page.locator('.voz-bar').count(), 0);
  await comVoz(page);
  assert.equal(await page.locator('#voz-texto').getAttribute('role'), 'status', 'estado anunciado para leitor de tela');
  assert.equal(await page.locator('#voz-texto').getAttribute('aria-live'), 'polite');
  await page.evaluate(() => window.__voz.onerror({ error: 'network' }));
  assert.match(await page.locator('.voz-campo').textContent(), /Sem internet/);
  await page.locator('[data-action="voz-para"]').click();
  await page.locator('[data-action="voz-liga"]').click();
  await page.evaluate(() => window.__voz.onerror({ error: 'not-allowed' }));
  assert.match(await page.locator('.voz-campo').textContent(), /microfone está bloqueado/);
  await page.locator('[data-action="voz-para"]').click();
  await page.locator('[data-action="voz-liga"]').click();
  await page.evaluate(() => window.__voz.onerror({ error: 'audio-capture' }));
  assert.match(await page.locator('.voz-campo').textContent(), /Não encontrei um microfone/);
});

await test('Voz: explica bloqueio do navegador e idioma não disponível', async page => {
  await comVoz(page);
  for (const [erro, mensagem] of [
    ['service-not-allowed', /reconhecimento de voz está bloqueado/],
    ['language-not-supported', /português não está disponível/],
  ]) {
    await page.evaluate(e => window.__voz.onerror({ error: e }), erro);
    assert.match(await page.locator('.voz-campo').textContent(), mensagem);
    await page.locator('[data-action="voz-para"]').click();
    await page.locator('[data-action="voz-liga"]').click();
  }
});

await test('Voz: se o microfone não iniciar, oferece o teclado', async page => {
  await comVoz(page, true, true);
  assert.match(await page.locator('.voz-campo').textContent(), /Este navegador não deixa o app ouvir/);
});

// iPhone instalado: sem reconhecimento no navegador, grava e o servidor devolve o texto. O microfone e o servidor são de mentira.
const comServidor = async (page, responde) => {
  const pedidos = [];
  await page.route('**/voz', async r => { const b = r.request().postDataBuffer(); pedidos.push(b); await r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, ...await responde(pedidos.length) }); });
  await page.addInitScript(() => {
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    navigator.mediaDevices.getUserMedia = async () => {
      const c = new AudioContext(), o = c.createOscillator(), g = window.__ganho = c.createGain(), s = c.createMediaStreamDestination();
      await c.resume(); g.gain.value = 0; o.connect(g).connect(s); o.start(); window.__trilha = s.stream.getTracks()[0]; return s.stream;
    };
  });
  await page.reload();
  await page.evaluate(() => { vozLista = 'Estoque seco'; go('duplavoz') });
  await page.locator('[data-action="voz-liga"]').click();
  await page.waitForFunction(() => document.querySelector('#voz-texto')?.textContent === 'Pode falar.');
  return pedidos;
};
const fala = async (page, ms = 700) => { await page.evaluate(() => { __ganho.gain.value = .3 }); await page.waitForTimeout(ms); await page.evaluate(() => { __ganho.gain.value = 0 }); };
const texto = t => ({ json: { texto: t } });

await test('Voz pelo servidor: corta no silêncio, junta as falas e desliga o microfone', async page => {
  const diz = ['Batata doce, 12 do 3 de 20 e 7.', 'Azeite, 10 do 4', 'de 27', 'Molho Tasty, 326 de 2027.', 'Vinagre, 5 do 5 de 20 e de 7.'];
  const pedidos = await comServidor(page, n => texto(diz[n - 1]));
  await page.waitForTimeout(700);
  assert.equal(pedidos.length, 0, 'silêncio não vai para o servidor');
  for (let i = 1; i <= 4; i++) { await fala(page); await page.waitForFunction(() => !voz.grava.corte.fala && !voz.grava.indo && !voz.grava.fila.length); }
  assert.equal(pedidos.length, 4); assert.equal(pedidos[0].toString('latin1', 0, 4), 'RIFF'); assert.equal(pedidos[0].readUInt32LE(24), 16000);
  assert.ok(pedidos[0].length > 32000 && pedidos[0].length < 100000, 'só o pedaço da fala: ' + pedidos[0].length);
  assert.deepEqual(await dataDe(page, 'BATATA DOCE'), ['12/03/27', true]);
  assert.deepEqual(await dataDe(page, 'AZEITE'), ['10/04/27', true], 'o ano veio na fala seguinte');
  assert.deepEqual(await dataDe(page, 'MOLHO TASTY'), ['', false], 'data mal ouvida não entra');
  assert.ok(await page.locator('.voz-linha.is-falta', { hasText: 'Faltou a data certa' }).isVisible());
  // Parar no meio da fala: ela ainda vale.
  await page.evaluate(() => { __ganho.gain.value = .3 }); await page.waitForTimeout(600);
  await page.locator('[data-action="voz-para"]').click();
  assert.equal(await page.evaluate(() => __trilha.readyState), 'ended', 'microfone desligado na hora');
  await page.waitForFunction(() => voz === null);
  assert.deepEqual(await dataDe(page, 'VINAGRE'), ['05/05/27', true]);
});

await test('Voz pelo servidor: cota no fim ou erro cai no microfone do teclado; sair da tela desliga', async page => {
  let status = 429, erro = 'limite deste celular';
  await comServidor(page, () => ({ status, json: { erro } }));
  await fala(page);
  await page.waitForFunction(() => /Este celular já usou a voz de hoje/.test(document.querySelector('.voz-campo')?.textContent));
  erro = 'limite do dia'; await page.locator('[data-action="voz-para"]').click(); await page.locator('[data-action="voz-liga"]').click(); await page.waitForFunction(() => document.querySelector('#voz-texto')?.textContent === 'Pode falar.'); await fala(page);
  await page.waitForFunction(() => /cota de voz de hoje acabou/.test(document.querySelector('.voz-campo')?.textContent));
  assert.equal(await page.evaluate(() => __trilha.readyState), 'ended');
  await page.locator('[data-voz-campo]').fill('molho tasty 10 do 4 de 27'); await page.waitForTimeout(600);
  assert.deepEqual(await dataDe(page, 'MOLHO TASTY'), ['10/04/27', true]);
  await page.locator('[data-action="voz-para"]').click();
  status = 502; await page.locator('[data-action="voz-liga"]').click();
  await page.waitForFunction(() => document.querySelector('#voz-texto')?.textContent === 'Pode falar.');
  await fala(page);
  await page.waitForFunction(() => /não respondeu/.test(document.querySelector('.voz-campo')?.textContent));
  await page.locator('[data-action="voz-para"]').click();
  await page.locator('[data-action="voz-liga"]').click();
  await page.waitForFunction(() => document.querySelector('#voz-texto')?.textContent === 'Pode falar.');
  await nav(page, 'rotas'); await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => [voz, __trilha.readyState]), [null, 'ended'], 'nada fica ouvindo fora da tela');
});

// Sem internet: o leitor de verdade (tinyasr/) ouve uma gravação feita com voz de computador (test-voz.wav).
await test('Voz sem internet: baixa no toque, ouve com a internet desligada e apaga', async page => {
  await page.addInitScript(() => {
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    navigator.mediaDevices.getUserMedia = async () => {
      const c = new AudioContext(), d = c.createMediaStreamDestination(), s = c.createBufferSource();
      s.buffer = await c.decodeAudioData(window.__som.slice(0)); s.connect(d); await c.resume(); window.__toca = () => s.start(); window.__trilha = d.stream.getTracks()[0]; return d.stream;
    };
  });
  await page.reload();
  const modo = t => page.locator('.vl-escolha .chip', { hasText: t }).click(), apaga = page.locator('[data-action="voz-apaga"]'), baixa = page.locator('[data-action="voz-baixa"]');
  await page.evaluate(async () => { window.__som = await (await fetch('test-voz.wav')).arrayBuffer(); go('duplavoz') });
  assert.equal(await baixa.count(), 0, 'com internet é o padrão');
  pedidos = [];
  await modo('Sem internet');
  assert.equal(await page.locator('[data-action="voz-liga"]').count(), 0, 'antes de baixar não dá para falar');
  assert.ok(!pedidos.some(u => u.includes('tinyasr/')), 'nada baixa antes do toque');
  // A internet cai no meio: avisa, não guarda pela metade e deixa tentar de novo.
  await page.route('**/tinyasr/*.tzf.gz', r => r.abort());
  await baixa.click(); await page.locator('#toast-root, .toast').filter({ hasText: 'Não baixou' }).first().waitFor();
  assert.equal(await page.evaluate(() => vlTem), false);
  await page.unroute('**/tinyasr/*.tzf.gz');
  await baixa.click(); await page.locator('[data-action="voz-liga"]').waitFor();
  await page.evaluate(() => fetch('voz-micro.js?v=' + APP_BUILD)); // no app de verdade, o sw.js guarda estes dois
  await page.route('**/*', r => /voz-micro|ouvinte/.test(r.request().url()) ? r.fallback() : r.abort());
  await page.locator('[data-action="voz-liga"]').click();
  await page.waitForFunction(() => document.querySelector('#voz-texto')?.textContent === 'Pode falar.');
  assert.match(await page.locator('.voz-bar').textContent(), /Nada sai dele/);
  await page.evaluate(() => __toca());
  await page.waitForFunction(() => voz.log.length === 2, null, { timeout: 60000 });
  assert.deepEqual(await dataDe(page, 'FEIJÃO PRETO'), ['11/12/27', true]);
  assert.deepEqual(await dataDe(page, 'CAFÉ MOÍDO'), ['27/10/26', true]);
  await page.locator('[data-action="voz-para"]').click(); await page.waitForFunction(() => voz === null);
  assert.deepEqual(await page.evaluate(() => [vlOuvinte, __trilha.readyState]), [null, 'ended'], 'a peça sai da memória e o microfone desliga');
  assert.equal(await page.evaluate(() => vlArruma('Mix 7 do 8 D26. Xarope 9 dos 5 de 26. Torta 7 no 6, 26. Pepino 23 do 7 e 27. Molho 20 do 2D27. Bolo 3 do 9 e de 26')), 'Mix 7 do 8 de 26. Xarope 9 do 5 de 26. Torta 7 do 6 de 26. Pepino 23 do 7 de 27. Molho 20 do 2 de 27. Bolo 3 do 9 de 26');
  await apaga.click(); await page.locator('.modal .button', { hasText: 'Apagar' }).last().click(); await baixa.waitFor();
  assert.equal(await page.evaluate(() => caches.has('plano-tinyasr')), false);
  await modo('Com internet'); assert.ok(await page.locator('[data-action="voz-liga"]').isVisible());
});

await test('Plantão de outro dia: pergunta uma vez, e o da noite vale depois da meia-noite', async page => {
  const abre = async (hora, date) => {
    await page.clock.setFixedTime(new Date(hora));
    await page.evaluate(d => { document.querySelector('#modal-root').innerHTML = ''; shift().date = d; state.settings.velhoVisto = ''; save(); view = 'plantao'; render(); perguntaVelho() }, date);
    return [await page.locator('.modal').count(), await page.locator('button.av-row[data-action="open-shift"]').count()];
  };
  assert.deepEqual(await abre('2026-12-22T23:30:00', '2026-12-22'), [0, 0], 'no próprio dia');
  assert.deepEqual(await abre('2026-12-23T02:50:00', '2026-12-22'), [0, 0], 'madrugada do mesmo plantão');
  assert.deepEqual(await abre('2026-12-23T04:59:00', '2026-12-22'), [0, 0], 'até 5h');
  assert.equal(await page.evaluate(() => diaLoja()), '2026-12-22', 'plantão criado de madrugada leva a data da noite');
  assert.equal(await page.evaluate(() => lateMin({ time: '23:00', t: { doneBy: [] } }, shift())), 359, 'tarefa das 23h segue atrasada depois da meia-noite');
  assert.deepEqual(await abre('2026-12-22T20:00:00', '2026-12-22'), [0, 0]);
  assert.equal(await page.evaluate(() => lateMin({ time: '01:00', t: { doneBy: [] } }, shift())), 0, 'tarefa de 1h não está atrasada às 20h');
  assert.deepEqual(await abre('2026-12-24T17:00:00', '2026-12-22'), [1, 1], 'outro dia');
  assert.equal(await page.locator('.modal h2').textContent(), 'Este plantão é de terça');
  await page.locator('.modal [data-action="close"].button').click();
  await page.evaluate(() => perguntaVelho());
  assert.equal(await page.locator('.modal').count(), 0, 'não insiste no mesmo dia');
  await page.locator('button.av-row[data-action="open-shift"]').click();
  assert.equal(await page.locator('[name="date"]').inputValue(), '2026-12-24');
  await page.locator('[data-action="start-shift"]').click();
  assert.equal(await page.locator('button.av-row[data-action="open-shift"]').count(), 0);
  assert.equal(await page.evaluate(() => state.shifts.length), 2, 'o antigo continua guardado');
});

await test('Fotos: segurar uma foto da lixeira não liga a seleção', async page => {
  await addPhotos(page, 2);
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length >= 2, KEY);
  await page.evaluate(() => { trashPhotos([state.photos[0]]); openEdits.add('foto-lixo'); render() });
  const blocked = await page.locator('.foto-lixo img').first().evaluate(img => !img.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.ok(blocked, 'segurar não abre o menu do navegador');
  assert.equal(await page.locator('.sel-bar').count(), 0, 'nada de "1 selecionada" sem foto marcada');
  assert.equal(await page.locator('.foto-lixo .photo').count(), 1, 'a lixeira continua na tela');
  await page.locator('.foto-lixo .photo-open').first().click();
  assert.equal(await page.evaluate(() => state.photos.length), 2, 'tocar restaura');
});

await test('Fotos: segurar seleciona (sem menu do navegador), Selecionar, hora em cima', async page => {
  await addPhotos(page, 3);
  await page.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).photos || []).length >= 3, KEY);
  await page.evaluate(() => { state.photos.forEach((p, i) => { p.name = 'Rota Salão ' + (i + 1) + ' · 05:4' + i }); save(); render(); });
  const fig = page.locator('.photo').first();
  assert.match(await fig.locator('.photo-time').textContent(), /^05:4\d$/, 'hora em cima');
  assert.match(await fig.locator('figcaption').textContent(), /^Rota Salão \d$/, 'embaixo só o nome');
  const blocked = await fig.locator('img').evaluate(img => !img.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.ok(blocked, 'segurar não abre o menu do navegador');
  assert.equal((await page.locator('.sel-bar b').textContent()).trim(), '1 selecionada');
  await page.locator('.photo').nth(1).locator('.photo-open').click();
  assert.equal((await page.locator('.sel-bar b').textContent()).trim(), '2 selecionadas');
  assert.deepEqual((await page.locator('.sel-bar .button').allTextContents()).map(x => x.trim()), ['Baixar', 'Compartilhar', 'Apagar']);
  await page.locator('[data-action="sel-all"]').click();
  assert.equal((await page.locator('.sel-bar b').textContent()).trim(), '3 selecionadas');
  await page.locator('[data-action="sel-all"]').click();
  assert.equal(await page.locator('.sel-bar').count(), 0, 'Desmarcar todas volta ao normal');
  await page.locator('[data-action="sel-start"]').click();
  await page.locator('.photo').first().locator('.photo-open').click();
  await page.locator('.photo').first().locator('.photo-open').click();
  assert.equal(await page.locator('.sel-bar').count(), 0, 'desmarcar a última volta ao normal');
  await page.locator('[data-action="sel-start"]').click();
  const [a, c] = await Promise.all(['sel-all', 'sel-cancel'].map(x => page.locator(`[data-action="${x}"]`).boundingBox()));
  assert.ok(Math.abs(a.y - c.y) < 1 && a.x + a.width <= c.x, 'Marcar todas e Cancelar lado a lado');
  await page.locator('[data-action="sel-cancel"]').click();
  assert.equal(await page.locator('.sel-bar').count(), 0);
  await page.locator('[data-action="sel-start"]').click();
  await page.locator('.photo').first().locator('.photo-open').click();
  await page.locator('[data-action="sel-delete"]').click();
  await askYes(page);
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).photos.length === 2, KEY);
  assert.equal(await page.locator('.sel-bar').count(), 0, 'sai da seleção depois de apagar');
});

const histGap = async page => {
  const [s, h] = await Promise.all(['[data-action="start-shift"]', '.hist-row .button'].map(x => page.locator(x).boundingBox()));
  assert.ok(h.y - (s.y + s.height) >= 12, 'Ver histórico separado do Iniciar plantão');
};
histGap.options = { shift: false };
await test('Plantão sem turno: Ver histórico não encosta no Iniciar plantão', histGap);

await test('Excluir plantão: Desfazer na hora e Restaurar por 7 dias em Dados e backup', async page => {
  await page.evaluate(() => { state.shifts.push({ id: 'velho', date: '2026-12-01', areas: {} }); save(); render(); });
  await more(page, 'historico');
  await page.locator('[data-action="hist-open"][data-id="velho"]').click();
  await page.locator('[data-action="delete-shift"][data-id="velho"]').click();
  assert.ok(!(await data(page)).shifts.some(s => s.id === 'velho'));
  await page.locator('[data-action="undo"]').click();
  assert.ok((await data(page)).shifts.some(s => s.id === 'velho'), 'Desfazer volta');
  await page.locator('[data-action="hist-open"][data-id="velho"]').click();
  await page.locator('[data-action="delete-shift"][data-id="velho"]').click();
  await page.evaluate(() => { trashIt({ id: 'tarefa', name: 'Tarefa excluída', categories: ['Tarefas'] }, 'task'); save() });
  await noBackup(page, 'bk-traz', 'ver-excluidos'); const linhas = () => page.locator('.modal .trash-list li').allTextContents();
  assert.match((await linhas()).join(' | '), /Plantão de 01\/12/); assert.equal((await linhas()).length, 2);
  await page.locator('[data-action="restore-trash"][data-id="velho"]').click();
  const d = await data(page);
  assert.ok(d.shifts.some(s => s.id === 'velho' && !s.trashKind), 'restaurado');
  assert.match((await linhas()).join(' | '), /^Tarefa: Tarefa excluída/, 'A janela continua aberta com o que falta');
  await page.locator('[data-action="restore-trash"][data-id="tarefa"]').click(); await page.locator('.modal').waitFor({ state: 'detached' });
  await page.locator('[data-action="ver-excluidos"]').click(); assert.match(await page.locator('.modal').textContent(), /Nada excluído/); await page.locator('.modal [data-action="close"]').click();
  await page.evaluate(() => { state.trash.push({ id: 'antigo', name: 'x', trashKind: 'task', trashedAt: new Date(Date.now() - 8 * 864e5).toISOString() }); save(); render(); });
  await page.locator('[data-action="ver-excluidos"]').click(); assert.match(await page.locator('.modal').textContent(), /Nada excluído/, 'mais de 7 dias não aparece');
});

await test('Relatórios: Delivery com teclado de números e dois-pontos sozinho', async page => {
  await more(page, 'relatorios');
  const f = page.locator('[data-report-key="Delivery"]').first();
  assert.equal(await f.getAttribute('inputmode'), 'numeric');
  await f.pressSequentially('4');
  assert.equal(await f.inputValue(), '0:04', 'dois-pontos já no primeiro número');
  await f.pressSequentially('1');
  assert.equal(await f.inputValue(), '0:41');
  await f.pressSequentially('8');
  assert.equal(await f.inputValue(), '4:18');
  await f.press('Backspace');
  assert.equal(await f.inputValue(), '0:41', 'apagar volta um número');
  await f.fill(''); await f.pressSequentially('1205');
  assert.equal(await f.inputValue(), '12:05');
});

// ---- v0.110: os cinco consertos da avaliação ----
await test('Relatórios: tocar no número já troca, e o segundo toque só põe o cursor', async page => {
  await more(page, 'relatorios');
  const f = page.locator('details.rb-last [data-report-key="MFY"]');
  await f.fill('49'); await f.blur();
  await f.click(); await page.keyboard.type('52');
  assert.equal(await f.inputValue(), '52', 'o 49 saiu sem precisar apagar');
  await page.waitForTimeout(700);
  await f.click();
  assert.equal(await f.evaluate(e => e.selectionEnd - e.selectionStart), 0, 'quem quer corrigir um número só toca de novo');
});

await test('Relatórios: a parte da última hora já vem aberta, e fechar continua valendo', async page => {
  await more(page, 'relatorios');
  assert.equal(await page.locator('details.report-block[open]').count(), 1);
  assert.ok(await page.locator('details.rb-last [data-report-key="MFY"]').isVisible());
  await page.locator('details.rb-last summary').click();
  await nav(page, 'plantao'); await more(page, 'relatorios');
  assert.equal(await page.locator('details.rb-last[open]').count(), 0);
});

// O navegador avisa que a caixa abriu um instante depois do toque. Antes, redesenhar nesse meio fechava a caixa.
await test('Caixa continua aberta se a tela for redesenhada no instante do toque', async page => {
  await more(page, 'relatorios');
  const toca = (sel, f) => page.evaluate(([sel, f]) => { document.querySelector(sel + ' summary').click(); if (f) { const i = document.querySelector(sel + ' [data-report-key="MFY"]'); i.value = '45'; i.dispatchEvent(new Event('input', { bubbles: true })); } else render(); return document.querySelector(sel).open; }, [sel, f]);
  assert.equal(await toca('details.rb-day', true), true, 'abriu e digitou'); assert.equal(await toca('details.rb-shift'), true);
  await page.waitForTimeout(100); await page.evaluate(() => render());
  assert.deepEqual(await page.locator('details.report-block[open]').evaluateAll(l => l.map(d => d.dataset.edit)), ['rep-last', 'rep-day', 'rep-shift']);
  assert.equal(await toca('details.rb-day'), false, 'fechar também vale');
  await page.waitForTimeout(100); await page.evaluate(() => { openEdits.add('rep-day'); render(); });
  assert.equal(await page.locator('details.rb-day[open]').count(), 1, 'e o app continua podendo abrir uma caixa');
});

await test('Relatórios: digitou, entra no relatório; a caixinha e apagar tudo tiram', async page => {
  await more(page, 'relatorios');
  const bloco = page.locator('details.rb-day'), caixa = bloco.locator('[data-report-section]'), previa = () => page.locator('#report-preview').textContent();
  await bloco.locator('summary').click();
  assert.doesNotMatch(await previa(), /Tempos acumulados do dia/);
  await bloco.locator('[data-report-key="MFY"]').pressSequentially('45');
  assert.match(await previa(), /Tempos acumulados do dia\s*MFY: 45✅\s*OEPE: Sem acesso❌/);
  assert.ok(await caixa.isChecked()); assert.equal(await bloco.locator('summary .pill').count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.reportKey), 'MFY', 'continua no mesmo campo');
  await caixa.uncheck();
  assert.doesNotMatch(await previa(), /Tempos acumulados do dia/, 'tirar na caixinha vale mais');
  await bloco.locator('[data-report-key="OEPE"]').fill('90');
  assert.match(await previa(), /do dia\s*MFY: 45✅\s*OEPE: 90✅/, 'digitou de novo, volta');
  for (const k of ['MFY', 'OEPE']) await bloco.locator(`[data-report-key="${k}"]`).fill('');
  assert.doesNotMatch(await previa(), /Tempos acumulados do dia/, 'digitado no lugar errado e apagado não deixa Sem acesso no relatório');
  await caixa.check();
  assert.match(await previa(), /do dia\s*MFY: Sem acesso❌/, 'marcar em branco segue mandando Sem acesso');
  await page.reload(); await more(page, 'relatorios');
  assert.match(await previa(), /do dia\s*MFY: Sem acesso❌/, 'fica guardado');
});

await test('Relatórios: plantão novo começa em branco, e o antigo guarda os tempos dele', async page => {
  const velho = (await data(page)).currentShiftId, previa = () => page.locator('#report-preview').textContent();
  await more(page, 'relatorios');
  await page.locator('details.rb-last [data-report-key="MFY"]').fill('49');
  await page.locator('details[data-edit="rep-ind"] summary').click();
  await page.locator('[data-person="sale"]').fill('12.345,00');
  await page.locator('details.rb-month summary').click();
  await page.locator('details.rb-month [data-report-key="MFY"]').fill('47');
  await page.locator('[data-month="end"]').fill('10');
  const antes = await previa();
  assert.match(antes, /MFY: 49✅/); assert.match(antes, /do mês 1 a 10\s*MFY: 47✅/); assert.match(antes, /Venda do Atual: 12\.345,00/);
  await nav(page, 'plantao');
  await page.locator('.page-head [data-action="open-shift"]').click();
  await page.locator('.modal [data-action="start-shift"]').click();
  await page.locator('[data-action="start-shift-force"]').click();
  await more(page, 'relatorios');
  assert.match(await previa(), /^\*?Acompanhamento Loja \(DCR\)\*?\s*Informações\s*Venda do Atual: —\s*G\.P\.: —\s*G\.A\.: —$/, 'nada do plantão anterior');
  assert.equal(await page.locator('details.rb-last [data-report-key="MFY"]').inputValue(), '');
  await more(page, 'historico');
  await page.locator(`[data-action="hist-open"][data-id="${velho}"]`).click();
  await page.locator('.modal [data-action="open-shift-id"]').click();
  await more(page, 'relatorios');
  assert.equal(await previa(), antes, 'o plantão de antes continua com os dele');
});

await test('Relatórios: atualizar no meio do plantão não perde nem muda o que ia ser enviado', async page => {
  await page.evaluate(k => {
    const d = JSON.parse(localStorage.getItem(k)); delete d.settings.temposV110; d.shifts.forEach(s => delete s.tempos); delete d.avulso;
    d.reportMetrics = { last: { MFY: '49', OEPE: '58', R2P: '65', Delivery: '4:10' }, day: { MFY: '51', OEPE: '', R2P: '', Delivery: '', Pronto: '' }, shift: {}, month: {} };
    d.reportSections = { last: true, day: false, shift: false, month: false }; d.reportPeople.sale = '9.000,00';
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  await page.reload(); await more(page, 'relatorios');
  const previa = await page.locator('#report-preview').textContent();
  assert.match(previa, /última hora\s*MFY: 49✅\s*OEPE: 58✅\s*R2P: 65✅\s*Delivery: 4:10✅/); assert.match(previa, /Venda do Atual: 9\.000,00/);
  assert.doesNotMatch(previa, /do dia/, 'o que estava fora continua fora');
  assert.equal(await page.locator('details.rb-day [data-report-key="MFY"]').inputValue(), '51', 'mas o número está lá');
  assert.equal((await data(page)).reportMetrics.last.MFY, '49', 'nada foi apagado');
});

await test('Relatórios: número errado diz em que parte está', async page => {
  await more(page, 'relatorios');
  await page.locator('details.rb-last [data-report-key="OEPE"]').fill('5a');
  await page.locator('[data-action="copy-report"]').click();
  assert.equal(await lastToast(page), 'Corrija o OEPE da última hora');
});

await test('Relatórios: se o celular não deixa copiar, diz isso e não conta como enviado', async page => {
  await more(page, 'relatorios');
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new DOMException('negado', 'NotAllowedError'); }; });
  await page.locator('[data-action="copy-report"]').click();
  assert.equal(await lastToast(page), 'Não deu para copiar. Use o botão Compartilhar.');
  assert.ok(!(await data(page)).reportSentAt, 'o lembrete do relatório continua');
  // Sem Compartilhar no navegador, o botão vira copiar, e vale o mesmo.
  await page.evaluate(() => { navigator.share = undefined; });
  await page.locator('[data-action="share-report"]').click();
  assert.match(await lastToast(page), /^Não deu para copiar/);
  await page.evaluate(() => { navigator.clipboard.writeText = async t => { window.__copiado = t; }; });
  await page.locator('[data-action="copy-report"]').click();
  assert.equal(await lastToast(page), 'Relatório copiado. Cole no WhatsApp.');
  assert.ok((await data(page)).reportSentAt); assert.equal(await page.evaluate(() => window.__copiado), await page.evaluate(() => reportText()));
});

await test('Lançar: Desfazer no Lote salvo tira o lote e devolve as quantidades', async page => {
  await nav(page, 'lancamentos');
  const linha = page.locator('.preset-row').first(), nome = await linha.locator('b').textContent();
  await linha.locator('[data-action="pq-plus"]').click(); await linha.locator('[data-action="pq-plus"]').click();
  await page.locator('[name=product]').first().fill('Molho');
  await page.locator('[name=qty]').first().fill('3');
  await page.locator('#lot-save-btn').click();
  assert.equal((await data(page)).logs.length, 1); assert.equal(await page.locator('#lot-save-btn').textContent(), 'Salvar lote');
  await page.locator('#toast [data-action="undo"]').click();
  assert.equal((await data(page)).logs.length, 0, 'o lote saiu');
  assert.equal(await page.getByLabel('Quantidade de ' + nome).inputValue(), '2', 'e as quantidades voltaram para corrigir');
  assert.deepEqual(await page.evaluate(() => draft.filter(d => d.product)), [{ product: 'Molho', qty: '3' }]);
  assert.equal(await page.locator('[name=product]').first().inputValue(), 'Molho');
  assert.equal(await page.locator('#lot-save-btn').textContent(), 'Salvar lote · 2 produtos');
});

await test('Lançar: digitar troca o número, e o + soma depois de digitar', async page => {
  await nav(page, 'lancamentos');
  const linha = page.locator('.preset-row').first(), q = linha.locator('[data-pqi]');
  await linha.locator('[data-action="pq-plus"]').click();
  await q.click(); await page.keyboard.type('5');
  assert.equal(await q.inputValue(), '5', '1 e digitar 5 é 5');
  await page.locator('[name=product]').first().fill('Molho');
  const o = page.locator('[name=qty]').first();
  await o.click(); await page.keyboard.type('5');
  assert.equal(await o.inputValue(), '5');
  await page.locator('[data-action="qty-plus"]').first().click();
  assert.equal(await o.inputValue(), '6', '5 mais 1 é 6');
});

await test('Lançar: tocar no número do resumo corrige o que já foi salvo', async page => {
  await page.evaluate(() => {
    const id = shift().id, at = h => new Date(Date.now() - h * 36e5).toISOString();
    state.logs.push({ id: 'A', shiftId: id, type: 'Breaks', at: at(3), dashboard: true, items: [{ product: 'Coca', qty: 2 }, { product: 'Suco', qty: 4 }] },
      { id: 'B', shiftId: id, type: 'Breaks', at: at(2), dashboard: false, items: [{ product: 'Coca', qty: 3 }] },
      { id: 'C', shiftId: id, type: 'Breaks', at: at(1), dashboard: false, items: [{ product: 'Coca', qty: 3 }, { product: 'Água', qty: 1 }] });
    openEdits.add('sum-Breaks'); save(); go('lancamentos');
  });
  const campo = p => page.getByLabel('Total de ' + p, { exact: true }), linha = p => page.locator('.sum-row', { has: page.getByLabel('Total de ' + p, { exact: true }) });
  const total = async p => (await data(page)).logs.flatMap(l => l.items).filter(i => i.product === p).reduce((n, i) => n + i.qty, 0);
  const muda = async (p, v) => { await campo(p).click(); await page.keyboard.type(v); await page.keyboard.press('Enter'); await page.waitForTimeout(50); };
  assert.equal(await campo('Coca').inputValue(), '8');
  await muda('Coca', '4');
  assert.equal(await total('Coca'), 4); assert.match(await linha('Coca').textContent(), /falta 2/, 'sai primeiro do que ainda não foi lançado');
  assert.equal((await data(page)).logs.find(l => l.id === 'A').items[0].qty, 2, 'o que já foi lançado fica');
  assert.match(await lastToast(page), /Coca: 4/);
  await page.locator('#toast [data-action="undo"]').click();
  assert.equal(await campo('Coca').inputValue(), '8', 'Desfazer volta');
  await muda('Suco', '6');
  assert.equal(await total('Suco'), 6); assert.match(await linha('Suco').textContent(), /falta 2/, 'o que aumentou ainda falta lançar');
  assert.equal(await page.evaluate(() => Math.max(...state.logs.map(l => +new Date(l.at))) < Date.now() - 30 * 6e4), true, 'corrigir não conta como lançamento novo no aviso');
  await muda('Água', '0');
  assert.equal(await campo('Água').count(), 0, 'zero tira do resumo');
  await campo('Coca').click(); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter');
  assert.equal(await campo('Coca').inputValue(), '8', 'em branco não muda nada');
  await campo('Coca').click(); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true, 'Enter fecha o teclado');
});

await test('Validades: número sozinho segue a unidade que já estava', async page => {
  await page.evaluate(() => {
    applyPrivate({ format: 'plano-de-chao-particular', versao: 1, validades: { itens: [], produtos: [{ nome: 'Pão na chapa', horas: 1 / 6 }, { nome: 'Alface aberta', horas: 2 }] } }, 'Teste');
    state.routes.push(...[['r1', 'Queijo'], ['r2', 'Bacon'], ['r3', 'Molho'], ['r4', 'Picles']].map(([id, name]) => ({ id, name, categories: ['Rota teste'], checkedBy: [] }))); state.routeCats.push('Rota teste');
    state.validadesMinhas = { itens: { 'rota teste|queijo': '10 min', 'rota teste|bacon': '3 dias', 'rota teste|molho': '2h' }, produtos: {} }; save();
  });
  await more(page, 'validades');
  const produto = async (nome, v) => { await page.locator('.v-row', { hasText: nome }).click(); await page.locator('#modal-root [name=validade]').click(); await page.keyboard.type(v); await page.locator('[data-action="save-vprod"]').click(); return page.locator('.v-row', { hasText: nome }).locator('.vt').textContent(); };
  assert.equal(await produto('Pão na chapa', '15'), '15 min', 'era 10 min: 15 é 15 min, não 15 horas');
  assert.equal(await lastToast(page), 'Validade: 15 min');
  assert.equal(await produto('Alface aberta', '3'), '3h'); assert.equal(await produto('Alface aberta', '30 min'), '30 min', 'com a unidade escrita, vale a escrita');
  await nav(page, 'rotas');
  await page.evaluate(() => { routeFilter = 'Rota teste'; openEdits.add('Editar rotas').add('Editar rotas-itens'); render(); });
  const item = async (nome, v) => { await page.locator('.edit-box [data-action="rename-item"]', { hasText: nome }).click(); await page.locator('#modal-root [name=validade]').fill(v); await page.locator('[data-action="save-rename"]').click(); return page.locator('.item-box .compact-row', { hasText: nome }).locator('.vt').textContent(); };
  assert.equal(await item('Queijo', '15'), '15 min'); assert.equal(await lastToast(page), 'Validade: 15 min');
  assert.equal(await item('Bacon', '5'), '5 dias'); assert.equal(await item('Bacon', '1'), '1 dia');
  assert.equal(await item('Molho', '4'), '4h'); assert.equal(await item('Picles', '6'), '6h', 'sem tempo antes, número sozinho é hora');
});

await test('Renomear rota leva os tempos, as rodadas, as fotos e a mensagem', async page => {
  await page.evaluate(() => {
    applyPrivate({ format: 'plano-de-chao-particular', versao: 1, validades: { itens: [{ rota: 'Chapa', item: 'Bacon', validade: '4h' }, { rota: 'Balcão', item: 'Bacon', validade: '6h' }], produtos: [] } }, 'Teste');
    state.routeCats.push('Chapa');
    state.routes.push({ id: 'r1', name: 'Queijo', categories: ['Chapa', 'Balcão'], checkedBy: [] }, { id: 'r2', name: 'Bacon', categories: ['Chapa'], checkedBy: [] });
    trashIt({ id: 'r3', name: 'Ovo', categories: ['Chapa'], checkedBy: [] }, 'route');
    state.validadesMinhas = { itens: { 'chapa|queijo': '10 min', 'balcao|queijo': '20 min' }, produtos: {} };
    state.shareMsgs = { 'Rotas|Chapa': 'Chapa pronta' }; routeFilter = 'Chapa'; save(); go('rotas');
  });
  await addPhotos(page, 1).catch(() => {});
  await page.evaluate(() => { state.photos.forEach(p => Object.assign(p, { context: 'Rotas', category: 'Chapa' })); save(); go('rotas'); render(); });
  for (const id of ['r1', 'r2']) await page.locator(`[data-action="toggle-route"][data-id="${id}"]`).click();
  await page.evaluate(() => { state.rounds.push({ id: 'velha', shiftId: shift().id, category: 'Chapa', number: 1, total: 2, checked: 2, missing: [], at: now() }); openEdits.add('Editar rotas').add('Editar rotas-cats'); save(); render(); });
  const vt = nome => page.locator('.item-box .compact-row', { hasText: nome }).locator('.vt').textContent();
  assert.deepEqual([await vt('Queijo'), await vt('Bacon')], ['10 min', '4h']);
  assert.equal(await page.locator('.photo-names li').count(), 1);
  await page.locator('[data-action="edit-route-category"][data-category="Chapa"]').click();
  await page.locator('#modal-root [name=category]').fill('Chapa e fritadeira');
  await page.locator('[data-action="rename-category"]').click();
  assert.deepEqual([await vt('Queijo'), await vt('Bacon')], ['10 min', '4h'], 'os tempos foram junto');
  assert.equal(await page.locator('.round-card').count(), 1, 'a rodada salva continua na rota');
  assert.equal(await page.locator('.photo-names li').count(), 1, 'a foto também');
  assert.equal(await page.locator('[data-share-msg]').inputValue(), 'Chapa pronta');
  // Item que está em duas rotas: trocar o nome não apaga o tempo da outra.
  await page.evaluate(() => { openEdits.add('Editar rotas-itens'); render(); });
  await page.locator('.edit-box [data-action="rename-item"]', { hasText: 'Queijo' }).click();
  await page.locator('#modal-root [name=name]').fill('Queijo fatiado');
  await page.locator('[data-action="save-rename"]').click();
  assert.equal(await lastToast(page), 'Nome salvo');
  assert.equal(await vt('Queijo fatiado'), '10 min');
  assert.equal(await page.evaluate(() => vOf('Balcão', 'Queijo fatiado').validade), '20 min');
  // O item excluído antes volta para a rota com o nome novo.
  await noBackup(page, 'bk-traz', 'ver-excluidos'); await page.locator('[data-action="restore-trash"]').click();
  assert.ok(!(await data(page)).routeCats.includes('Chapa'), 'a rota antiga não volta');
  assert.deepEqual((await data(page)).routes.find(r => r.id === 'r3').categories, ['Chapa e fritadeira']);
});

await test('Renomear tipo de lançamento leva os lotes e o que já foi digitado', async page => {
  await page.evaluate(() => { state.presets.Breaks = ['Água', 'Refri']; presetCategory = 'Breaks'; state.logs.push({ id: 'L', shiftId: shift().id, type: 'Breaks', at: now(), dashboard: false, items: [{ product: 'Água', qty: 2 }] }); openEdits.add('Editar lançamentos').add('Editar lançamentos-cats'); save(); go('lancamentos'); });
  const ordem = Object.keys((await data(page)).presets);
  await page.locator('.preset-row', { hasText: 'Água' }).locator('[data-action="pq-plus"]').click();
  await page.locator('[data-action="edit-log-category"][data-category="Breaks"]').click();
  await page.locator('#modal-root [name=category]').fill('Lanche da equipe');
  await page.locator('[data-action="rename-category"]').click();
  assert.equal((await page.locator('details.cat-pick summary b').first().textContent()).trim(), 'Lanche da equipe', 'continua no mesmo tipo');
  assert.equal(await page.getByLabel('Quantidade de Água').inputValue(), '1');
  assert.deepEqual(await page.locator('.sum-type > summary span').allTextContents(), ['Lanche da equipe']);
  assert.deepEqual(Object.keys((await data(page)).presets), ordem.map(c => c === 'Breaks' ? 'Lanche da equipe' : c), 'na mesma ordem');
});

await test('Renomear lista da Dupla leva as datas, o que ficou de fora e a outra loja', async page => {
  await page.evaluate(() => { const c = 'Estoque seco'; state.checks[c] = [{ id: 'a', name: 'Leite', date: '10/01/27', done: true }]; state.duplaFora = { [c]: [{ id: 'b', name: 'Sachê', date: '', done: false }] }; limpoAt[c] = 1; state.duplaLojas = { atual: 'Minha loja', outras: { Shopping: { cats: [c], checks: { [c]: [{ id: 'c', name: 'Copo', date: '11/01/27', done: true }] }, fora: {} } } }; checkFilter = c; openEdits.add('Editar lista').add('Editar lista-cats'); save(); });
  await more(page, 'dupla');
  await page.locator('[data-action="edit-check-category"][data-category="Estoque seco"]').click();
  await page.locator('#modal-root [name=category]').fill('Seco');
  await page.locator('[data-action="rename-category"]').click();
  let d = await data(page);
  assert.equal(d.checks.Seco[0].date, '10/01/27'); assert.equal(d.duplaFora.Seco[0].name, 'Sachê'); assert.equal(await page.evaluate(() => limpoAt.Seco), 1);
  await page.evaluate(() => lojaTroca('Shopping')); d = await data(page);
  assert.equal(d.checks.Seco[0].name, 'Copo'); assert.ok(!d.checkCats.includes('Estoque seco'), 'trocar de loja não traz o nome antigo de volta');
});

const dataNaDupla = async (page, itens) => { await page.evaluate(l => { const c = state.checkCats[0]; state.checks[c] = l.map(([name, date], k) => ({ id: 'd' + k, name, date, done: !!date })); checkFilter = c; save(); }, itens); await more(page, 'dupla'); };
const itemDupla = async (page, k) => { const d = await data(page); return d.checks[d.checkCats[0]][k]; };
await test('Dupla checagem: aceita o ano com 4 números', async page => {
  await dataNaDupla(page, [['Leite', ''], ['Queijo', ''], ['Pão', '']]);
  const c = k => page.locator(`[data-check-date][data-id="d${k}"]`), foco = () => page.evaluate(() => document.activeElement?.dataset?.id);
  await c(0).click(); await page.keyboard.type('150320');
  assert.equal(await foco(), 'd0', 'em "20" ainda falta o resto do ano'); assert.equal((await itemDupla(page, 0)).date, '');
  await page.keyboard.type('27');
  assert.equal(await c(0).inputValue(), '15/03/27'); assert.equal((await itemDupla(page, 0)).date, '15/03/27');
  assert.equal(await foco(), 'd1', 'aí sim vai para o próximo');
  await page.keyboard.type('150428');
  assert.equal((await itemDupla(page, 1)).date, '15/04/28', 'com 2 números segue igual'); assert.equal(await foco(), 'd2');
  await page.keyboard.type('150320'); await c(2).blur();
  assert.match(await lastToast(page), /Data inválida/); assert.equal((await itemDupla(page, 2)).date, '', 'ano pela metade não vira 2020');
});

await test('Dupla checagem: digitar por cima da data troca, e sair no meio não mexe em nada', async page => {
  await dataNaDupla(page, [['Leite', '10/01/27'], ['Queijo', '11/01/27'], ['Pão', '12/01/27']]);
  const c = k => page.locator(`[data-check-date][data-id="d${k}"]`), foco = () => page.evaluate(() => document.activeElement?.dataset?.id);
  await c(0).click(); await page.keyboard.type('200227');
  assert.equal((await itemDupla(page, 0)).date, '20/02/27'); assert.equal(await foco(), 'd1');
  await page.waitForTimeout(30); await page.keyboard.type('11');
  assert.equal(await c(1).inputValue(), '11', 'no próximo também já digita por cima');
  await page.keyboard.type('0127');
  assert.equal(await foco(), 'd2', 'a mesma data de novo confere e segue');
  await page.waitForTimeout(30); await page.keyboard.type('3'); await c(2).blur();
  assert.match(await lastToast(page), /Data inválida/);
  assert.deepEqual([(await itemDupla(page, 2)).date, (await itemDupla(page, 2)).done, await c(2).inputValue()], ['12/01/27', true, '12/01/27'], 'continua conferido');
  await c(2).fill(''); await c(2).blur();
  assert.deepEqual([(await itemDupla(page, 2)).date, (await itemDupla(page, 2)).done], ['', false], 'apagar a data tira a marca');
  assert.equal(await page.locator('#check-box .compact-row.is-done').count(), 2);
});

await test('Dupla checagem: Limpar pergunta antes, com quantas datas saem', async page => {
  await dataNaDupla(page, [['Leite', '10/01/27'], ['Queijo', '11/01/27'], ['Pão', '']]);
  await page.locator('[data-action="check-clear"]').click();
  assert.match(await page.locator('.modal').textContent(), /Limpar Estoque seco\?.*2 datas/s);
  await page.locator('.modal [data-action="ask-no"]').click();
  assert.equal((await itemDupla(page, 0)).date, '10/01/27');
  await page.locator('[data-action="check-clear"]').click(); await askYes(page);
  assert.equal((await itemDupla(page, 0)).date, '');
  await page.locator('#toast [data-action="undo"]').click();
  assert.equal((await itemDupla(page, 1)).date, '11/01/27', 'e o Desfazer continua');
});

await test('Dupla checagem: Data de hoje mudada vale só naquele dia', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T22:00:00'));
  await dataNaDupla(page, [['Leite', '28/12/26']]);
  const prazo = () => page.locator('#check-box .due-txt').textContent(), hora = async h => { await page.clock.setFixedTime(new Date(h)); await page.evaluate(() => render()); };
  assert.match(await prazo(), /em 10 d/);
  await page.locator('.ref-box summary').click();
  await page.locator('[data-ref-date]').fill('2026-12-27'); await page.locator('[data-ref-date]').blur();
  assert.match(await prazo(), /em 1 d/); assert.match(await page.locator('.ref-box summary').textContent(), /hoje ajustado para 27\/12\/26/);
  await hora('2026-12-19T02:00:00');
  assert.match(await prazo(), /em 1 d/, 'a madrugada ainda é o mesmo plantão');
  await hora('2026-12-19T10:00:00');
  assert.match(await prazo(), /em 9 d/, 'no outro dia volta sozinho para a data real'); assert.doesNotMatch(await page.locator('.ref-box summary').textContent(), /ajustado/);
  await page.evaluate(() => { state.settings.refDate = '2026-12-01'; delete state.settings.refDia; render(); });
  assert.match(await prazo(), /em 9 d/, 'data mudada numa versão antiga não vale mais');
});

const quadroAgora = (page, k) => page.locator('.now-tile').nth(k);
await test('Plantão: Tarefas conta só a lista do turno, e abre nela', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T22:00:00'));
  await page.evaluate(() => { shift().date = '2026-12-18'; shift().period = 'noite'; state.tasks.forEach(t => { t.times = [] }); taskFilter = ''; save(); go('plantao'); render(); });
  const n = await page.evaluate(() => state.tasks.filter(t => !t.archived && t.categories.includes('Noturno')).length), todas = await page.evaluate(() => state.tasks.filter(t => !t.archived).length);
  assert.ok(todas > n && n === 5);
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas5Faltam$/);
  await nav(page, 'tarefas');
  assert.equal((await page.locator('.cat-pick > summary b').first().textContent()).trim(), 'Noturno', 'pela barra de baixo também');
  await page.locator('.cat-pick > summary').first().click(); await page.locator('.cat-pick [data-action="task-filter"][data-filter="SMP"]').first().click();
  await nav(page, 'plantao'); await quadroAgora(page, 1).click();
  assert.equal((await page.locator('.cat-pick > summary b').first().textContent()).trim(), 'Noturno');
  assert.equal(await page.locator('.item-box [data-action="toggle-task"]').count(), 5, 'o mesmo número do Plantão');
  // Plantão novo abre na lista dele, não na que ficou do anterior.
  await page.evaluate(() => { taskFilter = 'SMP'; render(); });
  await nav(page, 'plantao'); await page.locator('.page-head [data-action="open-shift"]').click(); await page.locator('.modal [data-action="period-set"][data-v="dia"]').click();
  await page.locator('.modal [data-action="start-shift"]').click(); await page.locator('[data-action="start-shift-force"]').click();
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas2Faltam$/);
  await nav(page, 'tarefas');
  assert.equal((await page.locator('.cat-pick > summary b').first().textContent()).trim(), 'Diurno');
});

await test('Plantão: tarefa com hora de outra lista aparece atrasada só no turno dela', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T22:00:00'));
  await page.evaluate(() => { shift().date = '2026-12-18'; shift().period = 'noite'; state.tasks.forEach(t => { t.times = [] }); state.tasks.push({ id: 'dia', name: 'Contar caixa', categories: ['Tarefas'], times: ['10:00'], doneBy: [] }); save(); go('plantao'); render(); });
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas5Faltam$/, 'a das 10h é do turno do dia: não está 12 horas atrasada');
  await page.evaluate(() => { state.tasks.push({ id: 'noite', name: 'Brixagem', categories: ['Tarefas'], times: ['21:00'], doneBy: [] }); save(); render(); });
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas51 atrasada$/);
  await quadroAgora(page, 1).click();
  assert.equal((await page.locator('.cat-pick > summary b').first().textContent()).trim(), 'Tarefas', 'abre onde está a atrasada');
  assert.equal(await page.locator('.compact-row.is-late').count(), 1);
  await page.evaluate(() => { const s = shift().id; state.tasks.filter(t => t.categories.includes('Noturno')).forEach(t => t.doneBy = [s]); save(); go('plantao'); });
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas11 atrasada$/, 'com a lista feita e uma atrasada, não diz Feito');
  await page.evaluate(() => { state.tasks.find(t => t.id === 'noite').doneBy = [shift().id + '@21:00']; save(); render(); });
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas✓Feito$/);
});

await test('Plantão: Rotas mostra a hora em que foi feita, até a próxima hora', async page => {
  const hora = async (h, anda) => { await page.clock.setFixedTime(new Date('2026-12-18T' + h + ':00')); await page.evaluate(a => a ? paintAgora() : render(), anda); };
  await page.clock.setFixedTime(new Date('2026-12-18T20:03:00'));
  await page.evaluate(() => { shift().date = '2026-12-18'; shift().period = 'noite'; const c = hourCat(); roundItems(c).forEach(r => { r.checkedBy = [shift().id]; markAt(r, 'checkedAt', shift().id, true); }); routeFilter = c; save(); go('plantao'); render(); });
  const n = await page.evaluate(() => roundItems(hourCat()).length);
  assert.match(await quadroAgora(page, 2).textContent(), /^Rotas✓Feito 20:03$/);
  await page.evaluate(() => closeRound());
  assert.match(await quadroAgora(page, 2).textContent(), /^Rotas✓Feito 20:03$/, 'salvar a rodada não volta para o começo');
  assert.ok((await quadroAgora(page, 2).getAttribute('class')).includes('is-ok'));
  await hora('20:59', true); assert.match(await quadroAgora(page, 2).textContent(), /Feito 20:03/);
  await hora('21:00', true); assert.equal(await quadroAgora(page, 2).textContent(), 'Rotas' + n + 'Faltam', 'na hora seguinte volta a faltar, com a tela parada');
  await page.evaluate(() => { const r = roundItems(hourCat())[0]; r.checkedBy = [shift().id]; save(); render(); });
  assert.equal(await quadroAgora(page, 2).textContent(), 'Rotas' + (n - 1) + 'Faltam');
  // Feita perto da virada vale para a hora que vem, como no lembrete.
  await hora('21:55'); await page.evaluate(() => { roundItems(hourCat()).forEach(r => { r.checkedBy = [shift().id]; markAt(r, 'checkedAt', shift().id, true); }); return closeRound(); });
  await hora('22:20'); assert.match(await quadroAgora(page, 2).textContent(), /Feito 21:55/);
  await hora('22:46'); assert.match(await quadroAgora(page, 2).textContent(), /Faltam/);
  // Rodada salva com item faltando não é Feito, e também não volta para o começo: mostra quantos foram, e a que horas.
  const salva = quantos => page.evaluate(k => { roundItems(hourCat()).slice(0, k).forEach(r => { r.checkedBy = [shift().id]; }); return closeRound(); }, quantos);
  await salva(n); assert.match(await quadroAgora(page, 2).textContent(), /^Rotas✓Feito 22:46$/);
  await hora('22:50'); await salva(n - 1);
  assert.equal(await quadroAgora(page, 2).textContent(), 'Rotas' + (n - 1) + '/' + n + 'Às 22:50');
  assert.ok(!(await quadroAgora(page, 2).getAttribute('class')).includes('is-ok'));
  await hora('23:41', true); assert.equal(await quadroAgora(page, 2).textContent(), 'Rotas' + n + 'Faltam');
});

await test('Tarefas: Rota de validades fecha sozinha quando todas as rotas foram feitas', async page => {
  await page.clock.setFixedTime(new Date('2026-12-18T20:10:00'));
  await page.evaluate(() => { shift().date = '2026-12-18'; shift().period = 'noite'; taskFilter = 'Noturno'; state.tasks.push({ id: 'hh', name: 'Rota Validade (hora a hora)', categories: ['Noturno'], times: [], doneBy: [] }, { id: 'fora', name: 'Rota de validades do estoque', categories: ['SMP'], times: [], doneBy: [] }); save(); go('tarefas'); });
  const marca = todas => page.evaluate(todas => { const cs = state.routeCats.filter(c => !isCk(c) && c !== hourCat() && roundItems(c).length); (todas ? cs : cs.slice(1)).forEach(c => roundItems(c).forEach(r => { r.checkedBy = [shift().id]; markAt(r, 'checkedAt', shift().id, true); })); save(); render(); }, todas);
  const linha = page.locator('.compact-row', { has: page.locator('.row-main b', { hasText: /^Rota de validades$/ }) }), caixa = linha.locator('input.check');
  await marca(false);
  assert.ok(!await caixa.isChecked(), 'falta uma rota');
  await marca(true);
  assert.ok(await caixa.isChecked()); assert.match(await linha.textContent(), /✓ 20:10/); assert.match(await linha.getAttribute('class'), /is-done/);
  assert.equal(await page.locator('.compact-row', { hasText: 'hora a hora' }).locator('input.check').isChecked(), false, 'a de hora em hora não fecha');
  assert.equal(await page.evaluate(() => state.tasks.some(t => (t.doneBy || []).length)), false, 'nada foi marcado por ele: o app só mostra o que já sabe');
  await caixa.click();
  assert.match(await lastToast(page), /rotas/i); assert.ok(await caixa.isChecked(), 'desmarcar é em Rotas');
  await nav(page, 'plantao');
  assert.match(await quadroAgora(page, 1).textContent(), /^Tarefas5Faltam$/, 'das 6 da lista, 5 faltam');
  await page.evaluate(() => { const r = roundItems('Balcão')[0]; r.checkedBy = []; save(); taskFilter = 'Noturno'; go('tarefas'); });
  assert.ok(!await caixa.isChecked(), 'desmarcou uma rota, volta a faltar');
  assert.equal(await page.evaluate(() => rowDone(taskRows([state.tasks.find(t => t.id === 'fora')], shift())[0])), false, 'só a da lista do turno');
});

await test('Resumo da operação vazio mostra Preencher picos', async page => {
  await page.evaluate(() => { const s = shift(); for (const a of Object.keys(s.areas || {})) s.areas[a] = {}; save(); render(); });
  assert.equal(await page.locator('.shift-summary').count(), 0);
  await page.locator('.summary-empty [data-action="edit-shift"]').click();
  assert.ok(await page.locator('.modal [data-shift-form]').isVisible());
});

await test('Botão de cima troca claro e escuro, com sol e lua', async page => {
  await page.evaluate(() => { state.settings.theme = 'light'; save(); render(); });
  const b = page.locator('#theme-btn');
  assert.equal(await b.getAttribute('aria-label'), 'Trocar para o tema escuro');
  await b.click();
  assert.equal((await data(page)).settings.theme, 'dark');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await b.getAttribute('aria-label'), 'Trocar para o tema claro');
  assert.match(await b.innerHTML(), /A9 9 0 1 1/, 'ícone da lua');
  await b.click();
  assert.equal((await data(page)).settings.theme, 'light');
});

await test('Plantão: GCs, Produtos e Pessoas com até 4 números', async page => {
  await page.locator('[data-action="edit-shift"]').first().click();
  const gc = page.locator('.modal input[name="gc-Cozinha"]');
  await gc.pressSequentially('99999a9999');
  assert.equal(await gc.inputValue(), '9999');
  await page.locator('.modal input[name="people-Cozinha"]').pressSequentially('123456');
  await page.locator('.modal [data-action="save-shift"]').click();
  const a = (await data(page)).shifts[0].areas.Cozinha;
  assert.equal(a.gc, '9999');
  assert.equal(a.people, '1234');
});

await test('Novidades: no Menu, entre Sobre o app e Desenvolvedor, só com o modo liberado', async page => {
  const menu = () => page.locator('.mais-group[aria-label="App"] .quick b').allTextContents();
  await nav(page, 'mais');
  assert.deepEqual(await menu(), ['Dados e backup', 'Configurações', 'Relatar problema ou ideia', 'Passar o app para alguém', 'Sobre o app'], 'quem usa o app não vê');
  for (let i = 0; i < 7; i++) await page.locator('[data-action="dev-tap"]').click();
  await page.locator('.quick[data-view="desenvolvedor"]').waitFor();
  assert.deepEqual((await menu()).slice(-3), ['Sobre o app', 'Novidades', 'Desenvolvedor']);
  await page.locator('.quick[data-view="desenvolvedor"]').click();
  assert.equal(await page.locator('#app').getByText('Novidades').count(), 0, 'não repete dentro do Desenvolvedor');
  await nav(page, 'mais'); await page.locator('.quick[data-view="novidades"]').click();
  assert.equal(await page.locator('#app h1').textContent(), 'Novidades');
  const dias = page.locator('.nov-dia'), datas = await dias.evaluateAll(l => l.map(d => d.querySelector('summary').textContent.trim()));
  assert.ok(datas.length >= 9, datas.join(' | '));
  assert.deepEqual(datas.slice(-2), ['17/12 quinta', '16/12 quarta'], 'do mais novo para o primeiro');
  const abertos = () => dias.evaluateAll(l => l.map(d => d.open));
  assert.deepEqual(await abertos(), datas.map((_, i) => i === 0), 'só o dia mais novo aberto');
  // Dentro do dia: o nome da tela e, embaixo, uma coisa por linha.
  await dias.last().locator('summary').click();
  assert.equal(await dias.last().locator('.nov-tela').first().textContent(), 'Plantão');
  assert.ok(await dias.last().locator('li').count() > 10);
  await page.evaluate(() => render());
  assert.deepEqual(await abertos(), datas.map((_, i) => i === 0 || i === datas.length - 1), 'redesenhar a tela não fecha nem abre dia');
  const m = await page.evaluate(() => ({ sai: document.documentElement.scrollWidth > innerWidth, toque: Math.min(...[...document.querySelectorAll('.nov-dia>summary')].map(s => s.offsetHeight)) }));
  assert.equal(m.sai, false); assert.ok(m.toque >= 40, 'toque: ' + m.toque);
  await page.locator('.topbar .voltar').click(); assert.equal((await menu()).at(-2), 'Novidades', 'a seta volta para o Menu');
  // Escondeu o modo com a tela aberta: some do Menu, e o app abre no Plantão.
  await page.evaluate(() => { state.settings.dev = false; save(); sessionStorage.setItem('plano-current-view', 'novidades') }); await page.reload();
  await page.locator('.nav-item.is-active[data-view="plantao"]').waitFor();
  await nav(page, 'mais'); assert.equal((await menu()).at(-1), 'Sobre o app');
});
await test('Janelas de editar: Excluir fica na esquerda e o principal na direita', async page => {
  const janelas = await page.evaluate(() => { const c = state.checkCats[0], p = Object.keys(state.presets).find(k => state.presets[k].length); state.checks[c] = [{ id: 'v', name: 'Queijo', date: '' }]; save(); return [['edit-task-category', { category: state.taskCats[0] }], ['rename-item', { kind: 'route', id: state.routes[0].id }], ['rename-item', { kind: 'check', list: c, id: 'v' }], ['rename-item', { kind: 'preset', category: p, product: state.presets[p][0] }], ['task-notes', { id: state.tasks[0].id }]] });
  for (const [a, d] of janelas) {
    await page.evaluate(([a, d]) => { const b = document.createElement('button'); b.dataset.action = a; Object.assign(b.dataset, d); document.querySelector('#app').append(b); b.click(); b.remove() }, [a, d]);
    const l = page.locator('.modal .modal-actions .button'); await l.first().waitFor();
    assert.deepEqual(await l.evaluateAll(l => l.map(x => x.className.trim().split(/\s+/).pop())), ['danger', 'primary'], a + ' ' + (d.kind || '')); await page.locator('.modal [data-action="close"]').click();
  }
});
await test('Dupla: item vencido não leva o ✓, mesmo conferido', async page => {
  await page.evaluate(() => { const br = n => { const t = new Date(); t.setDate(t.getDate() + n); return [t.getDate(), t.getMonth() + 1, t.getFullYear() % 100].map(x => String(x).padStart(2, '0')).join('/') }; checkFilter = state.checkCats[0]; state.checks[checkFilter] = [['Queijo', -2], ['Molho', 0], ['Sal', 90]].map(([name, n]) => ({ id: name, name, date: br(n), done: true })); save(); go('dupla') });
  const t = await page.locator('.due-txt').allTextContents(); assert.match(t[0], /^vencido há \d d$/); assert.match(t[1], /^✓ /); assert.match(t[2], /^✓ em \d+ d$/);
});
await test('Plantão: avisos com a mesma largura, baixos, e fáceis de tocar', async page => {
  // Com o plantão antigo já respondido: a pergunta abre sozinha 0,9 s depois de abrir o app e taparia a tela no meio do teste.
  await naDupla(page, [['Queijo', 0]], '00:05'); await page.evaluate(() => { const o = new Date(); o.setDate(o.getDate() - 2); shift().date = iso(o); state.settings.velhoVisto = shift().id + diaLoja(); save(); go('mais'); go('plantao') });
  await page.locator('.av-row', { hasText: 'Fazer backup' }).waitFor(); await page.locator('.av-row', { hasText: 'Este plantão é de' }).waitFor(); await page.locator('.av-more summary').click();
  const l = await page.locator('.av-row').evaluateAll(l => l.map(x => { const r = x.getBoundingClientRect(), t = (x.matches('button') ? x : x.querySelector('button')).getBoundingClientRect(); return [r.width, r.height, t.height].map(n => Math.round(n * 10) / 10) }));
  assert.ok(l.length >= 5); assert.equal(new Set(l.map(x => x[0])).size, 1, 'larguras: ' + l.map(x => x[0])); for (const [, alto, toque] of l) assert.ok(alto <= 41 && toque >= 40, JSON.stringify(l));
});

await test('Plantão diurno ou noturno, e pessoas calculadas pela tabela da área', async page => {
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.locator('.modal [data-action="period-set"][data-v="noite"]').click();
  await page.locator('.modal input[name="products-Cozinha"]').pressSequentially('298');
  assert.equal(await page.locator('.modal input[name="people-Cozinha"]').inputValue(), '10', '298 produtos → até 369 → 10');
  await page.locator('.modal input[name="gc-Cozinha"]').fill('999');
  assert.equal(await page.locator('.modal input[name="people-Cozinha"]').inputValue(), '10', 'GCs não mexem nas pessoas da Cozinha');
  await page.locator('.modal input[name="gc-Delivery"]').pressSequentially('53');
  assert.equal(await page.locator('.modal input[name="people-Delivery"]').inputValue(), '6');
  await page.locator('.modal input[name="gc-Drive"]').pressSequentially('500');
  assert.equal(await page.locator('.modal input[name="people-Drive"]').inputValue(), '9', 'acima da tabela');
  await page.locator('.modal [data-action="save-shift"]').click();
  assert.equal((await data(page)).shifts[0].period, 'noite');
  assert.match(await page.locator('.hero .kicker').textContent(), /Noturno/);
});

await test('Leitura do relatório: acha o pico só nas horas do plantão', async page => {
  await page.evaluate(() => loadOcr());
  const r = await page.evaluate(() => {
    const vendas = 'Hora TCs Vendas TM ACUMU\n00:00 19 1086.20 57.17 1086.20\n12:00 17 923.94 54.35 4784.43\n13:00 10 496.19 49.62 5280.62\n19:00 50 3268.61 65.37 13322.75\n20:00 58 3077.49 58.07 16400.24\n21:00 35 1945.62 55.59 18345.86\nTotal 383 21887.05 57.15 21887.05';
    const mfy = '12:00-13:00 27 52 1.93 20 8 4\n13:00-14:00 26 49 1.88 42 6 10\n19:00-20:00 121 272 2.25 23 17 26\n20:00-21:00 145 298 2.06 37 29 46\n21:00-22:00 120 251 2.09 44 22 40';
    const v = OCR.parseVendas(vendas), m = OCR.parseMFY(mfy);
    const c = OCR.pickPeak(m, 'Cozinha', 'noite').best;
    return { v20: v.find(x => x.h === 20).gc, noite: OCR.pickPeak(v, 'Delivery', 'noite').best.h, dia: OCR.pickPeak(v, 'Delivery', 'dia').best.h, coz: { h: c.h, gc: c.gc, products: c.products } };
  });
  assert.equal(r.v20, 53, 'Vendas ÷ TM corrige o dígito lido errado');
  assert.equal(r.noite, 20);
  assert.equal(r.dia, 12);
  assert.deepEqual(r.coz, { h: 20, gc: 145, products: 298 }, 'Cozinha pelo maior número de produtos');
});

await test('Leitura do relatório: hora fora de ordem, número cortado, coluna apagada e votação', async page => {
  await page.locator('[data-action="edit-shift"]').first().click();
  for (const a of ['Cozinha', 'Balcão', 'Delivery', 'Drive'])
    assert.equal(await page.locator('.modal [data-ocr="' + a + '"]').getAttribute('capture'), 'environment', 'botão abre a câmera: ' + a);
  await page.evaluate(() => loadOcr());
  const r = await page.evaluate(() => {
    const vendas = 'Hora TCs Vendas TM ACUMU\n18:00 32 2163.23 67.60 10054.14\n19:00 50 3268.61 05.37 13322.75\n20:00 53 3077.49 58.07 16400.24\n2:00 35 1945.62 55.59 18345.86\n22:00 39 2231.40 57.23 20577.26\n23:00 3M. 1309.39\nTotal 383';
    const mfy = '08:00-09:00 9 20 2.22 16 2 0\n09:00-10 30 29 2:90 26 0 2\n10:00-11:00 30 2.00 17 0 2\n11:00-12:60 24 8 0 0\n12:00-13:00 27 52 1.93 20 8 4';
    const v = OCR.parseVendas(vendas), m = OCR.parseMFY(mfy);
    const h = (rows, n) => rows.find(x => x.h === n);
    const vote = OCR.combine([[{ h: 16, gc: 32, ok: 0 }], [{ h: 16, gc: 34, ok: 0 }], [{ h: 16, gc: 34, ok: 0 }]], true);
    return { v19: h(v, 19)?.gc, v21: h(v, 21)?.gc, v23: h(v, 23), m9: h(m, 9), m10: h(m, 10)?.products, m11: h(m, 11)?.products, vote: vote[0].gc };
  });
  assert.equal(r.v19, 50, 'TM lido errado não troca o TCs certo');
  assert.equal(r.v21, 35, '"2:00" entre 20h e 22h é 21h');
  assert.equal(r.v23, undefined, 'número grudado em letra (3M) fica de fora');
  assert.equal(r.m9.gc, 10, 'G/C conferido pela média'); assert.equal(r.m9.products, 29);
  assert.equal(r.m10, 30, 'G/C apagado: o número que sobrou é o de produtos');
  assert.equal(r.m11, 24, 'produtos nunca menor que pedidos');
  assert.equal(r.vote, 34, 'entre leituras diferentes, vence o número que mais apareceu');
});

await test('Leitura do relatório: os nomes das áreas são os botões de foto, sem botão de galeria', async page => {
  await page.locator('[data-action="edit-shift"]').first().click();
  assert.equal(await page.locator('.modal .ocr-row, .modal .ocr-btns').count(), 0, 'sem a grade de 4 botões');
  for (const a of ['Cozinha', 'Balcão', 'Delivery', 'Drive'])
    assert.equal(await page.locator('.modal .area-cam [data-ocr="' + a + '"]').count(), 1, 'o nome é o botão: ' + a);
  assert.equal(await page.locator('.modal [data-ocr-pick]').count(), 0, 'sem Foto da galeria');
  assert.doesNotMatch(await page.locator('.modal').textContent(), /Foto da galeria/);
  // Folha em branco: o app avisa na hora, sem gastar tempo lendo.
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 800; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 800); return c.toDataURL('image/png').split(',')[1] }), 'base64');
  await page.locator('.modal .area-cam [data-ocr="Drive"]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
  const pn = page.locator('.modal .ocr-panel[data-area="Drive"]:not(.is-busy)');
  await pn.waitFor({ timeout: 30000 });
  assert.match(await pn.textContent(), /Relatório pequeno na foto/);
  assert.equal(await pn.locator('[data-ocr="Drive"]').getAttribute('capture'), 'environment', 'Tirar outra abre a câmera');
  assert.equal(await pn.locator('[data-action="ocr-force"]').count(), 1, 'dá para ler assim mesmo');
  assert.equal(await pn.evaluate(e => e.previousElementSibling.name), 'people-Drive', 'o aviso aparece logo embaixo da linha do Drive');
});

await test('Leitura do relatório: o cabeçalho diz de qual área é o papel', async page => {
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.evaluate(() => loadOcr());
  const kinds = await page.evaluate(() => ['Vendas or Hora\nPOS: DLV', 'Uendes eor More\nPOS - 1000S', 'POS:DT\nHora TCs', 'HOA G/C SN AVGs TTS 035 050', 'POS o-lne\nHora TCs Vendas', 'Vendas por Hota\nPOS:DLU'].map(OCR.paperOf));
  assert.deepEqual(kinds, ['Delivery', 'Balcão', 'Drive', 'Cozinha', null, 'Delivery']);
  // Tocou em Balcão com o papel do Delivery: avisa e deixa escolher onde usar.
  await page.evaluate(() => document.querySelector('.modal [name="people-Balcão"]').insertAdjacentHTML('afterend', ocrResult('Balcão', 'noite', { key: 'gc', best: { h: 20, gc: 53, ok: 2 }, rows: [{ h: 20, gc: 53, ok: 2 }], paper: 'Delivery' })));
  const pn = page.locator('.modal .ocr-panel[data-area="Balcão"]');
  assert.match(await pn.textContent(), /Este papel é do Delivery/);
  assert.match(await pn.textContent(), /Delivery · pico 20 - 21.*6 pessoas/);
  await pn.locator('[data-action="ocr-use"][data-area="Delivery"]').click();
  assert.equal(await page.locator('.modal input[name="gc-Delivery"]').inputValue(), '53');
  assert.equal(await page.locator('.modal input[name="people-Delivery"]').inputValue(), '6');
  assert.equal(await page.locator('.modal input[name="gc-Balcão"]').inputValue(), '', 'Balcão fica como estava');
});

await test('Leitura do relatório: tocar no número com ? abre a conferência e corrige o pico', async page => {
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.evaluate(() => {
    const rows = [{ h: 20, gc: 53, ok: 2 }, { h: 21, gc: 40, ok: 0 }, { h: 22, gc: 30, ok: 2 }];
    ocrKeep['Drive'] = { per: 'noite', r: { key: 'gc', best: rows[0], rows, all: rows } };
    document.querySelector('.modal [name="people-Drive"]').insertAdjacentHTML('afterend', ocrResult('Drive', 'noite', ocrKeep['Drive'].r));
  });
  const pn = page.locator('.modal .ocr-panel[data-area="Drive"]');
  const q = pn.locator('.ocr-hours button[data-h="21"]');
  assert.match(await q.textContent(), /21h40\?/);
  assert.equal(await pn.locator('.ocr-hours button').count(), 1, 'só o número em dúvida é tocável');
  await q.click();
  assert.match(await pn.locator('.ocr-fix').textContent(), /21h no papel.*GCs às 21h/);
  await pn.locator('.ocr-fix-in').fill('70');
  await page.keyboard.press('Enter');
  assert.equal(await pn.locator('.ocr-fix').count(), 0, 'fecha depois de confirmar');
  assert.match(await pn.textContent(), /Drive · pico 21 - 22.*70 GCs/, 'o número corrigido vira o pico');
  assert.equal(await pn.locator('.ocr-hours button').count(), 0, 'sem dúvida depois de conferir');
  assert.equal(await page.locator('.modal').count(), 1, 'Enter não salvou o plantão');
});

// Câmera de mentira: um relatório desenhado na frente da lente. torto = graus.
const camPapel = (page, { torto = 0, cabeca = 'POS:DT' } = {}) => page.evaluate(([torto, cabeca]) => {
  const p = document.createElement('canvas'), c = document.createElement('canvas'); p.width = 580; p.height = 1160; c.width = 720; c.height = 1280;
  const y = p.getContext('2d'), x = c.getContext('2d'); y.fillStyle = '#f4f4f0'; y.fillRect(0, 0, 580, 1160); y.fillStyle = '#333'; y.font = '24px monospace';
  const linhas = ['Vendas por Hora', cabeca, 'Hora  TCs   Vendas     TM']; let total = 0;
  for (const h of [0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]) { const tc = h === 12 ? 90 : h === 20 ? 95 : 10 + h, v = tc * (40 + h); total += v; linhas.push(String(h).padStart(2, '0') + ':00  ' + String(tc).padStart(3) + '  ' + v.toFixed(2).padStart(8) + '  ' + (40 + h).toFixed(2) + ' ' + total.toFixed(2).padStart(9)) }
  linhas.forEach((t, i) => y.fillText(t, 20, 50 + i * 46));
  let k = 0;
  const tick = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, 720, 1280); x.translate(360 + (k++ % 2) * .3, 640); x.rotate(torto * Math.PI / 180); x.drawImage(p, -290, -580); requestAnimationFrame(tick) }; tick();
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(15);
}, [torto, cabeca]);
// Sem o leitor novo (celular antigo ou sem internet): a câmera volta a tirar a foto sozinha.
const semVivo = page => page.evaluate(async () => { await loadOcr(); OCR.live = () => ({ ready: () => Promise.reject(new Error('sem leitor')), close() {} }) });

await test('Scanner: lê com a câmera aberta, papel torto, mostra o pico e Usar preenche a área', async page => {
  await camPapel(page, { torto: 5 });
  await page.evaluate(() => { window.__foto = 0; const r = window.runOcr; window.runOcr = (...a) => { window.__foto++; return r(...a) } });
  await page.locator('[data-action="edit-shift"]').first().click();
  const per = await page.locator('.modal [name="period"]').inputValue();
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  await page.locator('.scan.is-parado').waitFor({ timeout: 10000 });
  assert.equal(await page.locator('.scan-mira.is-achou').count(), 1, 'os cantos grudaram no papel');
  const fim = page.locator('.scan-fim');
  await fim.waitFor({ timeout: 30000 });
  assert.match(await fim.textContent(), per === 'noite' ? /Pico 20 - 21.*95 GCs/ : /Pico 12 - 13.*90 GCs/);
  assert.equal(await page.locator('.scan-linha:visible').count(), 1, 'a linha do pico fica marcada no papel');
  await fim.locator('[data-action="scan-usar"]').click();
  assert.equal(await page.locator('.acam').count(), 0, 'a câmera fecha');
  assert.equal(await page.locator('.modal [name="gc-Drive"]').inputValue(), per === 'noite' ? '95' : '90');
  assert.equal(await page.evaluate(() => window.__foto), 0, 'não precisou tirar foto');
});

await test('Scanner: papel de outra área volta para o formulário com o aviso', async page => {
  await camPapel(page, { cabeca: 'POS:DLV' });
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  const pn = page.locator('.modal .ocr-panel[data-area="Drive"]');
  await pn.waitFor({ timeout: 30000 });
  assert.match(await pn.textContent(), /Este papel é do Delivery/);
  assert.equal(await page.locator('.acam').count(), 0);
});

await test('Scanner: balcão sem papel não trava nem tira foto, e depois oferece Tirar foto', async page => {
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const x = c.getContext('2d'); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    x.fillStyle = '#4a4642'; x.fillRect(0, 0, 720, 1280); for (let k = 0; k < 6000; k++) { const v = 40 + R() * 110 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(R() * 720, R() * 1280, 1 + R() * 6, 1 + R() * 6) }
    const tick = () => { x.fillRect(0, 0, 1, 1); requestAnimationFrame(tick) }; tick();
    navigator.mediaDevices.getUserMedia = async () => c.captureStream(15); window.__ocr = []; window.runOcr = () => window.__ocr.push(1);
  });
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  await page.locator('.scan [data-action="acam-shot"]').waitFor({ timeout: 12000 });
  assert.equal(await page.locator('.scan.is-parado,.scan-mira.is-achou').count(), 0, 'os cantos não grudam no granito');
  assert.equal(await page.evaluate(() => window.__ocr.length), 0);
  await page.locator('.scan [data-action="acam-cancel"]').click();
  assert.equal(await page.locator('.acam').count(), 0);
});

await test('Leitura do relatório: sem o leitor novo, a câmera tira a foto sozinha quando o papel fica firme e a letra nítida', async page => {
  await camPapel(page); await semVivo(page);
  await page.evaluate(() => { window.__ocr = []; window.runOcr = (f, ar, blob) => window.__ocr.push([ar, blob.size]) });
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  await page.waitForFunction(() => window.__ocr.length > 0, null, { timeout: 15000 });
  assert.equal(await page.locator('.acam').count(), 0, 'a câmera fecha depois da foto');
  const [ar, size] = await page.evaluate(() => window.__ocr[0]);
  assert.equal(ar, 'Drive');
  assert.ok(size > 10000, 'mandou a foto para o leitor');
  assert.equal(await page.locator('.modal [name="people-Drive"]').count(), 1, 'o Editar plantão continua aberto');
});

// Câmera de mentira no escuro: papel com pouca luz e chiado; a lanterna clareia. nitido=false deixa a letra fora de foco.
const camEscura = (page, nitido, lanterna) => page.evaluate(([nitido, lanterna]) => {
  const c = document.createElement('canvas'), p = document.createElement('canvas'); c.width = p.width = 720; c.height = p.height = 1280;
  const y = p.getContext('2d'), x = c.getContext('2d'); if (!nitido) y.filter = 'blur(1.6px)';
  y.fillStyle = '#f4f4f0'; y.fillRect(0, 0, 720, 1280); y.fillStyle = '#333'; y.font = '26px monospace';
  for (let h = 0; h < 30; h++) y.fillText(String(h % 24).padStart(2, '0') + ':00  ' + String(10 + h * 3).padStart(3) + '  ' + (400 + h * 137.31).toFixed(2).padStart(8) + '  ' + (40 + h).toFixed(2), 40, 60 + h * 40);
  window.__luz = []; let on = false, k = 0;
  const tick = () => { x.globalAlpha = 1; x.drawImage(p, 0, 0); if (!on) { x.fillStyle = '#000'; x.globalAlpha = .72; x.fillRect(0, 0, 720, 1280) } x.globalAlpha = 1; x.fillStyle = on ? '#fff' : '#222'; x.fillRect(k++ % 2, 0, 1, 1); requestAnimationFrame(tick) }; tick();
  navigator.mediaDevices.getUserMedia = async () => { const s = c.captureStream(15), t = s.getVideoTracks()[0]; on = false;
    if (lanterna) { t.getCapabilities = () => ({ torch: true }); t.applyConstraints = async q => { on = q.advanced[0].torch; window.__luz.push(on) } }
    return s };
  window.__ocr = []; window.runOcr = (f, ar, blob) => window.__ocr.push([ar, blob.size]);
}, [nitido, lanterna]);

await test('Leitura do relatório: a lanterna só acende no botão, mesmo com pouca luz', async page => {
  await camEscura(page, true, true);
  await semVivo(page);
  // No escuro a letra não fica nítida; com a lanterna fica.
  await page.evaluate(() => { const q = window.__q = OCR.quality; OCR.quality = c => window.__luz.at(-1) ? q(c) : { sharp: .05, text: .02 } });
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  await page.locator('.acam-luz:visible').waitFor();
  await page.waitForTimeout(2600);
  assert.deepEqual(await page.evaluate(() => window.__luz), [], 'não acendeu sozinha');
  assert.equal(await page.locator('.acam-msg').textContent(), 'Pouca luz', 'avisa que está escuro; quem decide é a pessoa');
  await page.locator('.acam-luz').click();
  assert.equal(await page.locator('.acam-luz').getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => window.__ocr.length > 0, null, { timeout: 8000 });
  assert.deepEqual(await page.evaluate(() => window.__luz), [true], 'acendeu só no toque');
  // Na próxima leitura a câmera abre apagada de novo, e lê no escuro sem lanterna.
  await page.evaluate(() => { window.__ocr = []; window.__luz = []; OCR.quality = () => ({ sharp: 0, text: 0 }) });
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  await page.locator('.acam-luz:visible').waitFor();
  assert.equal(await page.locator('.acam-luz').getAttribute('aria-pressed'), 'false');
  await page.waitForTimeout(2200);
  assert.deepEqual(await page.evaluate(() => window.__luz), [], 'continua apagada');
  await page.evaluate(() => { OCR.quality = window.__q });
  await page.waitForFunction(() => window.__ocr.length > 0, null, { timeout: 8000 });
});

await test('Leitura do relatório: sem lanterna e sem foco perfeito, a foto sai mesmo assim em poucos segundos', async page => {
  await camEscura(page, false, false);
  await semVivo(page);
  await page.locator('[data-action="edit-shift"]').first().click();
  await page.locator('.modal .area-cam:has([data-ocr="Drive"])').click();
  await page.waitForFunction(() => window.__ocr.length > 0, null, { timeout: 9000 });
  assert.equal(await page.locator('.acam-luz').count(), 0, 'a câmera fechou');
});

await test('Leitura do relatório: o leitor novo lê a foto sozinho quando tudo confere', async page => {
  await page.evaluate(() => loadOcr());
  const r = await page.evaluate(async () => {
    // Relatório de vendas desenhado (as fotos de verdade não vão para o repositório).
    const lines = ['Vendas por Hora', 'POS:DLV', '', 'Hora   TCs     Vendas      TM      ACUMU', '00:00   19    1086.20   57.17    1086.20', '01:00   14     658.79   47.06    1744.99', '02:00   14     766.30   54.74    2511.29',
      '18:00   32    2163.23   67.60   10054.14', '19:00   50    3268.61   65.37   13322.75', '20:00   53    3077.49   58.07   16400.24', '21:00   35    1945.62   55.59   18345.86', '22:00   39    2231.97   57.23   20577.83', '23:00   26    1309.39   50.36   21887.22'];
    const c = document.createElement('canvas'); c.width = 1000; c.height = 1300;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#222'; x.font = '30px monospace';
    lines.forEach((t, i) => x.fillText(t, 60, 120 + i * 70));
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
    const res = await OCR.read(blob, 'Delivery', 'noite');
    return { h: res.best?.h, gc: res.best?.gc, paddle: res.info?.paddle, workers: res.info?.workers, paper: res.paper };
  });
  assert.equal(r.paddle, true, 'leu com o leitor novo');
  assert.deepEqual([r.h, r.gc], [20, 53], 'pico das 20h com 53 GCs');
  assert.equal(r.workers, 0, 'tudo conferido: o leitor antigo nem abriu');
  assert.equal(r.paper, null, 'papel do Delivery lido no Delivery');
});

await test('Pessoas por área: fora de Configurações, a conta segue o padrão e a tabela fica no Desenvolvedor', async page => {
  await more(page, 'config');
  assert.equal(await page.locator('details[data-edit="cfg-lb"]').count(), 0, 'não aparece em Configurações');
  assert.equal(await page.evaluate(() => laborFor('Delivery', 53)), '6', 'a conta segue o padrão sem ninguém mexer');
  await page.evaluate(() => { state.settings.dev = true; save(); go('desenvolvedor') });
  // Abre a caixa (e confere que abriu: um toque durante a animação pode fechar de novo).
  const open = async sel => { for (let k = 0; k < 4 && !(await page.locator(sel).evaluate(d => d.open)); k++) { await page.locator(sel + ' > summary').click(); await page.waitForTimeout(400) } };
  await open('details[data-edit="cfg-lb"]');
  await open('details[data-edit="cfg-lb-Delivery"]');
  const p = page.locator('[data-labor="Delivery"][data-i="5"][data-f="1"]');
  await p.fill('7'); await p.press('Enter'); await p.blur();
  assert.equal(await page.evaluate(() => laborFor('Delivery', 53)), '7');
  await page.locator('[data-action="labor-reset"][data-area="Delivery"]').click();
  assert.equal(await page.evaluate(() => laborFor('Delivery', 53)), '6');
});

await test('Configurações › Procurar nova versão: insiste até achar, com a roda redonda', async page => {
  let vez = 0;
  // Primeira conferência falha, a segunda diz que está em dia, a terceira já tem versão nova.
  await page.route('**/version.json*', r => ++vez === 1 ? r.abort() : r.fulfill({ json: { version: vez > 2 ? '0.999.0-beta' : '0.1.0-beta', build: vez > 2 ? 'pwa-v9999' : 'pwa-v1', notes: [] } }));
  await more(page, 'config');
  vez = 0;
  await page.locator('[data-action="check-update"]').click();
  const roda = await page.locator('.upd-find .spin').evaluate(e => { const c = getComputedStyle(e); return [c.width, c.height, c.borderRadius, /^(round|superellipse\(1\))$/.test(c.cornerTopLeftShape ?? 'round')] });
  assert.deepEqual(roda, ['18px', '18px', '50%', true], 'roda redonda, sem o canto suave dos cartões');
  await page.waitForTimeout(5000);
  assert.equal(await page.locator('#upd-status').textContent(), 'Procurando nova versão…', 'continua procurando');
  await page.locator('.upd-new').waitFor({ timeout: 8000 });
  assert.equal(vez, 3, 'para assim que acha');
  assert.equal(await page.locator('[data-action="check-update"]').isEnabled(), true);
});

// Servidor e serviço de avisos de mentira: confere o que o app manda e quando.
await test('Avisos com o app fechado: manda só horários, só quando muda, e apaga ao desligar', async page => {
  await page.route('**/js/fechado.js*', async r => r.fulfill({ contentType: 'text/javascript', body: (await readFile(join(root, 'js/fechado.js'), 'utf8')).replace(/SERVIDOR_AVISOS='[^']*'/, "SERVIDOR_AVISOS='https://avisos.teste'") }));
  await page.reload();
  await page.evaluate(() => {
    window.pediu = []; falaServidor = async (caminho, corpo) => { window.pediu.push([caminho, corpo && JSON.parse(JSON.stringify(corpo))]); return caminho === '/chave' ? { chave: 'BO5a6dWcplaHC0Cx7Zl6Po6qfSGc2QlkarcQEEUtkkokajhzrPbFBOos9HoQhrQ4GDTJH-uAuDp6F0YPwFVjbQA' } : { ok: true } };
    let sub = null; const reg = { pushManager: { getSubscription: async () => sub, subscribe: async o => sub = { options: { applicationServerKey: o.applicationServerKey.buffer }, toJSON: () => ({ endpoint: 'x', keys: {} }), unsubscribe: async () => { sub = null } } } };
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve(reg), getRegistration: async () => reg } });
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    const sh = shift(); sh.period = 'noite'; sh.areas = { Cozinha: { peak: '20 - 21' }, Balcão: { peak: '00 - 01' } };
    Object.assign(state.settings, { remindPeak: true, remindHourly: true, remindReport: true, remindTasks: true });
    state.tasks.push({ id: 't9', name: 'Pães', categories: ['Cozinha'], doneBy: [], doneAt: {}, times: ['02:30'] }); save();
  });
  const ag = await page.evaluate(() => { const [y, m, d] = shift().date.split('-').map(Number), em = (h, mi) => new Date(y, m - 1, d, h, mi).getTime(), l = agenda(em(17, 30)), v = x => { const t = new Date(x.at); return t.getDate() - new Date(y, m - 1, d).getDate() + ' ' + timeBR(t) }; return { n: l.length, pico: l.filter(x => x.tipo === 'pico').map(v), tarefa: l.filter(x => x.tipo === 'tarefa').map(v), fim: v(l.at(-1)), depois: agenda(em(28, 30)).length } });
  assert.equal(ag.n, 23, '10 rotas, 10 relatórios, 2 picos e 1 tarefa');
  assert.ok(ag.pico[0] === '0 19:45' && ag.pico[1] === '0 23:45' && /02:30$/.test(ag.tarefa[0]) && !ag.tarefa[0].startsWith('0 ') && /03:01$/.test(ag.fim), JSON.stringify(ag));
  assert.equal(ag.depois, 0, 'depois do turno não toca');
  const r = await page.evaluate(async () => {
    const [y, m, d] = shift().date.split('-').map(Number); Date.now = () => new Date(y, m - 1, d, 19, 0, 30).getTime();
    await syncFechado(); const ligou = window.pediu.length; await syncFechado(); const parado = window.pediu.length;
    state.settings.remindPeak = false; await syncFechado(); const mudou = window.pediu.at(-1); await desligaFechado();
    return { ligou, parado, mudou, fim: window.pediu.at(-1)[0], guardado: fechado() };
  });
  assert.equal(r.ligou, 2, 'chave e lista'); assert.equal(r.parado, 2, 'sem mudança, não manda');
  assert.equal(r.mudou[0], '/avisos'); assert.deepEqual(Object.keys(r.mudou[1]), ['assinatura', 'lista']);
  assert.ok(r.mudou[1].lista.length && r.mudou[1].lista.every(x => x.length === 2 && Number.isInteger(x[0]) && x[1] !== 'pico'), 'só horário e tipo');
  assert.equal(r.fim, '/apagar'); assert.equal(r.guardado, null);
  await page.evaluate(() => { openEdits.add('cfg-nt'); go('config') }); const lem = page.locator('[data-edit="cfg-nt"]');
  assert.equal(await page.locator('[data-action="toggle-fechado"]').count(), 0, 'sem chave à parte'); await lem.getByText('Chegam mesmo com o app fechado').waitFor();
  await page.evaluate(() => { for (const k of ['remindPeak', 'remindHourly', 'remindReport', 'remindTasks']) state.settings[k] = false; save(); render(); window.pediu = [] });
  await lem.locator('[data-action="toggle-remind-hourly"]').click(); await page.waitForFunction(() => window.pediu.some(x => x[0] === '/avisos') && fechado()?.lista);
  await lem.locator('[data-action="toggle-remind-hourly"]').click(); await page.waitForFunction(() => window.pediu.at(-1)[0] === '/apagar' && !fechado());
  await lem.locator('[data-action="test-notify"]').click(); await page.waitForFunction(() => window.pediu.at(-1)[1]?.lista?.some(x => x[1] === 'teste'));
  // Servidor de uma versão atrás não conhece a validade: os outros lembretes vão do mesmo jeito.
  const semValidade = await page.evaluate(async () => {
    testeAt = 0; await sincronizando; const [y, m, d] = shift().date.split('-').map(Number); Date.now = () => new Date(y, m - 1, d, 18, 0, 30).getTime(); shift().createdAt = new Date(y, m - 1, d, 17).toISOString();
    state.checks[state.checkCats[0]] = [{ id: 'v', name: 'Queijo', date: [d, m, y % 100].map(x => String(x).padStart(2, '0')).join('/') }]; Object.assign(state.settings, { remindDue: true, remindHourly: true }); window.pediu = []; guardaFechado({});
    const antes = falaServidor; falaServidor = async (c, x) => { await antes(c, x); if (c === '/avisos' && x.lista.some(i => i[1] === 'validade')) throw new Error('servidor de avisos 400'); return { ok: true } };
    const ok = await syncFechado(true); falaServidor = antes; state.settings.remindDue = false; return { ok, l: window.pediu.filter(x => x[0] === '/avisos').map(x => [x[1].lista.some(i => i[1] === 'validade'), x[1].lista.length]) };
  });
  assert.equal(semValidade.ok, true); assert.equal(semValidade.l.length, 2); assert.ok(semValidade.l[0][0] && !semValidade.l[1][0] && semValidade.l[1][1] === semValidade.l[0][1] - 1);
  await page.evaluate(() => { state.settings.remindHourly = false; });
  assert.equal(await page.evaluate(async () => { testeAt = 0; await sincronizando; await syncFechado(); state.settings.remindPeak = true; falaServidor = async () => { window.falhas = (window.falhas || 0) + 1; throw new Error('fora') }; await syncFechado(); await syncFechado(); return window.falhas }), 1, 'falhou: não insiste a cada volta');
});

await test('Lembrete de validade: uma vez por plantão, com o que vence até amanhã', async page => {
  let r = await naDupla(page, [['MOLHO TASTY', 0], ['Sal', 2], ['Sem data', null], ['Parado', -9]]);
  assert.deepEqual(r.l, [['validade', '19:00', 'Molho tasty vence hoje', r.c, 'usar']]);
  r = await naDupla(page, [['Bacon', 1], ['Queijo', 0], ['Pão', -1], ['Alface', 1]]);
  assert.deepEqual(r.l, [['validade', '19:00', '4 produtos perto de vencer', 'Pão venceu · Queijo hoje · Bacon amanhã e mais 1', 'usar']]);
  assert.equal((await naDupla(page, [['Queijo', -1]])).l[0][2], 'Queijo venceu ontem'); assert.equal((await naDupla(page, [['Queijo', -3]])).l[0][2], 'Queijo venceu há 3 dias'); assert.equal((await naDupla(page, [['Queijo', 1]])).l[0][2], 'Queijo vence amanhã');
  assert.deepEqual((await naDupla(page, [['Sal', 2]])).l, [], 'nada perto: não toca');
  assert.equal((await naDupla(page, [['Queijo', 0]], '20:15')).l[0][1], '21:15', 'abriu tarde: uma hora depois de abrir');
  // Com o app aberto toca uma vez só, sem precisar de outro lembrete ligado.
  const vezes = await page.evaluate(() => { const at = avisoValidade(shift()).at, l = []; notify = (...x) => l.push(x); for (const s of [-20, 5, 25, 70]) { Date.now = () => at + s * 1000; remindTick() } state.settings.remindDue = false; return { l, at, desligado: agenda(at - 6e5).length } });
  assert.equal(vezes.desligado, 0); assert.deepEqual(vezes.l, [['Queijo vence hoje', (await data(page)).checkCats[0], 'validade', 'usar', vezes.at]]);
});
await test('Lembrete de validade: chave em Configurações, e quem já usa lembrete recebe ligado', async page => {
  await page.evaluate(() => { openEdits.add('cfg-nt'); go('config') }); const chave = page.locator('[data-action="toggle-remind-due"]');
  assert.equal(await chave.getAttribute('aria-checked'), 'false', 'sem nenhum lembrete, fica desligado'); await chave.click();
  assert.equal((await data(page)).settings.remindDue, true); await page.locator('[data-action="toggle-remind-due"][aria-checked="true"]').waitFor();
  const abre = async (muda, q = '') => { await page.evaluate(muda); await page.goto(url + q); await page.waitForFunction(() => typeof uso === 'object' && document.querySelector('#app h1, main h1, h1')); return (await data(page)).settings.remindDue };
  assert.equal(await abre(() => { delete state.settings.remindDue; state.settings.remindPeak = true; save() }), true); assert.equal(await abre(() => { delete state.settings.remindDue; state.settings.remindPeak = false; save() }), false);
  assert.equal(await abre(() => { state.settings.remindPeak = true; save() }), false, 'desligou: não liga de novo');
  // Tocar no aviso abre Usar primeiro (na versão antiga, a Dupla). A tela Desenvolvedor só abre para quem já a tem.
  for (const v of ['usar', 'dupla']) { await abre(() => {}, '?go=' + v); assert.equal(await page.evaluate(() => view), v); } await abre(() => {}, '?go=desenvolvedor'); assert.notEqual(await page.evaluate(() => view), 'desenvolvedor');
  await abre(() => { state.settings.dev = true; save() }, '?go=desenvolvedor'); assert.equal(await page.evaluate(() => view), 'desenvolvedor'); assert.ok(await page.locator('[data-edit="dev-painel"][open]').count(), 'já aberta em Quem usa o app');
});

// Servidor de mentira: guarda o que o app mandou e responde o que o teste pedir. Uma resposta `null` é como ficar sem internet.
async function servidorFalso(page, responde = {}) {
  const mandou = [], cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
  await page.route('**/*.workers.dev/**', async r => {
    const q = r.request(), c = new URL(q.url()).pathname; if (q.method() === 'OPTIONS') return r.fulfill({ headers: cors });
    const corpo = q.postDataJSON(); mandou.push([c, corpo, q.headers().authorization || '']);
    const x = c in responde ? await responde[c](corpo) : {}; return x ? r.fulfill({ json: { ok: true }, ...x, headers: cors }) : r.abort();
  });
  return mandou;
}
const painelVazio = { hoje: 1, semana: 1, mes: 1, instalados: 1, sistemas: [], versoes: [], dias: [], erros: [], cota: [], telas: [], relatos: [] };
const comoDono = (page, ...caixas) => page.evaluate(caixas => { localStorage.setItem(DONO_KEY, 'K'); state.settings.dev = true; caixas.forEach(k => openEdits.add(k)); save(); go('desenvolvedor') }, caixas);
const aviso = (page, texto) => page.locator('.toast.show', { hasText: texto }).waitFor();
await test('Relatar problema: vai direto pelo app, com versão e tipo de celular, e sem internet o texto não se perde', async page => {
  let resposta = null; const mandou = await servidorFalso(page, { '/relato': () => resposta });
  await page.evaluate(() => { logError('Falhou em "Maria"'); go('rotas'); go('mais') }); await page.locator('[data-action="open-feedback"]').click();
  const enviar = page.locator('[data-action="fb-envia"]'); await enviar.click(); await aviso(page, 'Escreva o que aconteceu'); assert.equal(mandou.length, 0);
  await page.locator('#fb-text').fill('A barra não enche'); await enviar.click(); await aviso(page, 'Não deu para enviar'); assert.equal(await page.locator('#fb-text').inputValue(), 'A barra não enche'); assert.ok(await enviar.isEnabled());
  resposta = { status: 429 }; await enviar.click(); await aviso(page, 'limite de hoje'); assert.equal(await page.locator('#fb-text').inputValue(), 'A barra não enche');
  // Sem o WhatsApp de reserva, fechar a janela não pode jogar fora o que a pessoa escreveu.
  await page.locator('.modal [data-action="close"]').click(); await page.locator('[data-action="open-feedback"]').click(); assert.equal(await page.locator('#fb-text').inputValue(), 'A barra não enche');
  resposta = {}; mandou.length = 0; await enviar.evaluate(x => { x.click(); x.click() }); await aviso(page, 'Enviado'); await page.locator('.modal').waitFor({ state: 'detached' }); assert.equal(mandou.length, 1, 'dois toques, um envio');
  const [[, r]] = mandou; assert.deepEqual(Object.keys(r), ['tipo', 'texto', 'tela', 'versao', 'celular', 'erros']);
  assert.deepEqual([r.tipo, r.texto, r.tela, r.versao], ['problema', 'A barra não enche', 'mais', await page.evaluate(() => APP_VERSION)]); assert.match(r.celular, /(Chrome|Linux|Android) ?\d*/); assert.ok(r.celular.length <= 80);
  assert.deepEqual(r.erros.map(e => e.msg), ['Falhou em …'], 'sem o que foi escrito no app');
  await page.locator('[data-action="open-feedback"]').click(); assert.equal(await page.locator('#fb-text').inputValue(), '', 'enviado, a janela volta vazia'); await page.locator('.modal .seg-btn', { hasText: 'Ideia' }).click(); await page.locator('#fb-text').fill('x'.repeat(1600)); await enviar.click(); await page.locator('.modal').waitFor({ state: 'detached' });
  assert.deepEqual([mandou[1][1].tipo, mandou[1][1].texto.length, mandou[1][1].erros], ['ideia', 1500, []]);
});
await test('Dono: lê os relatos de todos numa lista só, com versão e celular, e apaga', async page => {
  const relatos = [{ id: 22, em: '2026-12-25T12:00:00.000Z', tipo: 'ideia', texto: '<b>oi\nlinha dois', tela: 'rotas', versao: 'v0.115', celular: 'moto g34 5G · Android 15', erros: [] }, { id: 11, em: '2026-12-24T12:00:00.000Z', tipo: 'problema', texto: 'Sumiu', tela: '', versao: 'v0.115', celular: '', erros: [{ msg: 'Falhou @1:2', tela: 'dupla', versao: 'v0.115' }] }];
  let velho = true; const mandou = await servidorFalso(page, { '/painel': () => ({ json: velho ? { ...painelVazio, telas: undefined, relatos: undefined } : { ...painelVazio, relatos } }), '/relato/apagar': c => { relatos.splice(relatos.findIndex(x => x.id === c.id), 1); return {} } });
  await page.evaluate(() => { state.settings.dev = true; save(); go('desenvolvedor') }); assert.equal(await page.locator('[data-edit="dev-relatos"]').count(), 0, 'sem a senha do dono, não aparece');
  await comoDono(page, 'dev-painel', 'dev-relatos'); await page.locator('[data-edit="dev-painel"]').getByText('1 celular').first().waitFor(); const cx = page.locator('[data-edit="dev-relatos"]'); await cx.getByText('Nenhum relato').waitFor();
  velho = false; await page.locator('[data-action="painel-ler"]').click(); await cx.getByText('linha dois').waitFor(); assert.match(await cx.locator('summary').textContent(), /Relatos · 2/);
  const t = await cx.innerText(); assert.ok(t.includes('<b>oi\nlinha dois')); assert.match(t, /Ideia · Rotas · v0\.115 · moto g34 5G · Android 15/); assert.match(t, /Falhou @1:2/);
  await page.evaluate(() => { navigator.share = async x => { window.__texto = x.text } }); await cx.locator('[data-action="relatos-enviar"]').click(); assert.match(await page.evaluate(() => window.__texto), /RELATOS1[\s\S]*linha dois[\s\S]*moto g34[\s\S]*Sumiu[\s\S]*Falhou @1:2/);
  await cx.locator('[data-action="relato-apagar"]').first().click(); await page.locator('.modal [data-action="ask-yes"]').click(); await page.waitForFunction(() => /Relatos · 1/.test(document.querySelector('[data-edit="dev-relatos"] summary').textContent));
  assert.deepEqual(mandou.find(x => x[0] === '/relato/apagar').slice(1), [{ id: 22 }, 'Bearer K']); assert.ok(!(await cx.innerText()).includes('linha dois'));
});
// Serviço de avisos do navegador de mentira, com a permissão dada.
const fingePush = page => page.evaluate(() => {
  window.assinou = 0; let sub = null; const novo = o => { const n = ++window.assinou; return { options: { applicationServerKey: o.applicationServerKey.buffer }, toJSON: () => ({ endpoint: 'e' + n, keys: {} }), unsubscribe: async () => { sub = null } } };
  const reg = { pushManager: { getSubscription: async () => sub, subscribe: async o => sub = novo(o) }, getNotifications: async () => [], showNotification: async () => {} };
  Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve(reg), getRegistration: async () => reg } }); Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
  window.temSub = () => !!sub;
});
await test('Dono: aviso de erro e relato novos liga, renova uma vez por dia e não se mistura com os lembretes', async page => {
  let nega = false; const mandou = await servidorFalso(page, { '/painel': () => ({ json: painelVazio }), '/chave': () => ({ json: { chave: 'BO5a6dWcplaHC0Cx7Zl6Po6qfSGc2QlkarcQEEUtkkokajhzrPbFBOos9HoQhrQ4GDTJH-uAuDp6F0YPwFVjbQA' } }), '/vigia': () => nega === 'rede' ? null : nega ? { status: 401 } : {} });
  await fingePush(page); await comoDono(page, 'dev-painel'); const chave = page.locator('[data-action="vigia"]'), ligada = v => page.locator('[data-action="vigia"][aria-checked="' + v + '"]').waitFor(), vigias = () => mandou.filter(x => x[0] === '/vigia');
  await ligada(false); await chave.click(); await ligada(true); assert.deepEqual(vigias(), [['/vigia', { assinatura: { endpoint: 'e1', keys: {} }, liga: true }, 'Bearer K']]);
  await page.evaluate(() => renovaVigia()); assert.equal(vigias().length, 1, 'no mesmo dia não manda de novo'); await page.evaluate(() => { localStorage.setItem(VIGIA_KEY, '2026-01-01'); return renovaVigia() }); assert.equal(vigias().length, 2);
  // Ligar e desligar lembrete não tira o aviso do dono.
  await page.evaluate(async () => { state.settings.remindHourly = true; shift().period = 'noite'; const [y, m, d] = shift().date.split('-').map(Number); Date.now = () => new Date(y, m - 1, d, 19, 0, 30).getTime(); await syncFechado(true); state.settings.remindHourly = false; await syncFechado(true) });
  assert.equal(mandou.at(-1)[0], '/apagar'); assert.equal(await page.evaluate(() => window.temSub()), true); assert.equal(await page.evaluate(() => window.assinou), 1);
  await chave.click(); await ligada(false); assert.deepEqual(vigias().at(-1), ['/vigia', { assinatura: { endpoint: 'e1', keys: {} }, liga: false }, '']); assert.equal(await page.evaluate(() => window.temSub()), false, 'sem lembrete e sem aviso do dono, o endereço some');
  // Sem resposta do servidor, o endereço antigo é jogado fora e o lembrete cria outro.
  await chave.click(); await ligada(true); await page.evaluate(async () => { state.settings.remindHourly = true; await syncFechado(true) }); nega = 'rede'; await chave.click(); await ligada(false); assert.equal(await page.evaluate(() => window.temSub()), false);
  await page.evaluate(() => syncFechado(true)); assert.equal(mandou.filter(x => x[0] === '/avisos').at(-1)[1].assinatura.endpoint, 'e3'); assert.equal(await page.evaluate(() => window.temSub()), true);
  // Sair do dono desliga; senha trocada também.
  nega = false; await chave.click(); await ligada(true); await page.locator('[data-action="dono-sair"]').click(); await page.locator('[name=senha]').waitFor(); assert.equal(vigias().at(-1)[1].liga, false); assert.equal(await page.evaluate(() => vigiando()), '');
  await comoDono(page, 'dev-painel'); nega = true; await page.evaluate(() => { painelDados = null; return lePainel() }); await chave.click(); await page.locator('[name=senha]').waitFor(); assert.equal(await page.evaluate(() => vigiando()), '');
});
await test('Telas: vai só quantas vezes cada uma abriu desde o último envio, e nada se a contagem estiver desligada', async page => {
  const mandou = await servidorFalso(page, { '/painel': () => ({ json: { ...painelVazio, telas: [{ nome: 'rotas', n: 40 }, { nome: 'dupla', n: 9 }] } }) }), usos = () => mandou.filter(x => x[0] === '/uso').map(x => x[1]);
  const envia = muda => page.evaluate(async t => { Object.assign(uso.telas, Object.fromEntries(Object.entries(t).map(([k, n]) => [k, { n, s: 9 }]))); guardaNumeros({ ...numeros(), dia: '' }); numTentou = 0; await enviaNumeros() }, muda);
  await page.waitForFunction(() => performance.now() > 5600); await page.evaluate(() => { numTeste = false; uso.telas = {}; guardaNumeros({ id: 'a'.repeat(20), ate: now() }) });
  await envia({ rotas: 12, dupla: 3 }); assert.equal('telas' in usos()[0], false, 'o que foi contado antes não vai');
  await envia({ rotas: 15, dupla: 3, desenvolvedor: 8, duplavoz: 2, fotos: 1 }); assert.deepEqual(usos()[1].telas, { rotas: 3, fotos: 1 });
  await envia({ rotas: 2 }); assert.deepEqual(usos()[2].telas, { rotas: 2 }, 'zerou a contagem: recomeça'); await envia({}); assert.equal('telas' in usos()[3], false);
  await page.evaluate(() => { state.settings.uso = false }); await envia({ rotas: 30 }); assert.equal('telas' in usos()[4], false, 'contagem desligada'); await page.evaluate(() => { state.settings.uso = true }); await envia({ rotas: 31 }); assert.equal('telas' in usos()[5], false, 'o que foi contado com ela desligada não vai depois');
  await comoDono(page, 'dev-painel'); const cx = page.locator('[data-edit="dev-painel"]'); await cx.getByText('Telas abertas').waitFor(); const t = await cx.innerText(); assert.match(t, /Rotas\n40\n[\s\S]*Dupla checagem\n9/); assert.match(t, /Ninguém abriu: .*Histórico.*Fotos/); assert.ok(!/Ninguém abriu:.*(Rotas|Desenvolvedor)/.test(t));
});

await test('Números de uso: nada sai antes do aviso, erro vai sem texto da pessoa, e desligar apaga', async page => {
  const mandou = [], cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' }; let senhaOk = true;
  await page.route('**/*.workers.dev/**', async r => {
    const q = r.request(), c = new URL(q.url()).pathname; if (q.method() !== 'OPTIONS') mandou.push([c, q.postDataJSON(), q.headers().authorization]);
    if (c === '/dono') return r.fulfill(q.postDataJSON().senha === 'certa' ? { headers: cors, json: { chave: 'K' } } : { status: 401, headers: cors, json: {} });
    if (c === '/painel') return r.fulfill(senhaOk ? { headers: cors, json: { hoje: 1, semana: 4, mes: 9, instalados: 7, sistemas: [{ nome: 'Android', n: 8 }, { nome: 'iPhone', n: 1 }], versoes: [{ nome: 'v0.97', n: 9 }], dias: [{ dia: '2026-12-24', n: 1 }], erros: [{ msg: '<b>oi', tela: 'rotas', versao: 'v0.97', n: 3, ultimo: '2026-12-24' }], cota: [] } } : { status: 401, headers: cors, json: {} });
    return r.fulfill({ headers: cors, json: { ok: true } });
  });
  // Espera passar o envio automático da abertura (5 s). Outro aviso na tela adia este, então tenta até ele aparecer.
  await page.waitForFunction(() => performance.now() > 5600); await page.evaluate(() => { numTeste = false; guardaNumeros({}) });
  const antes = await page.waitForFunction(() => { const t = document.querySelector('#toast'); if (!t.matches('.show.leve')) enviaNumeros(); return t.matches('.show.leve') && [t.textContent, JSON.stringify(numeros())] });
  assert.deepEqual(await antes.jsonValue(), ['O app envia erros de uso', '{}'], 'o aviso só vale depois de ficar na tela');
  await page.waitForFunction(() => { if (!numeros().id) avisaNumeros(); return numeros().id }); assert.equal(mandou.length, 0, 'na abertura do aviso, não envia');
  await page.evaluate(() => enviaNumeros()); await page.waitForFunction(() => numeros().dia); assert.equal(mandou.length, 1, 'ligado de padrão: envia na abertura seguinte');
  assert.deepEqual(Object.keys(mandou[0][1]), ['id', 'versao', 'sistema', 'instalado', 'erros']); assert.deepEqual(mandou[0][1].erros, []);
  await page.evaluate(() => { numTentou = 0; return enviaNumeros() }); assert.equal(mandou.length, 1, 'uma vez por dia');
  await page.evaluate(async () => { logError(`Unexpected token 'M', "Maria 9998" is not valid JSON`); logError(`Cannot read properties of undefined (reading 'date')`); logError(`Can't find variable: foo`); guardaNumeros({ ...numeros(), dia: '', ate: '2020' }); numTentou = 0; await enviaNumeros() });
  assert.deepEqual(mandou[1][1].erros.map(e => e.msg), ["Can't find variable: foo", 'Cannot read properties of undefined (reading date)', 'Unexpected token …, … is not valid JSON']);
  await page.evaluate(async () => { guardaNumeros({ ...numeros(), dia: '' }); numTentou = 0; await enviaNumeros() }); assert.deepEqual(mandou[2][1].erros, [], 'o mesmo erro não vai duas vezes');
  await page.evaluate(() => { state.settings.dev = true; openEdits.add('dev-painel'); save(); go('desenvolvedor') });
  const cx = page.locator('[data-edit="dev-painel"]');
  await cx.locator('[name=senha]').fill('errada'); await page.evaluate(() => render()); assert.equal(await cx.locator('[name=senha]').inputValue(), 'errada', 'redesenhar a tela não apaga a senha que está sendo digitada'); await cx.locator('[data-action="dono-entrar"]').click(); await page.locator('.toast', { hasText: 'Senha errada' }).waitFor();
  await cx.locator('[name=senha]').fill('certa'); await cx.locator('[name=senha]').press('Enter'); await cx.getByText('9 celulares').first().waitFor();
  assert.equal(mandou.at(-1)[2], 'Bearer K'); assert.ok((await cx.textContent()).includes('<b>oi')); assert.ok(!(await page.evaluate(() => JSON.stringify(state))).includes('Bearer'), 'a chave fica fora do backup');
  senhaOk = false; await cx.locator('[data-action="painel-ler"]').click(); await cx.locator('[name=senha]').waitFor();
  await page.evaluate(() => { openEdits.add('cfg-pm'); go('config') }); assert.equal((await page.locator('.setting', { has: page.locator('[data-action="numeros-nao"]') }).textContent()).trim(), 'Enviar erros e uso', 'a linha diz tudo o que vai: erros e uso');
  const id = mandou[0][1].id; await page.evaluate(() => desligaNumeros()); assert.deepEqual(mandou.at(-1).slice(0, 2), ['/esquecer', { id }]); assert.deepEqual(await page.evaluate(() => { numTentou = 0; return enviaNumeros().then(() => numeros()) }), { resp: 'nao' }); assert.equal(mandou.at(-1)[0], '/esquecer', 'desligado não envia');
});

// Resposta do servidor para o papel desenhado: hora, TCs, vendas, TM e acumulado, com a conta fechando.
const linhasIA = tcs => { let ac = 0; return tcs.map(([h, tc]) => { const v = tc * 50; if (h === 17) ac = 7000; ac = +(ac + v).toFixed(2); return [h, tc, v, 50, ac]; }); };
const noiteIA = [[0, 19], [1, 14], [17, 9], [18, 32], [19, 50], [20, 58], [21, 35], [22, 39], [23, 26]];
const abrePicoIA = async (page, resposta) => {
  const veio = [];
  await page.route('**/relatorio?*', async r => { veio.push(r.request()); const x = resposta(veio.length); await r.fulfill({ ...(typeof x === 'number' ? { status: x, json: {} } : { json: { linhas: x } }), headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await page.evaluate(() => { localStorage.setItem('plano-de-chao:dono', 'a'.repeat(43)); shift().period = 'noite'; save(); go('desenvolvedor'); });
  await page.locator('[data-action="ri-abre"]').click();
  assert.equal(await page.locator('.modal h2').textContent(), 'Horário de pico com IA');
  return veio;
};
const camIA = (page, area) => page.locator('.modal .area-cam:has([data-ocr="' + area + '"])').click();

await test('Horário de pico com IA (teste): a câmera só manda o papel no toque, e Usar e Salvar põem o pico no plantão', async page => {
  await camPapel(page);
  const veio = await abrePicoIA(page, () => linhasIA(noiteIA));
  await camIA(page, 'Drive');
  await page.locator('.scan-mira.is-achou').waitFor({ timeout: 10000 }); await page.waitForTimeout(1800);
  assert.equal(await page.locator('.scan.is-parado').count(), 0, 'não lê sozinha'); assert.equal(veio.length, 0, 'nada sai do celular antes do toque');
  await page.locator('.scan [data-action="scan-ia"]').click();
  const fim = page.locator('.scan-fim'); await fim.waitFor();
  assert.match(await fim.textContent(), /Pico 20 - 21.*58 GCs.*4 pessoas/);
  assert.equal(veio.length, 1); assert.match(veio[0].url(), /tipo=vendas&periodo=noite$/); assert.equal(veio[0].headers().authorization, 'Bearer ' + 'a'.repeat(43)); assert.deepEqual([...veio[0].postDataBuffer().subarray(0, 2)], [255, 216]);
  await fim.locator('[data-action="scan-usar"]').click();
  assert.deepEqual(await page.evaluate(() => ['peak', 'gc', 'people'].map(k => document.querySelector('.modal [name="' + k + '-Drive"]').value)), ['20', '58', '4']);
  await page.locator('.modal [data-action="save-shift"]').click();
  assert.deepEqual(await page.evaluate(() => [view, shift().areas.Drive.peak, shift().areas.Drive.gc, shift().areas.Drive.people]), ['plantao', '20 - 21', '58', '4']);
  assert.match(await page.locator('.shift-summary').textContent(), /Drive20 - 2158/);
});

await test('Horário de pico com IA (teste): sem relatório na frente, o toque não manda nada', async page => {
  const veio = await abrePicoIA(page, () => []);
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const x = c.getContext('2d'); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    x.fillStyle = '#4a4642'; x.fillRect(0, 0, 720, 1280); for (let k = 0; k < 6000; k++) { const v = 40 + R() * 110 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(R() * 720, R() * 1280, 1 + R() * 6, 1 + R() * 6) }
    const tick = () => { x.fillRect(0, 0, 1, 1); requestAnimationFrame(tick) }; tick(); navigator.mediaDevices.getUserMedia = async () => c.captureStream(15);
  });
  await camIA(page, 'Drive'); await page.waitForFunction(() => document.querySelector('.acam-v')?.videoWidth); await page.waitForTimeout(1200);
  await page.locator('[data-action="scan-ia"]').click(); await page.locator('.acam-msg', { hasText: 'Segure firme' }).waitFor();
  await page.locator('.acam-msg', { hasText: 'Aponte para as horas' }).waitFor(); await page.waitForTimeout(600);
  assert.equal(veio.length, 0); assert.equal(await page.locator('.scan.is-parado').count(), 0);
});

await test('Horário de pico com IA (teste): na dúvida mostra as horas no formulário, e erro deixa tentar de novo', async page => {
  await camPapel(page);
  // 1ª: servidor não responde. 2ª: a conta das 20h não fecha. 3ª: 20h não veio, do lado das maiores.
  const veio = await abrePicoIA(page, n => n === 1 ? 502 : linhasIA(noiteIA).filter(l => n < 3 || l[0] !== 20).map(l => n < 3 && l[0] === 20 ? [20, 68, ...l.slice(2)] : l));
  await camIA(page, 'Drive'); await page.locator('.scan-mira.is-achou').waitFor({ timeout: 10000 });
  await page.locator('[data-action="scan-ia"]').click();
  await page.locator('.acam-msg', { hasText: 'O leitor não respondeu' }).waitFor(); assert.equal(await page.locator('.scan.is-parado').count(), 0, 'a câmera volta');
  await page.locator('[data-action="scan-ia"]').click();
  const pn = page.locator('.modal .ocr-panel[data-area="Drive"]'); await pn.waitFor(); assert.equal(await page.locator('.acam').count(), 0);
  assert.match(await pn.textContent(), /20h68\?/); await pn.locator('[data-action="ocr-fix"][data-h="20"]').click(); await pn.locator('.ocr-fix-in').fill('58'); await page.keyboard.press('Enter');
  assert.match(await pn.textContent(), /pico 20 - 21.*58 GCs/);
  await camIA(page, 'Drive'); await page.locator('.scan-mira.is-achou').waitFor({ timeout: 10000 }); await page.locator('[data-action="scan-ia"]').click();
  await pn.getByText('Não deu para ler 20h').waitFor(); assert.equal(veio.length, 3);
  // Papel tremido ou no escuro nem é enviado: nele a IA inventa número.
  await page.evaluate(() => { window.__q = OCR.quality; OCR.quality = c => ({ ...window.__q(c), text: c.width === 720 ? .3 : .1, light: 180 }) });
  await camIA(page, 'Drive'); await page.locator('.scan-mira.is-achou').waitFor({ timeout: 10000 }); await page.locator('[data-action="scan-ia"]').click();
  await page.locator('.acam-msg', { hasText: 'Tremida' }).waitFor(); await page.evaluate(() => { OCR.quality = c => ({ ...window.__q(c), text: .1, light: 27 }) });
  await page.locator('[data-action="scan-ia"]').click(); await page.locator('.acam-msg', { hasText: 'Escuro demais' }).waitFor(); assert.equal(veio.length, 3);
  // Fechar a câmera no meio: a resposta que chega depois não abre nada.
  await page.locator('[data-action="acam-cancel"]').click(); assert.equal(await page.locator('.acam').count(), 0);
  // Cozinha: produtos ÷ pedidos = média. No Plantão, o formulário de sempre continua com o leitor do celular.
  assert.deepEqual(await page.evaluate(() => riConfere([[18, 80, 163, 2.04], [19, 121, 212, 2.25], [20, null, 298, 2.06], [21, 0, 0, 0]], true).map(x => x.ok)), [true, false, false, true]);
  await page.evaluate(() => { document.querySelector('.modal [data-action="close"]').click(); go('plantao') }); await page.locator('[data-action="edit-shift"]').first().click();
  assert.equal(await page.evaluate(() => comIA(document.querySelector('[data-shift-form]'))), false);
});

await test('Horário de pico com IA (teste): foto escolhida fora da câmera do app espera o toque, e sem a senha do dono não abre', async page => {
  const veio = await abrePicoIA(page, () => [[18, 80, 163, 2.04], [19, 121, 272, 2.25], [20, 145, 298, 2.06], [21, 120, 251, 2.09]]);
  // Papel claro com riscos no meio de um fundo escuro: vai só o papel.
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, 1600, 1200); g.fillStyle = '#ddd'; g.fillRect(500, 200, 700, 800); g.fillStyle = '#333'; for (let y = 240; y < 960; y += 24) for (let x = 540; x < 1160; x += 16) g.fillRect(x, y, 7, 12); return c.toDataURL().split(',')[1]; });
  await page.locator('.modal [data-ocr="Cozinha"]').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const pn = page.locator('.modal .ocr-panel[data-area="Cozinha"]'); await pn.getByText('Foto pronta').waitFor(); assert.equal(veio.length, 0);
  await pn.locator('[data-action="ocr-force"]').click(); await pn.getByText('pico 20 - 21').waitFor(); assert.match(veio[0].url(), /tipo=cozinha/);
  const papel = await page.evaluate(async b => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))])); return [i.width, i.height] }, veio[0].postDataBuffer().toString('base64')); assert.ok(papel[0] < 1000 && papel[1] < 1100, 'só o papel: ' + papel);
  await pn.locator('[data-action="ocr-use"]').click();
  assert.deepEqual(await page.evaluate(() => ['peak', 'gc', 'products', 'people'].map(k => document.querySelector('.modal [name="' + k + '-Cozinha"]').value)), ['20', '145', '298', '10']);
  await page.evaluate(() => { OCR.quality = () => ({ text: .1, light: 180 }) });
  await page.locator('.modal [data-ocr="Cozinha"]').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await pn.locator('[data-action="ocr-force"]').click(); await pn.getByText('Foto tremida').waitFor(); assert.equal(await pn.locator('[data-action="ocr-force"]').count(), 0, 'com IA não tem Ler assim mesmo'); assert.equal(veio.length, 1);
  await page.evaluate(() => { document.querySelector('.modal [data-action="close"]').click(); localStorage.removeItem('plano-de-chao:dono'); }); await page.waitForTimeout(200);
  await page.locator('[data-action="ri-abre"]').click(); await page.locator('#toast', { hasText: 'senha do dono' }).waitFor(); assert.equal(await page.locator('.modal').count(), 0);
});

await test('Datas do quadro (teste): só leva o que as duas leituras disseram igual, e campo vazio não apaga', async page => {
  const linhas = ['ARROZ', 'AZEITE', 'BATATA DOCE', 'CAFÉ MOÍDO', 'GORDURA', 'MILHO'];
  let folhas = 0, corpo;
  await page.route('**/quadro?n=*', async r => {
    folhas++; corpo = r.request();
    const n = +new URL(r.request().url()).searchParams.get('n');
    // O café não tem data escrita e não é enviado. Leitura 1: folhas de 4 e 1. Leitura 2: folhas de 2 e 3.
    const um = { 4: ['20/12/27', '08/09/27', '?', '31/02/27'], 1: ['-'], 2: ['20/12/27', '09/09/27'], 3: ['?', '31/02/27', '-'] };
    await r.fulfill({ json: { linhas: um[n] }, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.evaluate(async nomes => {
    localStorage.setItem('plano-de-chao:dono', 'a'.repeat(43));
    state.checkCats = ['Estoque seco']; state.checks = { 'Estoque seco': nomes.map((name, i) => ({ id: 'q' + i, name, date: i === 1 ? '01/01/27' : '', done: false })) };
    window.OCR = { readBoard: async () => ({ w: 1000, h: 1200, items: [[['PRODUTOS', 100, 50, 300, 60, 2], ['VALIDADES', 550, 60, 300, 60, 2]], ...nomes.map((n, i) => [[n, 100, 150 + i * 60, 200, 30, 2], ['09/_10 / 27', 550, 158 + i * 60, 260, 40, 25]])] }) };
    window.loadOcr = async () => {}; go('desenvolvedor');
  }, linhas);
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1000; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1000, 1200); g.fillStyle = '#24c'; for (const i of [0, 1, 2, 4, 5]) for (let k = 0; k < 6; k++) g.fillRect(570 + k * 40, 160 + i * 60, 10, 32); return c.toDataURL('image/png').split(',')[1]; });
  await page.locator('[data-qd-foto]').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.locator('[data-action="qd-ler"]').waitFor();
  assert.equal(folhas, 0, 'Nada sai do celular antes do toque');
  await page.locator('[data-action="qd-ler"]').click();
  await page.locator('[data-action="qd-levar"]').waitFor();
  assert.equal(folhas, 4); assert.equal(corpo.headers().authorization, 'Bearer ' + 'a'.repeat(43)); assert.deepEqual([...corpo.postDataBuffer().subarray(0, 2)], [255, 216]);
  const campos = page.locator('[data-qd-data]');
  assert.deepEqual(await campos.evaluateAll(l => l.map(x => x.value)), ['20/12/27', '', '', '', '', '']);
  assert.equal(await page.locator('.qd-linha.is-duvida').count(), 3, 'Diferente, ilegível e data que não existe');
  await campos.nth(2).fill('040427');
  await page.locator('[data-action="qd-levar"]').click();
  await page.locator('#toast', { hasText: '2 datas levadas' }).waitFor();
  assert.deepEqual(await page.evaluate(() => state.checks['Estoque seco'].map(x => x.date)), ['20/12/27', '01/01/27', '04/04/27', '', '', '']);
  // Fechar a janela no meio da leitura para tudo.
  await page.locator('[data-qd-foto]').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.locator('[data-action="qd-ler"]').click(); await page.locator('.modal [data-action="close"]').click(); await page.waitForTimeout(300);
  assert.equal(await page.locator('.modal').count(), 0);
});

// O app instalado e uma aba do Chrome que ficou aberta usam os mesmos dados do celular.
const outraJanela = async page => {
  const p = await page.context().newPage(); p.setDefaultTimeout(8000);
  await p.route('**/padrao-loja.json*', r => r.fulfill({ status: 404 }));
  await p.goto(url); await p.locator('#app > *').first().waitFor(); return p;
};
await test('Duas janelas: um toque na aba que ficou aberta não apaga o que foi feito no app', async aba => {
  await nav(aba, 'tarefas');
  const app = await outraJanela(aba), marca = '[data-action="toggle-task"]';
  await nav(app, 'tarefas'); await app.locator(marca).first().check();
  await app.evaluate(() => { state.tasks.push({ id: 'do-app', name: 'Feita no app', categories: [taskFilter], notes: '', archived: false, doneBy: [] }); save(); render() });
  // A aba mostra sozinha o que mudou, e o toque nela soma.
  await aba.locator('#app', { hasText: 'Feita no app' }).waitFor({ timeout: 4000 });
  assert.ok(await aba.locator(marca).first().isChecked(), 'a marcação do app aparece na aba');
  await aba.locator(marca).nth(1).check();
  const d = await data(aba); assert.ok(d.tasks.some(t => t.id === 'do-app'), 'a tarefa do app continua');
  assert.equal(d.tasks.filter(t => t.doneBy?.length).length, 2, 'as duas marcações ficam');
});

await test('Duas janelas: quem guarda sem ter visto a outra junta as duas, sem trocar tudo', async page => {
  const d = await page.evaluate(() => {
    const nova = (id, name) => ({ id, name, categories: ['Tarefas'], notes: '', archived: false, doneBy: [] });
    state.tasks.push(nova('a', 'A'), nova('b', 'B'), nova('c', 'C')); state.photos.push({ id: 'f1', context: 'Geral' }); save();
    // A outra janela guardou, e esta ainda não sabe.
    const o = JSON.parse(localStorage.getItem(KEY)), oa = o.tasks.find(t => t.id === 'a');
    oa.notes = 'nota dela'; o.tasks = o.tasks.filter(t => t.id !== 'b'); o.tasks.push(nova('dela', 'Da outra')); o.photos.push({ id: 'f2', context: 'Geral' }); o.settings.lastBackup = '2026-12-01T10:00:00.000Z';
    localStorage.setItem(KEY, JSON.stringify(o));
    keepUndo(); state.tasks.find(t => t.id === 'a').name = 'A nova'; state.tasks = state.tasks.filter(t => t.id !== 'c'); state.tasks.push(nova('minha', 'Minha')); state.photos.push({ id: 'f3', context: 'Geral' }); state.settings.showWeek = false;
    const ok = save(); undoToast('Mudou'); return { ok, volta: !!document.querySelector('#toast .undo-btn'), ...JSON.parse(localStorage.getItem(KEY)) };
  });
  const a = d.tasks.find(t => t.id === 'a'), ids = d.tasks.map(t => t.id);
  assert.ok(d.ok); assert.deepEqual([a.name, a.notes], ['A nova', 'nota dela'], 'cada janela mudou um pedaço da mesma tarefa');
  assert.deepEqual(['a', 'b', 'c', 'dela', 'minha'].filter(i => ids.includes(i)), ['a', 'dela', 'minha'], 'o que foi criado fica e o que foi tirado não volta');
  assert.deepEqual(d.photos.map(f => f.id).sort(), ['f1', 'f2', 'f3']); assert.deepEqual([d.settings.lastBackup, d.settings.showWeek], ['2026-12-01T10:00:00.000Z', false]);
  assert.equal(d.volta, false, 'o Desfazer levaria embora o que a outra janela guardou');
});

await test('Duas janelas: o número que ainda não foi salvo fica quando a outra guarda', async aba => {
  await more(aba, 'relatorios');
  const app = await outraJanela(aba), campo = 'details.rb-last [data-report-key="MFY"]';
  // O meio segundo da espera para salvar fica parado: a outra janela guarda bem no meio dele.
  await aba.evaluate(c => { const i = document.querySelector(c); i.value = '45'; i.dispatchEvent(new Event('input', { bubbles: true })); clearTimeout(reportSaveT) }, campo);
  await app.evaluate(() => { state.tasks[0].notes = 'nota do app'; save() });
  await aba.waitForFunction(() => state.tasks[0].notes === 'nota do app', null, { timeout: 4000 });
  await aba.evaluate(() => saveRel());
  const d = await data(app); assert.equal(d.shifts[0].tempos?.last?.MFY, '45'); assert.equal(d.tasks[0].notes, 'nota do app');
});

await test('Duas janelas: apagar tudo no app não volta pela aba que ficou aberta', async aba => {
  await aba.evaluate(() => { state.tasks.push({ id: 'velha', name: 'Velha', categories: ['Tarefas'], notes: '', archived: false, doneBy: [] }); save() });
  const app = await outraJanela(aba); await noBackup(app, 'bk-apaga', 'wipe-ask'); await app.locator('[data-wipe-input]').fill('APAGAR');
  await Promise.all([app.waitForNavigation(), app.locator('[data-action="wipe-do"]').click()]);
  await aba.waitForFunction(() => typeof state !== 'undefined' && !state.tasks.some(t => t.id === 'velha'), null, { timeout: 6000 });
  await aba.evaluate(() => { state.settings.showWeek = false; save() });
  const d = await data(aba); assert.equal(d.shifts.length, 0); assert.ok(!d.tasks.some(t => t.id === 'velha'));
});

await test('Voltar do celular depois de fechar janelas: segue para a tela certa, não para o Plantão', async page => {
  await noBackup(page, 'bk-apaga'); const abre = async () => { await page.locator('[data-action="wipe-ask"]').click(); await page.locator('.modal').waitFor() };
  for (let i = 0; i < 3; i++) { await abre(); await page.locator('.modal [data-action="close"]').first().click() }
  assert.equal(await voltaCel(page), 'mais', 'janela já fechada não gasta um Voltar');
  await noBackup(page, 'bk-apaga'); await abre(); assert.equal(await voltaCel(page), 'backup', 'com a janela aberta, o voltar fecha a janela');
  await abre(); await page.locator('.modal [data-action="close"]').first().click(); await nav(page, 'rotas'); assert.equal(await voltaCel(page), 'backup', 'depois da janela, a tela em que ela abriu');
  // Abrir um plantão antigo pela janela do Histórico leva ao Plantão, e o voltar devolve ao Histórico.
  await page.evaluate(() => { state.shifts.push({ id: 'velho', date: '2026-12-01', areas: {} }); save() }); await more(page, 'historico'); await page.locator('[data-action="hist-open"][data-id="velho"]').click(); await page.locator('.modal [data-action="open-shift-id"]').click();
  await page.waitForTimeout(150); assert.equal(await page.evaluate(() => view + ' ' + state.currentShiftId), 'plantao velho'); assert.equal(await voltaCel(page), 'historico');
  // Voltar numa pergunta é o mesmo que Cancelar.
  const r = page.evaluate(() => perguntar('Apagar?', 'Teste', 'Apagar')); await page.locator('.modal').waitFor(); await voltaCel(page); assert.equal(await Promise.race([r, new Promise(f => setTimeout(f, 1500, 'sem resposta'))]), false);
});

await test('Janela já fechada não muda para onde a seta e o Voltar levam', async page => {
  // Do Plantão ao Histórico: abre e fecha um plantão antigo, e a volta é para o Plantão, não para o Menu.
  await page.evaluate(() => { state.shifts.push({ id: 'velho', date: '2026-12-01', areas: {} }); state.currentShiftId = null; save(); render() });
  for (const como of ['seta', 'celular']) {
    await page.locator('#app [data-action="go"][data-view="historico"]').click(); await page.locator('[data-action="hist-open"][data-id="velho"]').click(); await page.locator('.modal [data-action="close"]').first().click();
    if (como === 'seta') { await page.locator('[data-action="voltar"]').click(); await page.waitForTimeout(150) } else await voltaCel(page);
    assert.equal(await page.evaluate(() => view), 'plantao', como);
  }
  // O tour acaba na tela em que começou.
  await more(page, 'config'); await page.locator('[data-action="open-tour"]').click(); await page.locator('.modal [data-action="tour-end"]').click(); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => view + document.querySelector('#modal-root').innerHTML), 'config'); assert.equal(await voltaCel(page), 'mais');
});

await test('Sinal travado: a senha do dono e as datas do quadro desistem e avisam', async page => {
  await page.route('**/*.workers.dev/**', () => {}); // o pedido sai e a resposta nunca chega
  await page.evaluate(() => {
    const o = AbortSignal.timeout.bind(AbortSignal); window.prazos = []; AbortSignal.timeout = ms => { prazos.push(ms); return o(ms / 100) };
    const nomes = ['ARROZ', 'AZEITE', 'BATATA DOCE', 'GORDURA', 'MILHO']; state.checkCats = ['Estoque seco']; state.checks = { 'Estoque seco': nomes.map((name, i) => ({ id: 'q' + i, name, date: '', done: false })) };
    window.OCR = { readBoard: async () => ({ w: 1000, h: 1200, items: [[['PRODUTOS', 100, 50, 300, 60, 2], ['VALIDADES', 550, 60, 300, 60, 2]], ...nomes.map((n, i) => [[n, 100, 150 + i * 60, 200, 30, 2], ['09/10/27', 550, 158 + i * 60, 260, 40, 25]])] }) }; window.loadOcr = async () => {};
    entraDono('certa');
  });
  await page.locator('#toast.show', { hasText: 'Sem internet ou servidor fora do ar' }).waitFor({ timeout: 5000 });
  await page.evaluate(() => { prazos.length = 0; localStorage.setItem('plano-de-chao:dono', 'a'.repeat(43)); go('desenvolvedor') });
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1000; c.height = 1200; const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1000, 1200); g.fillStyle = '#24c'; for (const i of [0, 1, 2, 3, 4]) for (let k = 0; k < 6; k++) g.fillRect(570 + k * 40, 160 + i * 60, 10, 32); return c.toDataURL('image/png').split(',')[1] });
  await page.locator('[data-qd-foto]').setInputFiles({ name: 'q.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.locator('[data-action="qd-ler"]').click();
  await page.locator('.modal', { hasText: 'O leitor demorou demais' }).waitFor({ timeout: 5000 });
  assert.equal(await page.locator('[data-action="qd-ler"]').textContent(), 'Tentar de novo');
});

await test('Ler o quadro: fechar a janela no meio cancela a leitura', async page => {
  await page.evaluate(() => { window.loadOcr = async () => {}; window.OCR = { readBoard: () => new Promise(r => setTimeout(r, window.demora || 100, { w: 1000, h: 1200, items: [[['PRODUTOS', 100, 50, 300, 60, 2]], ...['ARROZ', 'AZEITE', 'MILHO'].map((n, i) => [[n, 100, 150 + i * 60, 200, 30, 2]])] })) }; openEdits.add('Editar lista') });
  const foto = { name: 'q.png', mimeType: 'image/png', buffer: Buffer.from('x') }, le = async () => { await more(page, 'dupla'); await page.locator('.board-cam input').setInputFiles(foto); await page.locator('.modal h2', { hasText: 'Lendo o quadro' }).waitFor() };
  await le(); await page.locator('.board-row').first().waitFor(); assert.equal(await page.locator('.board-row').count(), 3); await page.locator('.modal [data-action="close"]').first().click();
  await page.evaluate(() => { window.demora = 1500 }); await le(); await page.locator('.modal [data-action="close"]').first().click(); await nav(page, 'rotas'); await page.waitForTimeout(1700);
  assert.equal(await page.evaluate(() => view + document.querySelector('#modal-root').innerHTML), 'rotas', 'Quem fechou e foi para outra tela fica nela');
});

await test('Leitor de tela: a janela prende o foco, Esc fecha e o foco volta para o botão', async page => {
  await nav(page, 'mais');
  const foco = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.action || document.activeElement.tagName), b = page.locator('[data-action="open-feedback"]');
  await b.focus(); await page.keyboard.press('Enter');
  const j = page.getByRole('dialog', { name: 'Relatar' }); await j.waitFor();
  assert.equal(await foco(), 'modal-titulo', 'começa no título da janela');
  assert.equal(await page.locator('.app-shell').evaluate(e => e.inert), true, 'o que está atrás fica fora do alcance');
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => !!document.activeElement.closest('.app-shell')), false, 'o Tab não sai para trás da janela') }
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.modal'));
  assert.equal(await foco(), 'open-feedback'); assert.equal(await page.locator('.app-shell').evaluate(e => e.inert), false);
  await b.click(); await j.waitFor(); await voltaCel(page);
  assert.equal(await foco(), 'open-feedback', 'e o Voltar do celular também devolve');
  assert.equal(await b.evaluate(e => getComputedStyle(e).outlineStyle), 'none', 'com o dedo, sem contorno sobrando no botão');
});
await test('Leitor de tela: trocar de tela vai para o título, e + e − dizem o produto e o total', async page => {
  await nav(page, 'lancamentos');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Lançamentos');
  assert.equal(await page.locator('.nav-item[aria-current]').innerText(), 'Lançar');
  const p = await page.evaluate(() => state.presets[presetCategory][0]), mais = page.getByRole('button', { name: 'Mais ' + p, exact: true });
  await mais.click(); await mais.click(); assert.equal(await page.locator('#fala').textContent(), p + ': 2');
  const menos = page.getByRole('button', { name: 'Menos ' + p, exact: true }); await menos.click(); await menos.click();
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Mais ' + p, 'o − some no zero e o foco não se perde');
  await more(page, 'dupla'); assert.equal(await page.locator('.nav-item[aria-current]').getAttribute('data-view'), 'mais');
  await voltaCel(page); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Menu');
});
await test('Nome comprido de lista aparece inteiro', async page => {
  await nav(page, 'lancamentos'); await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await page.locator('.cp-main b').first().evaluate(e => e.scrollWidth <= e.clientWidth && getComputedStyle(e).whiteSpace === 'normal'), true);
});
// Estudo de ponta a ponta de 25/12.
await test('Relatórios: número com vírgula, como o teclado do celular escreve, é aceito e avaliado certo', async page => {
  await more(page, 'relatorios');
  await page.locator('details[data-edit="rep-day"] summary').click();
  await page.locator('[data-report-period="day"][data-report-key="Pronto"]').fill('95,5');
  await page.locator('[data-report-period="day"][data-report-key="MFY"]').fill('45,5');
  const t = await page.locator('#report-preview').textContent();
  assert.match(t, /Pronto: 95,5%✅/); assert.match(t, /MFY: 45,5✅/);
  assert.equal(await page.evaluate(() => reportValidation()), '');
  for (const [v, certo] of [['89,9', '❌'], ['90', '✅']]) { await page.locator('[data-report-key="Pronto"]').fill(v); assert.ok((await page.locator('#report-preview').textContent()).includes('Pronto: ' + v + '%' + certo)); }
  await page.locator('[data-report-key="Pronto"]').fill('100,5'); assert.match(await page.evaluate(() => reportValidation()), /entre 0 e 100/);
});
await test('Lembretes com o app aberto: só no horário do turno e nunca por plantão de outro dia', async page => {
  const toca = await page.evaluate(() => {
    const s = shift(), real = Date, l = []; notify = t => l.push(t); s.date = '2026-06-10'; s.period = 'dia';
    s.areas = { Cozinha: { peak: '13 - 14' } }; Object.assign(state.settings, { remindReport: true, remindHourly: true, remindPeak: true, remindReportMin: 0, remindHourlyMin: 0 }); state.reportSentAt = '';
    const em = (d, h, m = 0) => { const t = new real(2026, 5, d, h, m, 5).getTime(); Date = class extends real { constructor(...a) { a.length ? super(...a) : super(t) } static now() { return t } }; l.length = 0; remindSent.clear(); remindTick(); Date = real; return l.length };
    return { turno: em(10, 10), pico: em(10, 12, 45), antes: em(10, 5), depois: em(10, 20), outroDia: em(11, 10), picoOutroDia: em(11, 12, 45) };
  });
  assert.deepEqual(toca, { turno: 2, pico: 1, antes: 0, depois: 0, outroDia: 0, picoOutroDia: 0 });
});
await test('Tarefas: a legenda da tarefa marcada não vai para outra lista, e a mensagem salva vale mais', async page => {
  await page.evaluate(() => { state.tasks.push({ id: 'a1', name: 'Lavar o piso', categories: ['Cozinha'], notes: '', doneBy: [] }, { id: 'b1', name: 'Repor copos', categories: ['Balcão'], notes: '', doneBy: [] }); save(); taskFilter = 'Cozinha'; go('tarefas') });
  await page.locator('.check[data-id="a1"]').click();
  const msg = () => page.evaluate(() => savedMsg('Tarefas'));
  assert.equal(await msg(), 'Lavar o piso✅');
  await page.evaluate(() => { taskFilter = 'Balcão'; render() }); assert.equal(await msg(), 'Balcão✅');
  await page.evaluate(() => { taskFilter = 'Cozinha'; state.shareMsgs = { 'Tarefas|Cozinha': 'Cozinha pronta' }; render() }); assert.equal(await msg(), 'Cozinha pronta');
});
await test('Lançar: quantidade não salva fica no plantão dela e volta quando ele é aberto', async page => {
  await nav(page, 'lancamentos'); const q = () => page.locator('[data-pqi]').first();
  await page.locator('[data-action="pq-plus"]').first().click(); await page.locator('[data-action="pq-plus"]').first().click();
  await page.locator('[name="product"]').first().fill('Molho'); await page.waitForTimeout(350);
  const antigo = await page.evaluate(() => { shift().date = '2026-06-10'; save(); return shift().id });
  await page.reload(); await page.waitForFunction(() => typeof shift === 'function' && shift()); await page.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; state.settings.velhoVisto = shift().id + diaLoja() });
  await nav(page, 'plantao'); await page.locator('.page-head [data-action="open-shift"]').click(); await page.locator('.modal [data-action="start-shift"]').click();
  await page.locator('#toast', { hasText: 'sem salvar no plantão de 10/06/26' }).waitFor();
  await nav(page, 'lancamentos'); assert.equal(await q().inputValue(), '0'); assert.equal(await page.locator('[name="product"]').first().inputValue(), '');
  await page.waitForTimeout(350); await page.reload(); await page.waitForFunction(() => typeof shift === 'function' && shift());
  await page.evaluate(id => { state.currentShiftId = id; save(); go('lancamentos') }, antigo);
  assert.equal(await q().inputValue(), '2', 'volta mesmo depois de fechar o app'); assert.equal(await page.locator('[name="product"]').first().inputValue(), 'Molho');
});
await test('Editar: diz quando salvou, não repete item e não aceita categoria em branco ou repetida', async page => {
  const aviso = t => page.locator('#toast', { hasText: t }).waitFor(), conta = () => page.evaluate(() => state.routes.length);
  await nav(page, 'rotas'); await page.locator('details[data-edit="Editar rotas"] > summary').click();
  const n = await conta(), campo = page.locator('[name="routeName"]').first(), salva = page.locator('[data-action="add-route-batch"]');
  await salva.click(); await aviso('Escreva pelo menos um nome');
  await campo.fill((await page.evaluate(() => roundItems(routeFilter)[0].name)).toUpperCase()); await salva.click(); await aviso('já está na lista'); assert.equal(await conta(), n);
  await campo.fill('Item novo'); await salva.click(); await aviso('1 item salvo'); assert.equal(await conta(), n + 1);
  await page.locator('details[data-edit="Editar rotas-cats"] > summary').click(); await page.locator('[data-action="add-route-category"]').click();
  const cat = page.locator('.modal [name="category"]'), ok = page.locator('.modal [data-action="save-category"]'), antes = await page.evaluate(() => state.routeCats.length);
  await cat.fill('   '); await ok.click(); await aviso('Escreva um nome');
  await cat.fill(await page.evaluate(() => routeFilter.toLowerCase())); await ok.click(); await aviso('Já existe'); assert.equal(await page.evaluate(() => state.routeCats.length), antes);
  await cat.fill(' Terraço '); await ok.click(); assert.equal(await page.evaluate(() => routeFilter + state.routeCats.length), 'Terraço' + (antes + 1), 'a lista nova já abre');
});
await test('Lançar: mudar o nome do produto leva o que já foi lançado neste plantão', async page => {
  await page.evaluate(() => { const i = [{ product: 'Água', qty: 2 }]; state.logs.push({ id: 'l1', shiftId: shift().id, type: 'Breaks', at: now(), items: structuredClone(i) }, { id: 'l2', shiftId: 'outro', type: 'Breaks', at: now(), items: structuredClone(i) }); state.presets.Breaks = ['Água']; presetCategory = 'Breaks'; save(); openEdits.add('Editar lançamentos'); openEdits.add('Editar lançamentos-itens'); go('lancamentos') });
  await page.locator('[data-action="rename-item"][data-product="Água"]').click(); await page.locator('.modal [name="name"]').fill('Água com gás'); await page.locator('.modal [data-action="save-rename"]').click();
  assert.deepEqual((await data(page)).logs.map(l => l.items[0].product), ['Água com gás', 'Água'], 'plantão antigo fica como foi');
});
// Só o que falta: o botão esconde o que já foi marcado, em Rotas, Tarefas e Dupla. Usar primeiro: o que vence antes em todas as listas, junto.
const nomes = async page => (await page.locator('#app .item-box .compact-row .row-main b').allTextContents()).map(t => t.trim());
const sumiu = (page, nome) => page.locator('#app .compact-row', { hasText: nome }).waitFor({ state: 'detached', timeout: 4000 });
const emDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getDate(), d.getMonth() + 1, d.getFullYear() % 100].map(x => String(x).padStart(2, '0')).join('/') };
const rotaCom = (page, itens) => page.evaluate(itens => { const c = routeCatsHere()[0]; state.routes = itens.map(([name, feito], i) => ({ id: 'r' + i, name, categories: [c], checkedBy: feito ? [state.currentShiftId] : [] })); routeFilter = c; save(); return c }, itens);
await test('Rotas: Só o que falta deixa só os que faltam, e Ver tudo volta', async page => {
  await rotaCom(page, [['Leite', 1], ['Pão', 1], ['Queijo'], ['Alface'], ['Bacon']]); await nav(page, 'rotas');
  const botao = page.locator('#so-falta'), conta = page.locator('.progline small');
  assert.equal(await botao.textContent(), 'Só o que falta · 3');
  const [a, b] = [await page.locator('.progline [data-action="order-toggle"]').boundingBox(), await botao.boundingBox()];
  assert.ok(Math.abs(a.width - b.width) < 1 && Math.abs(a.y - b.y) < 1, 'lado a lado, da mesma largura');
  await botao.click();
  assert.deepEqual(await nomes(page), ['Queijo', 'Alface', 'Bacon']);
  assert.equal(await botao.textContent(), 'Ver tudo'); assert.match(await botao.getAttribute('class'), /primary/);
  assert.equal(await conta.textContent(), '2/5', 'a conta continua sendo da lista inteira');
  await botao.click(); assert.equal((await nomes(page)).length, 5);
  await botao.click(); await nav(page, 'plantao'); await nav(page, 'rotas');
  assert.equal((await nomes(page)).length, 5, 'saiu da tela: na volta a lista está inteira');
});
await test('Rotas: com Só o que falta, o marcado fica um instante, sai sozinho e o Desfazer devolve', async page => {
  await rotaCom(page, [['Leite', 1], ['Queijo'], ['Alface'], ['Bacon']]); await nav(page, 'rotas'); await page.locator('#so-falta').click();
  const marca = k => page.locator(`.check[data-id="r${k}"]`).click(), conta = page.locator('.progline small');
  await marca(1); assert.equal(await conta.textContent(), '2/4', 'conta na hora, pela lista inteira');
  await page.waitForTimeout(500); assert.deepEqual(await nomes(page), ['Queijo', 'Alface', 'Bacon'], 'a lista não anda debaixo do dedo');
  await marca(2); await page.waitForTimeout(900); assert.equal((await nomes(page)).length, 3, 'outro toque recomeça a espera');
  await sumiu(page, 'Queijo'); assert.deepEqual(await nomes(page), ['Bacon'], 'os dois saem juntos'); assert.equal(await conta.textContent(), '3/4');
  await page.locator('#toast', { hasText: 'Marcado: Alface' }).locator('[data-action="undo"]').click();
  assert.deepEqual(await nomes(page), ['Alface', 'Bacon']); assert.equal(await conta.textContent(), '2/4');
  await marca(2); await marca(2); await page.waitForTimeout(1600); assert.deepEqual(await nomes(page), ['Alface', 'Bacon'], 'marcou e desmarcou: continua faltando');
  await marca(2); await marca(3); await page.locator('#app .item-box', { hasText: 'Não falta nada' }).waitFor({ timeout: 4000 });
  assert.equal(await conta.textContent(), '4/4'); assert.ok((await data(page)).routes.every(r => r.checkedBy.length === 1), 'tudo guardado');
});
await test('Rotas: marcar o último que falta não põe o Desfazer em cima do Tudo feito', async page => {
  await rotaCom(page, [['Leite', 1], ['Queijo']]); await nav(page, 'rotas'); await page.locator('#so-falta').click(); await page.locator('.check[data-id="r1"]').click();
  await page.locator('.done-sheet').waitFor(); await page.waitForTimeout(400); const [folha, faixa] = [await page.locator('.done-sheet').boundingBox(), await page.locator('#toast.has-undo').boundingBox()];
  assert.ok(faixa.y + faixa.height <= folha.y || faixa.y >= folha.y + folha.height, `um em cima do outro (${JSON.stringify([folha, faixa])})`);
  await page.locator('#toast [data-action="undo"]').click(); assert.deepEqual(await nomes(page), ['Queijo']); assert.equal(await page.locator('.done-sheet').count(), 0);
});
await test('Rotas: o aviso de marcado usa o nome que está na linha', async page => {
  const c = await rotaCom(page, [['Quadro Validade: Leite'], ['Pão']]); await page.evaluate(c => { (state.validadesMinhas ||= {}).itens = { [fold(c) + '|' + fold('Quadro Validade: Leite')]: '48h' }; save() }, c);
  await nav(page, 'rotas'); await page.locator('#so-falta').click(); const [linha] = await nomes(page); assert.equal(linha, 'Quadro Leite');
  await page.locator('.check[data-id="r0"]').click(); await aviso(page, 'Marcado: Quadro Leite');
});
await test('Rotas: com Só o que falta, quem usa teclado ou leitor de tela continua na linha seguinte', async page => {
  await rotaCom(page, [['Queijo'], ['Alface'], ['Bacon']]); await nav(page, 'rotas'); await page.locator('#so-falta').click(); const foco = () => page.evaluate(() => document.activeElement?.dataset?.id || document.activeElement?.id);
  await page.locator('.check[data-id="r1"]').focus(); await page.keyboard.press('Space'); await sumiu(page, 'Alface'); assert.equal(await foco(), 'r2');
  await page.keyboard.press('Space'); await sumiu(page, 'Bacon'); assert.equal(await foco(), 'r0', 'não tem mais embaixo: vai para a de cima');
  await page.evaluate(() => doneHide.add('Rotas|' + routeFilter + '|' + state.currentShiftId)); await page.keyboard.press('Space'); await sumiu(page, 'Queijo'); assert.equal(await foco(), 'so-falta', 'acabou: fica no Ver tudo');
});
await test('Rotas: a lista que se fecha sozinha não apaga o que está sendo digitado embaixo', async page => {
  await rotaCom(page, [['Queijo'], ['Alface']]); await page.evaluate(() => openEdits.add('Editar rotas')); await nav(page, 'rotas'); await page.locator('#so-falta').click();
  await page.locator('.check[data-id="r0"]').click(); await page.waitForFunction(() => !laterQ); // a tela se redesenha no quadro seguinte ao toque
  await page.locator('#route-batch [name="routeName"]').first().fill('Item novo');
  await sumiu(page, 'Queijo'); assert.equal(await page.locator('#route-batch [name="routeName"]').first().inputValue(), 'Item novo');
});
await test('Só o que falta: tocado com a lista rolada, leva ao começo dela', async page => {
  await rotaCom(page, Array.from({ length: 40 }, (_, i) => ['Item ' + i, i % 10 !== 9])); await nav(page, 'rotas');
  await page.evaluate(() => scrollTo(0, 1200)); await page.locator('#so-falta').click(); assert.deepEqual(await nomes(page), ['Item 9', 'Item 19', 'Item 29', 'Item 39']);
  const [barra, linha] = await page.evaluate(() => [document.querySelector('.progline').getBoundingClientRect().bottom, document.querySelector('.item-box .compact-row').getBoundingClientRect().top]);
  assert.ok(linha >= barra - 1 && linha < barra + 40, `a primeira linha aparece logo abaixo da barra (${barra} e ${linha})`);
});
await test('Tarefas: Só o que falta conta cada horário, e a mesma tarefa em outra hora continua', async page => {
  await page.evaluate(() => { const c = state.taskCats[0], t = (id, name, times = []) => ({ id, name, categories: [c], notes: '', archived: false, doneBy: [], doneAt: {}, times }); state.tasks = [t('t0', 'Filtrar óleo', ['10:00', '16:00']), t('t1', 'Limpar chapa'), t('t2', 'Conferir lixo')]; state.tasks[1].doneBy = [state.currentShiftId]; taskFilter = c; save(); });
  await nav(page, 'tarefas'); const botao = page.locator('#so-falta'); assert.equal(await botao.textContent(), 'Só o que falta · 3');
  await botao.click(); assert.deepEqual(await nomes(page), ['Filtrar óleo', 'Filtrar óleo', 'Conferir lixo']); assert.equal(await page.locator('.progline small').textContent(), '1/4');
  await page.locator('.check[data-id="t0"][data-time="10:00"]').click(); await page.locator('.check[data-id="t0"][data-time="10:00"]').waitFor({ state: 'detached', timeout: 4000 });
  assert.deepEqual(await nomes(page), ['Filtrar óleo', 'Conferir lixo']); assert.equal(await page.locator('.check[data-time="16:00"]').count(), 1); assert.equal(await page.locator('.progline small').textContent(), '2/4');
});
await test('Listas sem item: só o Ordenar, sem Só o que falta', async page => {
  await rotaCom(page, []); await nav(page, 'rotas'); assert.equal(await page.locator('#so-falta').count(), 0); assert.equal(await page.locator('.progline [data-action="order-toggle"]').count(), 1);
});
await test('Dupla checagem: Só o que falta pula para o próximo que falta e não mexe na lista com o teclado aberto', async page => {
  await dataNaDupla(page, [['Leite', '10/01/27'], ['Queijo', ''], ['Pão', '12/01/27'], ['Alface', ''], ['Bacon', '']]);
  const botao = page.locator('#so-falta'), linha = page.locator('#check-stat'), foco = () => page.evaluate(() => document.activeElement?.dataset?.id), txt = async () => (await linha.textContent()).replace(/\s/g, ' ');
  assert.equal(await botao.textContent(), 'Só o que falta · 3');
  const [a, b] = [await page.locator('[data-action="dita-abre"]').boundingBox(), await botao.boundingBox()]; assert.ok(Math.abs(a.width - b.width) < 1 && Math.abs(a.y - b.y) < 1, 'lado a lado com Ditar datas');
  await page.locator('[data-check-date][data-id="d1"]').click(); await page.keyboard.type('150127'); assert.equal(await botao.textContent(), 'Só o que falta · 2', 'a conta do botão muda na hora');
  await page.locator('[data-check-date][data-id="d1"]').fill(''); await page.locator('[data-check-date][data-id="d1"]').blur(); assert.equal(await botao.textContent(), 'Só o que falta · 3');
  await botao.click(); assert.deepEqual(await nomes(page), ['Queijo', 'Alface', 'Bacon']); assert.equal(await txt(), 'Faltam 3 de 5 itens');
  await page.locator('[data-check-date][data-id="d1"]').click(); await page.keyboard.type('150127');
  assert.equal(await foco(), 'd3', 'vai para o próximo que falta'); assert.equal(await txt(), 'Faltam 2 de 5 itens');
  await page.waitForTimeout(1600); assert.equal((await nomes(page)).length, 3, 'digitando, a lista fica parada');
  await page.keyboard.type('200127'); assert.equal(await txt(), 'Falta 1 de 5 itens'); await page.locator('[data-check-date][data-id="d4"]').blur();
  await sumiu(page, 'Queijo'); assert.deepEqual(await nomes(page), ['Bacon']);
  assert.deepEqual((await data(page)).checks[(await data(page)).checkCats[0]].map(x => x.date), ['10/01/27', '15/01/27', '12/01/27', '20/01/27', '']);
});
await test('Dupla checagem: com Só o que falta, a busca olha a lista inteira e Marcar todos marca só os que faltam', async page => {
  await dataNaDupla(page, [['Leite', '10/01/27'], ['Queijo', ''], ['Queijo cheddar', '12/01/27'], ['Alface', '']]);
  const botoes = () => page.locator('.stat-row .button').allTextContents(), antes = await botoes(); await page.locator('#so-falta').click();
  await page.locator('#check-q').fill('queijo'); assert.deepEqual(await nomes(page), ['Queijo', 'Queijo cheddar'], 'procurou pelo nome: acha também o que já foi lançado');
  await page.locator('#check-q').fill(''); assert.deepEqual(await nomes(page), ['Queijo', 'Alface']);
  assert.deepEqual((await botoes()).map(t => t.trim()), antes.map(t => t.trim().replace(/^Só o que falta.*/, 'Ver tudo')), 'procurar não troca os botões de lugar');
  await page.locator('#check-all').click(); assert.ok((await data(page)).checks[(await data(page)).checkCats[0]].every(x => x.done)); assert.match(await lastToast(page), /Marcados 2 itens/);
  assert.match(await page.locator('#check-box').textContent(), /Não falta nada/); await page.locator('#toast [data-action="undo"]').click(); assert.deepEqual(await nomes(page), ['Queijo', 'Alface']);
  await page.locator('#check-q').fill('leite'); await page.locator('#so-falta').click(); assert.equal((await nomes(page)).length, 4, 'Ver tudo limpa também a busca'); assert.equal(await page.locator('#check-q').inputValue(), '');
});

const usarCom = (page, listas) => page.evaluate(listas => { state.checkCats.forEach((c, k) => { state.checks[c] = (listas[k] || []).map(([name, date], i) => ({ id: 'u' + k + i, name, date, done: !!date })) }); save(); go('plantao'); return state.checkCats }, listas);
const PERTO = [[['ARROZ', 200], ['MOLHO TASTY', 4]], [['MIX DE BAUNILHA', 1], ['SUCO UVA', -1], ['ÁGUA', 90], ['ALFACE AMERICANA', 0], ['DANONE', 1]], [['PÃO TASTY', 24], ['TORTA BANANA', 5], ['Sem data', null]]].map(l => l.map(([n, d]) => [n, d === null ? '' : emDias(d)]));
const grupos = page => page.locator('#app .up').evaluateAll(l => l.map(g => [g.querySelector('.kicker').textContent, ...[...g.querySelectorAll('.v-row')].map(r => r.querySelector('span').childNodes[0].textContent)]));
await test('Plantão: o aviso vermelho abre Usar primeiro, com as listas juntas e o que vence antes no alto', async page => {
  const cats = await usarCom(page, PERTO), vermelhos = page.locator('#avisos-slot .av-row.is-red'); assert.equal(await vermelhos.count(), 3, 'um por lista, como antes'); assert.match(await vermelhos.first().textContent(), /Suco uva vencido há 1 dia/);
  for (const k of [0, 2]) {
    await vermelhos.nth(k).locator('.av-go').click(); assert.equal(await page.evaluate(() => view), 'usar');
    assert.deepEqual(await grupos(page), [['Vencido', 'Suco uva'], ['Vence hoje', 'Alface americana'], ['Vence amanhã', 'Danone', 'Mix de baunilha'], ['Próximos 7 dias', 'Molho tasty', 'Torta banana'], ['Até 30 dias', 'Pão tasty']]);
    assert.equal(await voltaCel(page), 'plantao');
  }
  await vermelhos.first().locator('.av-go').click(); const uva = page.locator('.v-row', { hasText: 'Suco uva' });
  assert.equal(await uva.locator('small').textContent(), cats[1]); assert.equal(await uva.locator('.vt').textContent(), emDias(-1).slice(0, 5));
  assert.equal((await page.locator('#app .cat-pick summary').textContent()).replace(/\s+/g, ' '), 'MostrandoUsar primeiroTrocar · 4 listas'); assert.equal(await page.locator('.topo-tela').textContent(), 'Dupla checagem');
  const cor = q => page.locator(q).first().evaluate(e => getComputedStyle(e).backgroundColor); assert.notEqual(await cor('.up:nth-of-type(1) .item-box'), await cor('.up:nth-of-type(2) .item-box'), 'o vencido fica em vermelho');
});
await test('Usar primeiro: tocar no item abre a lista dele já na data, e o Voltar devolve com a data nova', async page => {
  const cats = await usarCom(page, PERTO); await page.locator('#avisos-slot .av-row.is-red .av-go').first().click(); await page.locator('.v-row', { hasText: 'Alface americana' }).click();
  assert.deepEqual(await page.evaluate(() => [view, checkFilter, document.activeElement?.dataset?.id]), ['dupla', cats[1], 'u13']);
  await page.waitForTimeout(30); await page.keyboard.type(emDias(300).replace(/\//g, '')); assert.equal((await data(page)).checks[cats[1]][3].date, emDias(300));
  assert.equal(await voltaCel(page), 'usar'); assert.equal(await page.locator('.v-row', { hasText: 'Alface americana' }).count(), 0, 'com a data nova, saiu daqui'); assert.equal(await voltaCel(page), 'plantao');
});
await test('Usar primeiro: está em Trocar, e lista de mesmo nome criada pela pessoa continua abrindo', async page => {
  await usarCom(page, PERTO); await page.evaluate(() => { state.checkCats.push('Usar primeiro'); state.checks['Usar primeiro'] = [{ id: 'm', name: 'Meu item', date: '', done: false }]; save() }); await more(page, 'dupla');
  const troca = async k => { await page.locator('#app .cat-pick > summary').first().click(); await page.locator('#app .cat-pick').first().locator('.chip').nth(k).click() }; assert.match(await page.locator('#app .cat-pick summary').first().textContent(), /Trocar · 5 listas/);
  assert.equal(await page.locator('#app .cat-pick').first().locator('.chip').first().textContent(), 'Usar primeiro'); await troca(0); assert.equal(await page.evaluate(() => view), 'usar'); assert.equal((await grupos(page)).length, 5);
  await troca(4); assert.equal(await page.evaluate(() => view), 'dupla'); assert.deepEqual(await nomes(page), ['Meu item']);
  await page.locator('[data-action="limpo-open"]').click(); assert.equal(await page.locator('.limpo-row').count(), 1, 'Passar a limpo segue na lista de verdade'); assert.equal(await page.locator('#app .cat-pick .chip').count(), 4);
});
await test('Usar primeiro: Compartilhar manda o texto pronto, e sem ele no navegador copia', async page => {
  await usarCom(page, PERTO); await page.evaluate(() => { window.foi = []; navigator.share = async x => { window.foi.push(x) }; go('usar') }); await page.locator('[data-action="usar-manda"]').click();
  const texto = ['*Usar primeiro, ' + emDias(0).slice(0, 5) + '*', '❌ Vencido, não usar: suco uva', '⚠️ Vence hoje: alface americana', '⏳ Vence amanhã: danone, mix de baunilha', `📅 Próximos 7 dias: molho tasty (${emDias(4).slice(0, 5)}), torta banana (${emDias(5).slice(0, 5)})`].join('\n');
  assert.deepEqual(await page.evaluate(() => window.foi), [{ text: texto }]);
  await page.evaluate(() => { navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copiou = t } } }) }); await page.locator('[data-action="usar-manda"]').click(); await aviso(page, 'Lista copiada. Cole no WhatsApp'); assert.equal(await page.evaluate(() => window.copiou), texto);
  // Só o que está longe: o texto leva o que tem, em vez de sair só com o título.
  await usarCom(page, [[['PÃO TASTY', emDias(24)]]]); await page.evaluate(() => go('usar')); await page.locator('[data-action="usar-manda"]').click(); assert.equal(await page.evaluate(() => window.copiou.split('\n')[1]), `📅 Até 30 dias: pão tasty (${emDias(24).slice(0, 5)})`);
});
await test('Usar primeiro: vazio diz por quê, e o prazo segue o que a pessoa escolheu', async page => {
  await usarCom(page, [[['ARROZ', emDias(200)]]]); await page.evaluate(() => go('usar')); assert.match(await page.locator('#app .empty').textContent(), /Nenhum item vence em até 30 dias/); assert.equal(await page.locator('[data-action="usar-manda"]').count(), 0);
  await usarCom(page, []); await page.evaluate(() => go('usar')); assert.match(await page.locator('#app .empty').textContent(), /Ponha as datas/);
  await usarCom(page, [[['Sal <b>', emDias(12)], ['pão', emDias(3)]]]); await page.evaluate(() => { state.settings.warnDays = 3; save(); go('usar') }); assert.deepEqual(await grupos(page), [['Próximos 7 dias', 'Pão']], 'até 7 dias entra sempre, como no aviso vermelho');
  await page.evaluate(() => { state.settings.warnDays = 15; save(); render() }); assert.deepEqual(await grupos(page), [['Próximos 7 dias', 'Pão'], ['Até 15 dias', 'Sal <b>']]);
});
await test('Fotos: a hora do nome é a mesma do carimbo', async page => {
  const [nome, hora] = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 50; const b = await new Promise(r => c.toBlob(r, 'image/jpeg')), em = Date.now() - 3 * 36e5; await addPhotoFiles([new File([b], 'a.jpg', { type: 'image/jpeg', lastModified: em })], 'Geral', ''); return [state.photos[0].name, timeBR(new Date(em))] });
  assert.ok(nome.endsWith(hora), nome + ' x ' + hora);
});
await test('Todas as telas abrem sem erro', async page => {
  for (const v of ['plantao', 'lancamentos', 'rotas', 'tarefas']) await nav(page, v);
  for (const v of ['historico', 'dupla', 'fotos', 'backup', 'relatorios', 'config']) await more(page, v);
});

// Este usa o service worker de verdade, que os outros testes deixam de fora.
if (!process.env.SO && parte === partes || process.env.SO && 'Sinal preso'.includes(process.env.SO)) {
  const nome = 'Sinal preso: abre com os arquivos guardados, sem pedir nenhum de novo', ctx = await browser.newContext({ viewport: { width: 360, height: 780 } });
  try {
    const p1 = await ctx.newPage(); await p1.goto(url);
    await p1.evaluate(() => navigator.serviceWorker.ready); await p1.waitForFunction(() => navigator.serviceWorker.controller);
    await p1.reload(); await p1.locator('.hero, .card').first().waitFor(); await p1.close();
    pedidos = []; const p2 = await ctx.newPage(); await p2.goto(url); await p2.locator('#app > *').first().waitFor(); await p2.close();
    const deNovo = pedidos.filter(u => /\?v=/.test(u)); assert.equal(deNovo.length, 0, 'foi para a rede de novo: ' + deNovo.join(' '));
    preso = true; const p3 = await ctx.newPage(); await p3.goto(url, { timeout: 2500 }); await p3.locator('#app > *').first().waitFor({ timeout: 2000 });
    console.log('  ok  ' + nome);
  } catch (e) { failed++; console.log('  FALHOU  ' + nome + '\n        ' + String(e.message).split('\n')[0]); }
  preso = false; server.closeAllConnections(); await ctx.close();
}

// Publicar uma versão nova: o app continua abrindo na hora, e só troca quando a nova chegou inteira.
if (!process.env.SO && parte === 1 || process.env.SO && 'Atualizar por trás'.includes(process.env.SO)) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 } }), passo = async (nome, fn) => { try { await fn(); console.log('  ok  Atualizar por trás: ' + nome) } catch (e) { failed++; console.log('  FALHOU  Atualizar por trás: ' + nome + '\n        ' + String(e.message).split('\n')[0]) } };
  const abre = async () => { const p = await ctx.newPage(); p.setDefaultTimeout(8000); await p.goto(url, { timeout: 2500 }); await p.locator('#app > *').first().waitFor({ timeout: 2500 }); return [p, await p.evaluate(() => APP_BUILD)] };
  const guardada = (p, n) => p.waitForFunction(async n => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing && !r.waiting && (await caches.keys()).filter(k => k.startsWith('plano-de-chao-v')).join() === 'plano-de-chao-v' + n }, n);
  let p, v; [p, v] = await abre(); const nova = v + 1;
  await p.evaluate(() => navigator.serviceWorker.ready); await p.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; state.tasks.push({ id: 'minha', name: 'Minha tarefa', categories: ['Tarefas'], notes: '', archived: false, doneBy: [] }); save() }); await p.close();
  // Antes o leitor de relatório ficava de fora da versão: depois de atualizar, sem internet ele não abria.
  const leitor = q => q.evaluate(() => loadOcr().then(() => !!window.OCR, () => false));
  await passo('aviso tocado com a tela Sobre aberta leva à tela dele', async () => {
    const q = await ctx.newPage(); await q.goto(url + 'sobre.html');
    // A janela do teste não pode receber o foco pelo service worker: só a mensagem interessa aqui.
    await ctx.serviceWorkers()[0].evaluate(async () => { const e = new Event('notificationclick'); let foi; e.notification = { close() {}, data: { go: 'rotas' } }; e.waitUntil = x => { foi = x }; self.dispatchEvent(e); await foi.catch(() => {}) });
    await q.waitForFunction(() => typeof view !== 'undefined' && view === 'rotas'); await q.close();
  });
  await passo('foto recebida que não coube avisa', async () => {
    const [q] = await abre();
    const manda = () => q.evaluate(() => { const f = document.createElement('form'), i = document.createElement('input'), d = new DataTransfer(); f.method = 'POST'; f.action = './share-target'; f.enctype = 'multipart/form-data'; i.type = 'file'; i.name = 'photos'; i.multiple = true; for (const n of ['a.jpg', 'b.jpg']) d.items.add(new File([new Uint8Array(500)], n, { type: 'image/jpeg' })); i.files = d.files; f.append(i); document.body.append(f); setTimeout(() => f.submit()) });
    const sw = ctx.serviceWorkers()[0];
    await sw.evaluate(() => { self.poe = Cache.prototype.put; Cache.prototype.put = () => Promise.reject(new DOMException('cheio', 'QuotaExceededError')) });
    await manda(); await q.locator('#toast', { hasText: '2 arquivos não chegaram: celular sem espaço' }).waitFor();
    await sw.evaluate(() => { let n = 0; Cache.prototype.put = function (...x) { return n++ ? Promise.reject(new DOMException('cheio', 'QuotaExceededError')) : self.poe.apply(this, x) } });
    await manda(); await q.locator('#toast', { hasText: 'O arquivo não chegou: celular sem espaço' }).waitFor(); await q.locator('.modal', { hasText: '1 foto chegou' }).waitFor();
    await sw.evaluate(() => { Cache.prototype.put = self.poe }); await q.evaluate(() => caches.delete('plano-share')); await q.close();
  });
  await passo('sinal cai no meio, abre na versão guardada', async () => {
    futuro = { de: v, para: nova, trava: 'js/rotas.js' };
    let q, b; [q, b] = await abre(); assert.equal(b, v); await q.waitForTimeout(800); await q.close();
    [q, b] = await abre(); assert.equal(b, v, 'versão pela metade não vale'); await q.close(); server.closeAllConnections();
  });
  await passo('página antiga ainda no ar não entra na versão nova', async () => {
    futuro = { de: v, para: nova, velha: true };
    // Acompanha uma instalação até o fim: com a página antiga no ar ela tem de ser recusada, sem deixar nada guardado. O navegador pode tentar outra logo depois, por isso a espera.
    let q, b; [q, b] = await abre(); assert.equal(b, v);
    const fim = await q.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return new Promise(ok => { const olha = () => r.installing?.addEventListener('statechange', e => ok(e.target.state)); olha(); r.addEventListener('updatefound', olha); r.update().catch(() => {}); setTimeout(() => ok('não tentou'), 15000) }) });
    assert.equal(fim, 'redundant', 'a instalação tem de ser recusada'); await q.waitForFunction(async n => !await caches.has('plano-de-chao-v' + n), nova); await q.close();
    [q, b] = await abre(); assert.equal(b, v, 'abre na versão guardada'); await q.close();
  });
  await passo('Atualizar agora espera baixar e abre na nova, com os dados', async () => {
    futuro = { de: v, para: nova };
    const [q] = await abre(); await q.evaluate(() => { go('config'); return findUpdate().then(paintUpdate) });
    await Promise.all([q.waitForEvent('load', { timeout: 20000 }), q.locator('[data-action="apply-update"]').evaluate(b => b.click())]);
    await q.waitForFunction(n => typeof APP_BUILD !== 'undefined' && APP_BUILD === n, nova); assert.ok(await q.evaluate(() => state.tasks.some(t => t.id === 'minha'))); await q.close();
  });
  await passo('sozinho: avisa quando está pronta e vale na abertura seguinte', async () => {
    futuro = { de: v, para: nova + 1 };
    let q, b; [q, b] = await abre(); assert.equal(b, nova); await guardada(q, nova + 1); await q.locator('#toast', { hasText: 'Versão nova pronta' }).waitFor(); await q.close();
    preso = true; [q, b] = await abre(); assert.equal(b, nova + 1); assert.ok(await leitor(q), 'o leitor abre sem internet na versão nova'); await q.close();
  });
  futuro = null; preso = false; server.closeAllConnections(); await ctx.close();
}

await browser.close();
server.close();
if (failed) { console.log(`\n${failed} teste(s) falharam.`); process.exit(1); }
console.log('\nTestes de uso: OK');
