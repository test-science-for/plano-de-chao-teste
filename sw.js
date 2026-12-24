const CACHE='plano-de-chao-v97';
const SHELL=['./','./index.html','./styles.css?v=97','./papel.css?v=97','./seed-data.js?v=97','./padrao-loja.json?v=97','./uso.js?v=97','./scanner.js?v=97','./scanner.css?v=97','./js/base.js?v=97','./js/estado.js?v=97','./js/tela.js?v=97','./js/ordenar.js?v=97','./js/plantao.js?v=97','./js/avisos.js?v=97','./js/foto-relatorio.js?v=97','./js/rotas.js?v=97','./js/tarefas.js?v=97','./js/lancar.js?v=97','./js/dupla.js?v=97','./js/validades.js?v=97','./js/relatorios.js?v=97','./js/fotos.js?v=97','./js/historico.js?v=97','./js/backup.js?v=97','./js/novidades.js?v=97','./js/config.js?v=97','./js/acoes.js?v=97','./js/inicio.js?v=97','./app.js?v=97','./manifest.webmanifest','./sobre.html','./sobre.css?v=97','./sobre.js?v=97','./fonts/barlow-condensed-700.woff2','./icons/icon.svg','./icons/icon-192.png','./icons/badge-96.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/atalho-foto.png','./icons/atalho-rotas.png','./icons/atalho-lancar.png'];
// Isola a página (COOP/COEP) para o leitor de relatórios usar mais de um núcleo. Só no Chrome: no iPhone não precisa. Tudo no app vem do próprio endereço, então nada é bloqueado.
const ISO=/Chrome\//.test(navigator.userAgent),iso=res=>{if(!ISO||!res||!res.status||res.type==='opaque'||res.type==='opaqueredirect'||res.type==='error')return res;const h=new Headers(res.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');return new Response([204,205,304].includes(res.status)?null:res.body,{status:res.status,statusText:res.statusText,headers:h})};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='plano-share'&&x!=='plano-ocr').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Fotos compartilhadas da galeria (Web Share Target): guarda e abre o app para escolher onde salvar.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='POST'||u.origin!==location.origin||!u.pathname.endsWith('/share-target'))return;
e.respondWith((async()=>{let n=0;try{const f=await r.formData(),files=f.getAll('photos').filter(x=>x&&x.size),c=await caches.open('plano-share'),ts=Date.now();
for(const x of files){await c.put('./shared/'+ts+'-'+n,new Response(x,{headers:{'content-type':x.type||'image/jpeg','x-name':encodeURIComponent(x.name||'foto.jpg')}}));n++}}catch{}
return Response.redirect(new URL('./?share='+n,self.location).href,303)})())});
// Leitor de relatórios (arquivos grandes): cache primeiro; baixa uma vez e funciona sem internet.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!/\/ocr(\/|\.js)/.test(u.pathname))return;
e.respondWith(caches.open('plano-ocr').then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))).then(iso))});
// Rede primeiro só para a página, e por no máximo 3 s: a versão nova aparece logo, e sem sinal o app abre do celular.
// Os arquivos têm o número da versão no endereço (?v=), então o guardado é sempre o certo: abre sem esperar a rede.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/\/ocr(\/|\.js)/.test(u.pathname)||u.pathname.endsWith('/version.json'))return;
if(r.mode!=='navigate'){e.respondWith(caches.open(CACHE).then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))).then(iso));return}
// A página nova não vai para o cache daqui: quem guarda a versão nova inteira é o install, tudo junto.
const cached=()=>caches.open(CACHE).then(c=>c.match(r,{ignoreSearch:true}).then(hit=>hit||c.match('./index.html'))),rede=fetch(r);
e.respondWith(Promise.race([rede.catch(()=>null),new Promise(ok=>setTimeout(ok,3000))]).then(async res=>res&&res.ok?res:await cached()||rede).then(iso))});
self.addEventListener('notificationclick',e=>{e.notification.close();const g=(e.notification.data&&e.notification.data.go)||'';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const w=l.find(c=>'focus'in c);if(w){if(g)w.postMessage({go:g});return w.focus()}return self.clients.openWindow(g?'./?go='+g:'./')}))});
