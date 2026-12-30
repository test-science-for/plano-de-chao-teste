// Teste no motor do iPhone (WebKit, o mesmo do Safari). Uso: npm run test:iphone
// O Safari do iPhone não tem convite de instalação, vibração nem ImageCapture, e pode entregar a câmera deitada.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const root = import.meta.dirname;
const pw = createRequire(import.meta.url)('playwright');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (p.endsWith('/')) p += 'index.html';
  try { res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(await readFile(join(root, p))); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw[process.env.MOTOR || 'webkit'].launch();
let falhas = 0;

async function test(nome, fn, instalado = false) {
  if (process.env.SO && !nome.includes(process.env.SO)) return;
  const { defaultBrowserType, ...iphone } = pw.devices['iPhone 13'];
  const ctx = await browser.newContext({ ...iphone, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage(), erros = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => erros.push(e.message));
  await page.addInitScript(inst => {
    for (const k of ['ImageCapture', 'BeforeInstallPromptEvent', 'Notification']) try { delete window[k]; } catch { /* já não existe */ }
    try { delete Navigator.prototype.vibrate; } catch { /* já não existe */ }
    if (inst) Object.defineProperty(navigator, 'standalone', { value: true });
    // Câmera que ainda não entregou imagem: o quadro tem de ter tamanho mesmo assim.
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: () => new Promise(() => {}) } });
  }, instalado);
  try {
    await page.goto(url);
    await page.waitForTimeout(900);
    await fn(page);
    assert.deepEqual(erros, [], 'erros de JavaScript');
    console.log('✓ ' + nome);
  } catch (e) { falhas++; console.log('✗ ' + nome + '\n  ' + e.message.split('\n').slice(0, 6).join('\n  ')); }
  await ctx.close();
}
const fecha = page => page.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; });
// iPhone SE, 13 a 16, 11, Plus e Pro Max.
const TAMANHOS = [[375, 667], [390, 844], [414, 896], [430, 932], [440, 956]];
const TELAS = ['plantao', 'lancamentos', 'rotas', 'tarefas', 'mais', 'config', 'relatorios', 'dupla', 'usar', 'quadro', 'validades', 'fotos', 'historico'];

