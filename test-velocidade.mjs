// Velocidade: o app desta pasta ficou mais pesado para abrir do que o de antes? Uso: npm run test:velocidade (outra base: BASE=commit)
// Compara o que o celular baixa e o tempo até a primeira tela, num celular lento com 2 meses de uso. As duas versões abrem alternadas na mesma máquina, porque a pressa dela muda de um dia para o outro.
import { appendFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { git, numero, servidor, versao } from './test-servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const VEZES = +(process.env.VEZES || 15);
// Limites para avisar: 10% a mais para baixar, ou 25% e um décimo de segundo a mais para abrir. Menos que isso a pessoa não percebe, e a medida oscila.
const MAIS_PESO = 1.1, MAIS_TEMPO = 1.25, MIN_MS = 100;
// No GitHub, o primeiro pai do commit testado é o main; na pasta de trabalho, o ponto em que a branch saiu dele.
const base = process.env.BASE || String(await git(...(process.env.GITHUB_ACTIONS ? ['rev-parse', 'HEAD^1'] : ['merge-base', 'HEAD', 'origin/main']))).trim();
const lados = [{ nome: 'antes', le: versao(base) }, { nome: 'agora', le: versao() }];

// O que o celular baixa para ter o app inteiro, comprimido como o GitHub Pages manda.
async function peso(le) {
  const lista = /const SHELL\s*=\s*\[([^\]]*)\]/.exec(await le('sw.js'))[1], pesos = {};
  for (const [, u] of lista.matchAll(/'([^']+)'/g)) { const f = u.replace(/\?.*/, '').replace(/^\.\//, '') || 'index.html'; pesos[f] ??= gzipSync(await le(f)).length; }
  return pesos;
}
const browser = await chromium.launch();
async function abre(lado, dados) {
  const ctx = await browser.newContext({ viewport: { width: 411, height: 822 }, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
  await ctx.addInitScript(d => {
    localStorage.setItem('pdc-tour-visto', '1'); localStorage.setItem('plano-install-dismissed', '1'); if (d) localStorage.setItem('plano-de-chao:data:v6', d);
    // A primeira tela está pronta quando o conteúdo entrou na página e foi desenhado.
    const olha = () => { if (document.querySelector('#app')?.children.length) requestAnimationFrame(() => setTimeout(() => { window.prontoEm = performance.now(); })); else requestAnimationFrame(olha); }; olha();
  }, dados);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  if (dados) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(lado.ar.url);
  await page.waitForFunction(() => window.prontoEm && typeof state === 'object');
  return { ctx, page, ms: await page.evaluate(() => window.prontoEm) };
}
const meio = l => [...l].sort((a, b) => a - b)[l.length >> 1];
for (const l of lados) { l.ar = await servidor(l.le); l.pesos = await peso(l.le); l.total = Object.values(l.pesos).reduce((a, b) => a + b, 0); l.v = await numero(l.le); l.ms = []; }
const [antes, agora] = lados;

// 2 meses de uso, escritos pela versão de antes, como acontece no celular de verdade.
const { ctx, page } = await abre(antes);
await page.waitForFunction(() => state.settings.padraoLoja);
const dados = await page.evaluate(() => {
  const DIA = 864e5, ids = Array.from({ length: 60 }, (_, n) => 'plantao-' + n);
  state.shifts = ids.map((id, n) => { const d = new Date(Date.now() - (59 - n) * DIA); return { id, date: d.toISOString().slice(0, 10), period: n % 2 ? 'noite' : 'dia', areas: { Cozinha: 'Ana', Drive: 'Beto' }, createdAt: d.toISOString() }; });
  state.currentShiftId = ids.at(-1);
  for (const r of state.routes) r.checkedBy = [...ids];
  for (const t of state.tasks) t.doneBy = [...ids];
  for (let i = 0; i < 600; i++) state.logs.push({ id: 'lote-' + i, shiftId: ids[i % 60], type: 'Breaks', items: [{ product: 'Produto ' + i % 40, qty: 1 + i % 5 }], dashboard: false, at: state.shifts[i % 60].createdAt });
  return JSON.stringify(state);
});
await ctx.close();

for (let i = -1; i < VEZES; i++) for (const l of i % 2 ? lados : [agora, antes]) { const x = await abre(l, dados); if (i >= 0) l.ms.push(x.ms); await x.ctx.close(); } // a primeira de cada só esquenta
await browser.close();
for (const l of lados) l.ar.fecha();

const seg = ms => (ms / 1000).toFixed(2).replace('.', ',') + ' s', kb = b => Math.round(b / 1024) + ' KB', ta = meio(antes.ms), tn = meio(agora.ms), dif = (a, b) => (b >= a ? '+' : '−') + Math.abs(Math.round((b / a - 1) * 100)) + '%';
const cresceu = Object.keys(agora.pesos).map(f => [f, agora.pesos[f] - (antes.pesos[f] || 0)]).filter(x => x[1] > 512).sort((a, b) => b[1] - a[1]).slice(0, 5);
const avisos = [];
if (agora.total > antes.total * MAIS_PESO) avisos.push('O app ficou mais pesado para baixar: ' + kb(antes.total) + ' para ' + kb(agora.total) + '.');
if (tn > ta * MAIS_TEMPO && tn - ta > MIN_MS) avisos.push('O app ficou mais lento para abrir: ' + seg(ta) + ' para ' + seg(tn) + '.');
console.log(`Velocidade, ${antes.v.nome} e ${agora.v.nome}, celular lento com 2 meses de uso:
  para baixar: antes ${kb(antes.total)}, agora ${kb(agora.total)} (${dif(antes.total, agora.total)})
  para abrir:  antes ${seg(ta)}, agora ${seg(tn)} (${dif(ta, tn)})${cresceu.length ? '\n  o que cresceu: ' + cresceu.map(([f, b]) => f + ' +' + (b / 1024).toFixed(1).replace('.', ',') + ' KB').join(', ') : ''}
${avisos.length ? avisos.map(a => '  FALHOU  ' + a).join('\n') : '  ok  Não ficou mais pesado para abrir.'}`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `## ${avisos.length ? avisos.join(' ') : 'O app não ficou mais pesado para abrir'}\n\n| | Antes (${antes.v.nome}) | Agora (${agora.v.nome}) | |\n|---|---|---|---|\n| Para baixar | ${kb(antes.total)} | ${kb(agora.total)} | ${dif(antes.total, agora.total)} |\n| Para abrir, num celular lento com 2 meses de uso | ${seg(ta)} | ${seg(tn)} | ${dif(ta, tn)} |\n`);
process.exit(avisos.length ? 1 : 0);
