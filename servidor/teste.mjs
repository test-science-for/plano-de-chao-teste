// Teste do servidor de avisos sem precisar da Cloudflare: finge o armazenamento e o serviço de avisos do celular. Uso: node servidor/teste.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
registerHooks({ resolve: (e, c, n) => e === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}', shortCircuit: true } : n(e, c) });
const { default: servidor, Celular, Cofre, Painel } = await import('./index.js');
const { b64, deB64, embaralhar } = await import('./push.js');
const P256 = { name: 'ECDH', namedCurve: 'P-256' }, enc = new TextEncoder();

// 1. Texto embaralhado igual, letra por letra, ao exemplo oficial da RFC 8291.
{
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', p = deB64(pub);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(p.slice(1, 33)), y: b64(p.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
  const par = { privateKey: await crypto.subtle.importKey('jwk', jwk, P256, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', p, P256, true, []) };
  const r = await embaralhar('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { salt: deB64('DGv6ra1nlYgDCS1FRnbzlw'), par });
  assert.equal(b64(r), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
}

// Peças de mentira
const APP = 'https://test-science-for.github.io/plano-de-chao-teste/', ORIGEM = 'https://test-science-for.github.io';
function gaveta() {
  const m = new Map(); let fila = Promise.resolve();
  const storage = { alarme: null, m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, deleteAll: async () => m.clear(), setAlarm: async t => { storage.alarme = t; }, getAlarm: async () => storage.alarme, deleteAlarm: async () => { storage.alarme = null; } };
  const db = new DatabaseSync(':memory:');
  storage.sql = { exec: (q, ...v) => { const l = db.prepare(q).all(...v).map(x => ({ ...x })); return { toArray: () => l }; } };
  return { storage, blockConcurrencyWhile: f => fila = fila.then(f, f) };
}
const env = { APP }, espaco = Classe => { const l = new Map(); return { l, getByName: n => { if (!l.has(n)) l.set(n, new Classe(gaveta(), env)); return l.get(n); } }; };
env.CELULAR = espaco(Celular); env.COFRE = espaco(Cofre); env.PAINEL = espaco(Painel);
const par = await crypto.subtle.generateKey(P256, true, ['deriveBits']), auth = crypto.getRandomValues(new Uint8Array(16));
const assinatura = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: b64(await crypto.subtle.exportKey('raw', par.publicKey)), auth: b64(auth) } };
const pede = (caminho, corpo, origem = ORIGEM) => servidor.fetch(new Request('https://s.dev' + caminho, corpo === undefined ? {} : { method: 'POST', headers: { Origin: origem }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }), env);
let agora = Date.UTC(2026, 11, 24, 18, 0), responde = () => 201, recebidos = [];
Date.now = () => agora; console.warn = () => {};
globalThis.fetch = async (u, o) => { recebidos.push({ u, ...o }); return new Response(null, { status: await responde() }); };
const celular = () => [...env.CELULAR.l.values()][0], disco = () => celular().ctx.storage;
const MIN = 6e4, toca = async () => { agora = Math.max(agora, disco().alarme); disco().alarme = null; await celular().alarm(); };

// Abre o texto como o celular abriria.
async function abre(corpo) {
  const salt = corpo.slice(0, 16), dele = corpo.slice(21, 86), hk = async (s, k, i, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info: i }, await crypto.subtle.importKey('raw', k, 'HKDF', false, ['deriveBits']), n * 8));
  const seg = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', dele, P256, false, []) }, par.privateKey, 256));
  const ikm = await hk(auth, seg, Buffer.concat([enc.encode('WebPush: info\0'), deB64(assinatura.keys.p256dh), dele]), 32);
  const k = await crypto.subtle.importKey('raw', await hk(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const t = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, k, corpo.slice(86)));
  assert.equal(t.at(-1), 2); return JSON.parse(new TextDecoder().decode(t.slice(0, -1)));
}

// 2. O que ele aceita e o que recusa.
assert.match(await (await pede('/')).text(), /funcionando/);
const [{ chave }, de_novo] = await Promise.all([pede('/chave').then(r => r.json()), pede('/chave').then(r => r.json())]);
assert.equal(deB64(chave).length, 65); assert.equal(de_novo.chave, chave, 'A chave não muda');
assert.equal((await pede('/avisos', { assinatura, lista: [] }, 'https://outro.com')).status, 403, 'Só o app');
for (const endpoint of ['https://exemplo.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.mau.com/x', 'https://127.0.0.1/', 'https://fcm.googleapis.com:8443/x', 'https://maupush.apple.com/x'])
  assert.equal((await pede('/avisos', { assinatura: { ...assinatura, endpoint }, lista: [] })).status, 400, 'Recusa ' + endpoint);
assert.ok([400, 413].includes((await pede('/avisos', 'x'.repeat(9000))).status));
assert.equal((await pede('/avisos', 'null')).status, 400);
for (const lista of ['x', [[agora, 'outro']], [[agora, 'toString']], [['1', 'rota']], Array(101).fill([agora + MIN, 'rota'])]) assert.equal((await pede('/avisos', { assinatura, lista })).status, 400);
assert.equal(env.CELULAR.l.size, 0, 'Pedido recusado não guarda nada');

// 3. Toca na hora, com o texto certo, e depois do último apaga tudo.
const h1 = agora + 61 * MIN, h2 = agora + 121 * MIN;
let r = await pede('/avisos', { assinatura, lista: [[h2, 'relatorio'], [h1, 'rota'], [h1, 'rota'], [agora - 5 * MIN, 'rota'], [agora + 48 * 60 * MIN, 'rota']] });
assert.deepEqual(await r.json(), { ok: true, avisos: 2 }, 'Repetido, passado e longe demais ficam de fora');
assert.equal(disco().alarme, h1);
assert.deepEqual([...disco().m.keys()], ['d']); assert.deepEqual(Object.keys(disco().m.get('d')), ['sub', 'lista'], 'Guarda só endereço e horários');
await toca();
assert.equal(recebidos.length, 1); assert.equal(recebidos[0].u, assinatura.endpoint);
const m = await abre(recebidos[0].body);
assert.equal(m.web_push, 8030); assert.equal(m.notification.title, 'Rota da hora'); assert.equal(m.notification.navigate, APP + '?go=rotas'); assert.deepEqual(m.notification.data, { at: h1, tipo: 'rota', go: 'rotas' });
const [, jwt, k] = /^vapid t=(.+), k=(.+)$/.exec(recebidos[0].headers.Authorization), [a, b, c] = jwt.split('.'), quem = JSON.parse(new TextDecoder().decode(deB64(b)));
assert.equal(k, chave); assert.equal(quem.aud, 'https://fcm.googleapis.com'); assert.equal(quem.sub, APP); assert.ok(quem.exp * 1000 - agora <= 24 * 60 * MIN);
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', deB64(chave), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), deB64(c), enc.encode(a + '.' + b)), 'Crachá assinado com a chave certa');
assert.equal(disco().alarme, h2);
await toca();
assert.equal(recebidos.length, 2); assert.ok(recebidos[1].headers.Authorization === recebidos[0].headers.Authorization, 'Mesmo crachá');
assert.equal(disco().m.size, 0, 'Depois do último aviso não sobra nada'); assert.equal(disco().alarme, null);

// 4. Serviço fora do ar: tenta de novo em 1 minuto e desiste em 30.
await pede('/avisos', { assinatura, lista: [[agora + MIN, 'pico']] });
recebidos = []; responde = () => 503; await toca();
assert.equal(disco().alarme, agora + MIN); responde = () => 201; await toca();
assert.equal(recebidos.length, 2); assert.equal(disco().m.size, 0);
await pede('/avisos', { assinatura, lista: [[agora + MIN, 'pico']] });
recebidos = []; responde = () => 503; for (let i = 0; i < 60 && disco().alarme; i++) await toca();
assert.ok(recebidos.length > 20 && recebidos.length <= 31, 'Para de tentar'); assert.equal(disco().m.size, 0);

// 5. App desinstalado ou aviso desligado: apaga na primeira resposta.
await pede('/avisos', { assinatura, lista: [[agora + MIN, 'pico'], [agora + 9 * MIN, 'pico']] });
responde = () => 410; await toca(); assert.equal(disco().m.size, 0); assert.equal(disco().alarme, null);

// 6. Lista nova chegando no meio do envio vale mais que a antiga.
await pede('/avisos', { assinatura, lista: [[agora + MIN, 'rota'], [agora + 60 * MIN, 'rota']] });
const nova = agora + 30 * MIN; responde = async () => { await pede('/avisos', { assinatura, lista: [[nova, 'tarefa']] }); return 201; };
await toca(); assert.deepEqual(disco().m.get('d').lista, [[nova, 'tarefa']]); assert.equal(disco().alarme, nova);

// 7. Desligar apaga.
assert.equal((await pede('/apagar', { assinatura })).status, 200); assert.equal(disco().m.size, 0); assert.equal(disco().alarme, null);
await celular().alarm();

// 8. Números de uso: soma sem dizer de quem, e só o dono lê.
const D = 864e5, uso = (n, x = {}) => pede('/uso', { id: 'celular-de-teste-' + n, versao: 'v0.95', sistema: 'Android', instalado: true, erros: [], ...x });
const ve = chave => servidor.fetch(new Request('https://s.dev/painel', { headers: chave ? { Authorization: 'Bearer ' + chave } : {} }), env);
assert.equal((await pede('/dono', { senha: 'x' })).status, 503, 'Sem senha criada, ninguém entra'); assert.equal((await ve('A'.repeat(43))).status, 401);
env.SENHA_DONO = 'curta'; assert.equal((await pede('/dono', { senha: 'curta' })).status, 503, 'Senha curta não vale');
env.SENHA_DONO = 'uma senha bem comprida';
const { chave: dono } = await (await pede('/dono', { senha: env.SENHA_DONO })).json();
assert.equal((await pede('/dono', { senha: 'errada' })).status, 401); assert.equal((await ve()).status, 401); assert.equal((await ve(dono.slice(1) + 'x')).status, 401); assert.equal((await ve(dono)).status, 200);
for (let i = 0; i < 8; i++) await pede('/dono', { senha: 'errada' + i });
assert.equal((await pede('/dono', { senha: 'errada' })).status, 429, 'Dez tentativas por hora');
for (const ruim of [{ id: 'curto' }, { versao: '<b>' }, { sistema: 'Moto G34' }, { erros: 'x' }, { erros: Array(6).fill({ msg: 'a' }) }]) assert.equal((await uso(1, ruim)).status, 400);
const erro = { msg: 'Falhou\n@1:2', tela: 'rotas', versao: 'v0.95' };
await uso(1, { erros: [erro] }); await uso(1); await uso(2, { sistema: 'iPhone', instalado: false, erros: [erro] });
agora += 3 * D; await uso(3);
let p = await (await ve(dono)).json();
assert.deepEqual([p.hoje, p.semana, p.mes, p.instalados], [1, 3, 3, 2]); assert.deepEqual(p.sistemas, [{ nome: 'Android', n: 2 }, { nome: 'iPhone', n: 1 }]); assert.deepEqual(p.dias.map(x => x.n), [2, 1]);
assert.equal(p.erros.length, 1); assert.equal(p.erros[0].n, 2); assert.equal(p.erros[0].msg, 'Falhou @1:2'); assert.ok(!JSON.stringify(p).includes('celular-de-teste'), 'Nem o dono vê o número do celular');
await pede('/esquecer', { id: 'celular-de-teste-2' }); assert.equal((await (await ve(dono)).json()).mes, 2, 'Quem desliga sai da conta');
let aceitos = 0; for (let i = 0; i < 310; i++) if ((await uso('novo' + i)).status === 200) aceitos++;
assert.equal(aceitos, 299, 'Limite de celulares novos por dia');
agora += 100 * D; await uso(9); p = await (await ve(dono)).json(); assert.deepEqual([p.mes, p.erros.length], [1, 0], 'Dado velho some sozinho');
assert.equal(await env.PAINEL.getByName('painel').gasta('voz', 1), true); assert.equal(await env.PAINEL.getByName('painel').gasta('voz', 1), false);
// Relatório impresso: só o dono, só as horas do plantão, e só números chegam ao app.
{
  const foto = new Uint8Array(500).fill(1); foto.set([0xff, 0xd8]);
  const manda = (q, corpo = foto, k = dono) => servidor.fetch(new Request('https://s.dev/relatorio?' + q, { method: 'POST', headers: { Origin: ORIGEM, Authorization: 'Bearer ' + k }, body: corpo }), env);
  let ia = [], content = '00:00 19 1086.20 57.17 1086.20\n04:00 9 1.00 1.00 1.00\n18:00 3? 2,163.23 67.60 10,054.14\n19:00 50 3268.61\n20:00 53 1.00 1.00 1.00\n20:00 35 1.00 1.00 1.00\nThe rest is unreadable.';
  env.AI = { run: async (m, x) => { ia.push([m, x]); return { choices: [{ message: { content } }] }; } };
  const V = 'tipo=vendas&periodo=noite';
  assert.equal((await manda(V, foto, 'A'.repeat(43))).status, 401); assert.equal((await manda('tipo=vendas&periodo=toString')).status, 400); assert.equal((await manda('tipo=x&periodo=dia')).status, 400); assert.equal((await manda(V, new Uint8Array(500))).status, 400); assert.equal((await manda(V, new Uint8Array(900001).fill(255))).status, 413);
  assert.equal(ia.length, 0, 'Pedido recusado não gasta');
  assert.deepEqual(await (await manda(V)).json(), { linhas: [[0, 19, 1086.2, 57.17, 1086.2], [18, null, 2163.23, 67.6, 10054.14], [19, 50, 3268.61, null, null]] }, 'Hora fora do plantão, repetida e conversa ficam de fora');
  assert.match(ia[0][1].messages[0].content[1].text, /sales report.*\n?.*hours 00, 01, 02, 03, 17, 18, 19, 20, 21, 22 and 23,/);
  content = '18:00-19:00 80 163 2.04\n19:00 - 20:00 121 272 2.25 14 3 5'; assert.deepEqual(await (await manda('tipo=cozinha&periodo=noite')).json(), { linhas: [[18, 80, 163, 2.04], [19, 121, 272, 2.25]] });
  env.AI.run = async () => { throw new Error('4006: you have used up your daily free allocation'); }; assert.equal((await manda(V)).status, 429);
  env.AI.run = async () => { throw new Error('fora do ar'); }; assert.equal((await manda(V)).status, 502);
}

// 9. Datas do quadro: só o dono, só foto pequena, com limite, e na dúvida devolve '?'.
{
  const foto = new Uint8Array(500).fill(1); foto.set([0xff, 0xd8]);
  const manda = (n, corpo = foto, k = dono) => servidor.fetch(new Request('https://s.dev/quadro?n=' + n, { method: 'POST', headers: { Origin: ORIGEM, Authorization: 'Bearer ' + k }, body: corpo }), env);
  let ia = [], diz_ia = () => ({ choices: [{ message: { content: '1) 20/12/26\n2) -/-/-\n3) 0?/02/27\n4) 14/10/2026\n4) 14/10/26\n9) 01/01/27' } }] });
  env.AI = { run: async (m, x) => { ia.push([m, x]); return diz_ia(); } };
  assert.equal((await manda(5, foto, 'A'.repeat(43))).status, 401); assert.equal((await manda(9)).status, 400); assert.equal((await manda(5, new Uint8Array(500))).status, 400); assert.equal((await manda(5, new Uint8Array(300001).fill(255))).status, 413);
  assert.equal(ia.length, 0, 'Pedido recusado não gasta');
  assert.deepEqual(await (await manda(5)).json(), { linhas: ['20/12/26', '-', '?', '?', '?'] }, 'Dúvida, linha repetida e linha que faltou viram ?');
  assert.match(ia[0][1].messages[0].content[0].image_url.url, /^data:image\/jpeg;base64,\/9g/);
  diz_ia = () => ({ response: '1) 01/02/27' }); assert.deepEqual(await (await manda(1)).json(), { linhas: ['01/02/27'] });
  diz_ia = () => ({}); assert.equal((await manda(1)).status, 502);
  diz_ia = () => { throw new Error('4006: you have used up your daily free allocation'); }; assert.equal((await manda(1)).status, 429);
  diz_ia = () => ({ response: '1) -' }); let r429 = 0; for (let i = 0; i < 400; i++) if ((await manda(1)).status === 429) r429++;
  assert.equal(r429, 4, 'Para no limite do dia');
}

env.SENHA_DONO = 'outra senha comprida'; assert.equal((await ve(dono)).status, 401, 'Trocar a senha tira o acesso antigo');

// 9. Voz: só áudio do app, com limite, e nada fica guardado.
const wav = (n = 64000) => { const b = new Uint8Array(44 + n); b.set(enc.encode('RIFF')); b.set(enc.encode('WAVE'), 8); return b; };
const fala = (corpo, origem = ORIGEM) => servidor.fetch(new Request('https://s.dev/voz', { method: 'POST', headers: { Origin: origem }, body: corpo }), env);
let ouvidos = [], ouve = () => ({ text: ' Batata doce, 12 do 3 de 27. ' });
env.AI = { run: async (m, o) => { ouvidos.push([m, o]); return ouve(); } };
r = await fala(wav()); assert.deepEqual([r.status, await r.json()], [200, { texto: 'Batata doce, 12 do 3 de 27.' }]);
assert.equal(ouvidos[0][0], '@cf/openai/whisper-large-v3-turbo'); assert.equal(ouvidos[0][1].language, 'pt'); assert.equal(Buffer.from(ouvidos[0][1].audio, 'base64').length, 64044, 'Áudio inteiro');
assert.equal((await fala(wav(), 'https://outro.com')).status, 403); assert.equal((await fala(new Uint8Array(9000))).status, 400); assert.equal((await fala(wav(10))).status, 400); assert.equal((await fala(wav(600000))).status, 413);
assert.equal(ouvidos.length, 1, 'Pedido recusado não gasta cota');
ouve = () => ({ text: 'Legendas pela comunidade Amara.org' }); assert.deepEqual(await (await fala(wav())).json(), { texto: '' });
ouve = () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); }; assert.equal((await fala(wav())).status, 429);
ouve = () => { throw new Error('fora do ar'); }; assert.equal((await fala(wav())).status, 502);

