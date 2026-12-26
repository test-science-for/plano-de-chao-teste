// Tela Fotos: guardar, câmera, baixar e compartilhar.
function shareButtons(context,limpar=false){const cat=photoCat(context),n=photoNames(context,cat),c='data-context="'+esc(context)+'"';const sent=n.filter(p=>p.sharedAt).length;return '<div class="photo-bar '+(limpar?'pb-4':'pb-3')+'"><input class="photo-capture" type="file" aria-label="Escolher fotos" tabindex="-1" aria-hidden="true" accept="image/*" multiple data-photo-input '+c+'>'+btn(ic('bk')+'<span>Baixar</span>','download-photos',c,'big')+btn(ic('share')+'<span>Compartilhar</span>','share-photos',c,'big')+btn(ic('cam')+'<span>Foto</span>','photo-shortcut',c,'big')+(limpar?btn(ic('save')+'<span>Salvar</span>','clear-rounds','','big'):'')+'</div>'+(n.length?'<details class="photo-names"><summary>'+n.length+(n.length>1?' fotos tiradas':' foto tirada')+' · '+esc(cat||context)+(sent?' · '+sent+(sent>1?' enviadas':' enviada'):'')+'</summary><ol>'+n.map(p=>'<li>'+esc(p.name)+(p.sharedAt?' ✓':'')+'</li>').join('')+'</ol></details>':'')}
document.addEventListener('contextmenu',e=>{const f=e.target.closest?.('.photo');if(e.target.tagName==='IMG'||f||e.target.closest?.('a[href]'))e.preventDefault();if(f?.dataset.photo&&view==='fotos'&&!photoSel){photoSel=new Set([f.dataset.photo]);buzz(60);render()}});
// Cada foto fica no grupo do seu plantão. Sem plantão (ou de plantão excluído), fica no dia em que foi tirada.
function fotoGrupos(list){const m=new Map();for(const p of list){const s=state.shifts.find(x=>x.id===p.shiftId),d=iso(new Date(p.createdAt||Date.now())),k=s?s.id:'dia-'+d;if(!m.has(k))m.set(k,{k,t:diaBR(s?s.date:d),sub:s?(s.period?periodName(s.period):'Plantão')+(s.id===state.currentShiftId?' · aberto':''):'Fora de plantão',l:[]});m.get(k).l.push(p)}return[...m.values()]}
const fotoLista=()=>fotoGrupos(photosFor(photoContext).slice().reverse().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))));
// O plantão mais novo começa aberto; os outros, fechados e sem carregar as fotos deles.
const fotoAberto=new Map(),grupoAberto=(k,i)=>fotoAberto.has(k)?fotoAberto.get(k):i===0;
document.addEventListener('toggle',e=>{const d=e.target,k=d?.dataset?.fotoGrupo;if(!k)return;const tem=!!d.querySelector('.photo-grid');if(d.open===tem)return;fotoAberto.set(k,d.open);render()},true);
const fotoCap=p=>{const m=/^(.*?)\s*·\s*(\d{1,2}:\d{2})$/.exec(p.name||'');return m?[m[1],m[2]]:[p.name||p.context,'']};
function fotoCard(p){const [cap,hr]=fotoCap(p),on=photoSel&&photoSel.has(p.id);return '<figure class="photo'+(on?' is-sel':'')+'" data-photo="'+p.id+'"><button type="button" class="photo-open" data-action="'+(photoSel?'sel-photo':'view-photo')+'" data-id="'+p.id+'" aria-label="'+(photoSel?(on?'Desmarcar':'Marcar')+' foto':'Ver foto')+' de '+esc(cap)+(hr?', '+hr:'')+'"'+(photoSel?' aria-pressed="'+!!on+'"':'')+'><img data-mini="'+p.id+'" src="'+(miniUrls.get(p.id)||BLANK)+'" alt="'+esc(p.name||p.context)+'" width="320" height="320" draggable="false"></button>'+(hr?'<span class="photo-time">'+hr+'</span>':'')+(photoSel?'<span class="photo-mark" aria-hidden="true">'+(on?ic('ok'):'')+'</span>':'<button type="button" class="photo-del" data-action="delete-photo" data-id="'+p.id+'" aria-label="Apagar foto de '+esc(cap)+(hr?', '+hr:'')+'">'+ic('trash')+'</button>')+'<figcaption>'+(p.note?'<b>'+esc(p.note)+'</b>':'')+esc(cap)+'</figcaption></figure>'}
function fotoGrupo(g,i){const ab=grupoAberto(g.k,i),n=g.l.length,foi=g.l.filter(p=>p.sharedAt).length,k='data-g="'+esc(g.k)+'"',todas=photoSel&&g.l.every(p=>photoSel.has(p.id));return '<details class="section card edit-box foto-grupo" data-foto-grupo="'+esc(g.k)+'"'+(ab?' open':'')+'><summary><span><b>'+g.t+'</b><small>'+esc(g.sub)+'</small></span><small>'+n+(n>1?' fotos':' foto')+(foi?' · '+foi+(foi>1?' enviadas':' enviada'):'')+'</small></summary>'+(ab?(photoSel?'<div class="photo-bar">'+btn(todas?'Desmarcar este grupo':'Marcar este grupo','sel-grupo',k,'big')+'</div>':'<div class="photo-bar pb-2">'+btn(ic('bk')+'<span>Baixar</span>','fotos-download',k,'big')+btn(ic('share')+'<span>Compartilhar</span>','fotos-share',k,'big')+'</div>')+'<div class="photo-grid'+(photoSel?' is-selecting':'')+'">'+g.l.map(fotoCard).join('')+'</div>':'')+'</details>'}
function fotos(){const ctxs=['Geral','Plantão','Rotas','Tarefas','Lançamentos'],gs=fotoLista(),list=gs.flatMap(g=>g.l),c='data-context="'+esc(photoContext)+'"';
return head('Fotos')+catPick(photoContext,ctxs.length,chips(ctxs,photoContext,'photo-ctx',undefined,true),'opções',list.length+(list.length===1?' foto':' fotos'))+'<input class="photo-capture" type="file" aria-label="Escolher fotos" tabindex="-1" aria-hidden="true" accept="image/*" multiple data-photo-input '+c+'><div class="photo-bar pb-2">'+btn(ic('cam')+'<span>Câmera</span>','photo-shortcut',c,'big')+btn(ic('img')+'<span>Galeria</span>','photo-gallery',c,'big')+'</div>'+(list.length?'<div class="center-row sel-row">'+(photoSel?btn(ic('ok')+'<span>'+(photoSel.size===list.length?'Desmarcar todas':'Marcar todas')+'</span>','sel-all','','big')+btn(ic('x')+'<span>Cancelar</span>','sel-cancel','','big'):btn(ic('ok')+'<span>Selecionar</span>','sel-start','','big')+btn(ic('trash')+'<span>Apagar '+(photoContext==='Geral'?'todas':'estas')+'</span>','fotos-delete-all','','danger big'))+'</div>'+gs.map(fotoGrupo).join('')+(photoSel?'<div class="sel-bar"><b>'+photoSel.size+(photoSel.size===1?' selecionada':' selecionadas')+'</b><div class="photo-bar pb-3">'+btn(ic('bk')+'<span>Baixar</span>','sel-download','','big')+btn(ic('share')+'<span>Compartilhar</span>','sel-share','','big')+btn(ic('trash')+'<span>Apagar</span>','sel-delete','','danger big')+'</div></div>':''):'<section class="section">'+empty('Nenhuma foto','Tire fotos nas telas de Rotas, Tarefas e Lançar, ou use Câmera e Galeria aqui.')+'</section>')+(photoSel?'':shareHistory()+fotoLixeira())}
// Lixeira: a foto apagada sai da tela, mas fica 7 dias no celular.
const lixo=()=>Array.isArray(state.photoTrash)?state.photoTrash:[];
function fotoLixeira(){const l=lixo().slice().reverse();if(!l.length)return '';return '<details class="section card edit-box foto-lixo" data-edit="foto-lixo"'+(openEdits.has('foto-lixo')?' open':'')+'><summary><h2>Lixeira</h2><small class="muted">'+l.length+(l.length>1?' fotos':' foto')+'</small></summary><p class="mini muted">Ficam aqui por 7 dias. Toque numa foto para trazer de volta.</p><div class="photo-grid">'+l.map(p=>'<figure class="photo"><button type="button" class="photo-open" data-action="foto-volta" data-id="'+p.id+'" aria-label="Restaurar foto de '+esc(fotoCap(p)[0])+'"><img data-mini="'+p.id+'" src="'+(miniUrls.get(p.id)||BLANK)+'" alt="'+esc(p.name||p.context)+'" width="320" height="320" draggable="false"></button><figcaption>'+esc(fotoCap(p)[0])+'</figcaption></figure>').join('')+'</div><div class="photo-bar pb-2">'+btn('Restaurar todas','foto-volta-todas','','big')+btn('Esvaziar lixeira','foto-esvazia','','danger big')+'</div></details>'}
function trashPhotos(list){keepUndo();const ids=new Set(list.map(p=>p.id)),t=now();state.photos=state.photos.filter(p=>!ids.has(p.id));state.photoTrash=[...lixo(),...list.map(p=>({...p,trashedAt:t}))];save()}
function untrashPhotos(ids){const l=lixo().filter(p=>ids.has(p.id));state.photoTrash=lixo().filter(p=>!ids.has(p.id));l.forEach(({trashedAt,...p})=>state.photos.push(p));state.photos.sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)));save()}
async function purgePhotos(list){const ids=new Set(list.map(p=>p.id));state.photoTrash=lixo().filter(p=>!ids.has(p.id));undoSnap=null;save();for(const p of list){await idbDel(p.id);await idbDel('mini-'+p.id);for(const m of [photoUrls,miniUrls]){const u=m.get(p.id);if(u){URL.revokeObjectURL(u);m.delete(p.id)}}}}
const purgeOld=()=>{const l=lixo().filter(p=>Date.now()-new Date(p.trashedAt)>=WEEK);if(l.length)return purgePhotos(l)};
// Miniatura: a grade mostra uma cópia pequena, feita uma vez e guardada. A foto inteira só abre no visualizador.
const miniUrls=new Map(),miniFila=new Map();
let miniVez=Promise.resolve(),miniSave=0;
async function miniFaz(p){const id='mini-'+p.id;let b=await idbGet(id);if(!b){const full=await photoBlob(p);if(!full)return '';const bmp=await createImageBitmap(full).catch(()=>null);if(!bmp)return photoUrl(p);const L=Math.min(bmp.width,bmp.height),t=Math.min(320,L),c=document.createElement('canvas');c.width=c.height=t;c.getContext('2d').drawImage(bmp,(bmp.width-L)/2,(bmp.height-L)/2,L,L,0,0,t,t);if(p.w!==bmp.width||p.h!==bmp.height){p.w=bmp.width;p.h=bmp.height;clearTimeout(miniSave);miniSave=setTimeout(save,600)}bmp.close?.();b=await new Promise(r=>c.toBlob(r,'image/jpeg',.72));if(!b)return photoUrl(p);await idbPut(id,b)}const u=URL.createObjectURL(b);miniUrls.set(p.id,u);return u}
// Uma de cada vez, para não encher a memória do celular quando há muitas fotos antigas.
function photoMini(p){if(miniUrls.has(p.id))return Promise.resolve(miniUrls.get(p.id));if(!miniFila.has(p.id)){const r=miniVez.then(()=>miniFaz(p)).catch(()=>'').finally(()=>miniFila.delete(p.id));miniFila.set(p.id,r);miniVez=r}return miniFila.get(p.id)}
// Observação: vai junto na mensagem quando a foto é compartilhada.
function comNotas(text,list){const l=list.filter(p=>p.note);if(!l.length)return text||'';return [text||'',...(list.length===1?[l[0].note]:l.map(p=>fotoCap(p)[0]+': '+p.note))].filter(Boolean).join('\n')}
function notaFoto(p){modal('Observação da foto','<form class="form" data-foto-nota><label class="field"><span>'+esc(fotoCap(p)[0])+'</span><input class="input" name="nota" maxlength="120" value="'+esc(p.note||'')+'" placeholder="Ex.: sem sachê, avisei a cozinha"></label><p class="mini muted">Vai junto na mensagem quando você compartilhar a foto.</p>'+btn('Salvar','foto-nota-ok','data-id="'+p.id+'"','primary wide')+'</form>');document.querySelector('[data-foto-nota] input')?.focus()}
// Visualizador (PhotoSwipe, licença MIT, na pasta photoswipe): só carrega ao abrir a primeira foto.
let pswp=null,pswpLoad=null,pswpVolta=false;
function loadPswp(){return pswpLoad||(pswpLoad=new Promise((ok,no)=>{const l=document.createElement('link');l.rel='stylesheet';l.href='photoswipe/photoswipe.css?v='+APP_BUILD;const s=document.createElement('script');s.src='photoswipe/photoswipe.js?v='+APP_BUILD;let n=0;l.onload=s.onload=()=>{if(++n===2)ok()};l.onerror=s.onerror=()=>{pswpLoad=null;no()};document.head.append(l,s)}))}
const pswpFoto=()=>pswp?state.photos.find(p=>p.id===pswp.currSlide?.data?.id):null;
function pswpPe(el){const p=pswpFoto();if(!p)return;const g=fotoGrupos([p])[0],[cap,hr]=fotoCap(p),d='data-id="'+p.id+'"';el.innerHTML='<b>'+esc(cap)+'</b><small>'+esc([g.t,g.sub.replace(' · aberto',''),hr].filter(Boolean).join(' · '))+'</small>'+(p.note?'<p>'+esc(p.note)+'</p>':'')+'<div class="photo-bar pb-3">'+btn(ic('share')+'<span>Compartilhar</span>','foto-share',d,'big')+btn(ic('edit')+'<span>'+(p.note?'Editar nota':'Observação')+'</span>','foto-nota',d,'big')+btn(ic('trash')+'<span>Apagar</span>','delete-photo',d,'big')+'</div>'}
async function openFoto(id){if(pswp)return;const l=fotoLista().flatMap(g=>g.l),i=l.findIndex(p=>p.id===id);if(i<0)return;
try{await loadPswp()}catch{const p=l[i];modal(esc(p.name||p.context),'<img class="photo-big" data-photo-id="'+p.id+'" src="'+BLANK+'" alt="'+esc(p.name||'')+'"><div class="button-row cam-actions">'+btn(ic('trash')+'<span>Apagar</span>','delete-photo','data-id="'+p.id+'"','danger big')+btn('Fechar','close','','big')+'</div>');return}
if(pswp)return;
const calmo=state.settings.motion===false||matchMedia('(prefers-reduced-motion: reduce)').matches;
const v=pswp=new window.PhotoSwipe({dataSource:l.map(p=>({type:'image',id:p.id,w:p.w||1200,h:p.h||1600,alt:p.name||p.context})),index:i,loop:false,bgOpacity:1,showHideAnimationType:calmo?'none':'fade',counter:l.length>1,zoom:false,arrowPrevTitle:'Foto anterior',arrowNextTitle:'Próxima foto',closeTitle:'Fechar',errorMsg:'Esta foto não foi encontrada neste celular.',indexIndicatorSep:' de ',padding:{top:56,bottom:150,left:0,right:0}});
// O endereço da foto só existe depois de ler o celular: lê na hora em que ela é pedida e redesenha a página dela.
const itens=v.options.dataSource,troca=d=>{if(pswp===v)v.refreshSlideContent(itens.indexOf(d))};
v.on('contentLoad',e=>{const d=e.content.data;if(d.src)return;e.preventDefault();if(d.lendo)return;d.lendo=true;const p=state.photos.find(x=>x.id===d.id);Promise.resolve(p?photoUrl(p):'').catch(()=>'').then(u=>{d.src=u||'data:,';troca(d)})});
v.on('loadComplete',e=>{const d=e.content.data,m=e.content.element;if(e.isError||!m?.naturalWidth||(m.naturalWidth===d.w&&m.naturalHeight===d.h))return;d.w=d.width=m.naturalWidth;d.h=d.height=m.naturalHeight;setTimeout(()=>troca(d),0)});
v.on('uiRegister',()=>v.ui.registerElement({name:'pe',order:9,isButton:false,appendTo:'root',html:'',onInit:el=>{v.on('change',()=>pswpPe(el));v.on('pe',()=>pswpPe(el))}}));
v.on('destroy',()=>{pswp=null;for(const u of photoUrls.values())URL.revokeObjectURL(u);photoUrls.clear();if(!v.semVolta){pswpVolta=true;history.back()}});
empurra({m:1,v:view,de:history.state?.de});
v.init()}
// O PhotoSwipe não fecha enquanto ainda está abrindo: nesse caso, fecha assim que terminar.
function pswpSai(){const v=pswp;if(v.opener.isOpen)v.close();else v.on('openingAnimationEnd',()=>setTimeout(()=>v.close(),0))}
// Devolve true quando o Voltar do celular era para o visualizador.
function fotoPop(){if(pswpVolta){pswpVolta=false;return true}if(!pswp)return false;pswp.semVolta=true;pswpSai();return true}
// Fecha o visualizador na hora e espera o Voltar terminar, para abrir uma janela em seguida.
function fecharFoto(){return new Promise(r=>{if(!pswp)return r();window.addEventListener('popstate',()=>setTimeout(r,0),{once:true});pswp.options.showHideAnimationType='none';pswpSai();setTimeout(r,900)})}
let presetQty={},camStream=null,camCtx='Geral',camCat='',camN=0,wl=null,persistAsked=false;
function mostraCam(v){let t;const f=()=>{clearTimeout(t);t=setTimeout(()=>v.classList.add('on'),iOS?350:0)};for(const e of ['loadeddata','playing','resize'])v.addEventListener(e,f)}
function stopCam(){if(camStream)camStream.getTracks().forEach(t=>t.stop());camStream=null}
const BLANK='data:image/gif;base64,R0lGODlhAQABAAAAACw=',IDB={},photoUrls=new Map();
function idbOpen(){return IDB.p||(IDB.p=new Promise(res=>{try{const r=indexedDB.open('plano-de-chao-fotos',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=r.onblocked=()=>res(null)}catch{res(null)}}))}
async function idbTx(mode,fn){const db=await idbOpen();if(!db)return null;return new Promise(res=>{try{const t=db.transaction('photos',mode),r=fn(t.objectStore('photos'));t.oncomplete=()=>res(r?r.result:true);t.onerror=t.onabort=()=>res(null)}catch{res(null)}})}
const idbPut=(id,blob)=>idbTx('readwrite',st=>st.put({id,blob})).then(x=>x!==null);
const idbGet=id=>idbTx('readonly',st=>st.get(id)).then(x=>(x&&x.blob)||null);
const idbDel=id=>idbTx('readwrite',st=>st.delete(id));
const safeName=v=>String(v||'foto').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'foto';
const mbTxt=n=>(n/1048576).toFixed(n<10485760?1:0).replace('.',',')+' MB';
const ago=v=>{const d=Math.floor((Date.now()-new Date(v))/864e5);return d<=0?'hoje':d===1?'há 1 dia':'há '+d+' dias'};
const photoCat=c=>c==='Rotas'?routeFilter:c==='Tarefas'?taskFilter:c==='Lançamentos'?presetCategory:'';
function photosFor(context,category,onlyShift){const sh=shift();return state.photos.filter(p=>(!context||context==='Geral'||p.context===context)&&(!category||p.category===category)&&(!onlyShift||(sh&&p.shiftId===sh.id&&!p.roundId)))}
const photoNames=(context,category)=>photosFor(context,category,true);
function photoMeta(context,category,quando){const sh=shift(),n=state.photos.filter(p=>sh&&p.shiftId===sh.id&&p.context===context&&(p.category||'')===(category||'')).length+1;return {context,category:category||'',shiftId:sh?sh.id:null,name:(category||context)+' '+n+' · '+timeBR(quando||now())}}
async function storePhoto(blob,meta){const id=uid(),p={id,...meta,size:blob.size,createdAt:now(),inDb:true};if(!await idbPut(id,blob))return null;state.photos.push(p);photoMini(p);return p}
async function photoBlob(p){if(p.inDb){const b=await idbGet(p.id);if(b)return b}return p.data?dataBlob(p.data):null}
async function photoUrl(p){if(photoUrls.has(p.id))return photoUrls.get(p.id);const b=await photoBlob(p);if(!b)return '';const u=URL.createObjectURL(b);photoUrls.set(p.id,u);return u}
async function migratePhotos(){let n=0;for(const p of state.photos){if(typeof p.data==='string'&&!p.inDb&&p.data.startsWith('data:')){const b=dataBlob(p.data);if(await idbPut(p.id,b)){p.inDb=true;p.size=b.size;delete p.data;n++}}}if(n)save()}
function stampCanvas(c,cat,when){if(state.settings.stamp===false)return;
const x=c.getContext('2d'),d=when?new Date(when):new Date(),p=n=>String(n).padStart(2,'0'),day=p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear(),hour=p(d.getHours())+':'+p(d.getMinutes()),m=Math.min(c.width,c.height),f=Math.max(18,Math.round(m*.05)),pad=Math.round(f*.6),bar=Math.round(f*.28),title=String(cat||'Plano de Chão'),fam=' Roboto,Arial,sans-serif';
x.font='800 '+Math.round(f*1.15)+'px'+fam;
const w1=x.measureText(title).width;
x.font='700 '+f+'px'+fam;
const w2=x.measureText(day+'  ·  '+hour).width,w=Math.min(c.width-pad*2,Math.max(w1,w2)+pad*2+bar),h=Math.round(f*2.5)+pad*2,X=Math.round((c.width-w)/2),Y=Math.round(c.height-h-c.height*.06),r=Math.round(f*.5);
x.save();
x.beginPath();
x.moveTo(X+r,Y);
x.arcTo(X+w,Y,X+w,Y+h,r);
x.arcTo(X+w,Y+h,X,Y+h,r);
x.arcTo(X,Y+h,X,Y,r);
x.arcTo(X,Y,X+w,Y,r);
x.closePath();
x.fillStyle='rgba(20,20,18,.82)';
x.fill();
x.clip();
x.fillStyle='#C8F560';
x.fillRect(X,Y,bar,h);
x.restore();
x.textBaseline='middle';
x.textAlign='center';
const mx=X+bar+(w-bar)/2;
x.fillStyle='#fff';
x.font='800 '+Math.round(f*1.15)+'px'+fam;
x.fillText(title,mx,Y+pad+f*.65,w-bar-pad*2);
x.fillStyle='#C8F560';
x.font='700 '+f+'px'+fam;
x.fillText(day+'  ·  '+hour,mx,Y+pad+f*1.9,w-bar-pad*2)}
async function imgToBlob(file,cat){const bmp=await createImageBitmap(file).catch(()=>null);if(!bmp)return file;const k=Math.min(1,1600/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);stampCanvas(c,cat,file.lastModified);return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',.78))}
async function addPhotoFiles(files,context,category){let n=0;for(const f of files){if(!f.type.startsWith('image/')||f.size>40*1048576){toast('Foto muito grande (mais de 40 MB). Escolha outra.');continue}if(!await storePhoto(await imgToBlob(f,category||context),photoMeta(context,category,f.lastModified))){toast('Celular sem espaço para fotos. Apague fotos antigas e esvazie a lixeira em Menu › Fotos.');break}n++}if(n){save();askPersist();render();toast(n+(n>1?' fotos salvas':' foto salva'))}}
function hydratePhotos(){document.querySelectorAll('img[data-photo-id]').forEach(async img=>{const p=state.photos.find(x=>x.id===img.dataset.photoId);if(!p)return;const u=await photoUrl(p);if(u&&img.isConnected)img.src=u});
document.querySelectorAll('img[data-mini]').forEach(async img=>{const id=img.dataset.mini;if(miniUrls.has(id)&&img.src===miniUrls.get(id))return;const p=state.photos.find(x=>x.id===id)||lixo().find(x=>x.id===id);if(!p)return;const u=await photoMini(p);if(u&&img.isConnected&&img.dataset.mini===id)img.src=u})}
const folha=()=>iOS&&!!navigator.share&&!!navigator.canShare;
async function downloadPhotos(list){if(!list.length){toast('Nenhuma foto para baixar');return}if(folha())return sharePhotoSet(list,'',true);let i=0;for(const p of list){const b=await photoBlob(p);if(!b)continue;i++;const a=document.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=safeName(p.name||'foto-'+i)+'.jpg';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);await new Promise(r=>setTimeout(r,350))}toast(i+(i===1?' foto baixada':' fotos baixadas')+lostNote(list.length-i))}
const SHARE_LOT=30;
let shareLost=0;
let shareLots={lots:[],text:''};
// A última tarefa marcada vira a legenda, só na lista e no plantão em que ela foi marcada.
let lastTask='',lastTaskDe='';
const tarefaAgora=()=>(shift()?.id||'')+'|'+taskFilter,ultimaMarcada=()=>lastTaskDe===tarefaAgora()?lastTask:'';
function shareText(context){if(context==='Tarefas'&&ultimaMarcada())return lastTask+'✅';const cat=String(photoCat(context)||'').trim();if(context==='Rotas'){if(!cat)return 'Rota✅';return (/^(rota|checklist)\b/i.test(cat)?cat:'Rota '+cat)+'✅'}return cat?cat+'✅':''}
async function buildFiles(list){const files=[],found=[];for(const p of list){const b=await photoBlob(p);if(b){files.push(new File([b],safeName(p.name||'foto')+'.jpg',{type:b.type||'image/jpeg'}));found.push(p)}}return {files,found}}
const lostNote=n=>n?' · '+n+(n>1?' fotos não encontradas':' foto não encontrada')+' neste celular':'';
async function shareNow(files,text,photos,keep,baixar){try{try{await navigator.share(text?{files,text}:{files})}catch(e0){if(text&&e0&&e0.name!=='AbortError'){if(navigator.clipboard)navigator.clipboard.writeText(text).catch(()=>{});await navigator.share({files});toast('Enviado sem a legenda. Ela está copiada: cole na conversa.')}else throw e0}if(baixar){if(shareLost)toast(lostNote(shareLost).slice(3));shareLost=0;return true}const t=now();photos.forEach(p=>p.sharedAt=t);logShare(photos,text,t);save();if(!keep)render();toast(files.length+(files.length>1?' fotos enviadas':' foto enviada')+lostNote(shareLost));shareLost=0;return true}catch(e){if(e&&e.name==='AbortError')toast(baixar?'Nada foi salvo. As fotos continuam aqui.':'Envio cancelado. As fotos continuam aqui.');else toast('Não deu para compartilhar. As fotos continuam aqui; use Baixar.');return false}}
function logShare(photos,text,t){if(!photos.length)return;const p0=photos[0],sig=photos.map(p=>p.id).sort().join(','),log=Array.isArray(state.shareLog)?state.shareLog:[],same=log.find(x=>(x.ids||[]).slice().sort().join(',')===sig);if(same){same.times=(same.times||1)+1;same.at=t;same.text=text||same.text;state.shareLog=[same,...log.filter(x=>x!==same)];return}state.shareLog=[{id:uid(),at:t,ids:photos.map(p=>p.id),context:p0.context||'Geral',category:p0.category||'',text:text||''},...(Array.isArray(state.shareLog)?state.shareLog:[])].slice(0,60)}
const logPhotos=x=>(x?.ids||[]).map(id=>state.photos.find(p=>p.id===id)).filter(Boolean);
function shareHistory(){const l=(Array.isArray(state.shareLog)?state.shareLog:[]).slice(0,15);
return '<details class="section card edit-box share-log"'+(openEdits.has('Envios')?' open':'')+' data-edit="Envios"><summary><h2>Envios de fotos</h2><small class="muted">'+(l.length?l.length+(l.length>1?' envios':' envio'):'nenhum ainda')+'</small></summary>'+(l.length?'':'<p class="mini muted">Cada vez que você compartilhar fotos, o envio aparece aqui para reenviar ou baixar.</p>')+l.map(x=>{const have=logPhotos(x).length,n=(x.ids||[]).length,gone=n-have;return '<div class="log-row"><div class="row-main"><b>'+esc(x.category||x.context)+'</b><small>'+dateTimeBR(x.at)+' · '+n+(n>1?' fotos':' foto')+((x.times||1)>1?' · enviado '+x.times+'x':'')+(gone?' · '+gone+(gone>1?' apagadas':' apagada'):'')+'</small></div>'+(have?'<div class="log-actions">'+btn('Reenviar','share-again','data-id="'+x.id+'"','small primary')+btn('Baixar','download-again','data-id="'+x.id+'"','small')+'</div>':'')+'</div>'}).join('')+'</details>'}
const msgKey=c=>c+'|'+(photoCat(c)||'');
function savedMsg(c){const m=state.shareMsgs||{},k=msgKey(c);return k in m?m[k]:shareText(c)}
function msgField(c){return '<label class="field share-msg-field"><span>Mensagem ao compartilhar</span><input class="input" data-share-msg="'+esc(msgKey(c))+'" value="'+esc(savedMsg(c))+'" placeholder="Vazio = só as fotos"></label>'}
// baixar: no iPhone o app instalado abre uma página por arquivo baixado; a folha do sistema salva todas de uma vez.
async function sharePhotoSet(list,text='',baixar=false){if(!list.length){toast('Nenhuma foto para compartilhar');return}
if(!(navigator.share&&navigator.canShare)){toast('Compartilhar não está disponível aqui. Use Baixar.');return}
if(text&&navigator.clipboard)navigator.clipboard.writeText(text).catch(()=>{});
const t0=Date.now();
if(list.length>5)toast('Preparando '+list.length+' fotos…');
const lots=[];
let found=0;
for(let i=0;i<list.length;i+=SHARE_LOT){const b=await buildFiles(list.slice(i,i+SHARE_LOT));found+=b.found.length;if(b.files.length)lots.push({photos:b.found,files:b.files})}
shareLost=list.length-found;
if(!found){toast('As fotos não foram encontradas neste celular');shareLost=0;return}
if(!lots.every(l=>navigator.canShare({files:l.files}))){toast('Este celular não aceitou essas fotos. Use Baixar.');return}
if(lots.length===1&&Date.now()-t0<(iOS?1000:2500)){await shareNow(lots[0].files,text,lots[0].photos,false,baixar);return}
shareLots={lots,text,baixar};
modal(baixar?'Baixar fotos':'Compartilhar fotos','<p class="muted">'+list.length+' fotos'+(lots.length>1?' em '+lots.length+' partes de até '+SHARE_LOT+'. '+(baixar?'Salve':'Envie')+' uma parte de cada vez.':'. Prontas para '+(baixar?'salvar.':'enviar.'))+'</p><div class="share-lots">'+lots.map((l,i)=>btn('Parte '+(i+1)+' · '+l.photos.length+(l.photos.length>1?' fotos':' foto'),'share-lot','data-lot="'+i+'"','big'+(i===0?' primary':''))).join('')+'</div>')}
// Compartilhar manda só as fotos que ainda não foram. Se todas já foram, pergunta: quem cancelou dentro do WhatsApp precisa mandar de novo.
let reenvio={l:[],ult:[],msg:''};
async function shareNovas(l,msg){const novas=l.filter(p=>!p.sharedAt),n=l.length;if(novas.length||!n)return sharePhotoSet(novas,comNotas(msg,novas));
const em=l.reduce((m,p)=>p.sharedAt>m?p.sharedAt:m,''),ult=l.filter(p=>p.sharedAt===em),u=ult.length;reenvio={l,ult,msg};
modal('Fotos já enviadas','<p>'+(n>1?'As '+n+' fotos daqui já foram enviadas':'Esta foto já foi enviada')+'. O último envio foi '+dateTimeBR(em).replace(',',' às')+(u<n?', com '+u+(u>1?' fotos':' foto'):'')+'.</p><div class="button-row modal-actions">'+(u<n?btn('Todas de novo','reenvia','data-q="todas"')+btn('Só o último','reenvia','data-q="ult"','primary'):btn('Fechar','close')+btn('Enviar de novo','reenvia','data-q="todas"','primary'))+'</div>')}
async function openCamera(context){const cat=photoCat(context),input=document.querySelector('[data-photo-input][data-context="'+context+'"]');
if(!navigator.mediaDevices?.getUserMedia){if(input)input.click();else go('fotos');return}
camCtx=context;
camCat=cat;
camN=0;
marcaJanela();
document.querySelector('#modal-root').innerHTML='<div class="acam" role="dialog" aria-label="Câmera"><div class="acam-w"><video id="cam-video" class="acam-v" autoplay playsinline muted></video></div><div class="acam-bot"><b class="acam-msg">'+esc(cat||context)+'</b><p class="cam-count" id="cam-count" aria-live="polite">Nenhuma foto ainda</p><div class="button-row">'+btn('Concluir','close','','big')+btn(ic('cam')+'<span>Tirar foto</span>','cam-shot','','primary big')+'</div></div></div>';
try{camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});const v=document.querySelector('#cam-video');if(v){mostraCam(v);v.srcObject=camStream}else stopCam()}catch{stopCam();document.querySelector('#modal-root').innerHTML='';toast('Câmera indisponível. Abrindo a galeria.');if(input)input.click()}}
async function camShot(){const v=document.querySelector('#cam-video');if(!v||!v.videoWidth)return;const k=Math.min(1,1600/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);stampCanvas(c,camCat||camCtx);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.78));if(!blob)return;if(!await storePhoto(blob,photoMeta(camCtx,camCat))){toast('Celular sem espaço para fotos. Apague fotos antigas e esvazie a lixeira em Menu › Fotos.');return}camN++;save();askPersist();const t=document.querySelector('#cam-count');if(t)t.textContent=camN+(camN>1?' fotos tiradas':' foto tirada');buzz(50)}
async function wakeSync(){ditaSync();if(voz&&view!=='duplavoz')vozPara();try{if((state.settings.keepAwake||voz||view==='quadro')&&document.visibilityState==='visible'&&'wakeLock'in navigator){if(!wl){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}}else if(wl){await wl.release();wl=null}}catch{wl=null}}
