// Toques ao acaso: milhares de toques sem ordem no app inteiro, com o Voltar do celular e a seta do topo no meio.
// Confere a cada passo: nenhum erro, a janela fecha com o Voltar, nenhuma pergunta fica presa e cada Voltar leva para a tela de antes.
// Uso: npm run test:acaso. Cada caminho tem um número; para refazer só um: SEMENTE=3 npm run test:acaso
import { createRequire } from 'node:module';
import { numero, servidor, versao } from './test-servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const PASSOS = +(process.env.PASSOS || 500), JUNTOS = 4;
// Hora em que cada caminho começa: de dia, no pico, perto da meia-noite e perto das 5h, quando o dia da loja vira.
const HORAS = ['09:10', '12:05', '23:57', '04:57'], IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
const caminhos = process.env.SEMENTE ? [+process.env.SEMENTE] : [1, 2, 3, 4, 5, 6, 7, 8];
const ar = await servidor(versao()), browser = await chromium.launch();

async function anda(semente) {
  const iphone = semente % 4 === 0, hora = HORAS[(semente - 1) % 4], ruins = [], feitos = [];
  const ctx = await browser.newContext({ viewport: { width: 411, height: 822 }, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'], ...(iphone ? { userAgent: IPHONE } : {}) });
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({ time: new Date('2026-12-15T' + hora + ':00-03:00') });
  page.on('pageerror', e => ruins.push('erro na página: ' + e.message));
  page.on('dialog', d => { ruins.push('janela do navegador: ' + d.message()); d.dismiss().catch(() => {}); });
  page.on('download', d => d.cancel().catch(() => {}));
  page.on('popup', p => p.close().catch(() => {}));
  await page.addInitScript(() => {
    localStorage.setItem('pdc-tour-visto', '1'); localStorage.setItem('plano-install-dismissed', '1'); navigator.share = async () => {}; navigator.canShare = () => true;
    // A lista de telas por onde passou, para saber aonde cada Voltar tem de chegar. `testeIndo` conta o Voltar que ainda não chegou.
    const H = History.prototype, P = H.pushState, R = H.replaceState, B = H.back, fila = []; let nela = 0; window.testeIndo = 0;
    H.pushState = function (s, t, u) { fila.length = nela + 1; fila[++nela] = s?.v; return P.call(this, { ...s, i: nela }, t, u); };
    H.replaceState = function (s, t, u) { fila[nela] = s?.v; return R.call(this, { ...s, i: nela }, t, u); };
    H.back = function () { if (nela > 0) window.testeIndo++; return B.call(this); };
    addEventListener('popstate', e => { nela = e.state?.i ?? 0; window.testeIndo = 0; }, true);
    window.testeTela = () => { const m = document.querySelector('#modal-root'); return { view, janela: m.querySelector('h2')?.textContent || (m.innerHTML ? 'outra' : ''), h: history.state, pergunta: !!askRes, seta: !!document.querySelector('[data-action="voltar"]')?.checkVisibility(), antes: fila.slice(0, nela).reverse().find(v => v !== view) }; };
  });
  let toques = 0, voltas = 0, r = semente * 7919;
  const sorte = n => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; };
  const assenta = async () => { await page.waitForTimeout(20); await page.waitForFunction(() => !window.testeIndo, null, { timeout: 3000 }).catch(() => ruins.push('um Voltar não chegou a lugar nenhum')); };
  const foto = () => page.evaluate(() => testeTela());
  try {
    await page.goto(ar.url);
    await page.waitForFunction(() => state.settings.padraoLoja);
    await page.evaluate(() => { document.querySelector('#modal-root').innerHTML = ''; state.settings.dev = true; save(); render(); });
    for (let i = 0; i < PASSOS && !ruins.length; i++) {
      const a = await foto(), dado = sorte(100);
      if (dado < 28 && a.h && (a.janela || a.antes) || dado >= 90 && a.seta && !a.janela) {
        const seta = dado >= 90, quer = a.janela ? a.view : seta && !a.h.de ? { quadro: 'dupla', duplavoz: 'desenvolvedor' }[a.view] || 'mais' : a.antes ?? a.view;
        await page.evaluate(s => { if (s) document.querySelector('[data-action="voltar"]').click(); else setTimeout(() => history.back()); }, seta);
        // Espera chegar aonde devia; se não chegar em 2 segundos, é defeito.
        const chegou = await page.waitForFunction(([quer, janela]) => { const d = testeTela(); return d.view === quer && !(janela && d.janela === janela); }, [quer, a.janela], { timeout: 2000 }).then(() => true, () => false);
        await assenta(); voltas++; feitos.push(seta ? 'SETA' : 'VOLTAR');
        const d = await foto();
        if (a.janela && d.janela === a.janela) ruins.push('a janela "' + a.janela + '" não fechou com o Voltar');
        else if (!chegou || d.view !== quer) ruins.push((seta ? 'a seta' : 'o Voltar') + ' levou de ' + a.view + ' para ' + d.view + ', era para ser ' + quer);
      } else {
        feitos.push(await page.evaluate(n => {
          // Fora: apagar tudo, instalar, atualizar e o que precisa do servidor ou do microfone.
          const FORA = /^(voltar$|wipe-do|install-app|dismiss-install|apply-update|perm-act|cp-liga|cp-traz|ri-|voz-|lig-)/, raiz = document.querySelector('#modal-root').innerHTML ? '#modal-root' : 'body';
          const l = [...document.querySelectorAll(raiz + ' :is(button,summary,[data-action])')].filter(x => x.checkVisibility() && !x.disabled && !FORA.test(x.dataset.action || '') && x.getBoundingClientRect().width > 0 && !x.closest('.tour')), x = l[n % (l.length || 1)];
          if (!x) return 'nada para tocar';
          x.scrollIntoView({ block: 'center' }); const nome = x.dataset.view || x.textContent.trim().replace(/\s+/g, ' ').slice(0, 24) || x.dataset.action; x.click(); return nome;
        }, sorte(1e6)));
        toques++; await assenta();
      }
      const d = await foto();
      if (d.pergunta && !d.janela) ruins.push('uma pergunta ficou presa sem a janela dela');
    }
    if (!ruins.length && voltas < PASSOS / 20) ruins.push('o teste quase não usou o Voltar: ' + voltas + ' vezes em ' + PASSOS + ' passos');
  } catch (e) { ruins.push('parou: ' + String(e.message).split('\n')[0]); }
  await ctx.close();
  console.log((ruins.length ? '  FALHOU  ' : '  ok  ') + `Caminho ${semente}, ${iphone ? 'iPhone' : 'Android'}, a partir das ${hora}: ${toques} toques e ${voltas} vezes Voltar` + [...new Set(ruins)].map(x => '\n        ' + x).join('') + (ruins.length ? '\n        últimos toques: ' + feitos.slice(-10).join(' > ') + '\n        para refazer: SEMENTE=' + semente + ' npm run test:acaso' : ''));
  return { ruim: ruins.length > 0, toques: toques + voltas };
}
console.log('Toques ao acaso na ' + (await numero(versao())).nome + ':');
const feito = [], fila = [...caminhos];
await Promise.all(Array.from({ length: JUNTOS }, async () => { while (fila.length) feito.push(await anda(fila.shift())); }));
await browser.close(); ar.fecha();
const ruins = feito.filter(x => x.ruim).length;
console.log(ruins ? `\n${ruins} caminho(s) com defeito.` : `\n${feito.reduce((n, x) => n + x.toques, 0)} toques sem nenhum defeito.`);
process.exit(ruins ? 1 : 0);
