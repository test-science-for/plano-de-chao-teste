// Juiz do app: abre todas as telas no tamanho do celular e mede as regras do dono, sem opinião.
// Rodar com: npm run juiz            (todas as telas, 320, 360 e 412 px, claro e escuro, com os três cantos)
//            npm run juiz -- dupla   (só uma tela)
// Sai com código 1 se alguma regra foi quebrada. "aviso" não reprova: pede para olhar.
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const axe = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');

const root = fileURLToPath(new URL('.', import.meta.url)), KEY = 'plano-de-chao:data:v6';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (/[/\\]$/.test(p)) p += 'index.html';
  try { const b = await readFile(join(root, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(b) } catch { res.writeHead(404).end() }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const so = process.argv.slice(2);
const TELAS = ['plantao', 'lancamentos', 'rotas', 'tarefas', 'mais', 'dupla', 'usar', 'quadro', 'validades', 'relatorios', 'historico', 'fotos', 'backup', 'config', 'novidades', 'desenvolvedor', 'duplavoz'].filter(t => !so.length || so.includes(t));
const APARENCIAS = [
  { w: 360, theme: 'light', radius: 'medio', density: 'compacta' }, { w: 360, theme: 'dark', radius: 'medio', density: 'compacta' },
  { w: 320, theme: 'light', radius: 'medio', density: 'normal' }, { w: 412, theme: 'light', radius: 'redondo', density: 'compacta' }, { w: 412, theme: 'dark', radius: 'reto', density: 'normal' }
];
// O que quebra o uso reprova; o que depende de olho só avisa.
const achados = new Map();
const anota = (nivel, regra, tela, onde, ap) => {
  if (tela.endsWith(' (aberta)') && achados.has(regra + '|' + tela.slice(0, -9) + '|' + onde)) return; // já anotado com a tela fechada
  const k = regra + '|' + tela + '|' + onde, x = achados.get(k) || { nivel, regra, tela, onde, em: new Set() };
  x.em.add(`${ap.w}px ${ap.theme === 'dark' ? 'escuro' : 'claro'} cantos ${{ medio: 'Médios', redondo: 'Redondos', reto: 'Retos' }[ap.radius]}`); achados.set(k, x);
};

function medir() {
  const out = [], W = innerWidth, vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .05 };
  const nome = e => (e.id ? '#' + e.id : e.dataset?.action ? '[' + e.dataset.action + ']' : e.className ? '.' + String(e.className).trim().split(/\s+/).slice(0, 2).join('.') : e.tagName.toLowerCase()) + ' "' + (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 32) + '"';
  const area = [...document.querySelectorAll('#app *, .bottom-nav *, .topbar *, #modal-root *')].filter(vis);
  // 1. Nada sai da borda
  if (document.documentElement.scrollWidth > W + 1) out.push(['erro', 'Tela rola para o lado', document.documentElement.scrollWidth + ' px']);
  for (const e of area) { const r = e.getBoundingClientRect(); if ((r.right > W + 1 || r.left < -1) && !e.closest('.toolbar,svg,pre')) out.push(['erro', 'Sai da borda', nome(e)]) }
  // 2. Alvo de toque de 40 px (conta a etiqueta em volta da caixinha)
  for (const e of area.filter(e => e.matches('button,summary,select,a[href],input:not([type=hidden]):not([type=file])'))) {
    if (e.matches('.preset-row *')) { if (e.getBoundingClientRect().height < 36) out.push(['erro', 'Toque menor que 36 px no Lançar', nome(e)]); continue }
    if (e.matches('.compact-row .name-btn,.setting .switch')) continue; // a linha inteira recebe o toque
    const b = (e.matches('input[type=checkbox],input[type=radio]') && e.closest('label')) || e, r = b.getBoundingClientRect();
    if (Math.min(r.width, r.height) < 39.5) out.push(['erro', 'Toque menor que 40 px', nome(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)]);
  }
  // 3. Botões lado a lado: mesma largura e linha cheia. Botão sozinho: largura toda.
  for (const p of new Set(area.filter(e => e.matches('.button')).map(e => e.parentElement))) {
    if (!p.matches('.par2') && p.closest('.page-head,.sc-grid,.progline,.uso-row,.trash-list,.section-title,.preview-head,.perm-row,.crew-save,.stat-row')) continue;
    const bs = [...p.children].filter(e => e.matches('.button') && vis(e)), linhas = new Map();
    bs.forEach(b => { const y = Math.round(b.getBoundingClientRect().top / 8); linhas.set(y, [...(linhas.get(y) || []), b]) });
    const pr = p.getBoundingClientRect(), ps = getComputedStyle(p), dentro = pr.width - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight);
    for (const l of linhas.values()) {
      const ws = l.map(b => b.getBoundingClientRect().width);
      if (Math.max(...ws) - Math.min(...ws) > 2) out.push(['erro', 'Botões lado a lado com larguras diferentes', l.map(nome).join(' + ')]);
      const ocupa = l.at(-1).getBoundingClientRect().right - l[0].getBoundingClientRect().left;
      if (ocupa < dentro - 4) out.push(['erro', l.length > 1 ? 'Botões não preenchem a linha' : 'Botão sozinho não ocupa a largura toda', nome(l[0]) + ' ' + Math.round(ocupa) + ' de ' + Math.round(dentro) + ' px']);
    }
  }
  // 4. Letra mínima de 13 px e nada de estilo inline
  for (const e of area) {
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.9) out.push(['erro', 'Letra menor que 13 px', nome(e)]);
    if (e.getAttribute('style')) out.push(['aviso', 'Estilo inline', nome(e)]);
    if (e.tagName === 'SUMMARY' && /[▾▴▼▲]/.test(e.textContent + getComputedStyle(e, '::after').content)) out.push(['erro', 'Seta diferente do resto do app', nome(e)]);
  }
  // Nada encosta no de cima: texto, botão e campo com pelo menos 6 px de respiro
  for (const e of area.filter(e => e.matches('.button,.button-row,.mini,.report-grid,.form-row,.tour-dots,.seg'))) {
    const p = e.previousElementSibling; if (!p || !vis(p) || !(p.matches('.button,.mini,.report-grid,.tour-text,.set-sub,.setting,label:not(.rb-include)') || e.matches('.tour-dots'))) continue;
    const a = p.getBoundingClientRect(), b = e.getBoundingClientRect(), d = b.top - a.bottom; if (b.left < a.right && d > -2 && d < 6 && !(p.matches('.setting') && getComputedStyle(p).borderBottomWidth === '0px')) out.push(['erro', 'Encostado no de cima', nome(e) + ' ' + Math.round(d) + ' px']);
  }
  // Linha dupla entre caixas seguidas
  for (const e of area.filter(e => e.matches('.set-box+.set-box'))) if (parseFloat(getComputedStyle(e).borderTopWidth)) out.push(['erro', 'Linha dupla entre as caixas', nome(e)]);
  // Leitor de tela: botões só com ícone não podem ter todos o mesmo nome
  const mesmos = new Map(); for (const e of area.filter(e => e.matches('button[aria-label]') && !/[A-Za-zÀ-ú]{2}/.test(e.textContent))) { const n = e.getAttribute('aria-label'); mesmos.set(n, (mesmos.get(n) || 0) + 1) }
  for (const [n, q] of mesmos) if (q > 1) out.push(['erro', 'Botões diferentes com o mesmo nome no leitor de tela', n]);
  // 5. Limão é do que acontece agora e do botão principal (e do item marcado em Rotas e Tarefas): mede quanto da primeira tela está nele
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), cor = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return cv.getImageData(0, 0, 1, 1).data };
  // Exemplo dentro do campo vazio: o axe não mede. Contraste de pelo menos 4,5
  const luz = c => { const [r, g, b] = [...cor(c)].slice(0, 3).map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b };
  for (const e of area.filter(e => e.placeholder && !e.value)) { const [a, b] = [luz(getComputedStyle(e, '::placeholder').color), luz(getComputedStyle(e).backgroundColor)].sort((x, y) => y - x), k = (a + .05) / (b + .05); if (k < 4.5) out.push(['erro', 'Exemplo do campo apagado', nome(e) + ' ' + k.toFixed(1)]) }
  let lim = 0, tot = 0; const H = innerHeight - 74;
  for (let y = 70; y < H; y += 12) for (let x = 6; x < W; x += 12) {
    let e = document.elementFromPoint(x, y); tot++;
    while (e) { if (e.matches('.is-done') && !e.closest('#check-box')) break; const c = cor(getComputedStyle(e).backgroundColor); if (c[3] > 40) { const [r, g, b] = c; if (g - b > 14 && g > r && g > 60) lim++; break } e = e.parentElement }
  }
  const pc = Math.round(lim / tot * 100); if (pc > 14) out.push(['erro', 'Limão demais', pc + '% da tela']);
  const jan = document.querySelector('#modal-root .modal'), prim = area.filter(e => (!jan || jan.contains(e)) && e.matches('.button.primary') && e.getBoundingClientRect().top < innerHeight); if (prim.length > 1) out.push(['aviso', 'Mais de um botão principal à vista', prim.map(nome).join(' + ')]);
  return out;
}