// 10. Voz por celular: cada lugar tem o seu limite do dia, e o endereço dele não fica escrito em nenhum canto.
{
  agora += 2 * D; ouve = () => ({ text: 'oi' }); const painel = env.PAINEL.getByName('painel');
  const deOnde = (ip, corpo = wav()) => servidor.fetch(new Request('https://s.dev/voz', { method: 'POST', headers: { Origin: ORIGEM, 'CF-Connecting-IP': ip }, body: corpo }), env);
  const muitas = async (ip, n) => { let ok = 0; for (let i = 0; i < n; i++) if ((await deOnde(ip)).status === 200) ok++; return ok; };
  assert.equal(await muitas('200.10.20.30', 405), 400, 'Um celular para em 400');
  const cheio = await deOnde('200.10.20.30'); assert.deepEqual([cheio.status, await cheio.json()], [429, { erro: 'limite deste celular' }]);
  assert.equal((await deOnde('200.10.20.31')).status, 200, 'Outro celular continua');
  // Na internet do celular (IPv6), trocar o fim do endereço não zera a conta: vale o bloco dele.
  assert.equal(await muitas('2804:14c:1:2::1', 300), 300); assert.equal(await muitas('2804:14c:1:2:ffff:9:8:7', 300), 100); assert.equal((await deOnde('2804:14c:1:3::1')).status, 200);
  const guardado = JSON.stringify([painel.sql('SELECT * FROM cota'), painel.sql('SELECT * FROM sal')]); assert.ok(!/200\.10|2804/.test(guardado), 'O endereço não é guardado');
  // Quem já passou do próprio limite não gasta o de todos.
  const total = () => painel.sql("SELECT n FROM cota WHERE nome='voz' ORDER BY dia DESC LIMIT 1")[0].n, antes = total(); await deOnde('200.10.20.30'); assert.equal(total(), antes);
  assert.ok((await painel.resumo()).cota.every(x => !x.nome.includes(':')), 'O dono vê só o total');
  let geral = 0; for (let i = 0; geral < 2000; i++) if (!await muitas('10.0.0.' + i, 100)) break; else geral += 100;
  const fim = await deOnde('9.9.9.9'); assert.deepEqual([fim.status, await fim.json()], [429, { erro: 'limite do dia' }], 'O limite de todos continua valendo'); assert.equal(total(), 1500);
  agora += 3 * D; await deOnde('200.10.20.30'); assert.equal(painel.sql('SELECT COUNT(*) n FROM cota')[0].n, 2, 'No dia seguinte recomeça, e os códigos velhos somem'); assert.equal(painel.sql('SELECT COUNT(*) n FROM sal')[0].n, 1);
}

