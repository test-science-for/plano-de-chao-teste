// Cópia no servidor aberta com a digital, com o servidor de mentira no meio. Uso: npm run test:copia
// O primeiro teste usa a chave por digital de verdade do Chrome, num celular simulado. Os outros usam um cofre de senhas de mentira.
// IPHONE=webkit roda esses outros também no motor do iPhone (no GitHub). SO="parte do nome" roda só um teste.
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { nuvem, ORIGEM } from './servidor/falso.mjs';

const root = import.meta.dirname, pw = createRequire(import.meta.url)('playwright'), HORA = 36e5;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(b) } catch { res.writeHead(404).end() }
});
await new Promise(r => server.listen(0, 'localhost', r));
const url = `http://localhost:${server.address().port}/`, chrome = await pw.chromium.launch(), motores = [['Android', chrome], ...(process.env.IPHONE === 'webkit' ? [['iPhone', await pw.webkit.launch()]] : [])];
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
let falhas = 0;
const CAIXA = '.upd-card'; // a situação, no alto de Dados e backup

// As chaves por digital de uma conta: valem em todos os celulares dela, como no Gerenciador de senhas do Google.
const cofre = () => ({ chaves: [], usos: 0, quando: [], cancela: [], semPrf: false, calado: false, semTrava: false, tiradas: [] });
function usaCofre(k, acao, x) {
  if (acao === 'trava') return !k.semTrava;
  if (acao === 'tira') { k.tiradas.push(x); k.chaves = k.chaves.filter(c => c.id !== x.credentialId); return true }
  k.usos++; k.quando.push(Date.now());
  if (k.cancela.shift()) return { erro: 'NotAllowedError' };
  if (acao === 'cria') { k.chaves.push({ id: randomBytes(16).toString('base64url'), segredo: randomBytes(32), nome: x.nome }); return { id: k.chaves.at(-1).id, ...(k.calado ? {} : { enabled: !k.semPrf }) } }
  const c = x.ids ? k.chaves.find(c => x.ids.includes(c.id)) : k.chaves.at(-1);
  return c ? { id: c.id, first: k.semPrf ? null : createHmac('sha256', c.segredo).update(x.sal).digest('hex') } : { erro: 'NotAllowedError' };
}
function poeCofre() {
  const txt = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), bytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)).buffer;
  const usa = async (acao, x) => { const r = await window.__cofre(acao, x); if (r.erro) throw new DOMException('cancelado', r.erro); const prf = 'enabled' in r ? { enabled: r.enabled } : r.first ? { results: { first: Uint8Array.from(r.first.match(/../g), h => parseInt(h, 16)).buffer } } : undefined; return { id: r.id, rawId: bytes(r.id), getClientExtensionResults: () => prf ? { prf } : {} } };
  Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
    create: ({ publicKey: p }) => usa('cria', { nome: p.user.name }),
    get: ({ publicKey: p }) => usa('usa', { ids: p.allowCredentials?.map(c => txt(c.id)), sal: new TextDecoder().decode(p.extensions.prf.eval.first) }),
  } });
  window.PublicKeyCredential = class { static async isUserVerifyingPlatformAuthenticatorAvailable() { return window.__cofre('trava') } static async signalUnknownCredential(x) { await window.__cofre('tira', x) } };
}

