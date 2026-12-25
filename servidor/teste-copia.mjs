// Teste do servidor da cópia trancada. Uso: node servidor/teste-copia.mjs
import assert from 'node:assert/strict';
import { nuvem, ORIGEM } from './falso.mjs';
const { env, pede } = nuvem();
const HORA = 36e5, DIA = 24 * HORA;
let agora = Date.UTC(2026, 11, 24, 18); Date.now = () => agora; // 15h na loja
env.SENHA_DONO = 'uma senha bem comprida';
const dono = { Authorization: 'Bearer ' + (await (await pede('/dono', { senha: env.SENHA_DONO })).json()).chave };
const fala = async (c, d, { cab, ip, origem } = {}) => { const r = await pede('/copia/' + c, d, origem, ip, cab); return { status: r.status, ...await r.json() } };
const A = 'a'.repeat(43), S = 's'.repeat(43), MOTO = 'm'.repeat(22), IPHONE = 'i'.repeat(22);
const leva = (m = {}) => ({ copia: A, senha: S, celular: MOTO, vez: agora, rotulo: 'r'.repeat(60), corpo: 'corpo1', ...m });
const guarda = (m, x) => fala('guardar', leva(m), x), lista = async (m = {}) => (await fala('listar', { copia: A, senha: S, ...m })).copias;
const dentro = nome => env.COPIA.l.get(nome).ctx.storage;

// Nasce só quando o celular diz que acabou de ligar. Sem isso não sobra nada, nem com a chave do dono.
assert.equal((await guarda({ nova: true }, { origem: 'https://outro.com' })).status, 403, 'Só o app');
for (const cab of [{}, dono]) assert.equal((await guarda({}, { cab })).status, 410, 'Não nasce se o celular não disse que é nova');
assert.equal(dentro(A).m.size, 0, 'E não fica nada guardado'); assert.equal(dentro(A).alarme, null);
assert.equal((await fala('listar', { copia: A, senha: S })).status, 410, 'Cópia que não existe');
for (const ruim of [{ copia: 'x' }, { senha: 1 }, { celular: 'curto' }, { vez: 'hoje' }, { vez: 1.5 }, { rotulo: '<b>' }, { rotulo: 'r'.repeat(1001) }, { corpo: '' }, { corpo: '{"tarefas":1}' }]) assert.equal((await guarda(ruim)).status, 400, 'Formato: ' + JSON.stringify(ruim).slice(0, 40));
assert.equal((await guarda({ nova: true })).status, 200, 'Qualquer pessoa liga, sem a senha do dono'); assert.equal((await guarda({ nova: true })).status, 200, 'A resposta se perdeu e o celular mandou de novo');

// Depois de nascer, vale a senha da cópia.
const E = { senha: 'e'.repeat(43) };
assert.equal((await guarda({ corpo: 'corpo2' })).status, 200, 'Continua guardando');
for (const [c, d] of [['guardar', leva(E)], ['guardar', leva(E), { cab: dono }], ['listar', { copia: A, ...E }], ['trazer', { copia: A, ...E, id: 1 }], ['apagar', { copia: A, ...E, celular: MOTO }]]) assert.equal((await fala(c, d)).status, 410, 'Senha errada em ' + c);
assert.equal((await fala('guardar', leva({ ...E, nova: true }), { cab: dono })).status, 410, 'Nem o dono entra sem a senha da cópia');

// Uma por dia da loja, que vira às 5h. A do mesmo dia troca a anterior.
let l = await lista(); assert.equal(l.length, 1, 'Mesmo dia, uma cópia só');
assert.deepEqual(l[0], { id: l[0].id, celular: MOTO, em: agora, vez: agora, rotulo: 'r'.repeat(60), tamanho: 6 }, 'A lista não traz o corpo');
assert.equal((await fala('trazer', { copia: A, senha: S, id: l[0].id })).corpo, 'corpo2', 'Vale a última');
agora = Date.UTC(2026, 11, 25, 7, 59); await guarda({ corpo: 'corpo3' }); assert.equal((await lista()).length, 1, '4h59 ainda é o dia anterior');
agora = Date.UTC(2026, 11, 25, 8); await guarda({ corpo: 'corpo4' }); l = await lista();
assert.deepEqual(l.map(x => x.em), [agora, agora - 6e4], 'Às 5h começa outra, e a mais nova vem primeiro');
const t = await fala('trazer', { copia: A, senha: S, id: l[1].id }); assert.deepEqual(t, { status: 200, celular: MOTO, vez: agora - 6e4, corpo: 'corpo3' });
for (const id of [999, 'x', null]) assert.ok([400, 410].includes((await fala('trazer', { copia: A, senha: S, id })).status));

// Ficam os 3 últimos dias de cada celular, e 5 celulares.
for (let i = 5; i < 9; i++) { agora += DIA; await guarda({ corpo: 'corpo' + i }) }
l = await lista(); assert.equal(l.length, 3, 'Três dias'); assert.equal((await fala('trazer', { copia: A, senha: S, id: l[2].id })).corpo, 'corpo6');
await guarda({ celular: IPHONE, corpo: 'doiphone' }); assert.equal((await lista()).length, 4, 'Cada celular tem as suas');
for (let i = 0; i < 4; i++) { agora += HORA; await guarda({ celular: String(i).repeat(22) }) }
l = await lista(); assert.equal(new Set(l.map(x => x.celular)).size, 5); assert.ok(!l.some(x => x.celular === MOTO), 'O sexto celular tira o mais parado');

