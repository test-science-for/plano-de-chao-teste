// O app fica sempre em pé. No Android instalado quem segura é o manifest ("orientation"). O iPhone ignora esse campo e
// não deixa o site travar a tela, então, quando ela deita, o app é girado ao contrário (em-pe.css) e fica no mesmo lugar do aparelho.
// Só em celular: computador e tablet não mudam.
const emPe = (() => {
  const o = screen.orientation, raiz = document.documentElement;
  const celular = () => Math.min(screen.width, screen.height) < 600 && matchMedia('(pointer: coarse)').matches;
  // Pergunta a posição do aparelho, não o formato da janela: o teclado aberto deixa a janela mais larga que alta.
  // 90: a ponta de cima do celular está à esquerda. -90: está à direita. 0: em pé.
  const angulo = () => {
    const a = window.orientation || (o?.type?.startsWith('landscape') ? (o.angle === 270 || o.type.endsWith('secondary') ? -90 : 90) : 0);
    return celular() && Math.abs(a) === 90 ? a : 0;
  };
  let giro = 0;
  const quadro = () => document.body.getBoundingClientRect();
  const rolador = () => document.querySelector('.app-shell') || document.body;
  let fim = 0;
  const confere = () => {
    raiz.classList.toggle('celular', celular());
    const novo = angulo();
    if (novo === giro) return;
    // Quem rola muda da página para a caixa do app, e volta: a pessoa continua no mesmo ponto da lista.
    const caixa = rolador(), y = scrollY || caixa.scrollTop;
    giro = novo;
    raiz.classList.toggle('deitado', giro !== 0);
    raiz.classList.toggle('deitado-dir', giro === -90);
    caixa.scrollTop = y;
    if (!giro) scrollTo(0, y);
    // O iPhone ainda ajusta as margens por uns quadros: a tela só volta a aparecer com tudo no lugar.
    raiz.classList.add('virando');
    clearTimeout(fim);
    fim = setTimeout(() => raiz.classList.remove('virando'), 100);
  };
  // O dedo é informado na posição da tela deitada. Aqui ele passa para a posição dentro do app, para arrastar e ver fotos.
  const passa = p => {
    const q = quadro(), x = giro === 90 ? q.bottom - p.clientY : p.clientY - q.top, y = giro === 90 ? p.clientX - q.left : q.right - p.clientX;
    for (const [k, v] of [['clientX', x], ['clientY', y], ['pageX', x], ['pageY', y]]) Object.defineProperty(p, k, { value: v, configurable: true });
  };
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'click']) {
    addEventListener(t, e => {
      if (!giro) return;
      if (e.changedTouches) new Set([...e.touches, ...e.changedTouches]).forEach(passa); else passa(e);
    }, { capture: true, passive: true });
  }
  // Funciona no app instalado no Android; nos outros é recusado, sem efeito.
  try { o?.lock?.('portrait')?.catch(() => {}); } catch { /* sem trava neste navegador */ }
  o?.addEventListener?.('change', confere);
  for (const e of ['orientationchange', 'resize', 'pageshow']) addEventListener(e, confere);
  if (document.body) confere(); else addEventListener('DOMContentLoaded', confere);
  return {
    deitado: () => giro !== 0,
    altura: () => (giro ? document.body.clientHeight : innerHeight),
    tamanho: () => (giro ? { x: document.body.clientWidth, y: document.body.clientHeight } : null),
    // Posição de um elemento dentro do app em pé.
    caixa: el => {
      const r = el.getBoundingClientRect();
      if (!giro) return r;
      const q = quadro(), top = giro === 90 ? r.left - q.left : q.right - r.right;
      return { top, bottom: top + r.width, height: r.width };
    }
  };
})();