async function celular(nav, n, k, nome = 'Android') {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce', ...(nome === 'iPhone' ? { userAgent: IPHONE } : {}) });
  const c = { ctx, rede: true, pedidos: [], erros: [] };
  // Pelo caminho de verdade no Chrome. O motor do iPhone não deixa simular a pergunta que vem antes de um pedido com senha, então lá o pedido é desviado na página.
  const atende = async (caminho, corpo, chave) => { c.pedidos.push([caminho, corpo]); if (c.antigo) return [404, '{"erro":"não existe"}']; if (c.recusa) return [410, '{"erro":"cópia"}']; const r = await n.pede(caminho, corpo, ORIGEM, '1.1.1.1', chave ? { Authorization: chave } : {}); if (caminho === '/copia/apagar') await c.segura; return [r.status, await r.text()] };
  await ctx.route(/workers\.dev/, async r => {
    const q = r.request(), caminho = new URL(q.url()).pathname;
    if (!c.rede || !caminho.startsWith('/copia/')) return r.abort();
    const [status, body] = await atende(caminho, q.postData(), q.headers().authorization);
    await r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': new URL(url).origin }, body }).catch(() => {});
  });
  if (nome === 'iPhone') {
    await ctx.exposeFunction('__servidor', async (...x) => c.rede ? atende(...x) : null);
    await ctx.addInitScript(() => { const f = window.fetch; window.fetch = async (u, o) => { if (!String(u).includes('/copia/')) return f(u, o); const r = await window.__servidor(new URL(u).pathname, o.body, o.headers?.Authorization); if (!r) throw new TypeError('Load failed'); return new Response(r[1], { status: r[0] }) } });
  }
  if (k) { await ctx.exposeFunction('__cofre', (a, x) => usaCofre(k, a, x)); await ctx.addInitScript(poeCofre) }
  await ctx.addInitScript(() => { localStorage.setItem('pdc-tour-visto', '1'); localStorage.setItem('plano-install-dismissed', '1') });
  c.p = await ctx.newPage(); c.p.setDefaultTimeout(8000); c.p.on('pageerror', e => c.erros.push(e.message));
  c.faz = (f, x) => c.p.evaluate(f, x);
  c.abre = async () => { await c.p.goto(url); await c.p.waitForFunction(() => state.settings.padraoLoja); await c.faz(() => { document.querySelector('#modal-root').innerHTML = '' }) };
  c.caixa = async () => { await c.faz(() => go('backup')); await c.p.locator(CAIXA).waitFor() };
  // Toca como a pessoa: se o botão está numa caixa fechada, abre a caixa antes.
  c.toca = async a => { const b = c.p.locator('[data-action="' + a + '"]').first(); await b.waitFor({ state: 'attached' }); const fechada = c.p.locator('#app details:not([open]):has([data-action="' + a + '"]) > summary'); if (await fechada.count()) await fechada.first().click(); await b.click() };
  c.diz = t => c.p.locator('#toast.show', { hasText: t }).waitFor();
  c.liga = async () => { await c.caixa(); await c.toca('cp-liga'); await c.diz('Cópia ligada') };
  c.dados = () => c.faz(() => JSON.parse(localStorage.getItem('plano-de-chao:data:v6')));
  c.atrasa = ms => c.faz(ms => cpPoe({ ...cpLe(), em: Date.now() - ms }), ms);
  c.enviou = () => c.pedidos.filter(([q]) => q === '/copia/guardar').length;
  c.muda = nome => c.faz(nome => { state.tasks.push({ id: uid(), name: nome, categories: ['Cozinha'], notes: '', archived: false, doneBy: [], doneAt: {}, times: [] }); save() }, nome);
  await c.abre();
  return c;
}
// O que ficou guardado no servidor de mentira.
const noServidor = n => [...n.env.COPIA.l.values()].flatMap(o => { try { return o.ctx.storage.sql.exec('SELECT * FROM copias').toArray() } catch { return [] } });

// Três testes por vez, cada um com os seus celulares e o seu servidor.
const fila = [], test = (nome, fn, { real } = {}) => { if (!process.env.SO || nome.includes(process.env.SO)) for (const m of real ? motores.slice(0, 1) : motores) fila.push(() => roda(nome, fn, real, m)) };
async function roda(nome, fn, real, [qual, nav]) {
  const n = nuvem(), k = real ? null : cofre(), abertos = [], novo = async (chaves = k) => { const c = await celular(nav, n, chaves, qual); c.n = n; abertos.push(c); return c };
  try { await fn({ n, k, novo }); assert.deepEqual(abertos.flatMap(c => c.erros), [], 'erros de JavaScript'); console.log('  ok  ' + nome + ' · ' + qual) }
  catch (e) { falhas++; console.log('  FALHOU  ' + nome + ' · ' + qual + '\n    ' + String(e.stack).split('\n').slice(0, 14).join('\n    ')) }
  for (const c of abertos) await c.ctx.close();
}

