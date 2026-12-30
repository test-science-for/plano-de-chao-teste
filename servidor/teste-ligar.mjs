// Teste do servidor da ligação entre dois celulares. Uso: node servidor/teste-ligar.mjs
import assert from 'node:assert/strict';
import { nuvem } from './falso.mjs';
const { env, pede } = nuvem();
let agora = Date.UTC(2026, 11, 24, 18); Date.now = () => agora;
const fala = async (c, d, ...x) => { const r = await pede('/ligar/' + c, d, ...x); return { status: r.status, ...await r.json() } };
const H = 'h'.repeat(43), PA = 'A'.repeat(87), PB = 'B'.repeat(87), S = 's'.repeat(43), X = 'x'.repeat(43);

// Código: um celular só, chave que não troca no meio, e some em 5 minutos.
let c = await fala('codigo', { h: H });
assert.match(c.codigo, /^\d{6}$/);
assert.equal((await fala('codigo', { h: H }, 'https://outro.com')).status, 403, 'Só o app');
assert.equal((await fala('codigo', { h: 'x' })).status, 400);
const um = m => fala('passo', { codigo: c.codigo, bilhete: c.bilhete, ...m });
assert.equal((await um({ pub: PA })).pub, null, 'Não mostra a chave antes de alguém entrar');
const b = await fala('entrar', { codigo: c.codigo, pub: PB, nome: '<b>' }), dois = m => fala('passo', { codigo: c.codigo, bilhete: b.bilhete, ...m });
assert.equal(b.h, H); assert.equal((await dois({})).pub, null, 'A primeira chave dita antes da hora não valeu');
assert.equal((await fala('entrar', { codigo: c.codigo, pub: PB, nome: 'iPhone' })).status, 404, 'O código serve uma vez só');
let r = await um({}); assert.equal(r.pub, PB); assert.equal(r.nome, 'Android', 'Só dois nomes possíveis');
await um({ pub: PA }); await um({ pub: PB }); assert.equal((await dois({})).pub, PA, 'Chave dita não muda');
await dois({ pacote: 'z'.repeat(40) }); assert.equal((await dois({})).pacote, null, 'Só quem mostrou o código manda a chave');
await um({ pacote: 'y'.repeat(40) }); assert.equal((await dois({})).pacote, 'y'.repeat(40));
assert.equal((await fala('passo', { codigo: c.codigo, bilhete: 'q'.repeat(32) })).status, 404);
agora += 6 * 6e4; assert.equal((await um({})).status, 404, 'Venceu');
const conv = env.CONVITE.l.get(c.codigo); await conv.alarm(); assert.equal(conv.ctx.storage.m.size, 0, 'Não sobra nada');
c = await fala('codigo', { h: H }); await um({ nao: true }); assert.equal((await fala('entrar', { codigo: c.codigo, pub: PB })).status, 404, 'Cancelado não aceita ninguém');
let barrado = 0; for (let i = 0; i < 15; i++) if ((await fala('entrar', { codigo: '000000', pub: PB }, undefined, '9.9.9.9')).status === 429) barrado++;
assert.equal(barrado, 5, 'Dez tentativas em 10 minutos');

// Sala: só com a senha, só aceita de quem leu tudo, e apaga ao desligar.
const n = i => String(i).padStart(22, 'n'), troca = (desde, muda = [], senha = S) => fala('troca', { sala: X, senha, desde, muda });
assert.equal((await troca(0)).status, 404, 'Sala que não existe'); assert.equal(env.SALA.l.get(X).ctx.storage.m.size, 0, 'E não cria nada');
assert.equal((await fala('sala', { sala: X, senha: S })).status, 200); assert.equal((await fala('sala', { sala: X, senha: S })).status, 409);
assert.equal((await troca(0, [], 'e'.repeat(43))).status, 404, 'Senha errada');
assert.deepEqual(await troca(0, [[n(1), 'aa'], [n(2), 'bb']]), { status: 200, ok: true, vez: 1 });
r = await troca(0, [[n(1), 'velho']]); assert.equal(r.ok, false); assert.deepEqual(r.novos, [[n(1), 'aa'], [n(2), 'bb']], 'Atrasado recebe antes de mandar');
await troca(1, [[n(1), 'cc']]); assert.deepEqual((await troca(1)).novos, [[n(1), 'cc']], 'Só o que mudou, só a última versão');
const [p, q] = await Promise.all([troca(2, [[n(3), 'p']]), troca(2, [[n(3), 'q']])]); assert.deepEqual([p.ok, q.ok].sort(), [false, true], 'Dois ao mesmo tempo: um espera, qualquer que chegue primeiro');
for (const ruim of [[['x', 'a']], [[n(1), '<a>']], [[n(1)]], Array(101).fill([n(1), 'a']), 'x']) assert.equal((await troca(3, ruim)).status, 400);
const grande = 'g'.repeat(19e4); let vez = 3; for (let i = 0; i < 6; i++) vez = (await troca(vez, [[n(10 + i), grande]])).vez;
let desde = 0, paginas = 0; const vistos = new Set(); for (;;) { const x = await troca(desde); if (x.ok) break; paginas++; desde = x.vez; x.novos.forEach(l => vistos.add(l[0])) }
assert.ok(paginas > 1, 'Muita coisa vem em partes'); assert.equal(vistos.size, 9, 'E nada fica para trás');
assert.ok([400, 413].includes((await pede('/ligar/troca', 'x'.repeat(8e5))).status), 'Grande demais');
await fala('sair', { sala: X, senha: 'e'.repeat(43) }); assert.equal((await troca(desde)).status, 200, 'Só quem tem a senha desliga');
await fala('sair', { sala: X, senha: S }); assert.equal((await troca(0)).status, 404); assert.equal(env.SALA.l.get(X).ctx.storage.m.size, 0, 'Desligou, apagou');
let salas = 0; for (let i = 0; i < 70; i++) if ((await fala('sala', { sala: String(i).padStart(43, 'k'), senha: S })).status === 200) salas++;
assert.equal(salas, 58, 'Limite de salas por dia');
console.log('Servidor da ligação: tudo certo');