const browser = await chromium.launch(), dia = n => { const d = new Date(Date.now() + n * 864e5); return [d.getDate(), d.getMonth() + 1, d.getFullYear() % 100].map(x => String(x).padStart(2, '0')).join('/') };
await Promise.all(APARENCIAS.map(async ap => {
  const ctx = await browser.newContext({ viewport: { width: ap.w, height: 780 }, serviceWorkers: 'block', bypassCSP: true, reducedMotion: 'reduce' }), page = await ctx.newPage(), erros = [];
  page.on('pageerror', e => erros.push(e.message)); page.on('dialog', d => { anota('erro', 'Janela do navegador em vez do aviso do app', '-', d.message().slice(0, 40), ap); d.dismiss() });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); // medir não fala com o servidor de verdade
  await page.goto(url); await page.locator('.modal [data-action="close"]').click(); await page.locator('[data-action="start-shift"]').click();
  // Dados de um turno no meio: datas longe, perto e vencidas, itens marcados, lançamento e plantão antigo
  await page.evaluate(([k, a, dts]) => {
    const s = JSON.parse(localStorage.getItem(k)); Object.assign(s.settings, a, { dev: true, proximo: a.w < 400 });
    Object.values(s.checks).forEach(l => l.forEach((x, i) => { if (i % 7 !== 3) { x.date = i === 1 ? dts[1] : i === 5 ? dts[2] : dts[0]; x.done = true } }));
    s.routes.slice(0, 40).forEach((r, i) => { if (i % 3 === 0) r.checkedBy = [s.currentShiftId] });
    s.shifts.push({ ...s.shifts[0], id: 'antigo', date: '2026-01-05', createdAt: '2026-01-05T08:00:00.000Z' }); s.settings.lastBackup = null;
    localStorage.setItem(k, JSON.stringify(s));
  }, [KEY, { theme: ap.theme, radius: ap.radius, density: ap.density }, [dia(200), dia(9), dia(-3)]]);
  await page.reload(); await page.waitForTimeout(300); await page.evaluate(axe);
  const julga = async nome => {
    for (const [n, r, o] of await page.evaluate(medir)) anota(n, r, nome, o, ap);
    const v = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag22aa'], rules: { 'meta-viewport': { enabled: false }, 'target-size': { enabled: false } } }).then(r => r.violations.map(v => [v.id, v.help, v.nodes.slice(0, 4).map(n => n.target.join(' '))])));
    for (const [id, help, alvos] of v) for (const t of alvos) anota('erro', 'Acessibilidade: ' + (id === 'color-contrast' ? 'letra com pouco contraste' : help), nome, t.slice(0, 70), ap);
  };
  for (const t of TELAS) {
    await page.evaluate(v => { document.querySelector('#modal-root').innerHTML = ''; go(v) }, t); await page.waitForTimeout(60);
    await julga(t);
    // De novo com as caixas abertas: é onde os botões tronchos se escondem
    await page.evaluate(() => document.querySelectorAll('#app details').forEach(d => { d.open = true })); await page.waitForTimeout(40); await julga(t + ' (aberta)');
  }
  // Janelas que sobem de baixo
  const copia = { em: Date.now(), nome: 'Moto g34 5G', plantoes: 187, tarefas: 33 };
  for (const [n, v, abre, dado] of [['janela Editar plantão', 'plantao', '#app [data-action="edit-shift"]'], ['pico das áreas', 'plantao', () => { modal('Novo plantão', shiftForm()); document.querySelector('.modal [data-action="peak-pick"]').click() }], ['janela Histórico', 'historico', '[data-action="hist-open"]'], ['janela Salvar rodada', 'rotas', '[data-action="clear-rounds"]'], ['janela Relatar', 'mais', '[data-action="open-feedback"]'], ['janela Apagar dados', 'backup', '[data-action="wipe-ask"]'],
    ['janela Excluídos', 'backup', () => { trashIt({ id: 'z1', name: 'Conferir a geladeira e a câmara de congelados', categories: ['Cozinha'] }, 'task'); trashIt({ id: 'z2', date: '2026-01-04' }, 'shift'); excluidos() }],
    ['janela Cópias no servidor', 'backup', c => { cpAberta = { l: [1, 2, 3].map(id => ({ ...c, id, em: c.em - id * 864e5 })) }; cpLista() }, copia],
    ['backup com a cópia ligada', 'backup', c => { cpPoe({ mestre: 'x', cred: 'x', celular: 'x', em: c.em, peso: 63000 }); render(); document.querySelectorAll('#app details').forEach(d => { d.open = true }) }, copia]]) {
    if (so.length && !so.includes(v)) continue;
    await page.evaluate(v => { document.querySelector('#modal-root').innerHTML = ''; go(v) }, v);
    if (typeof abre === 'function') await page.evaluate(abre, dado);
    else { const b = page.locator(abre).first(); if (!await b.count()) { anota('aviso', 'Não achei o botão para abrir', n, abre, ap); continue } await b.evaluate(e => e.click()) }
    await page.waitForTimeout(80); await julga(n);
  }
  erros.forEach(e => anota('erro', 'Erro de JavaScript', '-', e, ap)); await ctx.close();
}));
await browser.close(); server.close();
for (const f of [...(await readdir(join(root, 'js'))).map(f => 'js/' + f), 'uso.js']) { const s = await readFile(join(root, f), 'utf8'), m = s.match(/(?<![\w.])(confirm|alert)\(/g); if (m) anota('erro', 'Janela do navegador em vez do aviso do app', f, m.length + ' no código', APARENCIAS[0]) }

const lista = [...achados.values()].sort((a, b) => a.nivel.localeCompare(b.nivel) * -1 || a.regra.localeCompare(b.regra)), nErro = lista.filter(x => x.nivel === 'erro').length;
let regra = ''; for (const x of lista) { if (x.regra !== regra) { regra = x.regra; console.log(`\n${x.nivel === 'erro' ? 'REPROVA' : 'olhar  '} ${regra}`) } console.log(`   ${x.tela}: ${x.onde}${x.em.size < APARENCIAS.length ? '  [' + [...x.em].join(', ') + ']' : ''}`) }
console.log(`\nJuiz: ${nErro ? nErro + ' reprovações' : 'aprovado'}, ${lista.length - nErro} para olhar.`);
process.exit(nErro ? 1 : 0);