test('Liga com a digital, guarda trancada e volta inteira num celular novo', async ({ n, novo }) => {
  const c = await novo(null), x = await c.ctx.newCDPSession(c.p); await x.send('WebAuthn.enable');
  await x.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } });
  await c.muda('Só no Moto'); await c.faz(() => { state.settings.theme = 'dark'; state.shifts.push({ id: uid(), date: diaLoja(), period: 'dia', areas: {}, createdAt: now(), projection: { b: 7 } }); state.currentShiftId = state.shifts[0].id; save() });
  await c.liga(); const antes = await c.dados(), l = noServidor(n); assert.equal(l.length, 1);
  assert.match(await c.p.locator(CAIXA).textContent(), /Backup em dia.*No servidor · hoje, \d\d:\d\d/);
  // O servidor não lê nada, nem o nome do celular.
  const tudo = JSON.stringify(c.pedidos) + JSON.stringify(l), segredo = await c.faz(() => cpLe().mestre);
  for (const t of ['Só no Moto', 'tasks', 'Android', 'plano-de-chao-backup', segredo]) assert.ok(!tudo.includes(t), 'O servidor não vê: ' + t);
  assert.ok(!JSON.stringify(antes).includes(segredo), 'A chave não entra no backup');
  // Celular novo da mesma conta: nada guardado nele, só a chave por digital.
  await c.faz(() => { apagando = true; localStorage.clear(); indexedDB.deleteDatabase('plano-de-chao-fotos') }); await c.abre();
  assert.equal(await c.faz(() => semUso()), true); assert.equal(await c.faz(() => cpLe()), null);
  await c.caixa(); await c.toca('cp-traz'); await c.p.locator('.modal').getByText('ele fica igual ao da cópia').waitFor(); await c.p.locator('.modal').getByText('também guarda sozinho').waitFor();
  assert.match(await c.p.locator('.modal .trash-list li').textContent(), /^\d\d\/\d\d\/\d\d, \d\d:\d\d\D.* · 1 plantãoTrazer$/);
  await c.toca('cp-escolhe'); await c.diz('Backup restaurado');
  const depois = await c.dados(); for (const q of ['tasks', 'routes', 'shifts', 'currentShiftId', 'checks']) assert.deepEqual(depois[q], antes[q], 'Igual ao antigo: ' + q);
  assert.equal(depois.settings.theme, 'dark', 'Até a aparência');
  // E este celular também passa a guardar, sem mexer nas cópias do outro.
  await c.muda('No celular novo'); await c.atrasa(4 * HORA); assert.equal(await c.faz(() => cpManda()), true);
  assert.equal(new Set(noServidor(n).map(y => y.celular)).size, 2, 'Cada celular com as suas');
}, { real: true });

