// Teste do servidor de avisos sem precisar da Cloudflare: finge o armazenamento e o serviço de avisos do celular. Uso: node servidor/teste.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (e, c, n) => e === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}', shortCircuit: true } : n(e, c) });
const { default: servidor, Celular, Cofre } = await import('./index.js');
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
  const storage = { alarme: null, m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, deleteAll: async () => m.clear(), setAlarm: async t => { storage.alarme = t; }, deleteAlarm: async () => { storage.alarme = null; } };
  return { storage, blockConcurrencyWhile: f => fila = fila.then(f, f) };
}
const env = { APP }, espaco = Classe => { const l = new Map(); return { l, getByName: n => { if (!l.has(n)) l.set(n, new Classe(gaveta(), env)); return l.get(n); } }; };
env.CELULAR = espaco(Celular); env.COFRE = espaco(Cofre);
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
assert.equal((await pede('/avisos', 'x'.repeat(9000))).status, 413);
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
console.log('Servidor de avisos: tudo certo');
