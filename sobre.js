// Sobre o app: segue o Estilo (Carimbo, Cápsula ou Clássico), o Tema e a Cor do app escolhidos no Plano de Chão.
(()=>{
  // Cor do app do Clássico: [verde, verde escuro, texto no verde], claro e escuro. Igual a TONES no app.js.
  const TONS={azul:[['#1f5fae','#174a87','#fff'],['#7ab4ff','#b6d6ff','#06152a']],vermelho:[['#b3261e','#8c1d17','#fff'],['#ff8a80','#ffc1bb','#2a0806']],laranja:[['#9a4d00','#7a3d00','#fff'],['#ffb066','#ffd3a6','#2a1500']],amarelo:[['#8a5c00','#6b4700','#fff'],['#ffc72c','#ffe08a','#2a1d00']]};
  let st={};
  try{st=JSON.parse(localStorage.getItem('plano-de-chao:data:v6')||'{}').settings||{}}catch{}
  const r=document.documentElement,t=st.theme,classico=st.skin==='classico';
  if(classico)r.dataset.skin='classico';
  else if(st.skin==='capsula')r.dataset.kit='capsula';
  if(t==='light'||t==='dark')r.dataset.theme=t;
  const dark=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);
  const m=document.querySelector('meta[name=theme-color]');
  if(m)m.content=classico?(dark?'#0d1512':'#eef1ee'):(dark?'#161614':'#FBFAF7');
  const tom=classico&&TONS[st.tone];
  if(tom)['--green','--green-dark','--on-green'].forEach((k,i)=>r.style.setProperty(k,tom[dark?1:0][i]));
})();
