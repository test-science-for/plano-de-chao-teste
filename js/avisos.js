// Avisos no Plantão e lembretes.
const remindSent=new Set();
async function notify(title,body,tag,go,at=Math.floor(Date.now()/6e4)*6e4){toast(title+(body?' · '+body:''));buzz([200,100,200]);try{if('Notification'in window&&Notification.permission==='granted'){const reg=await navigator.serviceWorker?.getRegistration?.();if(reg&&(await reg.getNotifications({tag}).catch(()=>[])).some(n=>n.data?.at===at))return;if(reg)reg.showNotification(title,{body,tag,icon:'icons/icon-192.png',badge:'icons/badge-96.png',renotify:true,vibrate:state.settings.haptics===false?[]:[200,100,200],data:{go:go||'',at}});else new Notification(title,{body,tag})}}catch{}}
// Quando uma rota foi feita neste plantão: por uma rodada salva sem faltar nada ou por todas as marcações de agora. 0 = não foi; 1 = foi, sem hora guardada.
const emMs=v=>v&&new Date(v).getTime()||0;
function rotaFeitaAt(sh,c){const l=roundItems(c);return Math.max(0,...state.rounds.filter(r=>r.shiftId===sh.id&&r.category===c&&!(r.missing||[]).length).map(r=>emMs(r.at)),l.length&&l.every(r=>r.checkedBy?.includes(sh.id))?Math.max(1,...l.map(r=>emMs(r.checkedAt?.[sh.id]))):0)}
const hourDoneAt=sh=>rotaFeitaAt(sh,hourCat());
// As outras rotas do plantão: quais faltam e a hora em que a última ficou pronta.
function rotasGerais(sh){const hc=hourCat(),l=state.routeCats.filter(c=>!isCk(c)&&c!==hc&&roundItems(c).length),falta=l.filter(c=>!rotaFeitaAt(sh,c));return {falta,at:l.length&&!falta.length?Math.max(...l.map(c=>rotaFeitaAt(sh,c))):0}}
const rotaEstoque=()=>state.routeCats.find(c=>/estocag/i.test(c)&&!isCk(c));
// Tarefa da lista do turno que fecha sozinha: a hora em que as rotas dela ficaram prontas, ou 0. As de hora em hora não fecham.
function fechaSozinha(t,sh){const n=fold(t.name);if(!sh||t.times?.length||!(t.categories||[]).includes(periodList(sh))||/relatorio|desperdicio/.test(n)||/validade/.test(n)&&/hora/.test(n))return 0;if(/rota.*validade/.test(n))return rotasGerais(sh).at;const ec=/estocag/.test(n)&&rotaEstoque();return ec?rotaFeitaAt(sh,ec):0}
function remindTick(){const st=state.settings,sh=shift();
if(!sh||!temLembrete())return;
// Mesma regra de quando o app está fechado: só no horário do turno, e nunca por um plantão que ficou aberto de outro dia.
{const [ini,fim]=turnoDe(sh),t=Date.now();if(sh.date<diaLoja()||t<ini-60*MIN_MS||t>=fim)return}
const d=new Date(),h=d.getHours(),m=d.getMinutes(),day=today(),rm=+(st.remindReportMin||0);
if(st.remindTasks&&sh.date===diaLoja()){const hm=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');taskRows(tarefasDe(sh),sh).forEach(x=>{if(x.time!==hm||rowDone(x))return;const k=day+'t'+x.t.id+x.time;if(!remindSent.has(k)){remindSent.add(k);notify('Tarefa agora · '+x.time,x.t.name,'tarefa','tarefas')}})}
if(st.remindDue){const v=avisoValidade(sh),k='v'+sh.id;if(v&&Math.floor(Date.now()/6e4)*6e4===v.at&&!remindSent.has(k)){remindSent.add(k);notify(v.title,v.body,'validade','dupla',v.at)}}
const recent=v=>v&&Date.now()-new Date(v).getTime()<50*6e4;
if(st.remindReport&&m===rm&&!recent(state.reportSentAt)){const k=day+'r'+h;if(!remindSent.has(k)){remindSent.add(k);notify('Relatório da hora · '+String(h).padStart(2,'0')+':'+String(rm).padStart(2,'0'),'Hora de enviar o relatório para o grupo','relatorio','relatorios')}}
if(st.remindHourly&&m===+(st.remindHourlyMin??1)&&!recent(hourDoneAt(sh))){const k=day+'h'+h;if(!remindSent.has(k)){remindSent.add(k);const hc=hourCat(),rs=hc?roundItems(hc):[],left=rs.filter(r=>!r.checkedBy?.includes(sh.id)).length;notify('Rota da hora · '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'),left?left+(left===1?' item falta':' itens faltam')+(hc?' em '+hc:''):'Hora de passar a rota','rota')}}
if(st.remindPeak&&m===45){const next=shiftAreas.filter(a=>/^\d{2} - \d{2}$/.test(sh.areas?.[a]?.peak||'')&&+sh.areas[a].peak.slice(0,2)===(h+1)%24);const k=day+'p'+h;if(next.length&&!remindSent.has(k)){remindSent.add(k);notify('Pico em 15 minutos',next.join(', ')+' · '+sh.areas[next[0]].peak,'pico')}}}
function paintAvisos(){const sh=shift(),slot=document.querySelector('#avisos-slot');if(view!=='plantao'||!sh||!slot||document.querySelector('#modal-root .modal'))return;const h=avisos(sh);if(slot.innerHTML!==h)slot.innerHTML=h}
async function askNotify(){if(!('Notification'in window))return toast('Este navegador não mostra notificações. O aviso aparece só dentro do app.');if(Notification.permission==='default')await Notification.requestPermission().catch(()=>{});if(Notification.permission!=='granted')toast('Notificações bloqueadas. O aviso aparece só dentro do app.')}
// O backup mais novo: o arquivo que a pessoa fez ou a cópia no servidor. A do servidor não envelhece se nada mudou: só atrasa quando não está conseguindo guardar.
function ultimoBackup(){const c=cpLe(),arq=emMs(state.settings.lastBackup),srv=c?.peso?c.em:0,em=Math.max(arq,srv);return {em,noServidor:srv>arq,soAqui:!srv&&state.settings.lastBackupWhere==='celular',atrasado:Date.now()-em>=7*864e5&&(!srv||!!cpErro||navigator.onLine===false)}}
const bkDue=()=>!!state.shifts.length&&ultimoBackup().atrasado;
function backupNotice(){if(!bkDue())return '';const lb=ultimoBackup().em;return '<button type="button" class="av-row" data-action="export-backup"><span class="av-go"><b>Fazer backup</b><small>'+(lb?'Último '+ago(lb):'Ainda sem nenhum')+'</small></span><span class="av-ar" aria-hidden="true">›</span></button>'}
const redDays=()=>7,lower=n=>{n=nice(n);return n.charAt(0)+n.slice(1).toLowerCase()};
function dueNotices(){return state.checkCats.map(c=>{const l=(state.checks[c]||[]).map(x=>({x,d:dueInfo(x.date)})).filter(o=>o.d&&o.d.diff<=redDays(c)).sort((a,b)=>a.d.diff-b.d.diff);if(!l.length)return null;const o=l[0],n=l.length-1;return {k:'due-'+c,red:1,diff:o.d.diff,t:lower(o.x.name)+' '+(o.d.diff<0?'vencido há '+-o.d.diff+(o.d.diff===-1?' dia':' dias'):o.d.diff===0?'vence hoje':o.d.diff===1?'vence amanhã':'vence em '+o.d.diff+' dias'),s:c+(n?' · mais '+n+(n>1?' itens':' item'):''),v:'dupla',f:c}}).filter(Boolean).sort((a,b)=>a.diff-b.diff)}
const periodList=sh=>state.taskCats.find(c=>fold(c)===fold(periodName(sh.period)));
function shiftNotices(sh){const cat=periodList(sh),start=emMs(sh.createdAt),out=[];
if(!cat)return out;
const hc=hourCat(),{falta:left,at:genAt}=rotasGerais(sh);
const logAt=Math.max(0,...state.logs.filter(l=>l.shiftId===sh.id&&/desperd/i.test(l.type)).map(l=>emMs(l.at)));
tarefasDe(sh).filter(t=>(t.categories||[]).includes(cat)).forEach(t=>{const n=fold(t.name),k=t.doneBy?.includes(sh.id)?emMs(t.doneAt?.[sh.id])||1:0,add=(s,v,f,m=0)=>out.push({k:t.id,t:t.name,s,v,f,m});
const every=(hrs,last,v,f)=>{last=Math.max(k,last);const m=Math.floor((Date.now()-Math.max(last,start))/6e4);if(m>=hrs*60)add(last>1?'Última às '+timeBR(new Date(last))+', há '+lateTxt(m):'Ainda não feito neste plantão',v,f,m-hrs*60)};
if(/validade/.test(n)&&/hora/.test(n)){const b=out.length;every(1,Math.max(rotaFeitaAt(sh,hc),genAt),'rotas',hc);const sl=hc?roundItems(hc).map(r=>[r,vOf(hc,r.name)]).filter(([r,v])=>v&&vHours(v.validade)<=2).map(([r,v])=>r.name.replace(/^Quadro Validade:\s*/i,'')+' '+v.validade):[];if(out.length>b&&sl.length)out[b].s+=' · '+sl.slice(0,3).join(', ')+(sl.length>3?' e mais '+(sl.length-3):'')}
else if(/relatorio/.test(n))every(1,emMs(state.reportSentAt),'relatorios','');
else if(/desperdicio/.test(n))every(2,logAt,'lancamentos','');
else if(/rota.*validade/.test(n)){if(!k&&!genAt)add(left.length?'Falta '+left.slice(0,2).join(', ')+(left.length>2?' e mais '+(left.length-2):''):'',left.length?'rotas':'tarefas',left[0]||cat)}
else if(/estocag/.test(n)){const ec=rotaEstoque();if(!k&&!fechaSozinha(t,sh))add('',ec?'rotas':'tarefas',ec||cat)}else if(t.times?.length){const r=taskRows([t],sh).find(x=>!rowDone(x)&&lateMin(x,sh));if(r)out.push({k:t.id+'|'+r.k,t:t.name,s:'Era às '+r.time,v:'tarefas',f:cat,m:lateMin(r,sh)})}else if(!k)add('','tarefas',cat)});
return out}
function noticeRow(n){return '<div class="av-row'+(n.red?' is-red':'')+'"><button type="button" class="av-go" data-action="go" data-view="'+n.v+'"'+(n.f?' data-filter="'+esc(n.f)+'"':'')+'><b>'+esc(n.t)+'</b>'+(n.s?'<small>'+esc(n.s)+'</small>':'')+'</button>'+(n.red?'<span class="av-ar" aria-hidden="true">›</span>':'<label class="check-hit"><input class="check" type="checkbox" data-action="notice-done" data-k="'+n.k+'" aria-label="'+esc(n.t)+' já feito"></label>')+'</div>'}
// Em teste (Desenvolvedor): no lugar dos amarelos, um cartão só com o que vem primeiro. O mais atrasado passa na frente; o resto segue a ordem da lista do turno.
const proxLigado=()=>!!(state.settings.dev&&state.settings.proximo);
function proxCard(l){if(!l.length)return '';const [n,...r]=[...l].sort((a,b)=>b.m-a.m),s=n.s.replace(/, há [^·]+?(?= ·|$)/,'');
return '<div class="card prox"><span class="prox-tag'+(n.m?' is-late':'')+'">'+(n.m?'Atrasado '+lateTxt(n.m):'Próximo trabalho')+'</span><h2>'+esc(n.t)+'</h2>'+(s?'<p>'+esc(s)+'</p>':'')+'<div class="button-row">'+btn('Já fiz','notice-done','data-k="'+esc(n.k)+'"')+btn('Começar','go','data-view="'+n.v+'"'+(n.f?' data-filter="'+esc(n.f)+'"':''),'primary')+'</div>'+(r.length?'<details class="av-more" data-edit="avisos"'+(openEdits.has('avisos')?' open':'')+'><summary><span>Depois: <b>'+esc(r[0].t)+'</b>'+(r.length>1?' e mais '+(r.length-1):'')+'</span></summary>'+r.map(noticeRow).join('')+'</details>':'')+'</div>'}
function avisos(sh){const red=dueNotices(),yel=shiftNotices(sh),um=proxLigado(),top=um?[]:yel.slice(0,2),rest=um?[]:yel.slice(2);if(!red.length&&!yel.length)return '';return '<section class="section avisos" aria-label="Avisos">'+[...red,...top].map(noticeRow).join('')+(um?proxCard(yel):'')+(rest.length?'<details class="av-more" data-edit="avisos"'+(openEdits.has('avisos')?' open':'')+'><summary>Ver mais '+rest.length+'</summary>'+rest.map(noticeRow).join('')+'</details>':'')+'</section>'}
