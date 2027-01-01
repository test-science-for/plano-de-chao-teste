// Peças de tela e desenho: tema, avisos rápidos, botões, caixas, janelas e render().
function applyTheme(){const t=state.settings.theme||'light',r=document.documentElement,c=state.settings.contrast||'system';r.dataset.theme=t;const st=state.settings,dark=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);r.dataset.radius=st.radius||'medio';r.dataset.density=st.density||'compacta';r.dataset.skin='papel';r.dataset.motion=st.motion===false?'off':'on';r.dataset.contrast=(c==='high'||(c==='system'&&matchMedia('(prefers-contrast: more)').matches))?'high':'normal';const tb=document.querySelector('#theme-btn');if(tb&&tb.dataset.dark!==String(dark)){tb.dataset.dark=dark;tb.innerHTML=ic(dark?'moon':'sun');tb.setAttribute('aria-label',dark?'Trocar para o tema claro':'Trocar para o tema escuro')}const m=document.querySelector('meta[name=theme-color]');if(m)m.content=getComputedStyle(r).getPropertyValue('--bg').trim()||(dark?'#161614':'#FBFAF7')}
// Caixas abertas. A parte da última hora do relatório já nasce aberta: é a que se usa toda hora.
const openEdits=new Set(['rep-last']);
document.addEventListener('change',e=>{const k=e.target?.dataset?.shareMsg;if(k==null)return;state.shareMsgs={...(state.shareMsgs||{}),[k]:e.target.value.trim()};save();toast('Mensagem salva')});
// O navegador só avisa que a caixa abriu ou fechou um instante depois do toque. Se a tela for redesenhada nesse meio, vale o toque.
const tocadas=new Map();
document.addEventListener('click',e=>{const d=e.target.closest?.('summary')?.parentElement;if(d?.dataset.edit)tocadas.set(d.dataset.edit,!d.open)});
document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.matches&&d.matches('details[data-edit]')){tocadas.delete(d.dataset.edit);if(d.open){if(!openEdits.has(d.dataset.edit))d.classList.add('opening');openEdits.add(d.dataset.edit)}else openEdits.delete(d.dataset.edit)}},true);
let avisoEm=0,cheioEm=0;
// Não coube no celular: o "Lote salvo" que viria logo atrás seria mentira, então não entra por cima do aviso.
const cobreCheio=t=>{if(/sem espaço/i.test(t)){cheioEm=Date.now();return false}return Date.now()-cheioEm<800};
// Aviso que já estava na tela sai quando a pessoa abre uma janela ou troca de tela. O que nasceu junto com a troca fica.
function somAviso(){if(Date.now()-avisoEm>400)document.querySelector('#toast')?.classList.remove('show','has-undo')}
function undoToast(text){if(cobreCheio(text))return;avisoEm=Date.now();undoAfter=undoSnap?undoKey():null;const x=document.querySelector('#toast');if(!x)return;clearTimeout(undoTimer);x.innerHTML='<span>'+esc(avisoTxt(text))+'</span>'+(undoSnap?'<button type="button" class="undo-btn" data-action="undo">Desfazer</button>':'');x.classList.remove('leve');x.classList.add('show','has-undo');undoTimer=setTimeout(()=>{x.classList.remove('show','has-undo');undoSnap=null},6000)}
// Todo aviso rápido passa por aqui: uma frase sai sem ponto, duas ou mais saem com ponto, e texto longo fica mais tempo.
const avisoTxt=t=>{t=String(t||'').trim();return /[.!?…:]\s+\S/.test(t)&&!/^[^.!?…]*:\s[^.!?…]*$/.test(t)?t.replace(/([^.!?…])$/,'$1.'):t.replace(/\.$/,'')},avisoMs=t=>Math.max(2200,Math.min(7000,900+t.length*55));
function toast(text){if(cobreCheio(text))return;avisoEm=Date.now();const x=document.querySelector('#toast');if(!x)return;const t=avisoTxt(text);clearTimeout(undoTimer);x.classList.remove('has-undo','leve');x.textContent=t;x.classList.add('show');undoTimer=setTimeout(()=>x.classList.remove('show'),avisoMs(t))}
// Pergunta antes do que não tem volta (ou leva vários itens junto). O resto não pergunta: tem Desfazer.
let askRes=null;
function perguntar(title,text,yes){return new Promise(r=>{askRes=r;modal(esc(title),'<p>'+esc(text)+'</p><div class="button-row modal-actions">'+btn('Cancelar','ask-no')+btn(yes,'ask-yes','','danger')+'</div>')})}
// Quem rola a tela: no iPhone, a caixa do app (iphone.css); nos outros, a página.
const rolagem=()=>iOS?document.querySelector('.app-shell'):window,rolou=()=>iOS?rolagem().scrollTop:scrollY;
// O teclado do iPhone empurra a página para cima e às vezes não devolve.
if(iOS)document.addEventListener('focusout',()=>setTimeout(()=>{if(!document.activeElement?.matches('input,textarea,select'))scrollTo(0,0)},120));
// Telas que não estão na barra de baixo: têm a seta de voltar no topo, e a barra marca o Menu.
const DO_MENU=['historico','fotos','backup','config','dupla','usar','quadro','relatorios','validades','novidades','desenvolvedor','duplavoz'];
// Voltar deixa a tela na altura em que ela estava. O Android faz isso com a página; no iPhone quem rola é a caixa do app.
const paradaEm={};
// `lugar` é onde a pessoa está na fila do Voltar do celular: na hora do Voltar, ele diz de onde ela está saindo.
let lugar=null;
const empurra=s=>{history.pushState(s,'');lugar=s};
function go(v){const nv=v!==view;if(nv){somAviso();paradaEm[view]=rolou();empurra({v,de:view});ordering=false}view=v;render();if(nv){const a=document.querySelector('#app');a.classList.remove('view-enter');void a.offsetWidth;a.classList.add('view-enter');focaTitulo()}rolagem().scrollTo(0,0)}
function btn(label,action,attrs='',kind=''){return '<button type="button" class="button '+kind+'" data-action="'+action+'" '+attrs+'>'+label+'</button>'}
function icon(label,action,attrs=''){return '<button type="button" class="icon-button" data-action="'+action+'" '+attrs+' aria-label="'+esc(label)+'" title="'+esc(label)+'">'+(/^Edit/.test(label)?ic('edit'):/^(Excluir|Remover)/.test(label)?ic('trash'):/^Arquivar/.test(label)?ic('arch'):label)+'</button>'}
function head(title,desc='',action=''){return '<div class="page-head"><div><h1 tabindex="-1">'+title+'</h1>'+(desc?'<p>'+desc+'</p>':'')+'</div>'+action+'</div>'}
function empty(title,text,action=''){return '<div class="empty"><b>'+title+'</b><span>'+text+'</span>'+(action?'<div class="button-row">'+action+'</div>':'')+'</div>'}
function chips(items,current,action,label=x=>x,grid=false){return '<div class="'+(grid?'filter-grid':'toolbar')+'" role="group" aria-label="Filtrar por categoria">'+items.map(c=>'<button type="button" aria-pressed="'+(current===c)+'" class="chip '+(current===c?'is-active':'')+'" data-action="'+action+'" data-filter="'+esc(c)+'">'+esc(label(c))+'</button>').join('')+'</div>'}
// Toque rápido: a linha muda na hora; salvar e redesenhar o resto da tela fica para logo depois.
var laterQ=false;
function later(){document.querySelector('#app')?.classList.remove('view-enter');if(laterQ)return;laterQ=true;requestAnimationFrame(()=>setTimeout(()=>{laterQ=false;render()},0))}
function tapRow(el,on){el.checked=on;const row=el.closest('.compact-row,.list-row');if(row){row.classList.toggle('is-done',on);row.classList.toggle('pop',on)}const pl=row?.closest('.item-box')&&document.querySelector('#app .progline');if(pl){const p=pl.querySelector('progress');p.value+=on?1:-1;pl.querySelector('small').textContent=p.value+'/'+p.max}save();later()}
// Animações desligadas em Configurações ou no próprio celular.
const calmo=()=>document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
// Só o que falta: esconde o que já foi marcado, até tocar em Ver tudo ou sair da tela.
// O que se marca com ele ligado fica na lista até um instante sem toque nem rolagem: a linha não pode fugir debaixo do dedo.
let soFalta=false,recemT=0;
const recem=new Set(),sobra=(id,feito)=>!soFalta||!feito||recem.has(id),faltaTxt=n=>soFalta?'Ver tudo':'Só o que falta · '+n,nadaFalta=()=>empty('Não falta nada','');
const faltaPar=(outro,n)=>'<div class="par2">'+outro+btn(faltaTxt(n),'so-falta','id="so-falta"','small'+(soFalta?' primary':''))+'</div>';
function marcouFalta(id,el,on){if(!soFalta)return;recem[on?'add':'delete'](id);undoToast((on?'Marcado: ':'Desmarcado: ')+el.closest('.compact-row').querySelector('b').textContent);esperaFalta()}
function esperaFalta(){clearTimeout(recemT);if(recem.size)recemT=setTimeout(fechaFalta,1200)}
for(const t of ['pointerdown','pointerup','pointercancel','scroll','focusout'])addEventListener(t,esperaFalta,{capture:true,passive:true});
// Tira só as linhas marcadas, sem redesenhar a tela: o que está sendo digitado embaixo continua lá. Digitando datas na Dupla, espera o teclado fechar.
function fechaFalta(){const box=document.querySelector('#app .item-box');if(!box||document.activeElement?.matches('[data-check-date]'))return;recem.clear();if(view==='dupla'&&checkQ.trim())return;const rs=[...box.children],antes=rs.map(r=>r.getBoundingClientRect().top),foco=rs.findIndex(r=>r.contains(document.activeElement));rs.forEach(r=>{if(r.classList.contains('is-done'))r.remove()});if(!box.children.length)box.innerHTML=nadaFalta();
// Saiu a linha que tinha o foco: ele vai para a mais perto. Sem isso o leitor de tela volta para o começo do app.
if(rs[foco]&&!rs[foco].isConnected)focaEm([...rs.slice(foco),...rs.slice(0,foco).reverse()].find(r=>r.isConnected)?.querySelector('.check')||document.querySelector('#so-falta'));
if(!calmo())rs.forEach((r,i)=>{const d=r.isConnected&&antes[i]-r.getBoundingClientRect().top;if(d)r.animate([{transform:'translateY('+d+'px)'},{transform:'none'}],{duration:200,easing:'ease-out'})})}
function trocaFalta(){soFalta=!soFalta;recem.clear();checkQ='';document.querySelector('#app .item-box')?.replaceChildren();render();const pl=document.querySelector('#app .progline'),d=pl?document.querySelector('#app .item-box').getBoundingClientRect().top-pl.getBoundingClientRect().bottom:0;if(d<0)rolagem().scrollBy(0,d-8)}
function checkedClass(ok){return ok?' is-done':''}
function markAt(o,f,k,on){if(!o[f]||typeof o[f]!=='object')o[f]={};if(on)o[f][k]=now();else delete o[f][k]}
// Na mesma tela, o redesenho troca só o que mudou: o resto da tela fica como está e o toque responde na hora.
var drawnView=null;
function morphKids(a,b){const A=[...a.childNodes],B=[...b.childNodes];B.forEach((n,i)=>{const o=A[i];if(!o)a.appendChild(n);else if(o.nodeType!==n.nodeType||o.nodeName!==n.nodeName||(o.nodeType===1&&o.type!==n.type))a.replaceChild(n,o);else if(o.nodeType===1)morphEl(o,n);else if(o.nodeValue!==n.nodeValue)o.nodeValue=n.nodeValue});for(let i=A.length-1;i>=B.length;i--)A[i].remove()}
// Senha meio digitada fica: a tela Desenvolvedor se redesenha sozinha quando acaba de ler o celular.
function morphEl(o,n){for(const {name} of [...o.attributes])if(!n.hasAttribute(name)&&!(name==='src'&&o.tagName==='IMG'))o.removeAttribute(name);for(const {name,value} of [...n.attributes])if(o.getAttribute(name)!==value)o.setAttribute(name,value);morphKids(o,n);if(o.tagName==='INPUT'&&o.type!=='file'){if(o.type==='checkbox'||o.type==='radio')o.checked=n.hasAttribute('checked');else if(o.type!=='password'&&o.value!==(n.getAttribute('value')??''))o.value=n.getAttribute('value')??''}else if(o.tagName==='TEXTAREA'){if(o.value!==n.textContent)o.value=n.textContent}else if(o.tagName==='SELECT'){const v=(n.querySelector('option[selected]')||n.querySelector('option'))?.value;if(v!=null&&o.value!==v)o.value=v}}
function render(){tocadas.forEach((abre,k)=>openEdits[abre?'add':'delete'](k));tocadas.clear();donoQtd();if(view==='checklist')view='rotas';
const map={plantao,rotas,tarefas,lancamentos,relatorios,mais,historico,fotos,backup,config,dupla,usar,quadro,validades,novidades,desenvolvedor,duplavoz};
if(!Object.hasOwn(map,view)||view==='novidades'&&!state.settings.dev)view='plantao'; // tela que saiu do app numa versão nova, ou que só o dono vê
if(view!=='fotos')photoSel=null;if(drawnView!==view){soFalta=false;recem.clear()}
try{sessionStorage.setItem('plano-current-view',view)}catch{}
const app=document.querySelector('#app');
app.classList.remove('view-enter');
const html=map[view]();
if(drawnView===view&&app.firstChild){const t=document.createElement('div');t.innerHTML=html;morphKids(app,t)}else app.innerHTML=html;
if(drawnView!==view)setTimeout(wakeSync,0);
drawnView=view;
document.querySelectorAll('.nav-item').forEach(x=>{const on=x.dataset.view===(DO_MENU.includes(view)?'mais':view);x.classList.toggle('is-active',on);if(on)x.setAttribute('aria-current',x.dataset.view===view?'page':'true');else x.removeAttribute('aria-current')});
{const s=document.querySelector('.topbar .voltar');if(s)s.hidden=!DO_MENU.includes(view)}
// O nome da tela fica no topo, preso. O título de dentro continua lá só para o leitor de tela. No Plantão, o topo é o nome do app.
document.querySelector('.app-shell').classList.toggle('com-nome',view!=='plantao');document.querySelector('.topo-tela').textContent=app.querySelector('h1')?.textContent||'';
paintUpdate();
hydratePhotos();
if(view==='config')paintPerms();
paintUpdate();
if(popId){const p=document.querySelector('.check[data-id="'+popId+'"]');popId=null;if(p&&p.checked)p.closest('.compact-row,.list-row')?.classList.add('pop')}}
let popId=null;
function progLine(done,total,lab,tail='',ctx=''){const pc=total?Math.round(done/total*100):0;return '<div class="progline">'+(lab?'<b class="pl-cat">'+esc(lab)+'</b>':'')+'<progress class="pbar'+(total&&done>=total?' is-full':'')+'" max="'+(total||1)+'" value="'+done+'" aria-label="'+done+' de '+total+' feitos">'+pc+'%</progress><small>'+done+'/'+total+'</small>'+tail+'</div>'+(ctx&&total&&done>=total?doneCard(lab,ctx):(ctx&&fullSeen.delete(ctx+'|'+lab+'|'+(shift()?.id||'')),''))}
let fullSeen=new Set(),doneHide=new Set();
function doneCard(lab,ctx){const sh=shift(),key=ctx+'|'+lab+'|'+(sh?.id||'');if(doneHide.has(key))return '';const opening=!fullSeen.has(key);fullSeen.add(key);const c='data-context="'+esc(ctx)+'"',rounds=ctx==='Rotas';return '<div class="done-sheet'+(opening?' opening':'')+'" role="status"><div class="done-head"><b>✓ Tudo feito'+(lab?' em '+esc(lab):'')+'</b>'+'<button type="button" class="done-x" data-action="done-hide" data-key="'+esc(key)+'" aria-label="Fechar">✕</button></div><small>'+(rounds?'Tire as fotos, mande no grupo e salve a rodada.':'Tire as fotos e mande no grupo.')+'</small><div class="done-actions">'+btn(ic('cam')+'<span>Foto</span>','photo-shortcut',c)+btn(ic('share')+'<span>Compartilhar</span>','share-photos',c)+(rounds?btn(ic('save')+'<span>Salvar</span>','save-round','data-key="'+esc(key)+'"','primary'):btn('OK','done-hide','data-key="'+esc(key)+'"','primary'))+'</div></div>'}
function catPick(cur,n,list,word,note,lab='Mostrando'){return '<details class="cat-pick"><summary><span class="cp-main"><small>'+lab+(note?' · '+esc(note):'')+'</small><b>'+esc(cur)+'</b></span><span class="cat-n">Trocar · '+n+' '+word+'</span></summary>'+list+'</details>'}
function editBox(o){const n=o.items?.length,lb=o.label||(x=>x);
return '<details class="section card edit-box" data-edit="'+o.key+'"'+(openEdits.has(o.key)?' open':'')+'><summary><h2>'+o.title+'</h2></summary>'+catPick(lb(o.cur),o.cats.length,chips(o.cats,o.cur,o.filter,lb,true),o.word,'','Categoria')+(o.items?'<details class="edit-list" data-edit="'+o.key+'-itens"'+(openEdits.has(o.key+'-itens')?' open':'')+'><summary><span>'+o.itemsWord+'</span><small>'+n+'</small></summary>'+(n?o.items.map(o.line).join(''):'<p class="muted mini">Nenhum ainda.</p>')+'</details>':'')+'<form id="'+o.form+'" class="form"><div id="'+o.form+'-lines">'+'<input class="input" name="'+o.field+'" placeholder="'+o.ph+'" aria-label="'+o.ph+'">'+'</div>'+btn('Salvar',o.save,'','primary')+'</form>'+(o.ctx?msgField(o.ctx):'')+(o.extra||'')+'<details class="edit-list" data-edit="'+o.key+'-cats"'+(openEdits.has(o.key+'-cats')?' open':'')+'><summary><span>Categorias</span><small>'+o.cats.length+'</small></summary>'+o.cats.map(c=>'<button type="button" class="edit-line" data-action="'+o.catEdit+'" data-category="'+esc(c)+'"><span>'+esc(lb(c))+'</span></button>').join('')+'<button type="button" class="edit-line edit-add" data-action="'+o.catAdd+'"><span>+ Nova categoria</span></button></details>'+(o.tail||'')+'</details>'}
const editLine=(name,attrs)=>'<button type="button" class="edit-line" '+attrs+'><span>'+esc(name)+'</span></button>';
// Tocar num número já deixa ele escolhido: digitar troca, sem apagar antes. O segundo toque no mesmo campo só põe o cursor.
let campoNum=null;
const escolheNum=n=>{if(document.activeElement===n.t&&n.t.value&&n.t.value===n.v)try{n.t.select();n.t.setSelectionRange(0,n.v.length)}catch{}};
document.addEventListener('focusin',e=>{const t=e.target,n=campoNum=t.matches?.('input[inputmode=numeric],input[inputmode=decimal],input[name=validade]')?{t,v:t.value,em:Date.now()}:null;if(n)setTimeout(()=>escolheNum(n))});
// No iPhone o toque põe o cursor depois do foco: escolhe de novo quando o toque termina.
document.addEventListener('click',e=>{const n=campoNum;if(n?.t!==e.target)return;campoNum=null;if(Date.now()-n.em<600)escolheNum(n)});
// Rolar a tela com o teclado aberto fecha o teclado e o cursor, para a lupa do Android não aparecer.
let touch0=null;
document.addEventListener('touchstart',e=>{const p=e.touches[0];touch0=p?{x:p.clientX,y:p.clientY}:null},{passive:true});
document.addEventListener('touchmove',e=>{const a=document.activeElement,p=e.touches[0];if(!touch0||!p||!a||!(a.matches('textarea')||a.matches('input')&&!/^(checkbox|radio|range|file|hidden)$/.test(a.type)))return;const dx=Math.abs(p.clientX-touch0.x),dy=Math.abs(p.clientY-touch0.y);if(dy>12&&dy>dx){a.blur();try{getSelection()?.removeAllRanges()}catch{}touch0=null}},{passive:true});
// Uma janela atrás da outra ocupa um lugar só no Voltar do celular, e guarda em que tela ela abriu e de onde a pessoa veio.
const marcaJanela=()=>{const h=history.state;if(!h?.m)empurra({m:1,v:view,de:h?.de})};
function modal(title,body){somAviso();marcaJanela();setTimeout(hydratePhotos,0);document.querySelector('#modal-root').innerHTML='<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-titulo"><div class="modal-head"><h2 id="modal-titulo" tabindex="-1">'+title+'</h2><button type="button" class="modal-close" data-action="close" aria-label="Fechar">'+ic('x')+'</button></div>'+body+'</div></div>'}
// Puxar a janela para baixo pela parte de cima (tracinho e título) fecha, igual ao X. Soltou antes da hora, ela volta para o lugar.
{const raiz=document.querySelector('#modal-root');let puxa=null;
const poe=y=>{const {m}=puxa;m.style.transform=y?'translateY('+y+'px)':'';m.parentElement.style.backgroundColor=y?'rgb(26 26 24 / '+(.7*Math.max(0,1-y/m.offsetHeight)).toFixed(2)+')':''};
const solta=fecha=>{const p=puxa;if(!p)return;const {m}=p,x=m.querySelector('.modal-close');puxa=null;if(!p.y)return;
if(!calmo())m.style.transition='transform 180ms ease-out';
if(!fecha||!x){m.style.transform='';m.parentElement.style.backgroundColor='';return}
m.style.transform='translateY(100%)';setTimeout(()=>{if(x.isConnected)x.click()},calmo()?0:170)};
raiz.addEventListener('touchstart',e=>{if(e.touches.length>1)return solta(false);const m=e.target.closest('.modal'),t=e.touches[0];if(!m||m.scrollTop>0||!m.querySelector('.modal-close')||e.target.closest('button')||t.clientY>m.querySelector('.modal-head').getBoundingClientRect().bottom)return;puxa={m,de:t.clientY,y:0,em:e.timeStamp}},{passive:true});
raiz.addEventListener('touchmove',e=>{if(!puxa)return;e.preventDefault();puxa.y=Math.max(0,e.touches[0].clientY-puxa.de);puxa.m.style.animation='none';puxa.m.style.transition='none';poe(puxa.y)},{passive:false});
raiz.addEventListener('touchend',e=>{if(puxa)solta(puxa.y>110||puxa.y>40&&puxa.y/(e.timeStamp-puxa.em)>.5)});
raiz.addEventListener('touchcancel',()=>solta(false))}
function categories(form){return [...form.querySelectorAll('input[name="categories"]:checked')].map(x=>x.value)}
function addBatchInputs(id,name){const box=document.querySelector('#'+id);if(box)box.insertAdjacentHTML('beforeend','<input class="input" name="'+name+'" placeholder="'+esc(box.querySelector('input')?.placeholder||'Nome do item')+'">')}
const SEG_NOME={theme:'Tema',contrast:'Contraste',radius:'Cantos',density:'Densidade',relato:'O que você quer relatar',ditado:'Ritmo do ditado'};
function seg(name,opts,cur){return '<div class="seg" role="radiogroup" aria-label="'+(SEG_NOME[name]||name)+'">'+opts.map(([v,l])=>'<button type="button" role="radio" aria-checked="'+(cur===v)+'" class="seg-btn'+(cur===v?' is-active':'')+'" data-action="pick-'+name+'" data-v="'+v+'">'+l+'</button>').join('')+'</div>'}
function iconBtn(label,action,attrs,name){return '<button type="button" class="icon-button" data-action="'+action+'" '+attrs+' aria-label="'+esc(label)+'" title="'+esc(label)+'">'+ic(name)+'</button>'}