test('Guarda sozinha só quando algo mudou, de 3 em 3 horas e ao sair', async ({ n, novo }) => {
  const c = await novo(); await c.muda('Primeira'); await c.liga(); assert.equal(c.enviou(), 1);
  const sozinha = () => c.faz(() => cpManda()), sai = async () => { await c.faz(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')) }); await c.faz(async () => { await cpOcupado; delete document.visibilityState }) };
  await c.atrasa(4 * HORA); assert.equal(await sozinha(), false, 'Nada mudou'); await sai(); assert.equal(c.enviou(), 1);
  await c.muda('Segunda'); await c.atrasa(HORA); assert.equal(await sozinha(), false, 'Mudou, mas a última é recente');
  await c.atrasa(4 * HORA); assert.equal(await sozinha(), true); assert.equal(c.enviou(), 2); assert.equal(await sozinha(), false);
  await c.muda('Terceira'); await c.atrasa(20 * 6e4); await sai(); assert.equal(c.enviou(), 2, 'Saiu e voltou logo: não repete');
  await c.atrasa(40 * 6e4); await sai(); assert.equal(c.enviou(), 3, 'Saiu do app: guarda');
  // Sem internet: diz na caixa, não insiste a cada minuto e volta sozinha.
  c.rede = false; await c.muda('Quarta'); await c.atrasa(4 * HORA); assert.equal(await sozinha(), false); await c.caixa(); await c.p.locator(CAIXA + ' > summary').click();
  await c.p.locator(CAIXA).getByText('Sem internet').waitFor(); const vezes = c.pedidos.length; c.rede = true;
  assert.equal(await sozinha(), false, 'Espera um pouco antes de insistir'); assert.equal(c.pedidos.length, vezes);
  await c.faz(async () => { dispatchEvent(new Event('online')); await cpOcupado }); assert.equal(c.enviou(), 4);
  assert.equal(await c.p.locator(CAIXA).getByText('Sem internet').count(), 0);
  assert.equal(noServidor(n).length <= 2, true, 'No mesmo dia, uma troca a outra');
  // Abriu de novo, sem mudar nada: não manda. E cópia grande vai inteira.
  await c.abre(); await c.atrasa(4 * HORA); await c.faz(() => cpManda()); const ate = c.enviou(); await c.abre(); await c.atrasa(4 * HORA); assert.equal(await sozinha(), false, 'Reabrir não é mudar'); assert.equal(c.enviou(), ate);
  await c.muda(randomBytes(90000).toString('base64')); await c.atrasa(4 * HORA); assert.equal(await sozinha(), true, 'Cópia grande'); assert.ok(noServidor(n)[0].corpo.length > 1e5);
});

test('Cópia grande espera mais, para não gastar a internet do celular', async ({ novo }) => {
  const c = await novo(); await c.muda('Pequena'); await c.liga(); const vai = (peso, atras, saindo) => c.faz(async ([peso, em, saindo]) => { cpPoe({ ...cpLe(), peso, em, marca: '' }); cpMexeu = true; return cpManda(false, saindo) }, [peso, Date.now() - atras, saindo]);
  assert.equal(await vai(6e4, 40 * 6e4, true), true, 'Pequena, ao sair: meia hora'); assert.equal(await vai(6e5, HORA, true), false); assert.equal(await vai(6e5, 2.9 * HORA, true), false, '600 KB: de 3 em 3 horas'); assert.equal(await vai(6e5, 3.1 * HORA, true), true);
  assert.equal(await vai(12e5, 4 * HORA, false), false, '1,2 MB: de 6 em 6 horas, mesmo com o app aberto'); assert.equal(await vai(12e5, 6.1 * HORA, false), true);
});

test('Cópia mexida ou trocada no servidor não abre', async ({ n, novo }) => {
  const c = await novo(); await c.muda('Certa'); await c.liga(); const sql = [...n.env.COPIA.l.values()][0].ctx.storage.sql, { vez, corpo } = noServidor(n)[0], antes = JSON.stringify(await c.dados());
  for (const [q, v] of [['corpo', corpo.slice(0, 40) + (corpo[40] === 'A' ? 'B' : 'A') + corpo.slice(41)], ['vez', vez - 864e5]]) {
    await c.toca('cp-traz'); await c.p.locator('[data-action="cp-escolhe"]').waitFor(); sql.exec('UPDATE copias SET ' + q + ' = ?', v);
    await c.toca('cp-escolhe'); await c.diz('Não deu certo'); assert.equal(JSON.stringify(await c.dados()), antes, 'Nada entrou'); sql.exec('UPDATE copias SET vez = ?, corpo = ?', vez, corpo); await c.toca('close');
  }
});

test('Celular que perdeu os dados não põe cópia vazia por cima', async ({ n, novo }) => {
  const c = await novo(); await c.muda('Vale muito'); await c.liga(); const antes = JSON.stringify(noServidor(n));
  await c.atrasa(9 * HORA); await c.faz(() => { apagando = true; localStorage.removeItem('plano-de-chao:data:v6') }); await c.abre();
  assert.equal(await c.faz(() => semUso()), true); assert.equal(await c.faz(() => cpManda()), false); assert.equal(JSON.stringify(noServidor(n)), antes);
  await c.caixa(); await c.toca('cp-agora'); await c.diz('sem dados para guardar'); assert.equal(JSON.stringify(noServidor(n)), antes, 'Nem tocando no botão');
});

test('Celular em uso: a cópia se junta e nada é apagado', async ({ k, novo }) => {
  const a = await novo(); await a.muda('Do antigo'); await a.liga();
  const b = await novo(); await b.muda('Do novo'); await b.caixa(); await b.toca('cp-traz');
  await b.p.locator('.modal').getByText('Trazer junta com os dados deste celular, sem apagar nada.').waitFor(); await b.toca('cp-escolhe'); await b.diz('Backup restaurado');
  const nomes = (await b.dados()).tasks.map(t => t.name + ' ' + t.categories); for (const t of ['Do antigo Cozinha', 'Do novo Cozinha']) assert.ok(nomes.includes(t), t); assert.equal(new Set(nomes).size, nomes.length, 'Sem repetir');
  // Trazer pede sempre a digital, mesmo com a cópia já ligada: pode haver mais de uma chave na conta.
  await b.caixa(); const usos = k.usos; await b.toca('cp-traz'); await b.p.locator('.modal .trash-list li').first().waitFor(); assert.equal(k.usos, usos + 1);
  assert.equal(await b.p.locator('.modal').getByText('também guarda sozinho').count(), 0, 'Este já guarda');
});

// A cópia de agora vira a de outro dia, como se o app tivesse guardado antes. A hora do celular (vez) fica: ela faz parte do lacre.
const envelhece = (n, dias) => { for (const o of n.env.COPIA.l.values()) o.ctx.storage.sql.exec("UPDATE copias SET em = em - ?, dia = ? WHERE dia NOT LIKE 'dia -%'", dias * 24 * HORA, 'dia -' + dias) };
const linhas = c => c.p.locator('.modal .trash-list li').allTextContents();

test('Apagar uma cópia: ali na lista, só aquela, sem pedir a digital de novo', async ({ n, k, novo }) => {
  const c = await novo(); await c.muda('Antiga'); await c.liga(); envelhece(n, 2); await c.muda('Nova'); await c.toca('cp-agora'); await c.diz('Cópia guardada'); assert.equal(noServidor(n).length, 2);
  await c.toca('cp-traz'); await c.p.locator('.modal .trash-list li').nth(1).waitFor(); const usos = k.usos, antes = await linhas(c), atual = noServidor(n).find(x => !x.dia.startsWith('dia -')).id;
  const lixeiras = c.p.locator('.modal [data-action="cp-apaga"]'); for (const b of await lixeiras.all()) { const r = await b.boundingBox(); assert.ok(r.width >= 40 && r.height >= 40, 'dá para acertar com o dedo') }
  // Pergunta antes e diz qual é. Cancelar volta para a lista, igual.
  await lixeiras.nth(1).click(); const data = antes[1].match(/^[\d/]+, [\d:]+/)[0]; assert.ok((await c.p.locator('.modal').textContent()).includes(data), 'diz qual'); await c.toca('ask-no');
  await lixeiras.nth(1).waitFor(); assert.deepEqual(await linhas(c), antes); assert.equal(noServidor(n).length, 2);
  await lixeiras.nth(1).click(); await c.toca('ask-yes'); await c.diz('Cópia apagada do servidor'); await c.p.locator('.modal .trash-list li').waitFor();
  assert.deepEqual(await linhas(c), antes.slice(0, 1), 'A outra continua na lista'); assert.deepEqual(noServidor(n).map(x => x.id), [atual], 'E no servidor'); assert.equal(k.usos, usos, 'Sem digital de novo');
  await c.toca('cp-escolhe'); await c.diz('Backup restaurado'); assert.match(await c.p.locator(CAIXA).textContent(), /Backup em dia.*hoje/); assert.deepEqual(k.tiradas, []);
});

test('Apagou a mais nova deste celular: a situação diz a verdade, e o app guarda outra quando algo muda', async ({ n, k, novo }) => {
  const c = await novo(); await c.muda('Antiga'); await c.liga(); envelhece(n, 2); const velha = await c.faz(() => { cpPoe({ ...cpLe(), em: cpLe().em - 1 }); return cpLe().em + 1 }); await c.muda('Nova'); await c.toca('cp-agora'); await c.diz('Cópia guardada');
  const apaga = async () => { await c.toca('cp-traz'); await c.p.locator('.modal [data-action="cp-apaga"]').first().click(); const t = await c.p.locator('.modal').textContent(); await c.toca('ask-yes'); await c.diz('Cópia apagada do servidor'); await c.faz(() => document.querySelector('#toast').classList.remove('show')); return t };
  assert.match(await apaga(), /guarda outra/, 'Avisa que o app vai guardar de novo'); assert.equal(await c.faz(() => cpLe().em), velha, 'Passa a valer a que sobrou'); await c.toca('close');
  assert.equal(await c.faz(() => cpManda()), false, 'Não põe de volta na hora: nada mudou'); assert.equal(noServidor(n).length, 1);
  // Apagou a última: a cópia continua ligada, sem nada guardado, e volta sozinha.
  await apaga(); await c.p.locator('.modal').waitFor({ state: 'detached' }); assert.deepEqual(noServidor(n), []); assert.ok(await c.faz(() => cpLe()), 'Continua ligada'); assert.deepEqual(k.tiradas, []);
  assert.match(await c.p.locator(CAIXA).textContent(), /Cópia ligada.*Ainda não guardou nada/);
  await c.toca('cp-traz'); await c.diz('Nenhuma cópia'); assert.equal(await c.p.locator('.modal').count(), 0, 'Sem janela vazia');
  await c.muda('Mais uma'); assert.equal(await c.faz(() => cpManda()), true); assert.equal(noServidor(n).length, 1); assert.match(await c.p.locator(CAIXA).textContent(), /Backup em dia/);
});

test('Apagou a última com a cópia desligada aqui: não sobra nada no servidor nem a chave no celular', async ({ n, k, novo }) => {
  const a = await novo(); await a.muda('Do antigo'); await a.liga(); const id = k.chaves[0].id, b = await novo(); await b.caixa(); await b.toca('cp-traz'); await b.toca('cp-apaga');
  assert.match(await b.p.locator('.modal').textContent(), /única/); await b.toca('ask-yes'); await b.diz('Cópia apagada do servidor'); await b.p.locator('.modal').waitFor({ state: 'detached' });
  assert.deepEqual(noServidor(n), []); assert.equal([...n.env.COPIA.l.values()][0].ctx.storage.m.size, 0, 'O lugar fecha'); assert.deepEqual(k.tiradas, [{ rpId: 'localhost', credentialId: id }]);
});

test('Apagar uma cópia deu errado: diz o motivo, e ela continua na lista', async ({ n, novo }) => {
  const c = await novo(); await c.muda('X'); await c.liga(); const tenta = async aviso => { await c.toca('cp-apaga'); await c.toca('ask-yes'); await c.diz(aviso); await c.p.locator('.modal .trash-list li').waitFor(); assert.equal(noServidor(n).length, 1) };
  await c.toca('cp-traz'); await c.p.locator('.modal .trash-list li').waitFor(); c.rede = false; await tenta('Confira a internet'); c.rede = true; c.antigo = true; await tenta('não respondeu direito'); c.antigo = false;
  assert.match(await c.p.locator(CAIXA).textContent(), /Backup em dia/); await c.toca('cp-apaga'); await c.toca('ask-yes'); await c.diz('Cópia apagada'); assert.deepEqual(noServidor(n), []);
});

test('Apagar com a internet lenta: a linha diz Apagando, e a janela que a pessoa fechou não volta', async ({ n, novo }) => {
  const c = await novo(), li = c.p.locator('.modal .trash-list li'), segura = () => { let solta; c.segura = new Promise(r => { solta = r }); return solta };
  await c.muda('A'); await c.liga(); envelhece(n, 4); await c.muda('B'); await c.toca('cp-agora'); await c.diz('Cópia guardada'); envelhece(n, 2); await c.muda('C'); await c.faz(() => { document.querySelector('#toast').classList.remove('show') }); await c.toca('cp-agora'); await c.diz('Cópia guardada'); assert.equal(noServidor(n).length, 3);
  await c.toca('cp-traz'); await li.nth(2).waitFor(); let solta = segura();
  await li.nth(2).locator('[data-action="cp-apaga"]').click(); await c.toca('ask-yes'); await li.nth(2).getByText('Apagando…').waitFor(); assert.deepEqual([await li.nth(2).locator('button').count(), await li.first().locator('button').count()], [0, 2], 'As outras continuam com os botões');
  // Apagar outra enquanto a primeira não terminou: as duas saem, e nenhuma volta para a lista.
  await li.nth(1).locator('[data-action="cp-apaga"]').click(); await c.toca('ask-yes'); await li.nth(1).getByText('Apagando…').waitFor(); solta(); await c.p.waitForFunction(() => document.querySelectorAll('.modal .trash-list li').length === 1); assert.equal(noServidor(n).length, 1); assert.equal(await li.getByText('Apagando…').count(), 0);
  // Fechou a janela e foi para outra tela: a lista não aparece por cima.
  await c.faz(() => { document.querySelector('#toast').classList.remove('show') }); solta = segura(); await c.toca('cp-apaga'); await c.toca('ask-yes'); await li.getByText('Apagando…').waitFor(); await c.toca('close'); await c.faz(() => go('rotas')); solta(); await c.diz('Cópia apagada do servidor');
  await c.p.waitForTimeout(100); assert.equal(await c.p.locator('.modal').count(), 0); assert.deepEqual(noServidor(n), []);
});

test('Desligar apaga do servidor na hora, e a chave só sai do celular quando não abre mais nada', async ({ n, k, novo }) => {
  const a = await novo(); await a.muda('A'); await a.liga(); const id = k.chaves[0].id;
  const b = await novo(); await b.muda('B'); await b.caixa(); await b.toca('cp-traz'); await b.toca('cp-escolhe'); await b.diz('Backup restaurado'); await b.caixa(); await b.toca('cp-agora'); await b.diz('Cópia guardada');
  assert.equal(noServidor(n).length, 2);
  const desliga = async c => { await c.caixa(); await c.toca('cp-desliga'); await c.toca('ask-yes') };
  a.rede = false; await desliga(a); await a.diz('Confira a internet'); assert.ok(await a.faz(() => cpLe()), 'Sem internet continua ligada'); a.rede = true;
  // O relógio do app toca enquanto o servidor apaga: não sai outra cópia por cima.
  await a.muda('A2'); await a.atrasa(4 * HORA); let solta; a.segura = new Promise(r => { solta = r }); await desliga(a);
  for (let i = 0; i < 200 && noServidor(n).length > 1; i++) await new Promise(r => setTimeout(r, 20)); assert.equal(await a.faz(() => cpManda()), false, 'Está apagando'); solta();
  await a.p.locator('.modal').getByText('do outro celular').waitFor(); assert.equal(await a.faz(() => cpLe()), null); assert.equal(noServidor(n).length, 1, 'A do outro celular fica'); await a.toca('ask-no'); assert.deepEqual(k.tiradas, [], 'A chave ainda abre a do outro');
  await desliga(b); await b.diz('Cópia apagada do servidor'); assert.deepEqual(noServidor(n), []); assert.deepEqual(k.tiradas, [{ rpId: 'localhost', credentialId: id }]);
  await a.p.locator('[data-action="cp-liga"]').waitFor(); assert.ok((await a.dados()).tasks.some(t => t.name === 'A'), 'Os dados do celular ficam');
});

test('Desligar de todos: o outro celular fica sabendo e não recria a cópia sozinho', async ({ n, k, novo }) => {
  const a = await novo(); await a.muda('A'); await a.liga(); const b = await novo(); await b.muda('B'); await b.caixa(); await b.toca('cp-traz'); await b.toca('cp-escolhe'); await b.diz('Backup restaurado'); await b.faz(() => cpManda(true)); assert.equal(noServidor(n).length, 2);
  await a.caixa(); await a.toca('cp-desliga'); await a.toca('ask-yes'); await a.p.locator('.modal').getByText('do outro celular').waitFor(); await a.toca('ask-yes'); await a.diz('Tudo apagado do servidor'); assert.deepEqual(noServidor(n), []); assert.equal(k.chaves.length, 0);
  // A chave já não existe, e uma cópia nova com ela ninguém abriria.
  await b.muda('C'); await b.atrasa(4 * HORA); assert.equal(await b.faz(() => cpManda()), false); await b.diz('não está no servidor'); assert.deepEqual(noServidor(n), []); assert.equal(await b.faz(() => cpLe()), null);
});

test('Deu errado no meio: diz o motivo e não deixa nada pela metade', async ({ n, k, novo }) => {
  const c = await novo(), tenta = async (a, aviso) => { await c.faz(() => document.querySelector('#toast').classList.remove('show')); await c.toca(a); await c.diz(aviso); assert.equal(await c.faz(() => cpLe()), null); assert.deepEqual(noServidor(n), []); assert.equal(k.chaves.length, 0, 'Não sobra chave') };
  await c.caixa(); k.semTrava = true; await tenta('cp-liga', 'bloqueio de tela'); assert.equal(k.usos, 0); k.semTrava = false;
  k.cancela = [1]; await tenta('cp-liga', 'não foi confirmad'); k.cancela = [0, 1]; await tenta('cp-liga', 'não foi confirmad');
  k.semPrf = true; await tenta('cp-liga', 'não serve para a cópia'); k.semPrf = false;
  // Celular novo sem a chave: diz o que conferir, porque o celular não conta ao app se ela existe.
  await tenta('cp-traz', 'mesma conta');
  // Chave boa, mas a cópia já não existe. E servidor que ainda não aceita cópia nova: não fica nada.
  k.chaves = [{ id: 'abcd', segredo: Buffer.from('x') }]; await c.toca('cp-traz'); await c.diz('Nenhuma cópia'); k.chaves = [];
  c.recusa = true; await tenta('cp-liga', 'O servidor não aceitou'); c.recusa = false;
  // Sem internet na primeira vez: fica ligada e vai depois.
  await c.muda('Z'); c.rede = false; await c.toca('cp-liga'); await c.diz('a primeira ainda não foi'); assert.ok(await c.faz(() => cpLe())); c.rede = true; await c.faz(async () => { dispatchEvent(new Event('online')); await cpOcupado }); assert.equal(noServidor(n).length, 1);
});

test('Cofre de senhas que não diz nada ao criar a chave, mas abre depois, serve (Samsung Pass)', async ({ n, k, novo }) => {
  const c = await novo(); k.calado = true; await c.muda('S'); await c.liga(); assert.equal(noServidor(n).length, 1); assert.equal(k.chaves.length, 1);
});

test('iPhone com o iOS antigo: manda atualizar, sem pedir a digital à toa', async ({ k, novo }) => {
  const c = await novo(); await c.ctx.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' })); await c.abre(); await c.caixa();
  for (const a of ['cp-liga', 'cp-traz']) { await c.toca(a); await c.diz('iOS 18 ou mais novo'); await c.faz(() => document.querySelector('#toast').classList.remove('show')) }
  assert.equal(k.usos, 0); assert.equal(k.chaves.length, 0);
});

test('A cópia saiu do servidor: o app percebe e volta a oferecer Ligar', async ({ n, novo }) => {
  const c = await novo(); await c.muda('X'); await c.liga(); await [...n.env.COPIA.l.values()][0].alarm();
  await c.caixa(); await c.toca('cp-agora'); await c.diz('não está no servidor');
  await c.p.locator('[data-action="cp-liga"]').waitFor(); assert.equal(await c.faz(() => cpLe()), null);
});

test('Entre a primeira e a segunda digital dá tempo de ler por que ela é pedida de novo', async ({ k, novo }) => {
  const c = await novo(); await c.muda('V'); await c.liga(); assert.equal(k.quando.length, 2); assert.ok(k.quando[1] - k.quando[0] >= 900, k.quando[1] - k.quando[0] + ' ms');
});

test('A segunda digital espera a tela do celular voltar para o app', async ({ k, novo }) => {
  // Enquanto a janela da digital fecha, o app está sem o foco, e o navegador recusa o pedido.
  const c = await novo(); await c.muda('F'); const volta = await c.faz(() => { const v = Date.now() + 3000; document.hasFocus = () => Date.now() > v; return v });
  await c.liga(); assert.equal(k.quando.length, 2); assert.ok(k.quando[1] >= volta, 'pediu ' + (volta - k.quando[1]) + ' ms antes de voltar');
});

test('Servidor ainda na versão antiga não desliga nem estraga a cópia', async ({ n, k, novo }) => {
  const c = await novo(); await c.muda('W'); await c.liga(); const antes = JSON.stringify(noServidor(n)), elo = await c.faz(() => cpLe().mestre); c.antigo = true;
  await c.toca('cp-agora'); await c.diz('Não consegui guardar agora'); await c.toca('cp-desliga'); await c.toca('ask-yes'); await c.diz('não respondeu direito');
  assert.equal(await c.faz(() => cpLe().mestre), elo, 'Continua ligada'); assert.equal(k.chaves.length, 1, 'E a chave continua no celular'); assert.equal(JSON.stringify(noServidor(n)), antes);
});

test('Apagar os dados do celular deixa a cópia no servidor, e a janela diz isso', async ({ n, novo }) => {
  const c = await novo(); await c.muda('Y'); await c.faz(() => go('backup')); await c.toca('wipe-ask'); assert.equal(await c.p.locator('.modal').getByText('cópia no servidor').count(), 0); await c.toca('close');
  await c.liga(); await c.faz(() => go('backup')); await c.toca('wipe-ask'); await c.p.locator('.modal').getByText('cópia no servidor').waitFor();
  await c.p.locator('[data-wipe-input]').fill('APAGAR'); await Promise.all([c.p.waitForEvent('load'), c.toca('wipe-do')]); await c.p.waitForFunction(() => typeof cpLe === 'function');
  assert.equal(await c.faz(() => cpLe()), null); assert.equal(noServidor(n).length, 1);
});

await Promise.all([1, 2, 3].map(async () => { while (fila.length) await fila.shift()() }));
for (const [, m] of motores) await m.close(); server.close();
console.log(falhas ? falhas + ' com problema' : 'Cópia no servidor: tudo certo'); process.exit(falhas ? 1 : 0);
