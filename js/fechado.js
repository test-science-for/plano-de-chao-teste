// Avisos com o app fechado: o servidor (pasta servidor/) toca na hora. Vão para ele só os horários; os textos ficam neste celular.
const SERVIDOR_AVISOS='https://plano-de-chao-teste.hubapp-plantao.workers.dev',FECHADO_KEY='plano-de-chao:fechado',MIN_MS=6e4;
let testeAt=0,chaveConferida=false,sincronizando=null,falhouAte=0;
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
// Padrão do app: lembrete ligado chega com o app fechado. Sem lembrete ligado, o servidor não recebe nada e esquece este celular.
const recebeFechado=()=>!!SERVIDOR_AVISOS&&podeFechado()&&(!iOS||isApp()),querFechado=()=>{const s=state.settings;return !!(s.remindPeak||s.remindTasks||s.remindHourly||s.remindReport)||testeAt>Date.now()-6e4};
// Manda a lista só quando muda o que ainda vai tocar. Se falhar, espera 2 minutos para tentar de novo.
function syncFechado(ja){if(sincronizando)return sincronizando;const quer=querFechado();if(apagando||!recebeFechado()||Notification.permission!=='granted'||(!quer&&!fechado())||(ja!==true&&Date.now()<falhouAte))return Promise.resolve(false);if(quer&&!fechado())guardaFechado({});
return sincronizando=(quer?mandaAgenda():soltaFechado()).then(()=>{falhouAte=0;return true},()=>{falhouAte=Date.now()+12e4;return false}).finally(()=>{sincronizando=null})}
async function mandaAgenda(){const agora=Date.now(),l=agenda(agora),f=fechado(),vivos=x=>JSON.stringify(x.filter(i=>i[0]>agora)),lista=l.map(x=>[x.at,x.tipo]),textos=JSON.stringify({vibra:state.settings.haptics!==false,lista:l});
if(f.textos!==textos)await (await caches.open('plano-avisos')).put('./avisos-textos',new Response(textos));
if(vivos(f.lista||[])===vivos(lista)&&f.lista){if(f.textos!==textos)guardaFechado({...f,textos});return true}
const s=await assinaturaDe(await navigator.serviceWorker.ready);await falaServidor('/avisos',{assinatura:s.toJSON(),lista});if(fechado())guardaFechado({lista,textos});return true}
async function soltaFechado(){guardaFechado(null);chaveConferida=false;const s=await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();if(s){await falaServidor('/apagar',{assinatura:s.toJSON()}).catch(()=>{});await s.unsubscribe()}await caches.delete('plano-avisos')}
async function desligaFechado(){testeAt=0;const tinha=fechado();try{await sincronizando;if((tinha||fechado())&&podeFechado())await soltaFechado()}catch{}guardaFechado(null)}
async function mudaLembrete(ligou){if(ligou)await askNotify();await sincronizando;await syncFechado(true)}
async function testaAviso(){await askNotify();if(!recebeFechado()||Notification.permission!=='granted')return notify('Teste de lembrete','Assim o aviso vai aparecer','teste');
testeAt=Date.now()+15000;await sincronizando;const ok=await syncFechado(true);if(!ok)testeAt=0;toast(ok?'Feche o app agora. O aviso chega em 15 segundos.':'Não consegui falar com o servidor. Confira a internet.')}
const lembretesPe=()=>'<div class="set-foot"><p class="mini muted">'+(recebeFechado()?'Chegam mesmo com o app fechado, só no horário do turno: das 7h às 18h ou das 18h às 4h. Precisa de internet. O servidor recebe só os horários.':iOS?'Para receber com o app fechado, instale o app na Tela de Início.':'Neste navegador, os avisos só chegam com o app aberto.')+'</p>'+btn(ic('bell')+'<span>Testar aviso</span>','test-notify','','wide')+'</div>';