// 11. Validade: o texto geral leva para a Dupla checagem.
responde = () => 201; recebidos = [];
r = await pede('/avisos', { assinatura, lista: [[agora + MIN, 'validade']] }); assert.equal(r.status, 200); await toca();
{ const n = (await abre(recebidos[0].body)).notification; assert.equal(n.data.go, 'dupla'); assert.ok(n.navigate.endsWith('?go=dupla')); assert.match(n.title, /vencer/); }

const { chave: dono2 } = await (await pede('/dono', { senha: env.SENHA_DONO })).json(), painel = env.PAINEL.getByName('painel'), leDono = async () => (await ve(dono2)).json();
// 12. Telas: soma quantas vezes cada uma abriu. Nome que não é tela do app fica de fora, e nada diz qual celular abriu o quê.
await uso('tela1', { telas: { rotas: 5, dupla: 2, 'nome de alguem': 9, desenvolvedor: 3, toString: 4 } }); await uso('tela2', { telas: { rotas: 1, dupla: -4, config: 'x', fotos: 1e9 } }); await uso('tela3');
assert.deepEqual((await leDono()).telas, [{ nome: 'fotos', n: 500 }, { nome: 'rotas', n: 6 }, { nome: 'dupla', n: 2 }]);
assert.ok(!JSON.stringify(painel.sql('SELECT * FROM telas')).includes('celular-de-teste')); for (const telas of ['x', [1], 5]) assert.equal((await uso('tela1', { telas })).status, 400);
agora += 40 * D; await uso('tela1', { telas: { mais: 1 } }); assert.deepEqual((await leDono()).telas, [{ nome: 'mais', n: 1 }], 'Mostra os últimos 30 dias');

