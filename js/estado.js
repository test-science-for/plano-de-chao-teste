// Dados do app: o que fica salvo no celular, a lixeira e o Desfazer.
function fresh(){return {shifts:[],currentShiftId:null,routes:[],rounds:[],tasks:[{id:uid(),name:'Ambientar pães',categories:['Cozinha'],notes:'',archived:false,doneBy:[]}],logs:[],reports:[],photos:[],photoTrash:[],checks:{'Estoque seco':[],'Câmara de resfriados':[],'Câmara de congelados':[]},trash:[],settings:{theme:'light',showWeek:true},reportMetrics:{last:{},day:{},shift:{},month:{}},reportSections:{last:false,day:false,shift:false,month:false},reportMonth:{start:'',end:''},reportPeople:{sale:'',gp:'',ga:''},reportPeopleByShift:{},reportPresets:{gp:[],ga:[]},routeCats:[...routeCats],taskCats:[...taskCats],checkCats:[...checkCats],presets:{'Desperdício Incompleto':[],'Desperdício Completo':[],'Breaks':['Big Mac','Água','Refri','Quarteirão'],'Promoção':[]}}}
// O app instalado e uma aba do Chrome que ficou aberta usam os mesmos dados. `lido` é o texto que esta janela leu ou guardou por último; `daqui`, os dados dela naquela hora: o que difere deles foi mudado aqui.
let lido=null,daqui='';
function load(){try{lido=localStorage.getItem(KEY);const old=JSON.parse(lido||localStorage.getItem('plano-de-chao:data:v4')||'null');const x={...fresh(),...(old||{})};x.routeCats=x.routeCats?.length?x.routeCats:routeCats;x.taskCats=x.taskCats?.length?x.taskCats:taskCats;x.checkCats=x.checkCats?.length?x.checkCats:checkCats;x.routeCats=[...x.routeCats];x.taskCats=[...x.taskCats];for(const [items,cats] of [[x.routes,x.routeCats],[x.tasks,x.taskCats]])(items||[]).forEach(i=>{if(!i||typeof i!=='object')return;if(!Array.isArray(i.categories)||!i.categories.length)i.categories=['Sem categoria'];i.categories.forEach(c=>{if(typeof c==='string'&&!cats.includes(c))cats.push(c)})});x.checks=x.checks||{};for(const c of x.checkCats)x.checks[c]??=[];if(!x.duplaLojas||typeof x.duplaLojas!=='object'||typeof x.duplaLojas.atual!=='string')x.duplaLojas={atual:'Minha loja',outras:{}};if(!x.duplaLojas.outras||typeof x.duplaLojas.outras!=='object')x.duplaLojas.outras={};x.presets=x.presets||{};return x}catch{try{const raw=localStorage.getItem(KEY);if(raw)localStorage.setItem(KEY+':recuperar-'+Date.now(),raw)}catch{}return fresh()}}
// installPrompt e edit-category são referências dos fluxos PWA e de categorias.
const isFreshInstall=(()=>{try{return !localStorage.getItem(KEY)&&!localStorage.getItem('plano-de-chao:data:v4')}catch{return false}})();
let state=load(),view=sessionStorage.getItem('plano-current-view')||'plantao',routeFilter='Todas',taskFilter='Todas',checkFilter='Estoque seco',presetCategory='Desperdício Incompleto',photoContext='Geral',photoSel=null,draft=[{product:'',qty:1}],installEvent=null,reportSaveT=0;
state.settings={showWeek:true,...(state.settings||{})};
delete state.settings.capFirst;
state.reportMetrics={last:{},day:{},shift:{},month:{},...(state.reportMetrics||{})};
state.reportPeople={sale:'',gp:'',ga:'',...(state.reportPeople||{})};
state.reportSections={last:false,day:false,shift:false,month:false,...(state.reportSections||{})};
state.reportMonth={start:'',end:'',...(state.reportMonth||{})};
if(!state.settings?.monthAutoV50){if(state.reportMonth.start==='1'&&state.reportMonth.end==='13')state.reportMonth={start:'',end:''};(state.settings??={}).monthAutoV50=true}
state.reportPresets={gp:[],ga:[],...(state.reportPresets||{})};
const initialListsAdded=globalThis.PlanoSeeds?.applyAll(state);
state.settings??={};
const userDefs=isFreshInstall&&globalThis.PlanoSeeds?.applyUserDefaults?.(state);
state.settings.userDefaultsV28??=true;
state.settings??={};
let migrated=!!(initialListsAdded||userDefs);
if(!state.settings.defaultsV18){const rv='Rota de Validade';if(state.routeCats.includes(rv)&&state.routeCats.length>1&&!state.routes.some(r=>(r.categories||[]).includes(rv)))state.routeCats=state.routeCats.filter(c=>c!==rv);if(!state.taskCats.includes('Tarefas'))state.taskCats.unshift('Tarefas');if(!('Promoção' in state.presets))state.presets['Promoção']=[];state.settings.defaultsV18=true;migrated=true}
if(!state.settings.unarchiveV11){state.tasks.forEach(t=>{if(t.archived)t.archived=false});state.settings.unarchiveV11=true;migrated=true}
// Até a v0.109 os tempos do relatório eram os mesmos em todos os plantões: ficam com o que está aberto agora. O que estava fora do relatório continua fora.
if(!state.settings.temposV110){const sh=shift(),t={};for(const k of ['last','day','shift','month']){const m=state.reportMetrics[k]||{},on=!!state.reportSections[k];if(on||Object.values(m).some(Boolean))t[k]={...m,on}}if(state.reportMonth.end)t.month={...t.month,end:state.reportMonth.end};(sh||(state.avulso??={})).tempos??=t;if(sh&&state.reportPeople.sale)((state.reportPeopleByShift??={})[sh.id]??={gp:'',ga:''}).sale??=state.reportPeople.sale;state.settings.temposV110=true;migrated=true}
if(migrated){try{const t=JSON.stringify(state);localStorage.setItem(KEY,t);lido=t}catch{}}
daqui=JSON.stringify(state);
function shift(){return state.shifts.find(x=>x.id===state.currentShiftId)}
// A outra janela guardou depois que esta leu: vale o que ela guardou, com o que mudou aqui por cima, pedaço por pedaço. O Desfazer sai, porque levaria embora o que veio dela.
function juntaJanela(t){let dela;try{dela={...state,...JSON.parse(t)}}catch{return}
const agora=JSON.stringify(state),base=daqui;undoSnap=null;lido=t;daqui=JSON.stringify(dela);if(agora===base){state=dela;return}
const topo=Object.keys(dela),plano=x=>ligPlano(x,null,topo),era=plano(JSON.parse(base)),meu=plano(state),fica=plano(dela),vazio=v=>v===''||v==null||v===false||Array.isArray(v)&&!v.length;
for(const [k,v] of meu)if(era.has(k)?!ligIgual(era.get(k),v):!(vazio(v)&&fica.has(k)))fica.set(k,v);
for(const k of era.keys())if(!meu.has(k))fica.delete(k);
state=ligMonta(fica,dela,null,topo)}
// Quando a outra janela guarda, quando esta volta a aparecer e de tempos em tempos.
function leOutra(){const t=localStorage.getItem(KEY);if(!t||t===lido||apagando)return;juntaJanela(t);applyTheme();ligMudou();cpMexeu=ligPinta=true;ligDesenha()}
window.addEventListener('storage',e=>{if(e.key===KEY&&document.visibilityState==='visible')leOutra()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')leOutra()});
function grava(){const t=localStorage.getItem(KEY);if(t&&t!==lido)juntaJanela(t);const x=JSON.stringify(state);if(x!==lido)localStorage.setItem(KEY,x);lido=daqui=x}
/**
 * Grava o estado atual antes de avisar os serviços de sincronização.
 * @returns {boolean} Se o estado foi gravado com sucesso.
 */
function save(){try{grava()}catch{toast('Celular sem espaço. Apague fotos antigas e esvazie a lixeira em Menu › Fotos.');return false}applyTheme();ligMudou();cpMexeu=true;return true}
let undoSnap=null,undoTimer=null,undoAfter=null,undoVolta=null;
const undoKey=()=>JSON.stringify({...state,photos:0,settings:0});
const WEEK=7*864e5;
function trashIt(x,kind){x.trashKind=kind;x.trashedAt=now();state.trash=state.trash.filter(t=>!t?.trashedAt||Date.now()-new Date(t.trashedAt)<WEEK);state.trash.push(x)}
function trashList(){return state.trash.filter(t=>t&&t.trashKind&&Date.now()-new Date(t.trashedAt)<WEEK).sort((a,b)=>String(b.trashedAt).localeCompare(String(a.trashedAt)))}
// `undoVolta` devolve o que não mora em `state`, como as quantidades digitadas de um lote.
function keepUndo(){undoSnap=JSON.stringify(state);undoVolta=null}
// Trocar o nome de uma categoria leva tudo o que é guardado pelo nome dela: itens, lixeira, tempos, rodadas, lotes, datas, fotos e a mensagem das fotos.
const trocaChave=(o,de,para)=>Object.fromEntries(Object.entries(o||{}).map(([k,v])=>[k===de?para:k,v]));
function renomeiaCat(type,old,nome){const troca=l=>{const i=(l||[]).indexOf(old);if(i>=0)l[i]=nome},ctx={route:'Rotas',task:'Tarefas',log:'Lançamentos'}[type],tempos=type==='route'?roundItems(old).map(r=>[r.name,vTempo(old,r.name)]):[];
if(type==='route'||type==='task')[...(type==='route'?state.routes:state.tasks),...state.trash.filter(t=>t?.trashKind===type)].forEach(x=>troca(x.categories));
if(type==='route'){troca(state.routeCats);if(routeFilter===old)routeFilter=nome;state.rounds.forEach(r=>{if(r.category===old)r.category=nome});const M=vMine().itens,de=vChave(old,''),para=vChave(nome,'');if(de!==para)for(const k of Object.keys(M))if(k.startsWith(de)){M[para+k.slice(de.length)]=M[k];delete M[k]}tempos.forEach(([n,v])=>{if(vTempo(nome,n)!==v)vPoe(nome,n,v)})}
else if(type==='task'){troca(state.taskCats);if(taskFilter===old)taskFilter=nome}
else if(type==='check'){troca(state.checkCats);if(checkFilter===old)checkFilter=nome;state.checks=trocaChave(state.checks,old,nome);state.duplaFora=trocaChave(state.duplaFora,old,nome);limpoAt=trocaChave(limpoAt,old,nome);for(const t of Object.values(state.duplaLojas?.outras||{}))if(t?.checks&&!(nome in t.checks)){troca(t.cats);t.checks=trocaChave(t.checks,old,nome);t.fora=trocaChave(t.fora,old,nome)}}
else{state.presets=trocaChave(state.presets,old,nome);if(presetCategory===old)presetCategory=nome;state.logs.forEach(l=>{if(l.type===old)l.type=nome});for(const k of Object.keys(presetQty))if(k.startsWith(old+'|')){presetQty[nome+k.slice(old.length)]=presetQty[k];delete presetQty[k]}}
if(ctx){[...state.photos,...(state.photoTrash||[])].forEach(p=>{if(p?.context===ctx&&p.category===old)p.category=nome});if(state.shareMsgs)state.shareMsgs=trocaChave(state.shareMsgs,ctx+'|'+old,ctx+'|'+nome)}}
// Onde a pessoa parou: rota, lista, tipo e quantidades ainda não salvas. Vale só para o plantão em que foi guardado.
const AGORA_KEY='plano-de-chao:agora';
let agoraFeito='',apagando=false;
// Quantidade digitada e não salva é do plantão em que foi digitada. Trocou de plantão, ela espera lá; voltou, ela reaparece.
let qtdDe,qtdOutros={};
function donoQtd(){const id=state.currentShiftId;if(id===qtdDe)return;if(qtdDe&&lotTem())qtdOutros=Object.fromEntries([...Object.entries(qtdOutros),[qtdDe,{qtd:{...presetQty},outros:draft}]].slice(-5));const s=qtdOutros[id];delete qtdOutros[id];qtdDe=id;presetQty={...s?.qtd};draft=s?.outros?.length?s.outros:[{product:'',qty:1}]}
function guardaAgora(){if(apagando)return;donoQtd();try{const x=JSON.stringify({shift:state.currentShiftId,rota:routeFilter,lista:taskFilter,tipo:presetCategory,quadro:checkFilter,qtd:presetQty,outros:draft,plantoes:qtdOutros});if(x!==agoraFeito){localStorage.setItem(AGORA_KEY,x);agoraFeito=x}}catch{}}
function lerAgora(){qtdDe=state.currentShiftId;try{const x=JSON.parse(localStorage.getItem(AGORA_KEY));if(!x)return;qtdOutros=x.plantoes||{};if(!x.shift||x.shift!==state.currentShiftId)return;for(const [k,f] of [['rota',v=>routeFilter=v],['lista',v=>taskFilter=v],['tipo',v=>presetCategory=v],['quadro',v=>checkFilter=v]])if(typeof x[k]==='string')f(x[k]);for(const [k,n] of Object.entries(x.qtd||{}))if(Number.isFinite(n)&&n>0)presetQty[k]=n;if(Array.isArray(x.outros)&&x.outros.length)draft=x.outros.filter(d=>d&&typeof d==='object').map(d=>({product:String(d.product||''),qty:d.qty||1}));if(!draft.length)draft=[{product:'',qty:1}]}catch{}}
