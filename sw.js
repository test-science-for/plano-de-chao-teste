const CACHE='plano-de-chao-v146';
const SHELL=['./','./index.html','./styles.css?v=146','./papel.css?v=146','./seed-data.js?v=146','./padrao-loja.json?v=146','./uso.js?v=146','./scanner.js?v=146','./scanner.css?v=146','./fotos.css?v=146','./voz.css?v=146','./iphone.css?v=146','./photoswipe/photoswipe.js?v=146','./photoswipe/photoswipe.css?v=146','./js/base.js?v=146','./js/estado.js?v=146','./js/tela.js?v=146','./js/acesso.js?v=146','./js/ordenar.js?v=146','./js/plantao.js?v=146','./js/avisos.js?v=146','./js/fechado.js?v=146','./js/painel.js?v=146','./js/foto-relatorio.js?v=146','./ocr.js?v=146','./js/rotas.js?v=146','./js/tarefas.js?v=146','./js/lancar.js?v=146','./js/dupla.js?v=146','./js/voz.js?v=146','./js/voz-grava.js?v=146','./js/voz-local.js?v=146','./tinyasr/ouvinte.js?v=146','./js/ditado.js?v=146','./js/usar.js?v=146','./js/quadro-datas.js?v=146','./js/relatorio-ia.js?v=146','./voz-micro.js?v=146','./js/validades.js?v=146','./js/relatorios.js?v=146','./js/fotos.js?v=146','./js/historico.js?v=146','./js/backup.js?v=146','./js/qr.js?v=146','./js/ligar.js?v=146','./js/copia.js?v=146','./js/novidades.js?v=146','./js/config.js?v=146','./js/acoes.js?v=146','./js/inicio.js?v=146','./app.js?v=146','./manifest.webmanifest','./sobre.html','./sobre.css?v=146','./sobre.js?v=146','./fonts/barlow-condensed-700.woff2','./icons/icon.svg','./icons/qr-app.svg','./icons/icon-192.png','./icons/badge-96.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/atalho-foto.png','./icons/atalho-rotas.png','./icons/atalho-lancar.png'];
// Isola a página (COOP/COEP) para o leitor de relatórios usar mais de um núcleo. Só no Chrome: no iPhone não precisa. Tudo no app vem do próprio endereço, então nada é bloqueado.
const ISO=/Chrome\//.test(navigator.userAgent),iso=res=>{if(!ISO||!res||!res.status||res.type==='opaque'||res.type==='opaqueredirect'||res.type==='error')return res;const h=new Headers(res.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');return new Response([204,205,304].includes(res.status)?null:res.body,{status:res.status,statusText:res.statusText,headers:h})};
// Baixa a versão nova inteira por trás e só troca quando tudo chegou. Vai direto ao servidor (reload), e confere se a página é mesmo desta versão:
// se vier a antiga, a instalação falha, a versão guardada continua valendo e o navegador tenta de novo na próxima abertura.
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})));
for(const u of ['./','./index.html'])if(!(await(await c.match(u)).text()).includes('js/inicio.js?v='+CACHE.split('-v')[1]+'"')){await caches.delete(CACHE);throw new Error('página de outra versão')}
await self.skipWaiting()})()));
// Até a v1.37 o ocr.js ficava junto dos arquivos grandes, um a mais por versão. Agora ele vem com a versão, e os que sobraram saem.
const soltaOcr=()=>caches.open('plano-ocr').then(async c=>{for(const r of await c.keys())if(new URL(r.url).pathname.endsWith('/ocr.js'))await c.delete(r)}).catch(()=>{});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='plano-share'&&x!=='plano-ocr'&&x!=='plano-avisos'&&x!=='plano-tinyasr').map(x=>caches.delete(x)))).then(soltaOcr).then(()=>self.clients.claim()))});
// Fotos compartilhadas da galeria (Web Share Target): guarda e abre o app para escolher onde salvar.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='POST'||u.origin!==location.origin||!u.pathname.endsWith('/share-target'))return;
e.respondWith((async()=>{let n=0,total=1,erro='';try{const f=await r.formData(),files=f.getAll('photos').filter(x=>x&&x.size);total=files.length;const c=await caches.open('plano-share'),ts=Date.now();
for(const x of files){await c.put('./shared/'+ts+'-'+n,new Response(x,{headers:{'content-type':x.type||'image/jpeg','x-name':encodeURIComponent(x.name||'foto.jpg')}}));n++}}catch(x){erro='&falta='+(total-n)+(x?.name==='QuotaExceededError'?'&cheio=1':'')}
return Response.redirect(new URL('./?share='+n+erro,self.location).href,303)})())});
// Leitor de relatórios (arquivos grandes): cache primeiro; baixa uma vez e funciona sem internet.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!/\/ocr\//.test(u.pathname))return;
e.respondWith(caches.open('plano-ocr').then(c=>c.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}))).then(iso))});
// A voz sem internet (tinyasr/) baixa pelo js/voz-local.js, que guarda no cache dela: aqui não entra uma segunda cópia.
// Guardado primeiro, sempre: o app abre na hora na versão que já está inteira no celular. A versão nova chega pelo install, por trás, e vale na próxima abertura.
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/\/ocr\/|\/tinyasr\/.*\.(wasm|gz)$/.test(u.pathname)||u.pathname.endsWith('/version.json'))return;
const nav=r.mode==='navigate';
e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(r,{ignoreSearch:nav});if(hit)return hit;
try{const res=await fetch(r);if(res.ok&&!nav)c.put(r,res.clone());return res}catch(x){const p=nav&&await c.match('./index.html');if(p)return p;throw x}}).then(iso))});
// Aviso que chega com o app fechado. O texto completo está neste celular; se faltar, vale o texto geral que veio do servidor.
self.addEventListener('push',e=>e.waitUntil((async()=>{let n={};try{n=e.data?e.data.json().notification||{}:e.notification||{}}catch{}
const d=n.data||{},tag=n.tag||'aviso';let x={},vibra=true;try{const g=await(await(await caches.open('plano-avisos')).match('./avisos-textos')).json();vibra=g.vibra;x=g.lista.find(i=>i.at===d.at&&i.tipo===d.tipo)||{}}catch{}
// O app aberto já mostrou este: troca sem tocar de novo.
const ja=(await self.registration.getNotifications({tag}).catch(()=>[])).some(i=>i.data&&i.data.at===d.at),o={body:x.body||n.body||'',tag,icon:'icons/icon-192.png',badge:'icons/badge-96.png',data:{go:x.go||d.go||'',at:d.at}};
if(ja)o.silent=true;else{o.renotify=true;if(vibra)o.vibrate=[200,100,200]}
return self.registration.showNotification(x.title||n.title||'Plano de Chão',o)})()));
self.addEventListener('notificationclick',e=>{e.notification.close();const g=(e.notification.data&&e.notification.data.go)||'';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const w=l.find(c=>'focus'in c);if(w){if(g)w.postMessage({go:g});return w.focus()}return self.clients.openWindow(g?'./?go='+g:'./')}))});
