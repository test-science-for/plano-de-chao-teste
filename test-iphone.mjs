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
  const { defaultBrowserType, ...iphone } = pw.devices['iPhone 13'];
  const ctx = await browser.newContext({ ...iphone, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage(), erros = [];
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
const TELAS = ['plantao', 'lancamentos', 'rotas', 'tarefas', 'mais', 'config', 'relatorios', 'dupla', 'quadro', 'validades', 'fotos', 'historico'];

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
    const cabe = [...document.querySelectorAll('.acam .button')].every(b => {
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

await browser.close();
server.close();
console.log(falhas ? falhas + ' falha(s) no iPhone.' : 'iPhone: tudo certo.');
process.exit(falhas ? 1 : 0);
