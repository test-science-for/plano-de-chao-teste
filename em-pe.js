// O app fica só em pé. No Android instalado quem segura é o manifest ("orientation"). O iPhone ignora esse campo e
// não deixa o site travar a tela, então, com o celular deitado, um aviso cobre tudo até ele voltar a ficar em pé.
(() => {
  const o = screen.orientation;
  const celular = () => Math.min(screen.width, screen.height) < 600 && matchMedia('(pointer: coarse)').matches;
  // Pergunta a posição do aparelho, não o formato da janela: o teclado aberto deixa a janela mais larga que alta.
  const deitado = () => !!o?.type?.startsWith('landscape') || Math.abs(window.orientation || 0) === 90;
  let aviso = null;
  const confere = () => {
    const mostra = celular() && deitado();
    if (mostra && !aviso) {
      aviso = document.createElement('div');
      aviso.className = 'em-pe';
      aviso.setAttribute('role', 'alert');
      aviso.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/></svg><b>Vire o celular em pé</b>';
      document.body.append(aviso);
    } else if (!mostra && aviso) { aviso.remove(); aviso = null; }
  };
  // Funciona no app instalado no Android; nos outros é recusado, sem efeito.
  try { o?.lock?.('portrait')?.catch(() => {}); } catch { /* sem trava neste navegador */ }
  o?.addEventListener?.('change', confere);
  for (const e of ['orientationchange', 'resize', 'pageshow']) addEventListener(e, confere);
  if (document.body) confere(); else addEventListener('DOMContentLoaded', confere);
})();
