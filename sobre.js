// Sobre o app: segue o Tema e os Cantos escolhidos no Plano de Chão.
(()=>{
  let st={};
  try{st=JSON.parse(localStorage.getItem('plano-de-chao:data:v6')||'{}').settings||{}}catch{}
  const r=document.documentElement,t=st.theme;
  if(t==='light'||t==='dark')r.dataset.theme=t;
  if(st.radius)r.dataset.radius=st.radius;
  const dark=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);
  const m=document.querySelector('meta[name=theme-color]');
  if(m)m.content=dark?'#111110':'#F2F0E9';
  // Tocou num lembrete com esta página aberta: vai para a tela dele, como no app.
  navigator.serviceWorker?.addEventListener('message',e=>{const g=e.data?.go;if(typeof g==='string'&&g)location.href='./?go='+encodeURIComponent(g)});
  // Segurar o botão não abre o menu de link do navegador.
  addEventListener('contextmenu',e=>{if(e.target.closest?.('a[href]'))e.preventDefault()});
  // Fora do app instalado, o botão do fim vira Instalar app (abre a instalação do Chrome ou o passo a passo no app).
  if(!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone){
    let ev=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e});
    addEventListener('DOMContentLoaded',()=>{const a=document.querySelector('.cta');if(!a)return;a.textContent='Instalar app';a.href='./?go=instalar';
      a.addEventListener('click',async e=>{if(!ev)return;e.preventDefault();ev.prompt();const c=await ev.userChoice.catch(()=>null);ev=null;if(c?.outcome==='accepted'){a.textContent='Abrir o app';a.href='./?go=plantao'}})});
  }
  else addEventListener('DOMContentLoaded',()=>{document.querySelector('.voltar').hidden=false});
  // Blocos aparecem suavemente conforme a pessoa desce a tela (só com Animações ligadas).
  if(st.motion!==false&&'IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    r.classList.add('js-reveal');
    addEventListener('DOMContentLoaded',()=>{
      const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-in');io.unobserve(e.target)}}),{threshold:.15,rootMargin:'0px 0px -8% 0px'});
      document.querySelectorAll('.checks li,.promise,.ticket h2,.lines li,.data,.end-cta').forEach(el=>{el.classList.add('reveal');io.observe(el)});
    });
  }
})();
