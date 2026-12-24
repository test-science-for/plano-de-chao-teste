const CACHE='plano-de-chao-v102';
const SHELL=['./','./index.html','./styles.css?v=102','./papel.css?v=102','./seed-data.js?v=102','./padrao-loja.json?v=102','./uso.js?v=102','./scanner.js?v=102','./scanner.css?v=102','./fotos.css?v=102','./voz.css?v=102','./photoswipe/photoswipe.js?v=102','./photoswipe/photoswipe.css?v=102','./js/base.js?v=102','./js/estado.js?v=102','./js/tela.js?v=102','./js/ordenar.js?v=102','./js/plantao.js?v=102','./js/avisos.js?v=102','./js/fechado.js?v=102','./js/foto-relatorio.js?v=102','./js/rotas.js?v=102','./js/tarefas.js?v=102','./js/lancar.js?v=102','./js/dupla.js?v=102','./js/voz.js?v=102','./js/validades.js?v=102','./js/relatorios.js?v=102','./js/fotos.js?v=102','./js/historico.js?v=102','./js/backup.js?v=102','./js/novidades.js?v=102','./js/config.js?v=102','./js/acoes.js?v=102','./js/inicio.js?v=102','./app.js?v=102','./manifest.webmanifest','./sobre.html','./sobre.css?v=102','./sobre.js?v=102','./fonts/barlow-condensed-700.woff2','./icons/icon.svg','./icons/icon-192.png','./icons/badge-96.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/atalho-foto.png','./icons/atalho-rotas.png','./icons/atalho-lancar.png'];
// Isola a página (COOP/COEP) para o leitor de relatórios usar mais de um núcleo. Só no Chrome: no iPhone não precisa. Tudo no app vem do próprio endereço, então nada é bloqueado.
const ISO=/Chrome\//.test(navigator.userAgent),iso=res=>{if(!ISO||!res||!res.status||res.type==='opaque'||res.type==='opaqueredirect'||res.type==='error')return res;const h=new Headers(res.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');return new Response([204,205,304].includes(res.status)?null:res.body,{status:res.status,statusText:res.statusText,headers:h})};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='plano-share'&&x!=='plano-ocr'&&x!=='plano-avisos').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Fotos compartilhadas da galeria (Web Share Target): guarda e abre o app para escolher onde salvar.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='POST'||u.origin!==location.origin||!u.pathname.endsWith('/share-target'))return;
e.respondWith((async()=>{let n=0;try{const f=await r.formData(),files=f.getAll('photos').filter(x=>x&&x.size),c=await caches.open('plano-share'),ts=Date.now();
for(const x of files){await c.put('./shared/'+ts+'-'+n,new Response(x,{headers:{'content-type':x.type||'image/jpeg','x-name':encodeURIComponent(x.name||'foto.jpg')}}));n++}}catch{}
return Response.redirect(new URL('./?share='+n,self.location).href,303)})())});
// Leitor de relatórios (arquivos grandes): cache primeiro; baixa uma vez e funciona sem internet.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!/\/ocr(\/|\.js)/.test(u.pathname))return;
e.respondWith(caches.open('plano-ocr').then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))).then(iso))});
// Rede primeiro só para a página, e por no máximo 1 s: a versão nova aparece logo, e com sinal ruim o app abre do celular.
// Os arquivos têm o número da versão no endereço (?v=), então o guardado é sempre o certo: abre sem esperar a rede.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/\/ocr(\/|\.js)/.test(u.pathname)||u.pathname.endsWith('/version.json'))return;
if(r.mode!=='navigate'){e.respondWith(caches.open(CACHE).then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))).then(iso));return}
// A página nova não vai para o cache daqui: quem guarda a versão nova inteira é o install, tudo junto.
const cached=()=>caches.open(CACHE).then(c=>c.match(r,{ignoreSearch:true}).then(hit=>hit||c.match('./index.html'))),rede=fetch(r);
e.respondWith(Promise.race([rede.catch(()=>null),new Promise(ok=>setTimeout(ok,1000))]).then(async res=>res&&res.ok?res:await cached()||rede).then(iso))});
// Aviso que chega com o app fechado. O texto completo está neste celular; se faltar, vale o texto geral que veio do servidor.
self.addEventListener('push',e=>e.waitUntil((async()=>{let n={};try{n=e.data?e.data.json().notification||{}:e.notification||{}}catch{}
const d=n.data||{},tag=n.tag||'aviso';let x={},vibra=true;try{const g=await(await(await caches.open('plano-avisos')).match('./avisos-textos')).json();vibra=g.vibra;x=g.lista.find(i=>i.at===d.at&&i.tipo===d.tipo)||{}}catch{}
// O app aberto já mostrou este: troca sem tocar de novo.
const ja=(await self.registration.getNotifications({tag}).catch(()=>[])).some(i=>i.data&&i.data.at===d.at),o={body:x.body||n.body||'',tag,icon:'icons/icon-192.png',badge:'icons/badge-96.png',data:{go:x.go||d.go||'',at:d.at}};
if(ja)o.silent=true;else{o.renotify=true;if(vibra)o.vibrate=[200,100,200]}
return self.registration.showNotification(x.title||n.title||'Plano de Chão',o)})()));
self.addEventListener('notificationclick',e=>{e.notification.close();const g=(e.notification.data&&e.notification.data.go)||'';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const w=l.find(c=>'focus'in c);if(w){if(g)w.postMessage({go:g});return w.focus()}return self.clients.openWindow(g?'./?go='+g:'./')}))});
