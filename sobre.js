// Sobre o app: segue o Estilo (Carimbo ou Cápsula) e o Tema escolhidos no Plano de Chão.
(()=>{
  let st={};
  try{st=JSON.parse(localStorage.getItem('plano-de-chao:data:v6')||'{}').settings||{}}catch{}
  const r=document.documentElement,t=st.theme;
  if(st.skin==='capsula')r.dataset.kit='capsula';
  if(t==='light'||t==='dark')r.dataset.theme=t;
  const dark=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);
  const m=document.querySelector('meta[name=theme-color]');
  if(m)m.content=dark?'#161614':'#FBFAF7';
})();
