// Avisos com o app fechado: o servidor (pasta servidor/) toca na hora. Vão para ele só os horários; os textos ficam neste celular.
const SERVIDOR_AVISOS='https://plano-de-chao-teste.hubapp-plantao.workers.dev',FECHADO_KEY='plano-de-chao:fechado',MIN_MS=6e4;
let testeAt=0,chaveConferida=false,sincronizando=null;
const podeFechado=()=>'PushManager'in window&&'Notification'in window&&!!navigator.serviceWorker;
function fechado(){try{return JSON.parse(localStorage.getItem(FECHADO_KEY))||null}catch{return null}}
const guardaFechado=x=>{try{x?localStorage.setItem(FECHADO_KEY,JSON.stringify(x)):localStorage.removeItem(FECHADO_KEY)}catch{}};
// Horas do turno em que o aviso pode tocar com o app fechado: ninguém é acordado depois do plantão.
function turnoDe(sh){const [y,m,d]=sh.date.split('-').map(Number),n=(sh.period||curPeriod())==='noite',h=x=>new Date(y,m-1,d,x).getTime();return n?[h(18),h(28)]:[h(7),h(18)]}
// Próximos avisos do plantão aberto, com as mesmas regras do remindTick.
function agenda(agora=Date.now()){const sh=shift(),st=state.settings,out=[];
if(testeAt>agora)out.push({at:testeAt,tipo:'teste',title:'Teste de aviso',body:'O aviso chegou com o app fechado',go:'plantao'});
if(!sh||sh.date<diaLoja())return out;
const [ini,fim]=turnoDe(sh),poe=(at,tipo,title,body,go)=>{if(at>agora&&at<fim&&at>=ini-60*MIN_MS)out.push({at,tipo,title,body,go})},hm=at=>timeBR(new Date(at));
for(let h=ini;h<fim;h+=60*MIN_MS){
if(st.remindReport){const at=h+(+(st.remindReportMin||0))*MIN_MS;if(at-new Date(state.reportSentAt||0).getTime()>=50*MIN_MS)poe(at,'relatorio','Relatório da hora · '+hm(at),'Hora de enviar o relatório para o grupo','relatorios')}
if(st.remindHourly){const at=h+(+(st.remindHourlyMin??1))*MIN_MS;if(at-hourDoneAt(sh)>=50*MIN_MS)poe(at,'rota','Rota da hora · '+hm(at),'Hora de passar a rota','rotas')}}
if(st.remindPeak){const por={};shiftAreas.forEach(a=>{const p=sh.areas?.[a]?.peak||'';if(/^\d{2} - \d{2}$/.test(p))(por[p]??=[]).push(a)});for(const [p,as] of Object.entries(por))poe(horaDoDia(sh,+p.slice(0,2),0)-15*MIN_MS,'pico','Pico em 15 minutos',as.join(', ')+' · '+p,'plantao')}
if(st.remindTasks){const por={};taskRows(state.tasks.filter(t=>!t.archived),sh).forEach(x=>{if(x.time&&!rowDone(x))(por[x.time]??=[]).push(x.t.name)});for(const [t,l] of Object.entries(por))poe(horaDoDia(sh,...t.split(':').map(Number)),'tarefa','Tarefa agora · '+t,[...new Set(l)].join(', '),'tarefas')}
return out.sort((a,b)=>a.at-b.at).slice(0,100)}
// Antes das 5h ainda é a noite do plantão, então cai no dia seguinte.
function horaDoDia(sh,h,m){const [y,mo,d]=sh.date.split('-').map(Number);return new Date(y,mo-1,d+(h<VIRA?1:0),h,m).getTime()}
async function falaServidor(caminho,corpo){const r=await fetch(SERVIDOR_AVISOS+caminho,corpo?{method:'POST',body:JSON.stringify(corpo),keepalive:true}:{});if(!r.ok)throw new Error('servidor de avisos '+r.status);return r.json()}
async function assinaturaDe(reg){let s=await reg.pushManager.getSubscription();if(s&&chaveConferida)return s;const {chave}=await falaServidor('/chave'),b=Uint8Array.from(atob(chave.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),tem=s?.options?.applicationServerKey;if(s&&tem&&String(new Uint8Array(tem))!==String(b)){await s.unsubscribe();s=null}s??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b});chaveConferida=true;return s}
// Manda a lista só quando muda o que ainda vai tocar. Sem internet, tenta de novo na próxima volta.
function syncFechado(){if(!SERVIDOR_AVISOS||apagando||!fechado()||!podeFechado()||Notification.permission!=='granted')return Promise.resolve(false);return sincronizando||=mandaAgenda().catch(()=>false).finally(()=>{sincronizando=null})}
async function mandaAgenda(){const agora=Date.now(),l=agenda(agora),f=fechado(),vivos=x=>JSON.stringify(x.filter(i=>i[0]>agora)),lista=l.map(x=>[x.at,x.tipo]),textos=JSON.stringify({vibra:state.settings.haptics!==false,lista:l});
if(f.textos!==textos)await (await caches.open('plano-avisos')).put('./avisos-textos',new Response(textos));
if(vivos(f.lista||[])===vivos(lista)&&f.lista){if(f.textos!==textos)guardaFechado({...f,textos});return true}
const s=await assinaturaDe(await navigator.serviceWorker.ready);await falaServidor('/avisos',{assinatura:s.toJSON(),lista});if(fechado())guardaFechado({lista,textos});return true}
async function ligaFechado(){if(iOS&&!isApp())return iosInstall();if(!podeFechado())return toast('Este navegador não recebe avisos com o app fechado');
if(Notification.permission!=='granted'&&await Notification.requestPermission().catch(()=>'')!=='granted')return permHelp(true);
guardaFechado({});try{localStorage.removeItem(FECHADO_KEY+':nao')}catch{}const ok=await syncFechado();if(!ok){guardaFechado(null);toast('Não consegui ligar o aviso com o app fechado. Confira a internet e tente de novo.')}else{const st=state.settings;toast(st.remindPeak||st.remindTasks||st.remindHourly||st.remindReport?'Avisos com o app fechado ligados':'Ligado. Agora escolha os lembretes.')}render()}
// Ligar um lembrete liga junto o aviso com o app fechado, a não ser que a pessoa já tenha desligado essa chave.
async function ligaLembrete(){await askNotify();let nao='';try{nao=localStorage.getItem(FECHADO_KEY+':nao')}catch{}if(!nao&&!fechado()&&SERVIDOR_AVISOS&&podeFechado()&&(!iOS||isApp())&&Notification.permission==='granted')await ligaFechado()}
async function desligaFechado(){const tinha=fechado();guardaFechado(null);testeAt=0;chaveConferida=false;if(!tinha||!podeFechado())return;try{await sincronizando;const s=await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();if(s){await falaServidor('/apagar',{assinatura:s.toJSON()}).catch(()=>{});await s.unsubscribe()}await caches.delete('plano-avisos')}catch{}}
async function testaFechado(){testeAt=Date.now()+15000;await sincronizando;const ok=await syncFechado();if(!ok)testeAt=0;toast(ok?'Feche o app agora. O aviso chega em 15 segundos.':'Não consegui falar com o servidor. Confira a internet.')}
// Fica em Configurações › Notificações e lembretes. Só liga com o toque da pessoa.
const fechadoOn=()=>!!fechado()&&'Notification'in window&&Notification.permission==='granted';
function fechadoRow(){if(!SERVIDOR_AVISOS||!podeFechado()&&!iOS)return '';const on=fechadoOn();
return '<div class="setting"><span><b>Avisar com o app fechado</b><small>Precisa de internet. O servidor recebe só os horários dos avisos.</small></span><button type="button" class="switch'+(on?' on':'')+'" role="switch" aria-checked="'+on+'" data-action="toggle-fechado" aria-label="Avisar com o app fechado"><i></i></button></div>'}
function lembretesPe(){const on=fechadoOn();return '<div class="set-foot"><p class="mini muted">'+(on?'Os avisos tocam só no horário do turno: das 7h às 18h ou das 18h às 4h.':'Hoje os avisos só chegam com o app aberto.')+'</p>'+btn(ic('bell')+'<span>Testar aviso</span>',on?'test-fechado':'test-notify','','wide')+'</div>'}
