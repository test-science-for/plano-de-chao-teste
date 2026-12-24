// Tela Fotos: guardar, câmera, baixar e compartilhar.
function shareButtons(context,limpar=false){const cat=photoCat(context),n=photoNames(context,cat),c='data-context="'+esc(context)+'"';const sent=n.filter(p=>p.sharedAt).length;return '<div class="photo-bar '+(limpar?'pb-4':'pb-3')+'"><input class="photo-capture" type="file" aria-label="Escolher fotos" tabindex="-1" aria-hidden="true" accept="image/*" multiple data-photo-input '+c+'>'+btn(ic('bk')+'<span>Baixar</span>','download-photos',c,'big')+btn(ic('share')+'<span>Compartilhar</span>','share-photos',c,'big')+btn(ic('cam')+'<span>Foto</span>','photo-shortcut',c,'big')+(limpar?btn(ic('save')+'<span>Salvar</span>','clear-rounds','','big'):'')+'</div>'+(n.length?'<details class="photo-names"><summary>'+n.length+(n.length>1?' fotos tiradas':' foto tirada')+' · '+esc(cat||context)+(sent?' · '+sent+(sent>1?' enviadas':' enviada'):'')+'</summary><ol>'+n.map(p=>'<li>'+esc(p.name)+(p.sharedAt?' ✓':'')+'</li>').join('')+'</ol></details>':'')}
document.addEventListener('contextmenu',e=>{const f=e.target.closest?.('.photo');if(e.target.tagName==='IMG'||f||e.target.closest?.('a[href]'))e.preventDefault();if(f&&view==='fotos'&&!photoSel){photoSel=new Set([f.dataset.photo]);buzz(60);render()}});
function fotos(){const ctxs=['Geral','Plantão','Rotas','Tarefas','Lançamentos'],list=photosFor(photoContext).slice().reverse(),total=list.reduce((n,p)=>n+(p.size||0),0),c='data-context="'+esc(photoContext)+'"';
return head('Fotos')+catPick(photoContext,ctxs.length,chips(ctxs,photoContext,'photo-ctx',undefined,true),'opções',list.length+(list.length===1?' foto':' fotos')+(total?' · '+mbTxt(total):''))+'<input class="photo-capture" type="file" aria-label="Escolher fotos" tabindex="-1" aria-hidden="true" accept="image/*" multiple data-photo-input '+c+'><div class="photo-bar pb-2">'+btn(ic('bk')+'<span>Baixar</span>','fotos-download','','big')+btn(ic('share')+'<span>Compartilhar</span>','fotos-share','','big')+btn(ic('cam')+'<span>Câmera</span>','photo-shortcut',c,'big')+btn(ic('img')+'<span>Galeria</span>','photo-gallery',c,'big')+'</div>'+shareHistory()+(list.length?(photoSel?'<div class="center-row sel-row">'+btn(ic('ok')+'<span>'+(photoSel.size===list.length?'Desmarcar todas':'Marcar todas')+'</span>','sel-all','','big')+btn(ic('x')+'<span>Cancelar</span>','sel-cancel','','big')+'</div>':'<div class="center-row sel-row">'+btn(ic('ok')+'<span>Selecionar</span>','sel-start','','big')+btn(ic('trash')+'<span>Apagar '+(photoContext==='Geral'?'todas':'estas')+' ('+list.length+')</span>','fotos-delete-all','','danger big')+'</div>')+'<section class="section photo-grid'+(photoSel?' is-selecting':'')+'">'+list.map(p=>{const m=/^(.*?)\s*·\s*(\d{1,2}:\d{2})$/.exec(p.name||''),cap=m?m[1]:(p.name||p.context),hr=m?m[2]:'',on=photoSel&&photoSel.has(p.id);return '<figure class="photo'+(on?' is-sel':'')+'" data-photo="'+p.id+'"><button type="button" class="photo-open" data-action="'+(photoSel?'sel-photo':'view-photo')+'" data-id="'+p.id+'" aria-label="'+(photoSel?(on?'Desmarcar':'Marcar')+' foto':'Ver foto')+'"'+(photoSel?' aria-pressed="'+!!on+'"':'')+'><img data-photo-id="'+p.id+'" src="'+BLANK+'" alt="'+esc(p.name||p.context)+'" width="320" height="320" loading="lazy" draggable="false"></button>'+(hr?'<span class="photo-time">'+hr+'</span>':'')+(photoSel?'<span class="photo-mark" aria-hidden="true">'+(on?ic('ok'):'')+'</span>':'<button type="button" class="photo-del" data-action="delete-photo" data-id="'+p.id+'" aria-label="Apagar foto">'+ic('trash')+'</button>')+'<figcaption>'+esc(cap)+'</figcaption></figure>'}).join('')+'</section>'+(photoSel?'<div class="sel-bar"><b>'+photoSel.size+(photoSel.size===1?' selecionada':' selecionadas')+'</b><div class="photo-bar pb-3">'+btn(ic('bk')+'<span>Baixar</span>','sel-download','','big')+btn(ic('share')+'<span>Compartilhar</span>','sel-share','','big')+btn(ic('trash')+'<span>Apagar</span>','sel-delete','','danger big')+'</div></div>':''):'<section class="section">'+empty('Nenhuma foto','Tire fotos nas telas de Rotas, Tarefas e Lançar, ou use Câmera e Galeria aqui.')+'</section>')}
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
const bigTxt=n=>n>=1073741824?(n/1073741824).toFixed(n<10737418240?1:0).replace('.',',')+' GB':mbTxt(n);
const mbTxt=n=>(n/1048576).toFixed(n<10485760?1:0)+' MB';
const ago=v=>{const d=Math.floor((Date.now()-new Date(v))/864e5);return d<=0?'hoje':d===1?'há 1 dia':'há '+d+' dias'};
const photoCat=c=>c==='Rotas'?routeFilter:c==='Tarefas'?taskFilter:c==='Lançamentos'?presetCategory:'';
function photosFor(context,category,onlyShift){const sh=shift();return state.photos.filter(p=>(!context||context==='Geral'||p.context===context)&&(!category||p.category===category)&&(!onlyShift||(sh&&p.shiftId===sh.id&&!p.roundId)))}
const photoNames=(context,category)=>photosFor(context,category,true);
function photoMeta(context,category){const sh=shift(),n=state.photos.filter(p=>sh&&p.shiftId===sh.id&&p.context===context&&(p.category||'')===(category||'')).length+1;return {context,category:category||'',shiftId:sh?sh.id:null,name:(category||context)+' '+n+' · '+timeBR(now())}}
async function storePhoto(blob,meta){const id=uid(),p={id,...meta,size:blob.size,createdAt:now(),inDb:true};if(!await idbPut(id,blob))return null;state.photos.push(p);return p}
async function photoBlob(p){if(p.inDb){const b=await idbGet(p.id);if(b)return b}return p.data?dataBlob(p.data):null}
async function photoUrl(p){if(photoUrls.has(p.id))return photoUrls.get(p.id);const b=await photoBlob(p);if(!b)return '';const u=URL.createObjectURL(b);photoUrls.set(p.id,u);return u}
async function removePhotos(list){for(const p of list){if(p.inDb)await idbDel(p.id);const u=photoUrls.get(p.id);if(u){URL.revokeObjectURL(u);photoUrls.delete(p.id)}}const ids=new Set(list.map(p=>p.id));state.photos=state.photos.filter(p=>!ids.has(p.id))}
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
x.textAlign='left';
x.fillStyle='#fff';
x.font='800 '+Math.round(f*1.15)+'px'+fam;
x.fillText(title,X+bar+pad,Y+pad+f*.65,w-bar-pad*2);
x.fillStyle='#C8F560';
x.font='700 '+f+'px'+fam;
x.fillText(day+'  ·  '+hour,X+bar+pad,Y+pad+f*1.9,w-bar-pad*2)}
async function imgToBlob(file,cat){const bmp=await createImageBitmap(file).catch(()=>null);if(!bmp)return file;const k=Math.min(1,1600/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);stampCanvas(c,cat,file.lastModified);return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',.78))}
async function addPhotoFiles(files,context,category){let n=0;for(const f of files){if(!f.type.startsWith('image/')||f.size>40*1048576){toast('Foto muito grande (mais de 40 MB). Escolha outra.');continue}if(!await storePhoto(await imgToBlob(f,category||context),photoMeta(context,category))){toast('Celular sem espaço para fotos. Faça um backup e apague fotos antigas em Menu › Fotos.');break}n++}if(n){save();askPersist();render();toast(n+(n>1?' fotos salvas':' foto salva'))}}
function hydratePhotos(){document.querySelectorAll('img[data-photo-id]').forEach(async img=>{const p=state.photos.find(x=>x.id===img.dataset.photoId);if(!p)return;const u=await photoUrl(p);if(u&&img.isConnected)img.src=u})}
const folha=()=>iOS&&!!navigator.share&&!!navigator.canShare;
async function downloadPhotos(list){if(!list.length){toast('Nenhuma foto para baixar');return}if(folha())return sharePhotoSet(list,'',true);let i=0;for(const p of list){const b=await photoBlob(p);if(!b)continue;i++;const a=document.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=safeName(p.name||'foto-'+i)+'.jpg';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);await new Promise(r=>setTimeout(r,350))}toast(i+(i===1?' foto baixada':' fotos baixadas')+lostNote(list.length-i))}
const SHARE_LOT=30;
let shareLost=0;
let shareLots={lots:[],text:''};
let lastTask='';
function shareText(context){if(context==='Tarefas'&&lastTask)return lastTask+'✅';const cat=String(photoCat(context)||'').trim();if(context==='Rotas'){if(!cat)return 'Rota✅';return (/^(rota|checklist)\b/i.test(cat)?cat:'Rota '+cat)+'✅'}return cat?cat+'✅':''}
async function buildFiles(list){const files=[],found=[];for(const p of list){const b=await photoBlob(p);if(b){files.push(new File([b],safeName(p.name||'foto')+'.jpg',{type:b.type||'image/jpeg'}));found.push(p)}}return {files,found}}
const lostNote=n=>n?' · '+n+(n>1?' fotos não encontradas':' foto não encontrada')+' neste celular':'';
async function shareNow(files,text,photos,keep,baixar){try{try{await navigator.share(text?{files,text}:{files})}catch(e0){if(text&&e0&&e0.name!=='AbortError'){if(navigator.clipboard)navigator.clipboard.writeText(text).catch(()=>{});await navigator.share({files});toast('Enviado sem a legenda. Ela está copiada: cole na conversa.')}else throw e0}if(baixar){if(shareLost)toast(lostNote(shareLost).slice(3));shareLost=0;return true}const t=now();photos.forEach(p=>p.sharedAt=t);logShare(photos,text,t);save();if(!keep)render();toast(files.length+(files.length>1?' fotos enviadas':' foto enviada')+lostNote(shareLost));shareLost=0;return true}catch(e){if(e&&e.name==='AbortError')toast(baixar?'Nada foi salvo. As fotos continuam aqui.':'Envio cancelado. As fotos continuam aqui.');else toast('Não deu para compartilhar. As fotos continuam aqui; use Baixar.');return false}}
function logShare(photos,text,t){if(!photos.length)return;const p0=photos[0],sig=photos.map(p=>p.id).sort().join(','),log=Array.isArray(state.shareLog)?state.shareLog:[],same=log.find(x=>(x.ids||[]).slice().sort().join(',')===sig);if(same){same.times=(same.times||1)+1;same.at=t;same.text=text||same.text;state.shareLog=[same,...log.filter(x=>x!==same)];return}state.shareLog=[{id:uid(),at:t,ids:photos.map(p=>p.id),context:p0.context||'Geral',category:p0.category||'',text:text||''},...(Array.isArray(state.shareLog)?state.shareLog:[])].slice(0,60)}
const logPhotos=x=>(x?.ids||[]).map(id=>state.photos.find(p=>p.id===id)).filter(Boolean);
function shareHistory(){const l=(Array.isArray(state.shareLog)?state.shareLog:[]).slice(0,15);
return '<details class="section card edit-box share-log"'+(openEdits.has('Envios')?' open':'')+' data-edit="Envios"><summary><h2>Envios de fotos</h2><small class="muted">'+(l.length?l.length+(l.length>1?' envios':' envio'):'nenhum ainda')+'</small></summary>'+(l.length?'':'<p class="mini muted">Cada vez que você compartilhar fotos, o envio aparece aqui para reenviar ou baixar.</p>')+l.map(x=>{const have=logPhotos(x).length,n=(x.ids||[]).length,gone=n-have;return '<div class="log-row"><div class="row-main"><b>'+esc(x.category||x.context)+'</b><small>'+dateTimeBR(x.at)+' · '+n+(n>1?' fotos':' foto')+((x.times||1)>1?' · enviado '+x.times+'x':'')+(gone?' · '+gone+(gone>1?' apagadas':' apagada'):'')+'</small></div>'+(have?'<div class="log-actions">'+btn('Reenviar','share-again','data-id="'+x.id+'"','small primary')+btn('Baixar','download-again','data-id="'+x.id+'"','small')+'</div>':'')+'</div>'}).join('')+'</details>'}
const msgKey=c=>c+'|'+(photoCat(c)||'');
function savedMsg(c){if(c==='Tarefas'&&lastTask)return shareText(c);const m=state.shareMsgs||{},k=msgKey(c);return k in m?m[k]:shareText(c)}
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
async function openCamera(context){const cat=photoCat(context),input=document.querySelector('[data-photo-input][data-context="'+context+'"]');
if(!navigator.mediaDevices?.getUserMedia){if(input)input.click();else go('fotos');return}
camCtx=context;
camCat=cat;
camN=0;
history.pushState({m:1},'');
document.querySelector('#modal-root').innerHTML='<div class="acam" role="dialog" aria-label="Câmera"><div class="acam-w"><video id="cam-video" class="acam-v" autoplay playsinline muted></video></div><div class="acam-bot"><b class="acam-msg">'+esc(cat||context)+'</b><p class="cam-count" id="cam-count" aria-live="polite">Nenhuma foto ainda</p><div class="button-row">'+btn('Concluir','close','','big')+btn(ic('cam')+'<span>Tirar foto</span>','cam-shot','','primary big')+'</div></div></div>';
try{camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});const v=document.querySelector('#cam-video');if(v){mostraCam(v);v.srcObject=camStream}else stopCam()}catch{stopCam();document.querySelector('#modal-root').innerHTML='';toast('Câmera indisponível. Abrindo a galeria.');if(input)input.click()}}
async function camShot(){const v=document.querySelector('#cam-video');if(!v||!v.videoWidth)return;const k=Math.min(1,1600/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);stampCanvas(c,camCat||camCtx);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.78));if(!blob)return;if(!await storePhoto(blob,photoMeta(camCtx,camCat))){toast('Celular sem espaço para fotos. Faça um backup e apague fotos antigas em Menu › Fotos.');return}camN++;save();askPersist();const t=document.querySelector('#cam-count');if(t)t.textContent=camN+(camN>1?' fotos tiradas':' foto tirada');buzz(50)}
async function wakeSync(){try{if((state.settings.keepAwake||view==='quadro')&&document.visibilityState==='visible'&&'wakeLock'in navigator){if(!wl){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}}else if(wl){await wl.release();wl=null}}catch{wl=null}}