// Prazo: 180 dias parada some tudo, e cópia velha de celular que sumiu não fica para sempre.
assert.equal(dentro(A).alarme, agora + 180 * DIA);
agora += 100 * DIA; await guarda({ celular: IPHONE }); agora += 90 * DIA; await guarda({ celular: IPHONE });
assert.deepEqual([...new Set((await lista()).map(x => x.celular))], [IPHONE], 'Cópia com mais de 180 dias sai');
assert.equal(dentro(A).alarme, agora + 180 * DIA, 'Usou, o prazo recomeça');

// Apagar uma só: some aquela e ficam as outras. Sem nenhuma, o lugar continua aberto, para o celular que está ligado seguir guardando nele.
await guarda({ corpo: 'velha' }); agora += DIA; await guarda({ corpo: 'nova' }); l = await lista(); assert.equal(l.length, 4);
const velha = l.find(x => x.celular === MOTO && x.em < agora), tira = (id, m) => fala('apagar', { copia: A, senha: S, id, ...m });
for (const ruim of ['x', '1', 1.5, null]) assert.equal((await tira(ruim)).status, 400, 'Qual cópia? ' + ruim);
assert.equal((await tira(velha.id, E)).status, 410, 'Só com a senha da cópia'); assert.equal((await lista()).length, 4);
assert.deepEqual(await tira(velha.id), { status: 200, vazia: false }); l = l.filter(x => x !== velha); assert.deepEqual(await lista(), l, 'Sai só a escolhida');
assert.deepEqual(await tira(velha.id), { status: 200, vazia: false }); assert.deepEqual(await lista(), l, 'O toque repetido não leva outra junto');
for (const x of l) assert.deepEqual(await tira(x.id), { status: 200, vazia: x === l.at(-1) }, 'O app fica sabendo qual era a última');
assert.deepEqual(await lista(), []); assert.equal((await guarda({ corpo: 'depois' })).status, 200, 'O celular ligado continua guardando'); await guarda({ celular: IPHONE });

// Desligar apaga só as deste celular. Sem nenhuma, a cópia deixa de existir.
await guarda({ corpo: 'voltou' }); assert.equal((await fala('apagar', { copia: A, senha: S, celular: IPHONE })).vazia, false);
assert.deepEqual((await lista()).map(x => x.celular), [MOTO]);
assert.equal((await fala('apagar', { copia: A, senha: S, celular: MOTO })).vazia, true);
assert.equal(dentro(A).m.size, 0, 'Desligou, apagou'); assert.equal(dentro(A).alarme, null);
assert.equal((await fala('listar', { copia: A, senha: S })).status, 410); assert.equal((await guarda()).status, 410, 'Apagada não renasce sozinha');
// Ou de uma vez só, com as dos outros celulares.
await guarda({ nova: true }); await guarda({ celular: IPHONE }); for (const ruim of [{}, { tudo: 1 }, { celular: 'x' }]) assert.equal((await fala('apagar', { copia: A, senha: S, ...ruim })).status, 400);
assert.equal((await lista()).length, 2); assert.equal((await fala('apagar', { copia: A, senha: S, tudo: true })).vazia, true); assert.equal(dentro(A).m.size, 0);
await guarda({ nova: true }); await env.COPIA.l.get(A).alarm(); assert.equal(dentro(A).m.size, 0, 'Venceu, apagou');

// Tamanho e gasto do dia.
assert.equal((await guarda({ nova: true, corpo: 'g'.repeat(14e5) })).status, 200, 'Cópia grande cabe');
assert.ok([400, 413].includes((await guarda({ corpo: 'g'.repeat(16e5) })).status), 'Grande demais');
agora += DIA; let foi = 0; for (let i = 0; i < 430; i++) if ((await guarda({}, { ip: '7.7.7.7' })).status === 200) foi++;
assert.equal(foi, 400, 'Limite por lugar'); assert.equal((await guarda({}, { ip: '8.8.8.8' })).status, 200, 'Outro lugar continua');
// Cópia grande gasta mais do limite: ninguém enche o espaço grátis, que é um só para tudo, com poucos pedidos.
agora += DIA; const enche = async ip => { let n = 0; while (n < 40 && (await guarda({ corpo: 'g'.repeat(14e5) }, { ip })).status === 200) n++; return n };
const painel = env.PAINEL.getByName('painel'), fila = async () => (await painel.sql('SELECT texto FROM fila')).map(x => x.texto); await painel.sql("INSERT INTO vigia VALUES ('dono','{}','x',1)");
assert.equal(await enche('7.7.7.7'), 28, 'Uns 40 MB por lugar'); assert.equal((await guarda({}, { ip: '8.8.8.8' })).status, 200, 'Outro lugar continua'); assert.deepEqual(await fila(), [], 'Um lugar só não incomoda o dono');
let todos = 28; for (let i = 0; i < 20; i++) todos += await enche('9.9.9.' + i); assert.equal(todos, 285, 'Uns 400 MB por dia no total');
for (const ip of ['5.5.5.5', '6.6.6.6']) assert.equal((await guarda({ corpo: 'g'.repeat(14e5) }, { ip })).status, 429, 'Acabou para todos');
assert.deepEqual(await fila(), ['Cópia no servidor: acabou o limite de hoje'], 'O dono fica sabendo, uma vez só'); agora += DIA; assert.equal((await guarda({}, { ip: '5.5.5.5' })).status, 200, 'E volta no dia seguinte');
assert.equal((await fetch0('OPTIONS', '/copia/guardar')).status, 204);
async function fetch0(method, caminho) { const { default: s } = await import('./index.js'); return s.fetch(new Request('https://s.dev' + caminho, { method, headers: { Origin: ORIGEM } }), env) }
console.log('Servidor da cópia: tudo certo');
