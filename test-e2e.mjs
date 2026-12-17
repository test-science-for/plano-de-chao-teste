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
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const KEY = 'plano-de-chao:data:v6';
let failed = 0;

// Cada teste começa num celular "novo", sem dados, com o tour fechado e um plantão aberto.
async function fresh({ shift = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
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

async function test(name, fn) {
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

await test('Abrir o plantão mostra a data, o Agora e o Resumo', async page => {
  await page.locator('.hero h2').waitFor();
  assert.equal(await page.locator('.now-tile').count(), 4);
  assert.ok(await page.locator('text=Resumo da operação').isVisible());
});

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
  await page.locator('details.cat-pick summary').click();
  const chip = page.locator('details.cat-pick .chip:not(.is-active)').first();
  const name = await chip.textContent();
  await chip.click();
  assert.equal((await page.locator('details.cat-pick summary b').textContent()).trim(), name.trim());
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
  await page.locator('details[data-edit="Editar lançamentos"] summary').click();
  await page.locator('[data-action="edit-log-category"]').first().click();
  await page.locator('[data-action="rename-category"]').click();
  assert.equal(Object.values((await data(page)).presets)[0].length, before);
});

await test('Renomear item de rota pelo nome', async page => {
  await nav(page, 'rotas');
  await page.locator('[data-action="rename-item"]').first().click();
  await page.locator('#modal-root input[name=name]').fill('Item renomeado no teste');
  await page.locator('[data-action="save-rename"]').click();
  assert.ok(await page.locator('text=Item renomeado no teste').isVisible());
});

await test('Excluir tarefa e desfazer', async page => {
  await nav(page, 'tarefas');
  const n = (await data(page)).tasks.length;
  await page.locator('[data-action="task-notes"]').first().click();
  await page.locator('[data-action="delete-task"]').click();
  assert.equal((await data(page)).tasks.length, n - 1);
  await page.locator('[data-action="undo"]').click();
  assert.equal((await data(page)).tasks.length, n);
});

await test('Dupla checagem: Categorias mostra as listas da Dupla', async page => {
  await more(page, 'dupla');
  const names = await page.locator('.category-manager .category-line span').allTextContents();
  assert.deepEqual(names, (await data(page)).checkCats);
});

await test('Relatórios: abrir bloco, preencher e ver na prévia', async page => {
  await more(page, 'relatorios');
  await page.locator('details.rb-last summary').click();
  await page.locator('details.rb-last [data-report-section]').check();
  await page.locator('details.rb-last [data-report-key="MFY"]').fill('45');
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

await test('Dados danificados ganham uma cópia antes de recomeçar', async page => {
  await page.evaluate(k => localStorage.setItem(k, '{quebrado'), KEY);
  await page.reload();
  const copies = await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes(':recuperar-')).map(k => localStorage.getItem(k)));
  assert.deepEqual(copies, ['{quebrado']);
}, );

await test('Remover categoria de rota leva os itens dela e dá para desfazer', async page => {
  page.on('dialog', d => d.accept());
  await nav(page, 'rotas');
  await page.locator('details[data-edit="Editar rotas"] summary').click();
  const cat = await page.locator('[data-action="delete-category"][data-type="route"]').first().getAttribute('data-category');
  const before = await data(page);
  const only = before.routes.filter(r => r.categories.length === 1 && r.categories[0] === cat).length;
  await page.locator('[data-action="delete-category"][data-type="route"]').first().click();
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
    assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), true, v + ': marcar pela borda');
    const b2 = await hit.boundingBox();
    await page.mouse.click(b2.x + b2.width - 3, b2.y + b2.height - 3);
    assert.equal(await page.locator(`.check[data-id="${id}"]`).isChecked(), false, v + ': desmarcar pela borda');
  }
});

await test('Missão principal: 4 itens, marcar vale só para o plantão aberto', async page => {
  assert.equal(await page.locator('.mission-row').count(), 4);
  assert.equal((await page.locator('.mission-count').textContent()).trim(), '0 de 4');
  const q = page.locator('.mission-row', { hasText: 'Quadros de validade' }).locator('.check-hit');
  await q.click();
  assert.equal((await page.locator('.mission-count').textContent()).trim(), '1 de 4');
  const m = (await data(page)).missions.find(x => x.name === 'Quadros de validade');
  assert.equal(m.doneBy.length, 1);
  await page.locator('[data-action="open-shift"]').click();
  await page.locator('[data-action="start-shift"], [data-action="start-shift-force"]').first().click();
  const force = page.locator('[data-action="start-shift-force"]');
  if (await force.count()) await force.click();
  assert.equal((await page.locator('.mission-count').textContent()).trim(), '0 de 4', 'plantão novo começa zerado');
});

await test('Missão principal: Check-list bebidas marca sozinho quando a lista termina', async page => {
  await page.locator('.mission-open[data-view="checklist"]').click();
  assert.match(await page.locator('.cat-pick summary').textContent(), /Bebidas/);
  const n = await page.locator('#app .compact-row .check').count();
  for (let i = 0; i < n; i++) await page.locator('#app .compact-row .check:not(:checked)').first().locator('xpath=..').click();
  await nav(page, 'plantao');
  const row = page.locator('.mission-row', { hasText: 'Check-list bebidas' });
  assert.ok(await row.locator('.check').isChecked());
  assert.match(await row.textContent(), /Lista concluída/);
});

await test('Missão principal: renomear, adicionar, remover e desfazer', async page => {
  await page.locator('.mission-edit > summary').click();
  const first = page.locator('[data-mission-name]').first();
  await first.fill('Estoque seco conferido');
  await first.press('Enter');
  await first.blur();
  await page.locator('.mission-row', { hasText: 'Estoque seco conferido' }).waitFor();
  await page.locator('#mission-new').fill('Bater o ponto');
  await page.locator('[data-action="add-mission"]').click();
  assert.equal(await page.locator('.mission-row').count(), 5);
  await page.locator('[data-action="delete-mission"]').last().click();
  assert.equal(await page.locator('.mission-row').count(), 4);
  await page.locator('[data-action="undo"]').click();
  assert.equal(await page.locator('.mission-row').count(), 5);
});

await test('Todas as telas abrem sem erro', async page => {
  for (const v of ['plantao', 'lancamentos', 'rotas', 'tarefas']) await nav(page, v);
  for (const v of ['historico', 'checklist', 'dupla', 'fotos', 'backup', 'relatorios', 'config']) await more(page, v);
});

await browser.close();
server.close();
if (failed) { console.log(`\n${failed} teste(s) falharam.`); process.exit(1); }
console.log('\nTestes de uso: OK');
