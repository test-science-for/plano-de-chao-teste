// Números de uso: só depois do sim da pessoa, uma vez por dia. E a caixa do dono, na tela Desenvolvedor, com os totais.
const NUM_KEY='plano-de-chao:numeros',DONO_KEY='plano-de-chao:dono';
let numTentou=0,painelDados=null,painelErro='',painelLendo=false;
function numeros(){try{return JSON.parse(localStorage.getItem(NUM_KEY))||{}}catch{return {}}}
const guardaNumeros=x=>{try{localStorage.setItem(NUM_KEY,JSON.stringify(x))}catch{}};
function numerosCard(){return !SERVIDOR_AVISOS||numeros().resp||!state.shifts.length?'':'<section class="section card" aria-label="Ajudar a melhorar o app"><b>Ajudar a melhorar o app?</b><p class="mini muted">Uma vez por dia, vai para o criador do app que este celular usou, a versão, o tipo de celular e os erros que deram. Nunca nome, foto ou dados do plantão.</p><div class="button-row">'+btn('Não enviar','numeros-nao')+btn('Pode enviar','numeros-sim')+'</div></section>'}
function numerosRow(){const on=numeros().resp==='sim';return SERVIDOR_AVISOS?'<div class="setting"><span><b>Ajudar a melhorar o app</b><small>Envia uma vez por dia a versão, o tipo de celular e os erros. Nunca nome, foto ou dados do plantão.</small></span><button type="button" class="switch'+(on?' on':'')+'" role="switch" aria-checked="'+on+'" data-action="'+(on?'numeros-nao':'numeros-sim')+'" aria-label="Ajudar a melhorar o app"><i></i></button></div>':''}
// O erro pode trazer um pedaço do que foi escrito. Tudo entre aspas sai; fica só o nome técnico depois de reading ou setting.
const limpaErro=m=>String(m||'').replace(/(reading|setting) '([\w$]{1,30})'/g,'$1 $2').replace(/"[^"]*"?|“[^”]*”?|`[^`]*`?/g,'…').replace(/(^|[^A-Za-zÀ-ú])'[^']*'?/g,'$1…').replace(/\d{5,}/g,'…').slice(0,160);
async function enviaNumeros(){const x=numeros(),h=today();if(x.resp!=='sim'||x.dia===h||!SERVIDOR_AVISOS||apagando||navigator.onLine===false||Date.now()-numTentou<36e5)return false;numTentou=Date.now();
const l=recentErrors().filter(e=>!x.ate||e.at>x.ate),erros=l.slice(0,5).map(e=>({msg:limpaErro(e.msg),tela:/^[a-z]{0,20}$/.test(e.view)?e.view:'',versao:e.v}));
try{await falaServidor('/uso',{id:x.id,versao:APP_VERSION,sistema:iOS?'iPhone':/Android/.test(navigator.userAgent)?'Android':'Outro',instalado:isApp(),erros});const y=numeros();if(y.id===x.id)guardaNumeros({...y,dia:h,ate:l[0]?.at||x.ate||''});return true}catch{return false}}
async function ligaNumeros(){guardaNumeros({resp:'sim',id:uid().replace(/[^\w-]/g,'').padEnd(16,'0').slice(0,40),ate:now()});numTentou=0;render();toast('Obrigado! Para desligar: Configurações › Permissões.');await enviaNumeros()}
async function desligaNumeros(){const x=numeros();guardaNumeros({resp:'nao'});render();if(x.id)await falaServidor('/esquecer',{id:x.id}).catch(()=>{})}
// Dono: a senha é trocada por uma chave, e só a chave fica neste celular. Fora do backup.
const chaveDono=()=>{try{return localStorage.getItem(DONO_KEY)||''}catch{return ''}},cabecaDono=()=>({Authorization:'Bearer '+chaveDono()});
async function entraDono(senha){if(!senha)return toast('Escreva a senha');let r;try{r=await fetch(SERVIDOR_AVISOS+'/dono',{method:'POST',body:JSON.stringify({senha})})}catch{return toast('Sem internet ou servidor fora do ar')}
if(!r.ok)return toast({401:'Senha errada',429:'Muitas tentativas. Espere uma hora.',503:'Crie a senha na Cloudflare primeiro'}[r.status]||'O servidor não respondeu direito');
try{localStorage.setItem(DONO_KEY,(await r.json()).chave)}catch{return toast('Não deu para guardar neste celular')}painelDados=null;render();lePainel()}
async function lePainel(){if(painelLendo||!chaveDono())return;painelLendo=true;painelErro='';try{const r=await fetch(SERVIDOR_AVISOS+'/painel',{headers:cabecaDono()});if(r.status===401){localStorage.removeItem(DONO_KEY);painelErro='A senha mudou. Entre de novo.'}else if(!r.ok)throw 0;else painelDados=await r.json()}catch{painelErro='Não consegui ler. Confira a internet.'}painelLendo=false;if(view==='desenvolvedor')render()}
function painelBox(){if(!SERVIDOR_AVISOS)return '';const p=painelDados,erro=painelErro?'<p class="mini muted">'+esc(painelErro)+'</p>':'';
if(!chaveDono())return erro+'<div class="form"><input class="input" type="password" name="senha" autocomplete="current-password" placeholder="Senha do dono" aria-label="Senha do dono">'+btn('Entrar','dono-entrar','','wide')+'</div>';
if(!p)return erro||'<p class="mini muted">Lendo os números…</p>';
const linhas=(t,l,max)=>l.length?'<p class="set-label">'+t+'</p>'+l.map(x=>usoLinha(x.nome,'',x.n,max)).join(''):'',maxDia=Math.max(1,...p.dias.map(x=>x.n)),cel=n=>n===1?'1 celular':n+' celulares';
return erro+[['Hoje',p.hoje],['Últimos 7 dias',p.semana],['Últimos 30 dias',p.mes],['Com o app instalado',p.instalados]].map(([k,n])=>'<div class="uso-row"><span>'+k+'</span><b>'+cel(n)+'</b></div>').join('')+linhas('Tipo de celular, 30 dias',p.sistemas,p.mes)+linhas('Versão, 30 dias',p.versoes,p.mes)+linhas('Por dia',p.dias.slice(-7).map(x=>({nome:dateBR(x.dia),n:x.n})),maxDia)
+'<p class="set-label">Erros de todos, 30 dias</p>'+(p.erros.length?p.erros.map(x=>'<div class="uso-row"><span><b>'+esc(x.msg)+'</b><small>'+esc([TELAS[x.tela]||x.tela,x.versao,dateBR(x.ultimo)].filter(Boolean).join(' · '))+'</small></span><b>'+x.n+'×</b></div>').join(''):'<p class="mini muted">Nenhum erro recebido.</p>')
+'<p class="mini muted">Só conta quem tocou em Pode enviar.</p><div class="button-row">'+btn('Atualizar','painel-ler')+btn('Sair','dono-sair')+'</div>'}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target?.name==='senha')entraDono(e.target.value.trim())});
document.addEventListener('toggle',e=>{if(e.target?.dataset?.edit==='dev-painel'&&e.target.open)lePainel()},true);
