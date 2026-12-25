// Tela Dados e backup: a situação numa linha e o resto em caixas fechadas. Aqui também ficam exportar, importar, o padrão da loja e o que chega pelo Compartilhar.
const bkCaixa=(k,cara,dentro)=>'<details class="section card edit-box '+(k==='bk-srv'?'upd-card':'set-box')+'" data-edit="'+k+'"'+(openEdits.has(k)?' open':'')+'><summary>'+cara+'</summary>'+dentro+'</details>';
const bkLinha=(i,t,a,n)=>'<button type="button" class="quick" data-action="'+a+'"><span class="quick-icon">'+ic(i)+'</span><b>'+t+'</b>'+(n?'<small>'+n+'</small>':'')+'</button>';
const bkQuando=v=>new Date(v).toDateString()===new Date().toDateString()?'hoje, '+timeBR(v):dateTimeBR(v);
// Com a cópia no servidor ligada, a linha da situação também abre: dentro ficam Desligar e Guardar agora.
function bkSituacao(){const u=ultimoBackup(),c=SERVIDOR_AVISOS&&cpLe(),parada=c&&cpErro==='grande',local=u.em&&u.soAqui;
const [t,s]=parada?['Cópia parada','Ficou grande demais para o servidor. Use a cópia em arquivo.']:!u.em?c?['Cópia ligada','Ainda não guardou nada']:['Sem backup','Seus dados estão só neste celular']:local&&!u.atrasado?['Cópia só no celular','Se perder o celular, perde a cópia']:[u.atrasado?'Backup atrasado':'Backup em dia',(u.noServidor?'No servidor · ':'Em arquivo · ')+bkQuando(u.em)],mal=!u.em||u.atrasado||local||parada;
const cara='<span class="upd-row"><span class="badge-ic'+(mal?' is-new':'')+'">'+ic(mal?'clock':'ok')+'</span><span class="upd-main"><b>'+t+'</b><small class="upd-status">'+s+'</small></span></span>';
return c?bkCaixa('bk-srv',cara,cpBox()):'<section class="section card upd-card">'+cara+(SERVIDOR_AVISOS?cpBox():'')+'</section>'}
function backup(){return head('Dados e backup')+bkSituacao()+
bkCaixa('bk-arq','<h2>Cópia em arquivo</h2>','<div class="quick-list">'+bkLinha('share','Mandar para Drive ou WhatsApp','export-backup')+bkLinha('bk',iOS?'Salvar em Arquivos':'Salvar no celular','download-backup')+(state.photos.length?bkLinha('img','Baixar as fotos','download-all-photos','não vão no arquivo'):'')+'</div>')+
bkCaixa('bk-traz','<h2>Trazer de volta</h2>','<div class="quick-list">'+(SERVIDOR_AVISOS?bkLinha('shield','Do servidor','cp-traz'):'')+'<label class="quick"><span class="quick-icon">'+ic('bk')+'</span><b>De um arquivo</b><input id="import-file" type="file" hidden></label>'+bkLinha('trash','Excluídos nos últimos 7 dias','ver-excluidos',trashList().length)+'</div>')+
bkCaixa('bk-apaga','<h2>Apagar dados</h2>',btn(ic('trash')+'<span>Apagar tudo deste celular</span>','wipe-ask','','danger wide'))}
function excluidos(){const l=trashList(),nm=t=>t.trashKind==='shift'?'Plantão de '+dateBR(t.date):(t.trashKind==='task'?'Tarefa':'Item de rota')+': '+(t.name||t.title||'');
modal('Excluídos',l.length?'<ul class="trash-list">'+l.map(t=>'<li><span><b>'+esc(nm(t))+'</b><small>Excluído '+ago(t.trashedAt)+'</small></span>'+btn('Restaurar','restore-trash','data-id="'+esc(t.id)+'"')+'</li>').join('')+'</ul>':'<p class="muted">Nada excluído. Plantões, tarefas e itens de rota que você excluir ficam aqui por 7 dias.</p>')}
const BAD_KEYS=new Set(['__proto__','constructor','prototype']);
function cleanItems(q,named){return (Array.isArray(q)?q:[]).filter(x=>x&&typeof x==='object'&&typeof x.id==='string'&&(named?typeof x.name==='string':(x.name===undefined||typeof x.name==='string')))}
// Retrato das listas como vieram com o app, guardado na primeira abertura. Enquanto for igual, a pessoa ainda não usou este celular (plantão aberto e vazio não conta).
const enxuga=v=>Array.isArray(v)?v.map(enxuga):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,enxuga(v[k])]).filter(([,x])=>x&&(typeof x!=='object'||Object.keys(x).length))):v;
function retrato(){const t=JSON.stringify(enxuga({...state,settings:0,shifts:0,currentShiftId:0}));let h=5381;for(let i=0;i<t.length;i++)h=h*33+t.charCodeAt(i)|0;return t.length+'.'+h}
const plantaoVazio=s=>!Object.keys(enxuga({...s,id:0,date:0,period:0,createdAt:0})).length;
const semUso=()=>!elo&&!!state.settings.inicio&&state.shifts.every(plantaoVazio)&&state.settings.inicio===retrato();
const LISTAS_ID=['shifts','routes','rounds','tasks','logs','reports','photos','trash','missions','shareLog'],mapaDe=(o,f)=>Object.fromEntries(Object.entries(o&&typeof o==='object'&&!Array.isArray(o)?o:{}).filter(([k])=>!BAD_KEYS.has(k)).map(([k,v])=>[k,f(v)]).filter(([,v])=>v!==undefined));
// Celular sem uso: os dados do arquivo entram no lugar dos daqui. O que o arquivo não tem fica como está.
function dadosDoBackup(x){const o={...state},base={...fresh(),shareMsgs:{},shareLog:[],missions:[],duplaFora:{},duplaLojas:{},validadesMinhas:{},validades:{},avulso:{}},tipo=v=>Array.isArray(v)?'lista':v===null?'object':typeof v;
for(const [k,v] of Object.entries(x.data)){if(BAD_KEYS.has(k)||k==='photos'||k==='photoTrash'||k in base&&tipo(v)!==tipo(base[k])&&k!=='currentShiftId')continue;
o[k]=/Cats$/.test(k)?v.filter(c=>typeof c==='string'):k==='checks'||k==='duplaFora'?mapaDe(v,l=>cleanItems(l,true)):k==='presets'?mapaDe(v,l=>Array.isArray(l)?l.filter(p=>typeof p==='string'):undefined):LISTAS_ID.includes(k)?cleanItems(v,['routes','tasks','missions'].includes(k)):v}
const aqui=shift(),tem=s=>o.shifts.some(y=>y.id===s.id||y.date===s.date&&y.period===s.period);
o.shifts=[...o.shifts,...state.shifts.filter(s=>!tem(s))];
const la=o.shifts.find(s=>s.id===o.currentShiftId);o.currentShiftId=(aqui&&(!la||aqui.date>la.date)&&o.shifts.includes(aqui)?aqui:la)?.id||null;
o.settings={...o.settings};delete o.settings.inicio;const em=new Date(x.createdAt||'');if(!isNaN(em)&&!(new Date(o.settings.lastBackup||0)>em)){o.settings.lastBackup=em.toISOString();delete o.settings.lastBackupWhere}
return o}
// Reabre o app depois de trocar: assim os ajustes de dados de versões antigas rodam como em qualquer celular.
function trocaTudo(x){const novo=dadosDoBackup(x),t=JSON.stringify(novo),copia=KEY+':antes-restaurar',poe=()=>{try{localStorage.setItem(KEY,t);return true}catch{return false}};
try{localStorage.setItem(copia,JSON.stringify(state))}catch{}
if(!poe()){localStorage.removeItem(copia);if(!poe()){save();toast('Este celular está sem espaço para o backup.');return false}}
state=novo;try{sessionStorage.setItem('plano-restaurado','1')}catch{}location.href=location.pathname+(sharedFiles.length?'?share=1':'');return true}
// Na volta: avisa, e pede a permissão se os lembretes vieram ligados.
function avisaRestaurado(){let v=null;try{v=sessionStorage.getItem('plano-restaurado');sessionStorage.removeItem('plano-restaurado')}catch{}if(!v)return;toast('Backup restaurado');if(querFechado()&&'Notification'in window&&Notification.permission==='default')modal('Backup restaurado','<p>Os lembretes vieram ligados. Para tocarem neste celular, falta permitir as notificações.</p><div class="button-row modal-actions">'+btn('Agora não','close')+btn('Permitir','permite-avisos','','primary')+'</div>')}
function mergeData(a,b){const o={...a},vazio=v=>v==null||v===''||Array.isArray(v)&&!v.length,
// Item que existe nos dois: vale o deste celular. Do arquivo vêm só o que aqui está em branco e as marcações dos plantões que não existiam aqui.
meus=new Set((a.shifts||[]).map(s=>s.id)),junta=(x,y)=>{const r={...x};for(const [k,v] of Object.entries(y))if(!BAD_KEYS.has(k)&&!/^(id|archived|(checked|done)(By|At))$/.test(k)&&vazio(x[k])&&!vazio(v))r[k]=v;
for(const [l,h] of [['checkedBy','checkedAt'],['doneBy','doneAt']]){const vem=(Array.isArray(y[l])?y[l]:[]).filter(m=>typeof m==='string'&&!meus.has(m.split('@')[0])&&!x[l]?.includes(m));if(!vem.length)continue;r[l]=[...(x[l]||[]),...vem];for(const m of vem)if(typeof y[h]?.[m]==='string')r[h]={...r[h],[m]:y[h][m]}}return r},
// Tarefa e item de rota com o mesmo nome nas mesmas listas são o mesmo item, mesmo que cada celular tenha criado o seu.
nome=x=>fold(x.name)+'|'+[...(x.categories||[])].map(fold).sort().join('|'),
mesmo=(p,q)=>{const l=[...(p||[])];for(const y of cleanItems(q,true)){let i=l.findIndex(x=>x.id===y.id);if(i<0)i=l.findIndex(x=>!x.archived&&!y.archived&&nome(x)===nome(y));if(i<0)l.push(y);else l[i]=junta(l[i],y)}return l},
u=(p,q,named)=>{const m=new Map((p||[]).map(x=>[x.id,x]));cleanItems(q,named).forEach(x=>{if(!m.has(x.id))m.set(x.id,x)});return[...m.values()]};
for(const k of LISTAS_ID)o[k]=k==='routes'||k==='tasks'?mesmo(a[k],b[k]):u(a[k],b[k],k==='missions');
for(const k of ['routeCats','taskCats','checkCats'])o[k]=[...new Set([...(a[k]||[]),...(Array.isArray(b[k])?b[k]:[]).filter(x=>typeof x==='string')])];
o.checks={...a.checks};
for(const c of Object.keys(b.checks||{}))if(!BAD_KEYS.has(c)){const bl=Array.isArray(b.checks[c])?b.checks[c]:[];o.checks[c]=u(o.checks[c],bl,true).map(x=>{const y=bl.find(z=>z&&z.id===x.id);return y&&!x.date&&typeof y.date==='string'&&/^[\d/-]{6,10}$/.test(y.date)?{...x,date:y.date,done:!!y.done}:x})}
if(!o.validades&&b.validades&&Array.isArray(b.validades.itens))o.validades=b.validades;
{const A=a.validadesMinhas||{},B=b.validadesMinhas&&typeof b.validadesMinhas==='object'?b.validadesMinhas:{},cl=(x,ok)=>Object.fromEntries(Object.entries(x&&typeof x==='object'?x:{}).filter(([k,v])=>!BAD_KEYS.has(k)&&ok(v))),txt=v=>typeof v==='string'&&v.length<24,hrs=v=>typeof v==='number'&&v>0;o.validadesMinhas={itens:{...cl(B.itens,txt),...cl(A.itens,txt)},produtos:{...cl(B.produtos,hrs),...cl(A.produtos,hrs)}}}
o.presets={...a.presets};
for(const c of Object.keys(b.presets||{}))if(!BAD_KEYS.has(c)&&Array.isArray(b.presets[c]))o.presets[c]=[...new Set([...(o.presets[c]||[]),...b.presets[c].filter(x=>typeof x==='string')])];
o.reportPeopleByShift={...(b.reportPeopleByShift||{}),...(a.reportPeopleByShift||{})};
o.currentShiftId=a.currentShiftId||b.currentShiftId||null;
o.shareMsgs={...mapaDe(b.shareMsgs,v=>typeof v==='string'?v:undefined),...a.shareMsgs};
{const fora=mapaDe(b.duplaFora,l=>cleanItems(l,true));o.duplaFora={...a.duplaFora};for(const [c,l] of Object.entries(fora))o.duplaFora[c]=u(o.duplaFora[c],l.filter(x=>!(o.checks[c]||[]).some(y=>y.id===x.id)),true)}
{const L=a.duplaLojas||{atual:'Minha loja',outras:{}};o.duplaLojas={...L,outras:{...mapaDe(b.duplaLojas?.outras,v=>v&&typeof v==='object'?v:undefined),...L.outras}};delete o.duplaLojas.outras[L.atual]}
return o}
let sharedFiles=[],sharedBackup=null;
const textoBackup=espaco=>JSON.stringify({format:'plano-de-chao-backup',createdAt:now(),data:{...state,photos:[],photoTrash:[]}},null,espaco);
const lerArquivoBackup=(()=>{const normal=raw=>{try{const x=JSON.parse(raw);return x&&x.format==='plano-de-chao-backup'&&x.data&&typeof x.data==='object'?x:null}catch{return null}},particular=raw=>{try{const x=JSON.parse(raw);return x&&x.format==='plano-de-chao-particular'?x:null}catch{return null}};return{normal,particular}})();
// Arquivo particular (validades, check-lists resumidos, preventivas): material da rede que fica só no celular, nunca no app publicado.
function applyPrivate(x,lab='Arquivo particular'){const novo=lab==='Padrão da loja'&&semUso();try{localStorage.setItem(KEY+':antes-particular',JSON.stringify(state))}catch{}
keepUndo();const antes=undoSnap;
const out=[],v=x.validades;
if(v&&Array.isArray(v.itens)){state.validades={itens:v.itens.filter(i=>i&&str(i.item)&&str(i.validade)).map(i=>({rota:str(i.rota),item:i.item,validade:i.validade,confirmar:str(i.confirmar)})),produtos:(Array.isArray(v.produtos)?v.produtos:[]).filter(p=>p&&str(p.nome)&&Number(p.horas)>0).map(p=>({nome:p.nome,horas:+p.horas,onde:str(p.onde),outras:str(p.outras),confirmar:str(p.confirmar)})),at:now()};out.push(state.validades.itens.length+' validades')}
// Check-list curto (v0.82, pedido dele: só a versão curta). Cada linha é [curta, ...textos antigos]: a curta fica no lugar da longa (e da curta antiga), com a marcação; o que ele criou continua.
const L={},cc=x.checklistCurto;
for(const [c,l] of Object.entries(x.checklists||{}))if(Array.isArray(l))L[c]=l.filter(p=>Array.isArray(p)&&str(p[0])&&str(p[1])).map(p=>[p[1],p[0]]);
if(cc?.listas)for(const [c,l] of Object.entries(cc.listas))if(Array.isArray(l))L[c]=l.filter(p=>Array.isArray(p)&&str(p[0])&&p.every(str));
let nL=0;
for(const [c,l] of Object.entries(L)){const inC=r=>(r.categories||[]).includes(c),at=state.routes.findIndex(inC);if(at<0)continue;const keep=[],drop=new Set();let ch=0;for(const [nv,...old] of l){const ks=new Set([nv,...old].map(fold)),hit=state.routes.filter(r=>inC(r)&&!keep.includes(r)&&!drop.has(r)&&ks.has(fold(r.name)));let it=hit.find(r=>fold(r.name)===fold(nv))||hit[0];if(it){if(it.name!==nv){it.name=nv;ch++}}else{it={id:uid(),name:nv,categories:[c],checkedBy:[]};ch++}keep.push(it);hit.forEach(h=>{if(h===it)return;drop.add(h);ch++;it.checkedBy=[...new Set([...(it.checkedBy||[]),...(h.checkedBy||[])])];if(h.checkedAt)it.checkedAt={...h.checkedAt,...it.checkedAt}})}
const gone=new Set();drop.forEach(h=>{if(h.categories.length>1)h.categories=h.categories.filter(y=>y!==c);else gone.add(h)});const pos=state.routes.slice(0,at).filter(r=>!keep.includes(r)&&!gone.has(r)).length;state.routes=state.routes.filter(r=>!keep.includes(r)&&!gone.has(r));state.routes.splice(pos,0,...keep);if(ch)nL++}
if(cc)state.settings.ckCurto=cc.versao||1;
if(nL)out.push('check-list curto em '+nL+(nL>1?' listas':' lista'));
const du=x.dupla;
if(du?.listas&&typeof du.listas==='object'){let nD=0;for(const [c,l] of Object.entries(du.listas)){if(!Array.isArray(l))continue;if(!state.checkCats.includes(c))state.checkCats.push(c);const cur=state.checks[c]||[],used=new Set(),out2=[];for(const p of l){if(!Array.isArray(p)||!p.every(str)||!p[0])continue;const ks=p.map(fold);const fora=(state.duplaFora||={})[c]||=[];let it=cur.find(y=>!used.has(y)&&ks.includes(fold(y.name)));if(!it){const j=fora.findIndex(y=>ks.includes(fold(y.name)));if(j>=0)it=fora.splice(j,1)[0]}if(it){if(it.name!==p[0])it.name=p[0]}else it={id:uid(),name:p[0],date:'',done:false};used.add(it);out2.push(it)}const fora=state.duplaFora[c]||[];cur.forEach(y=>{if(!used.has(y)&&String(y.id).startsWith('seed-')){used.add(y);fora.push(y)}});const novo=[...out2,...cur.filter(y=>!used.has(y))];if(novo.some((y,i)=>y!==cur[i])||novo.length!==cur.length)nD++;state.checks[c]=novo}state.settings.duplaPadrao=du.versao||1;if(nD)out.push('Dupla checagem na ordem dos quadros')}
const t=x.tarefas;
if(t&&str(t.categoria)&&Array.isArray(t.itens)){const c=t.categoria;let k=0;if(!state.taskCats.includes(c))state.taskCats.push(c);t.itens.forEach(i=>{if(!i||!str(i.nome)||state.tasks.some(y=>!y.archived&&fold(y.name)===fold(i.nome)&&(y.categories||[]).includes(c)))return;state.tasks.push({id:uid(),name:i.nome,categories:[c],notes:str(i.notas),archived:false,doneBy:[],doneAt:{},times:[]});k++});if(k)out.push(k+(k>1?' tarefas':' tarefa')+' em '+c)}
if(novo)state.settings.inicio=retrato();
if(!save()){state=JSON.parse(antes);undoSnap=null;undoVolta=null;render();return false}
render();
if(lab==='Padrão da loja'){if(out.length&&state.shifts.length)toast('Padrão da loja atualizado')}else toast(out.length?lab+': '+out.join(' · '):lab+' já estava aplicado');
return true}
// Padrão da loja (validades, check-list curto e Preventivas): entra sozinho, uma vez por versão do padrão. O check-list curto tem versão própria e troca as linhas longas; o resto não apaga nem renomeia nada do usuário.
async function padraoLoja(){try{const r=await fetch('padrao-loja.json?v='+APP_BUILD);if(!r.ok)return;const x=lerArquivoBackup.particular(await r.text());if(!x)return;const era=state.settings.padraoLoja;if((era||0)<(x.versao||1)){state.settings.padraoLoja=x.versao||1;if(!applyPrivate(x,'Padrão da loja'))state.settings.padraoLoja=era}else{const p={};if(x.checklistCurto&&(state.settings.ckCurto||0)<(x.checklistCurto.versao||1))p.checklistCurto=x.checklistCurto;if(x.dupla&&(state.settings.duplaPadrao||0)<(x.dupla.versao||1))p.dupla=x.dupla;if(Object.keys(p).length)applyPrivate(p,'Padrão da loja')}}catch{}}
function restoreBackup(raw){const p=lerArquivoBackup.particular(raw);if(p)return applyPrivate(p);const x=lerArquivoBackup.normal(raw);if(!x){toast('Este arquivo não é um backup do Plano de Chão.');return false}if(semUso())return trocaTudo(x);const antes=state;state=mergeData(state,x.data);if(!save()){state=antes;return false}migratePhotos();toast('Backup restaurado');render();return true}
const isBackupFile=f=>/\.(txt|json)$/i.test(f.name||'')||/^(text\/|application\/json)/.test(f.type||'');
async function clearShared(keys){try{const c=await caches.open('plano-share');for(const k of keys)await c.delete(k)}catch{}}
// Backup que chegou pelo Compartilhar (ex.: arquivo do WhatsApp): mostra de quando é e o que tem, e só junta depois do toque.
function askSharedBackup(){const {x}=sharedBackup,d=x.data,c=(v,a,b)=>v+' '+(v===1?a:b),n=(l,a,b)=>c((d[l]||[]).length,a,b),rk=(d.routes||[]).filter(r=>r.categories?.some(isCk)).length;modal('Backup recebido','<p>Arquivo de '+esc(dateTimeBR(x.createdAt)||'data desconhecida')+'.</p><p class="muted">'+[n('shifts','plantão','plantões'),c((d.routes||[]).length-rk,'item de rota','itens de rota'),c(rk,'item de check-list','itens de check-list'),n('tasks','tarefa','tarefas')].join(' · ')+'</p><p class="mini muted">'+(semUso()?'Este celular ainda está sem uso: ele fica igual ao do arquivo, com as configurações.':'Junta com os dados deste celular. Não apaga nada.')+'</p><div class="button-row modal-actions">'+btn('Agora não','shared-backup-skip')+btn(ic('bk')+'<span>Restaurar</span>','shared-backup-ok','','primary')+'</div>')}
async function afterSharedBackup(ok){const b=sharedBackup;sharedBackup=null;document.querySelector('#modal-root').innerHTML='';if(!b)return;await clearShared(b.keys);if(ok&&restoreBackup(b.raw)&&sessionStorage.getItem('plano-restaurado'))return;if(sharedFiles.length)askSharedPhotos()}
async function receiveShared(){let c=null,keys=[];try{c=await caches.open('plano-share');keys=await c.keys()}catch{}if(!keys.length)return;const files=[],bk=[];for(const k of keys){const res=await c.match(k);if(!res)continue;const b=await res.blob(),f=new File([b],decodeURIComponent(res.headers.get('x-name')||'foto.jpg'),{type:b.type||'image/jpeg'});if(isBackupFile(f))bk.push([k,f]);else files.push(f)}sharedFiles=files;if(bk.length){let x=null,raw='';for(const [,f] of bk){raw=await f.text();const p=lerArquivoBackup.particular(raw);if(p){await clearShared(bk.map(([k])=>k));applyPrivate(p);return}x=lerArquivoBackup.normal(raw);if(x)break}if(x){sharedBackup={x,raw,keys:bk.map(([k])=>k)};askSharedBackup();return}await clearShared(bk.map(([k])=>k));toast('Este arquivo não é um backup do Plano de Chão.')}if(files.length)askSharedPhotos()}
// O sw.js não conseguiu guardar tudo o que veio do outro app: sem aviso, pareceria que nada foi mandado.
const naoChegou=(n,cheio)=>toast((n>1?n+' arquivos não chegaram':'O arquivo não chegou')+(cheio?': celular sem espaço':'. Compartilhe de novo'));
function askSharedPhotos(){const files=sharedFiles;const o=(v,l)=>'<option value="'+esc(v)+'">'+esc(l)+'</option>';modal('Fotos recebidas','<p class="muted">'+files.length+(files.length>1?' fotos chegaram':' foto chegou')+' de outro app. Onde guardar?</p><form class="form"><select class="select" id="share-dest" aria-label="Onde guardar">'+o('Geral|','Geral')+routeCatsHere().map(c=>o('Rotas|'+c,'Rotas · '+c)).join('')+state.taskCats.map(c=>o('Tarefas|'+c,'Tarefas · '+c)).join('')+Object.keys(state.presets).map(c=>o('Lançamentos|'+c,'Lançar · '+c)).join('')+'</select><div class="button-row modal-actions">'+btn('Guardar fotos','save-shared','','primary')+'</div></form>')}
async function saveShared(){const v=(document.querySelector('#share-dest')?.value||'Geral|').split('|'),ctx=v[0],cat=v.slice(1).join('|');const files=sharedFiles;sharedFiles=[];document.querySelector('#modal-root').innerHTML='';if(files.length)await addPhotoFiles(files,ctx,cat);try{const c=await caches.open('plano-share');for(const k of await c.keys())await c.delete(k)}catch{}photoContext=['Geral','Plantão','Rotas','Tarefas','Lançamentos'].includes(ctx)?ctx:'Geral';go('fotos')}
