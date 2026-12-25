// Só no teste do simulador: conta para o servidor local como a página ficou a cada virada.
(() => {
  const nome = location.pathname.split('/')[1];
  let antes = '';
  const mede = quando => {
    const r = s => { const e = document.querySelector(s); if (!e) return null; const c = e.getBoundingClientRect(); return [c.left, c.top, c.right, c.bottom].map(n => Math.round(n)); };
    let p = document.querySelector('#sonda-teste');
    if (!p) { p = document.createElement('div'); p.id = 'sonda-teste'; document.body.append(p); p.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; }
    const c = getComputedStyle(p), v = window.visualViewport;
    const d = { nome, sa: navigator.standalone, dm: ['fullscreen', 'standalone', 'browser'].find(m => matchMedia(`(display-mode:${m})`).matches), janela: [innerWidth, innerHeight], tela: [screen.width, screen.height], scrollY, vv: v && [v.width, v.height, v.offsetTop, v.pageTop, v.scale].map(n => Math.round(n * 100) / 100), env: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat), topo: r('.topbar'), barra: r('.bottom-nav'), caixa: r('.app-shell'), html: document.documentElement.className, o: screen.orientation?.type, wo: window.orientation, h1: getComputedStyle(document.querySelector('#app h1') || document.body).fontSize };
    const s = JSON.stringify(d);
    if (s === antes) return;
    antes = s;
    manda({ quando, ...d });
  };
  const manda = d => fetch('/diag', { method: 'POST', body: JSON.stringify(d) }).catch(() => {});
  const tenta = async (quando, f) => { try { const x = await f(); manda({ nome, quando, deu: String(x) }); } catch (e) { manda({ nome, quando, erro: e.name + ': ' + e.message }); } };
  addEventListener('load', () => setTimeout(() => {
    const m = document.querySelector('#modal-root'); if (m) m.innerHTML = '';
    manda({ nome, ua: navigator.userAgent, telaCheia: [document.fullscreenEnabled, document.webkitFullscreenEnabled, typeof document.documentElement.requestFullscreen, typeof document.documentElement.webkitRequestFullscreen], trava: typeof screen.orientation?.lock });
    tenta('trava simples', () => screen.orientation.lock('portrait'));
    mede('abriu');
  }, 1500));
  for (const e of ['resize', 'orientationchange']) addEventListener(e, () => { mede(e); for (const t of [100, 400, 1000, 2000]) setTimeout(mede, t, e + '+' + t); });
  setInterval(mede, 1000, 'tique');
  if (nome.endsWith('F')) addEventListener('click', () => tenta('tela cheia + trava', async () => {
    const h = document.documentElement;
    await (h.requestFullscreen ? h.requestFullscreen() : h.webkitRequestFullscreen());
    return screen.orientation.lock('portrait');
  }), { once: true });
})();
