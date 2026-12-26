// Tela Lançar.
function lancamentos(){const s=shift();
if(!s)return head('Lançamentos')+empty('Nenhum plantão ativo','',btn('Ir para Plantão','go','data-view="plantao"','primary'));
const cats=Object.keys(state.presets);
presetCategory=fcat(presetCategory,cats);
const items=state.presets[presetCategory]||[];
return head('Lançamentos')+catPick(presetCategory,cats.length,chips(cats,presetCategory,'preset-filter',undefined,true),'tipos')+shareButtons('Lançamentos')+'<section class="card"><form id="log-form" class="form"><div class="preset-list">'+(items.length?items.map(p=>stepRow(p,presetQty[presetKey(presetCategory,p)]||0)).join(''):empty('Nenhum produto','Cadastre produtos em Editar lançamentos, abaixo.'))+'</div><div id="other-rows">'+draft.map((d,i)=>otherRow(d,i)).join('')+'</div>'+'<div class="lot-save'+(lotCount()?'':' is-off')+'">'+btn(lotLabel(),'save-log','id="lot-save-btn"','primary')+'</div></form></section>'+lancResumo(s)+''+editBox({key:'Editar lançamentos',title:'Editar lançamentos',cats,cur:presetCategory,filter:'preset-filter',word:'tipos',items,itemsWord:'Produtos',line:p=>editLine(p,'data-action="rename-item" data-kind="preset" data-category="'+esc(presetCategory)+'" data-product="'+esc(p)+'"'),form:'preset-batch',field:'presetName',ph:'Novo produto',save:'add-preset-batch',ctx:'Lançamentos',catEdit:'edit-log-category',catAdd:'add-log-category'})}
const presetKey=(c,p)=>c+'|'+p;
// Tem quantidade digitada em qualquer tipo, não só no que está na tela.
const lotTem=()=>Object.values(presetQty).some(n=>n>0)||draft.some(d=>String(d.product||'').trim());
function lotCount(){const n=(state.presets[presetCategory]||[]).filter(p=>(presetQty[presetKey(presetCategory,p)]||0)>0).length;return n+draft.filter(d=>String(d.product||'').trim()&&Number(d.qty)>0).length}
function lotPaint(){const b=document.querySelector('#lot-save-btn');if(b){b.textContent=lotLabel();b.parentElement.classList.toggle('is-off',!lotCount())}}
function lotLabel(){const n=lotCount();return n?'Salvar lote · '+n+(n>1?' produtos':' produto'):'Salvar lote'}
function otherRow(d,i){return '<div class="preset-row other-row"><input class="input" name="product" data-i="'+i+'" value="'+esc(d.product)+'" placeholder="Outro produto" aria-label="Outro produto (opcional)"><div class="qty-control"><button type="button" data-action="qty-minus" data-i="'+i+'" aria-label="Menos '+esc(d.product||'outro produto')+'">−</button><input class="input" name="qty" data-i="'+i+'" inputmode="numeric" aria-label="Quantidade" value="'+d.qty+'"><button type="button" data-action="qty-plus" data-i="'+i+'" aria-label="Mais '+esc(d.product||'outro produto')+'">+</button></div></div>'}
function stepRow(p,n){const k=esc(presetKey(presetCategory,p));return '<div class="preset-row'+(n>0?' has-q':'')+'"><b>'+esc(p)+'</b><div class="qty-control"><button type="button" data-action="pq-minus" data-key="'+k+'" aria-label="Menos '+esc(p)+'">−</button><input class="input" inputmode="numeric" data-pqi="'+k+'" value="'+n+'" aria-label="Quantidade de '+esc(p)+'"><button type="button" data-action="pq-plus" data-key="'+k+'" aria-label="Mais '+esc(p)+'">+</button></div></div>'}
function lancGroups(sh){const by={};state.logs.filter(x=>x.shiftId===sh.id).forEach(l=>l.items.forEach(i=>{const g=(by[l.type]??={})[i.product]??={qty:0,pend:0},q=Number(i.qty)||0;g.qty+=q;if(!(l.dashboard||i.dash))g.pend+=q}));return by}
function lancPend(sh){const by=lancGroups(sh);return Object.values(by).reduce((n,t)=>n+Object.values(t).filter(g=>g.pend>0).length,0)}
function lancResumo(sh){const by=lancGroups(sh),types=Object.keys(by);
return '<section class="section card sum-card"><div class="section-title"><h2>Resumo por produto</h2></div>'+(types.length?types.map(t=>{const e=Object.entries(by[t]),u=e.reduce((n,[,g])=>n+g.qty,0),f=e.filter(([,g])=>g.pend>0).length;return '<details class="sum-type" data-edit="sum-'+esc(t)+'"'+(openEdits.has('sum-'+t)?' open':'')+'><summary><span>'+esc(t)+'</span><small>'+(f?(f>1?'faltam ':'falta ')+f:'tudo lançado')+' · '+u+' un.</small></summary>'+e.map(([p,g])=>{const ok=g.pend===0;return '<div class="compact-row sum-row'+checkedClass(ok)+'"><label class="check-hit"><input class="check" type="checkbox" '+(ok?'checked':'')+' data-action="toggle-dashboard" data-type="'+esc(t)+'" data-product="'+esc(p)+'" aria-label="'+esc(p)+' lançado no dashboard"></label><div class="row-main"><b>'+esc(p)+'</b>'+(!ok&&g.pend<g.qty?'<small>falta '+g.pend+'</small>':'')+'</div><input class="sum-q" inputmode="numeric" maxlength="4" enterkeyhint="done" autocomplete="off" data-total data-type="'+esc(t)+'" data-product="'+esc(p)+'" value="'+g.qty+'" aria-label="Total de '+esc(p)+'"></div>'}).join('')+'</details>'}).join(''):'<p class="muted mini">Nada lançado neste plantão.</p>')+'</section>'}
// Corrigir pelo resumo mexe só na diferença. O que diminui sai primeiro do que ainda falta lançar, do lote mais novo para o mais antigo; o que aumenta fica faltando lançar.
function corrigeTotal(sh,tipo,p,novo){const ls=state.logs.filter(l=>l.shiftId===sh.id&&l.type===tipo).sort((a,b)=>String(b.at).localeCompare(String(a.at))),its=ls.flatMap(l=>l.items.filter(i=>i.product===p).map(i=>({l,i,ok:!!(l.dashboard||i.dash)}))).sort((a,b)=>a.ok-b.ok);
if(!its.length)return;
let d=novo-its.reduce((n,x)=>n+(+x.i.qty||0),0);
const {l,i,ok}=its[0];
if(d>0&&!ok)i.qty=(+i.qty||0)+d;
else if(d>0){if(l.dashboard)l.items.forEach(x=>x.dash=true);l.dashboard=false;l.items.push({product:p,qty:d})}
else for(const x of its){const t=Math.min(+x.i.qty||0,-d);x.i.qty-=t;d+=t}
ls.forEach(x=>x.items=x.items.filter(y=>+y.qty>0));
state.logs=state.logs.filter(x=>x.items.length||!ls.includes(x))}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset?.total!==undefined)e.target.blur()});