// 13. Relato: qualquer pessoa manda, com limite; só o dono lê e apaga.
const relata = (x = {}, ip = '7.7.7.1') => servidor.fetch(new Request('https://s.dev/relato', { method: 'POST', headers: { Origin: ORIGEM, 'CF-Connecting-IP': ip }, body: JSON.stringify({ tipo: 'problema', texto: ' A barra não enche ', tela: 'rotas', versao: 'v0.115', celular: 'Android 15 · moto g34 5G', erros: [{ msg: 'Falhou @1:2', tela: 'rotas', versao: 'v0.115' }], ...x }) }), env);
for (const ruim of [{ tipo: 'x' }, { texto: '' }, { texto: '   ' }, { texto: 5 }, { texto: 'x'.repeat(2001) }, { versao: '<b>' }, { erros: 'x' }, { erros: Array(6).fill({ msg: 'a' }) }]) assert.equal((await relata(ruim)).status, 400, JSON.stringify(ruim).slice(0, 60));
assert.equal((await relata({ texto: 'x'.repeat(9000) })).status, 400); assert.deepEqual((await leDono()).relatos, []);
assert.equal((await relata()).status, 200); agora += MIN; assert.equal((await relata({ tipo: 'ideia', texto: 'Linha 1\nLinha 2', tela: '<b>', celular: 'x'.repeat(200), erros: [] })).status, 200);
{
  const [i, pr] = (await leDono()).relatos; assert.deepEqual([i.tipo, i.texto, i.tela, i.celular.length], ['ideia', 'Linha 1\nLinha 2', '', 80], 'O mais novo primeiro');
  assert.deepEqual({ ...pr, id: 0 }, { id: 0, em: new Date(agora - MIN).toISOString(), tipo: 'problema', texto: 'A barra não enche', tela: 'rotas', versao: 'v0.115', celular: 'Android 15 · moto g34 5G', erros: [{ msg: 'Falhou @1:2', tela: 'rotas', versao: 'v0.115' }] });
  assert.ok(!JSON.stringify(painel.sql('SELECT * FROM relatos')).includes('7.7.7')); assert.equal((await ve()).status, 401);
  const apaga = (id, k) => servidor.fetch(new Request('https://s.dev/relato/apagar', { method: 'POST', headers: { Origin: ORIGEM, Authorization: 'Bearer ' + k }, body: JSON.stringify({ id }) }), env);
  assert.equal((await apaga(pr.id, 'A'.repeat(43))).status, 401); assert.equal((await apaga('x', dono2)).status, 400); assert.equal((await apaga(pr.id, dono2)).status, 200); assert.deepEqual((await leDono()).relatos.map(x => x.id), [i.id]);
}
{ let foi = 0; for (let i = 0; i < 20; i++) if ((await relata()).status === 200) foi++; assert.equal(foi, 8, 'Dez por dia de cada lugar'); assert.equal((await relata({}, '7.7.7.2')).status, 200); }
agora += 181 * D; await uso('tela1'); assert.deepEqual((await leDono()).relatos, [], 'Some depois de 180 dias');

