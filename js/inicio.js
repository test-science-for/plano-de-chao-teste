// Abertura do app: ajustes de dados antigos, relógio dos avisos e primeira tela. Tem de ser o último arquivo.
// Check-list saiu do app na v0.79 (pedido dele): a tarefa que o app criou fica arquivada, e as listas continuam em routes/routeCats, só sem tela.
if(!state.settings.semChecklist){state.tasks.forEach(t=>{if(/^check.?list$/.test(fold(t.name)))t.archived=true});state.settings.semChecklist=true;save()}
// Avisos por turno: cada turno tem a sua lista em Tarefas, na ordem da rotina dele. Só cria a lista que falta.
if(!state.settings.turnoListsV78){const T={Diurno:['Rota de validades','Estocagem'],Noturno:['Rota de validades','Estocagem','Ambientar pães (se necessário)','Atualizar Tabela Chart','Relatório de tempos']};for(const [c,l] of Object.entries(T))if(!state.taskCats.some(x=>fold(x)===fold(c))){state.taskCats.push(c);l.forEach(n=>state.tasks.push({id:uid(),name:n,categories:[c],notes:'',archived:false,doneBy:[],doneAt:{},times:[]}))}state.settings.turnoListsV78=true;save()}
// Aviso de validade: já vem ligado para quem usa algum lembrete. Depois disso, vale a escolha da pessoa.
if(state.settings.remindDue===undefined){state.settings.remindDue=temLembrete();save()}
if(isFreshInstall){state.settings.inicio=retrato();save()}
setInterval(()=>{leOutra();ligDesenha();remindTick();paintAvisos();paintPico();paintAgora();syncFechado()},20000);setTimeout(syncFechado,4000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){paintAvisos();paintPico();paintAgora();perguntaVelho();enviaNumeros();renovaVigia()}});
window.addEventListener('appinstalled',()=>{installEvent=null;appInstalled=true;if(matchMedia('(display-mode: standalone)').matches)return;modal('App instalado ✓','<p>O Plano de Chão já está na tela inicial do celular.</p><p class="muted">Feche esta aba do Chrome e abra pelo ícone do app. Seus dados vão junto.</p><div class="button-row modal-actions">'+btn('Entendi','close','','primary')+'</div>');if(view==='config')render()});
// O Chrome manda o convite a qualquer hora, até no meio de um número: espera a janela fechar e a pessoa parar de digitar.
let conviteT=0;
function convida(){clearTimeout(conviteT);if(!installEvent||isApp()||localStorage.getItem('plano-install-dismissed'))return;if(janelaAberta||pswp||document.activeElement?.matches('input:not([type=checkbox]),textarea,select')){conviteT=setTimeout(convida,1500);return}modal('Instalar app','<p>Instale o Plano de Chão para abrir mais rápido.</p><div class="button-row">'+btn('Instalar','install-app','','primary')+btn('Agora não','dismiss-install')+'</div>')}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;clearTimeout(conviteT);conviteT=setTimeout(convida,700)});
let appInstalled=false;
navigator.getInstalledRelatedApps?.().then(l=>{appInstalled=l.length>0;if(appInstalled&&view==='config')render()}).catch(()=>{});
// Janela que a pessoa já tinha fechado não gasta um Voltar: segue para a tela de antes.
window.addEventListener('popstate',e=>{const era=lugar;lugar=e.state;if(fotoPop())return;const m=document.querySelector('#modal-root');if(m.innerHTML){const r=askRes;askRes=null;stopCam();m.innerHTML='';render();r?.(false);return}const antes=view;view=e.state?.v||'plantao';if(era?.m&&!lugar?.m&&view===antes){history.back();return}render();if(view!==antes){focaTitulo();rolagem().scrollTo(0,paradaEm[view]||0)}});
if('serviceWorker'in navigator){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)toast('Versão nova pronta. Feche e abra o app para usar.')});window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}))}
{const q=new URLSearchParams(location.search).get('go');if(['plantao','rotas','tarefas','lancamentos','relatorios','mais','dupla','usar'].includes(q))view=q;if(q==='desenvolvedor'&&state.settings.dev){view=q;openEdits.add('dev-painel')}if(q==='instalar'){view='config';setTimeout(()=>document.querySelector('[data-action="install-app"]')?.click(),600)}if(q==='foto'){view='fotos';setTimeout(()=>openCamera('Geral'),400)}const p=new URLSearchParams(location.search),falta=+p.get('falta');if(p.has('share'))setTimeout(async()=>{await receiveShared();if(falta>0)naoChegou(falta,p.has('cheio'))},300)}
navigator.serviceWorker?.addEventListener?.('message',e=>{const g=e.data&&e.data.go;if(g==='desenvolvedor'){openEdits.add('dev-painel');lePainel()}if(g)go(g)});
lugar=history.state?.v===view?history.state:{v:view};history.replaceState(lugar,'',location.pathname);
lerAgora();
// Guarda onde a pessoa parou depois de cada toque ou número digitado, e ao sair do app.
for(const t of ['click','input','change'])document.addEventListener(t,()=>setTimeout(guardaAgora,250));
window.addEventListener('pagehide',()=>{guardaAgora();saveRel()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){guardaAgora();saveRel();syncFechado()}});
applyTheme();
render();
// Tempo para abrir: conta até a primeira tela estar pronta.
if(document.visibilityState==='hidden')abriu(performance.now());else requestAnimationFrame(()=>setTimeout(()=>abriu(performance.now()),0));
avisaRestaurado();
setTimeout(padraoLoja,600);
setTimeout(perguntaVelho,900);
setTimeout(ligAbre,1500);
setTimeout(()=>checkUpdate(false),3000);
setTimeout(prefetchOcr,8000);
setTimeout(enviaNumeros,5000);
setTimeout(renovaVigia,7000);
{let seen=state.settings.tourDone;try{seen=seen||localStorage.getItem('pdc-tour-visto')}catch{}if(iOS&&!isApp()&&!localStorage.getItem('plano-install-dismissed'))setTimeout(()=>iosInstall(true),500);else if(!seen){state.settings.tourDone=true;save();setTimeout(()=>tour(0),500)}try{localStorage.setItem('pdc-tour-visto','1')}catch{}}
migratePhotos().then(purgeOld);
wakeSync();
askPersist();
document.addEventListener('visibilitychange',wakeSync);
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);matchMedia('(prefers-contrast: more)').addEventListener('change',applyTheme)}catch{}
