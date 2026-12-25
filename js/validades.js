// Tela Validades e os tempos usados nas rotas.
const vHours=t=>{const m=String(t).match(/([\d.,]+)\s*(min|h|dia)/i);if(!m)return 1e9;const n=parseFloat(m[1].replace(',','.'));return /min/i.test(m[2])?n/60:/dia/i.test(m[2])?n*24:n};
let vMapAt=null,vMap=new Map();
// Tempo que ele mudou no app vale antes do padrão da loja (e sobrevive a um padrão novo). Vazio = sem validade.
function vOf(cat,name){const M=state.validadesMinhas?.itens,k=fold(cat)+'|'+fold(name);if(M&&Object.hasOwn(M,k))return M[k]?{rota:cat,item:name,validade:M[k]}:null;return vPad(cat,name)}
function vPad(cat,name){const V=state.validades;if(!V||!V.itens?.length)return null;if(vMapAt!==V.at){vMapAt=V.at;vMap=new Map();const by=new Map();V.itens.forEach(i=>{vMap.set(fold(i.rota)+'|'+fold(i.item),i);const k=fold(i.item);by.set(k,by.has(k)&&by.get(k)?.validade!==i.validade?null:i)});by.forEach((i,k)=>{if(i)vMap.set('|'+k,i)})}return vMap.get(fold(cat)+'|'+fold(name))||vMap.get('|'+fold(name))||null}
const vTag=v=>'<span class="vt">'+esc(v.validade)+(v.confirmar?'<span class="vq">?</span>':'')+'</span>';
const vLab=h=>h<1?Math.round(h*60)+' min':String(h).replace('.',',')+'h';
// Validade digitada: "2h", "30 min", "3 dias". Número sozinho segue a unidade do tempo que já estava (`antes`); sem tempo antes, é hora. Vazio = sem validade; null = não deu para entender.
function vNorm(t,antes){t=String(t||'').trim().toLowerCase().replace(/\s+/g,' ');if(!t)return '';const m=t.match(/^(\d+(?:[.,]\d+)?) ?(min|minutos?|h|hs|horas?|d|dias?)?$/);if(!m)return null;const n=m[1].replace('.',','),u=m[2]||(/min|dia/.exec(antes)||'h')[0];return /^m/.test(u)?n+' min':/^d/.test(u)?n+(n==='1'?' dia':' dias'):n+'h'}
// O tempo é guardado pelo nome da rota e do item. Igual ao padrão da loja, não precisa guardar.
const vTempo=(cat,name)=>vOf(cat,name)?.validade||'',vChave=(cat,name)=>fold(cat)+'|'+fold(name);
function vPoe(cat,name,v){const M=vMine().itens,k=vChave(cat,name);delete M[k];if(v!==vTempo(cat,name))M[k]=v}
const vMine=()=>state.validadesMinhas||(state.validadesMinhas={itens:{},produtos:{}}),vField=(v,ph)=>'<label class="field"><span>Validade</span><input class="input" name="validade" value="'+esc(v)+'" placeholder="'+ph+'" autocomplete="off"></label>',vAsk=c=>c?'<p class="mini muted">A confirmar: '+esc(c)+'. Salvar confirma o tempo.</p>':'';
const vProds=()=>{const M=state.validadesMinhas?.produtos;return (state.validades?.produtos||[]).map(p=>M&&Object.hasOwn(M,fold(p.nome))?{...p,horas:M[fold(p.nome)],confirmar:''}:p)};
function validades(){const P=vProds();if(!P.length)return head('Validades')+empty('Nenhuma validade','Importe o arquivo particular em Menu › Dados e backup › Restaurar backup.');
// Cada tempo é uma faixa: o tempo à esquerda, uma vez só, e os produtos dele ao lado.
const G=new Map(),min=p=>Math.round(p.horas*60);[...P].sort((a,b)=>min(a)-min(b)||a.nome.localeCompare(b.nome,'pt')).forEach(p=>{const t=vLab(p.horas);G.set(t,[...(G.get(t)||[]),p])});
return head('Validades')+'<div class="item-box vd-box">'+[...G].map(([t,l])=>'<div class="vd"><p class="vd-t"><span>'+t.replace(/ ?(min|h)$/,'<small>$&</small>')+'</span></p><div>'+l.map(p=>'<button type="button" class="v-row" data-action="v-info" data-n="'+esc(p.nome)+'" aria-label="'+esc(p.nome)+', '+t+(p.confirmar?', a confirmar':'')+'"><span>'+esc(p.nome)+'</span>'+(p.confirmar?'<small>a confirmar</small>':'')+'</button>').join('')+'</div></div>').join('')+'</div>'}