// 14. Vigia do dono: erro e relato que ainda não tinham aparecido viram um aviso só, um minuto depois.
{
  const vigia = (liga, k = dono2, a = assinatura) => servidor.fetch(new Request('https://s.dev/vigia', { method: 'POST', headers: { Origin: ORIGEM, ...k && { Authorization: 'Bearer ' + k } }, body: JSON.stringify({ assinatura: a, liga }) }), env);
  const disco = painel.ctx.storage, erra = (msg, tela = 'rotas') => uso('v1', { erros: [{ msg, tela, versao: 'v0.115' }] }), toca = async () => { agora = Math.max(agora, disco.alarme); disco.alarme = null; await painel.alarm(); };
  const manha = () => { agora = Math.floor(agora / D) * D + 15 * 60 * MIN; }; // 12h de Brasília
  manha(); recebidos = []; responde = () => 201;
  await erra('Antes de ligar'); assert.equal(disco.alarme, null, 'Sem ninguém vigiando, não guarda fila'); assert.equal(painel.sql('SELECT COUNT(*) n FROM fila')[0].n, 0);
  assert.equal((await vigia(true, 'A'.repeat(43))).status, 401); assert.equal((await vigia(true, '')).status, 401); assert.equal((await vigia(true, dono2, { endpoint: 'https://exemplo.com/x' })).status, 400); assert.equal((await vigia(true)).status, 200); await vigia(true);
  await erra('Antes de ligar'); assert.equal(disco.alarme, null, 'Erro que já existia não avisa');
  await erra('Falhou aqui @10:20'); assert.equal(disco.alarme, agora + MIN); await erra('Outro', 'dupla'); await erra('Falhou aqui @99:1'); await toca();
  assert.equal(recebidos.length, 1, 'Um aviso só, mesmo ligando duas vezes'); let n = (await abre(recebidos[0].body)).notification;
  assert.equal(n.title, '2 erros novos no app', 'O mesmo erro em outra linha do código não é novo'); assert.match(n.body, /Falhou aqui/); assert.deepEqual([n.data.go, n.tag], ['desenvolvedor', 'dono']); assert.equal(painel.sql('SELECT COUNT(*) n FROM fila')[0].n, 0);
  recebidos = []; await relata({ texto: 'O botão sumiu' }, '7.7.7.3'); await toca(); n = (await abre(recebidos[0].body)).notification; assert.equal(n.title, 'Relato novo'); assert.match(n.body, /O botão sumiu/);
  // De noite espera a manhã. Sem internet no serviço, tenta de novo.
  agora = Math.floor(agora / D) * D + 26.5 * 60 * MIN; await erra('De noite'); assert.equal(new Date(disco.alarme).toISOString().slice(11, 16), '11:00', '8h de Brasília'); assert.ok(disco.alarme - agora < 9 * 60 * MIN);
  recebidos = []; responde = () => 503; await toca(); assert.ok(disco.alarme > agora); responde = () => 201; await toca(); assert.equal(recebidos.length, 2); assert.equal(disco.alarme, null);
  // No máximo dez por dia: o resto espera o dia seguinte, tudo junto.
  agora += D; manha(); recebidos = []; for (let i = 0; i < 12; i++) { await erra('Novo ' + String.fromCharCode(65 + i)); if (recebidos.length < 10) await toca(); }
  assert.equal(recebidos.length, 10); await toca(); assert.equal(recebidos.length, 10); assert.ok(disco.alarme > agora + 12 * 60 * MIN); await toca(); assert.equal(recebidos.length, 11); assert.match((await abre(recebidos[10].body)).notification.title, /^2 erros/);
  // Desligar não pede senha; trocar a senha e desinstalar o app também desligam.
  const quantos = () => painel.sql('SELECT COUNT(*) n FROM vigia')[0].n; assert.equal((await vigia(false, '')).status, 200); assert.equal(quantos(), 0);
  await vigia(true); manha(); agora += D; await erra('Mais um'); responde = () => 410; await toca(); assert.equal(quantos(), 0); responde = () => 201;
  await vigia(true); await erra('Senha antiga'); env.SENHA_DONO = 'terceira senha comprida'; recebidos = []; await toca(); assert.equal(recebidos.length, 0); assert.equal(quantos(), 0);
}
console.log('Servidor de avisos: tudo certo');