await test('No Safari, a primeira abertura ensina a instalar do jeito do iPhone', async page => {
  const janela = page.locator('.modal');
  assert.match(await janela.textContent(), /Compartilhar.*Adicionar à Tela de Início.*Abrir como app web/s);
  assert.doesNotMatch(await janela.textContent(), /Chrome/);
  await page.locator('[data-action="dismiss-install"]').first().click();
  assert.match(await janela.textContent(), /O que é o Plano de Chão/);
});
await test('Instalado, não convida de novo e mostra que está instalado', async page => {
  assert.doesNotMatch(await page.locator('#modal-root').textContent(), /Instalar app/);
  await fecha(page);
  await page.evaluate(() => go('config'));
  assert.match(await page.locator('#app').textContent(), /está instalado neste celular/);
}, true);
await test('Nenhuma tela sai da borda nem fala de Chrome ou Android', async page => {
  await fecha(page);
  for (const [largura, altura] of TAMANHOS) for (const tela of TELAS) {
    if (page.viewportSize().width !== largura) await page.setViewportSize({ width: largura, height: altura });
    const r = await page.evaluate(v => {
      go(v);
      document.querySelectorAll('#app details').forEach(d => { d.open = true; });
      return { sobra: document.documentElement.scrollWidth - innerWidth, texto: document.querySelector('#app').textContent.match(/.{0,40}(Chrome|Android).{0,30}/)?.[0] || '' };
    }, tela);
    assert.ok(r.sobra <= 1, `${tela} em ${largura} px sai ${r.sobra} px da borda`);
    assert.equal(r.texto, '', tela);
  }
});
await test('A câmera das fotos e a do relatório ocupam a tela, com qualquer imagem', async page => {
  await fecha(page);
  const mede = () => page.evaluate(() => {
    const v = document.querySelector('.acam-v').getBoundingClientRect();
    const cabe = [...document.querySelectorAll('.acam :is(.button,.icon-button)')].filter(b => b.offsetParent).every(b => {
      const r = b.getBoundingClientRect();
      return r.bottom <= innerHeight && r.height >= 40 && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    return { largura: v.width / innerWidth, altura: v.height / innerHeight, cabe };
  });
  await page.evaluate(() => { openCamera('Geral'); });
  let m = await mede();
  assert.ok(m.largura > .99 && m.altura > .7 && m.cabe, 'fotos: ' + JSON.stringify(m));
  await page.evaluate(() => { stopCam(); document.querySelector('#modal-root').innerHTML = ''; autoCam(null, 'Delivery', null); });
  m = await mede();
  assert.ok(m.largura > .99 && m.altura > .7 && m.cabe, 'relatório: ' + JSON.stringify(m));
}, true);
await test('Nenhum botão fica com a cor padrão do iPhone', async page => {
  await fecha(page);
  // O iPhone pinta de azul o botão sem cor própria; neste motor o padrão é preto puro, que o app não usa.
  const r = await page.evaluate(telas => telas.flatMap(v => {
    go(v);
    document.querySelectorAll('#app details').forEach(d => { d.open = true; });
    const pai = getComputedStyle(document.body).color;
    return [...document.querySelectorAll('button')].filter(b => getComputedStyle(b).color === 'rgb(0, 0, 0)' && pai !== 'rgb(0, 0, 0)').map(b => v + ': ' + b.textContent.trim().slice(0, 30));
  }), TELAS);
  assert.deepEqual(r, []);
});
await test('Baixar fotos abre a folha do iPhone uma vez, com todas', async page => {
  await fecha(page);
  await page.evaluate(() => {
    window.folhas = []; window.baixou = 0;
    navigator.canShare = () => true;
    navigator.share = async d => { window.folhas.push(d); };
    HTMLAnchorElement.prototype.click = function () { if (this.download) window.baixou++; };
    photoBlob = async () => new Blob(['x'], { type: 'image/jpeg' });
    state.photos = [1, 2, 3].map(n => ({ id: 'f' + n, name: 'Geral ' + n, context: 'Geral', createdAt: now() }));
  });
  await page.evaluate(() => downloadPhotos(state.photos));
  const r = await page.evaluate(() => ({ folhas: folhas.map(f => f.files.length + (f.text ? ' com texto' : '')), baixou, enviadas: state.photos.filter(p => p.sharedAt).length, aviso: document.querySelector('#toast.show')?.textContent || '' }));
  assert.deepEqual(r, { folhas: ['3'], baixou: 0, enviadas: 0, aviso: '' });
  await page.evaluate(() => go('backup'));
  await page.locator('[data-edit="bk-arq"] summary').click();
  await page.locator('[data-action="download-backup"]').click();
  await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => [folhas.length, folhas[1].files[0].name.startsWith('plano-de-chao-backup-'), baixou]), [2, true, 0], 'backup');
}, true);
await test('Aviso não tampa a janela nem segue para outra tela', async page => {
  await fecha(page);
  const aviso = () => page.evaluate(() => document.querySelector('#toast').classList.contains('show'));
  await page.evaluate(() => { go('rotas'); toast('Rodada salva'); });
  await page.waitForTimeout(500);
  assert.equal(await aviso(), true);
  await page.evaluate(() => go('tarefas'));
  assert.equal(await aviso(), false, 'trocou de tela');
  await page.evaluate(() => toast('Rodada salva'));
  await page.waitForTimeout(500);
  await page.evaluate(() => modal('Teste', '<p>Corpo</p>'));
  assert.equal(await aviso(), false, 'abriu a janela');
  await page.evaluate(() => toast('Escolha a data'));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => [document.querySelector('#toast').getBoundingClientRect().bottom, document.querySelector('.modal').getBoundingClientRect().top]);
  assert.ok(r[0] <= r[1], 'aviso da própria janela fica acima dela: ' + r);
}, true);
await test('Salvar lote passa por baixo do topo', async page => {
  await fecha(page);
  const cobre = await page.evaluate(async () => {
    state.shifts = [{ id: 'a', date: today(), period: 'dia', areas: {} }]; state.currentShiftId = 'a';
    go('lancamentos');
    document.querySelectorAll('[data-action="pq-plus"]')[0]?.click();
    await new Promise(r => setTimeout(r, 100));
    document.querySelectorAll('#app details').forEach(d => { d.open = true; });
    const lote = document.querySelector('.lot-save'), topo = document.querySelector('.topbar');
    if (!lote) return 'sem lote';
    let viu = 0;
    for (let y = 0; y < rolagem().scrollHeight; y += 15) {
      rolagem().scrollTo(0, y);
      const a = lote.getBoundingClientRect(), b = topo.getBoundingClientRect();
      if (a.top + 14 < b.bottom && a.bottom > b.top + 20) { viu++; if (document.elementFromPoint(innerWidth / 2, Math.max(a.top + 14, b.top + 8))?.closest('.lot-save')) return 'cobre'; }
    }
    return viu ? 'ok' : 'não cruzou';
  });
  assert.equal(cobre, 'ok');
}, true);
await test('A página fica parada: quem rola é a caixa do app, e a barra de baixo não sai do fundo', async page => {
  await fecha(page);
  for (const tela of TELAS) {
    const r = await page.evaluate(async t => {
      go(t);
      await new Promise(r => setTimeout(r, 60));
      const caixa = rolagem(), barra = document.querySelector('.bottom-nav');
      scrollTo(0, 500); caixa.scrollTop = 1e6;
      const ultimo = document.querySelector('#app').lastElementChild.getBoundingClientRect(), b = barra.getBoundingClientRect();
      return { pagina: scrollY, sobra: document.documentElement.scrollHeight - innerHeight, barra: Math.round(b.bottom - innerHeight), tapado: ultimo.bottom > b.top + 1 };
    }, tela);
    assert.deepEqual(r, { pagina: 0, sobra: 0, barra: 0, tapado: false }, tela);
  }
  await page.evaluate(() => { go('mais'); go('dupla'); });
  assert.equal(await page.evaluate(() => rolou()), 0, 'tela nova começa no topo');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.bottom-nav')).touchAction), 'none');
}, true);
await test('A barra de baixo some enquanto o teclado está aberto', async page => {
  await fecha(page);
  await page.evaluate(() => go('dupla'));
  const barra = () => page.evaluate(() => getComputedStyle(document.querySelector('.bottom-nav')).visibility);
  await page.locator('#app input:visible:not([type=file],[type=checkbox])').first().focus();
  assert.equal(await barra(), 'hidden');
  await page.evaluate(() => document.activeElement.blur());
  assert.equal(await barra(), 'visible');
  await page.evaluate(() => { modal('Teste', '<input class="input" id="campo">'); document.querySelector('#campo').focus(); });
  assert.equal(await barra(), 'hidden');
  await page.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; });
  assert.equal(await barra(), 'visible', 'janela fechada com o campo ainda em uso');
}, true);
await test('Tocar num número já deixa digitar por cima; o segundo toque só põe o cursor', async page => {
  await fecha(page);
  await page.evaluate(() => { state.shifts = [{ id: 'a', date: today(), period: 'dia', areas: {}, tempos: { last: { MFY: '49' } } }]; state.currentShiftId = 'a'; state.checks['Estoque seco'][0].date = '10/01/27'; go('relatorios'); });
  const mfy = page.locator('.rb-last [data-report-key="MFY"]');
  await mfy.tap(); await page.waitForTimeout(100); await page.keyboard.type('52');
  assert.equal(await mfy.inputValue(), '52');
  await mfy.tap(); await page.waitForTimeout(100);
  assert.equal(await mfy.evaluate(x => x.selectionStart === x.selectionEnd), true, 'segundo toque não escolhe tudo de novo');
  await page.evaluate(() => go('dupla'));
  const data = page.locator('[data-check-date]').first();
  await data.tap(); await page.waitForTimeout(100); await page.keyboard.type('15032027');
  assert.equal(await data.inputValue(), '15/03/27');
}, true);
await test('Trocar a data tira o aviso de plantão repetido', async page => {
  await fecha(page);
  await page.evaluate(() => { state.shifts = [{ id: 'a', date: today(), period: 'dia', areas: {} }]; state.currentShiftId = null; go('plantao'); });
  const data = page.locator('#app form input[name="date"], .modal form input[name="date"]').first();
  if (!await data.isVisible()) await page.locator('[data-action="new-shift"]').first().click();
  await data.fill(await page.evaluate(() => today()));
  await page.locator('[data-action="start-shift"]').first().click();
  assert.equal(await page.locator('.dup-note').count(), 1);
  await data.fill('2026-01-02');
  assert.equal(await page.locator('.dup-note').count(), 0);
}, true);
await test('Seta de voltar: a tela de antes volta na mesma altura', async page => {
  await fecha(page);
  await page.setViewportSize({ width: 390, height: 460 });
  await page.evaluate(() => { go('mais'); rolagem().scrollTo(0, 140); });
  await page.locator('.quick[data-view="historico"]').click();
  assert.equal(await page.evaluate(() => rolou()), 0);
  await page.locator('.topbar .voltar').click();
  await page.waitForFunction(() => view === 'mais' && Math.abs(rolou() - 140) < 3);
  assert.equal(await page.locator('.topbar .voltar').isVisible(), false);
}, true);
await test('Sobre o app tem Voltar no app instalado, igual ao das outras telas, e ele leva ao Menu', async page => {
  // Mesmo lugar, tamanho, borda, canto e cor da seta do app, em cada tema e canto.
  const v = page.locator('.voltar'), cara = () => v.evaluate(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e), s = getComputedStyle(e.querySelector('svg')); return [r.left, r.top, r.width, r.height, c.borderTopWidth, c.borderTopColor, c.borderTopLeftRadius, c.backgroundColor, c.color, c.boxShadow, s.width, s.strokeWidth].join(' ') });
  for (const [theme, radius] of [['light', 'medio'], ['dark', 'reto'], ['light', 'redondo']]) {
    await page.goto(url);
    await page.evaluate(o => { document.querySelector('#modal-root').innerHTML = ''; Object.assign(state.settings, o); save(); applyTheme(); go('config'); }, { theme, radius });
    const app = await cara();
    await page.goto(url + 'sobre.html');
    assert.equal(await cara(), app, theme + ' ' + radius);
  }
  assert.equal(await v.isVisible(), true);
  const c = await v.boundingBox();
  assert.ok(c.width >= 44 && c.height >= 44);
  await v.click();
  await page.waitForTimeout(900);
  assert.equal(await page.locator('#app h1').first().textContent(), 'Menu');
}, true);
await test('No navegador, Sobre não mostra Voltar', async page => {
  await page.goto(url + 'sobre.html');
  assert.equal(await page.locator('.voltar').isVisible(), false);
});

await test('Deitar e voltar: a tela só acompanha o celular, sem giro nem tela preta, e volta igual', async page => {
  await fecha(page);
  const mede = tela => page.evaluate(async v => {
    go(v);
    await new Promise(r => setTimeout(r, 40));
    const q = [...document.querySelectorAll('.topbar,.bottom-nav,.nav-item,#app h1,#app .button,#app .card')].filter(x => x.getClientRects().length).map(x => x.getBoundingClientRect()), c = getComputedStyle(document.body);
    return { pecas: q.map(r => [r.left, r.top, r.width, r.height].map(Math.round)), fora: q.filter(r => r.left < 0 || r.right > innerWidth + 1).length, barra: Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().bottom) - innerHeight, corpo: [c.transform, c.opacity, c.position] };
  }, tela);
  const vira = async (width, height) => { await page.setViewportSize({ width, height }); await page.waitForFunction(w => innerWidth === w, width); };
  // Aqui o WebKit não refaz a página quando só a altura muda. Passar pela tela deitada faz ela assumir os 844 px.
  await vira(844, 390); await vira(390, 844);
  // A busca de versão, 3 s depois de abrir, aumenta o cartão de Configurações. Aqui ela vem antes das medidas.
  await page.evaluate(() => checkUpdate(false));
  const antes = {};
  for (const t of TELAS) antes[t] = await mede(t);
  await vira(844, 390);
  for (const t of TELAS) {
    const d = await mede(t);
    assert.deepEqual([d.fora, d.barra, d.corpo], [0, 0, ['none', '1', 'static']], t + ' deitado');
  }
  await page.locator('.nav-item[data-view="tarefas"]').click();
  assert.equal(await page.evaluate(() => view), 'tarefas');
  await vira(390, 844);
  for (const t of TELAS) {
    const d = await mede(t);
    assert.deepEqual(d.pecas.map((x, i) => String(x) === String(antes[t].pecas[i]) ? 0 : `peça ${i}: ${antes[t].pecas[i]} antes, ${x} depois`).filter(Boolean), [], t + ' depois de voltar');
    assert.deepEqual(d, antes[t], t + ' depois de voltar');
  }
}, true);

await test('Voz sem internet: baixa e entende uma gravação', async page => {
  await fecha(page);
  const r = await page.evaluate(async () => {
    if (!vlPode()) return 'o aparelho não tem o que a voz precisa';
    await vlBaixar();
    if (!vlTem) return 'não baixou';
    return vlOuve(await (await fetch('test-voz.wav')).arrayBuffer());
  });
  assert.match(r, /Feijão preto.*11 do 12.*Café moído.*27 do 10/i);
}, true);

await browser.close();
server.close();
console.log(falhas ? falhas + ' falha(s) no iPhone.' : 'iPhone: tudo certo.');
process.exit(falhas ? 1 : 0);
