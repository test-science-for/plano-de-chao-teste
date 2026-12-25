// Números de uso: ligados de padrão (escolha do dono), uma vez por dia. Nada sai antes de o aviso aparecer na tela, uma vez só.
// E as caixas do dono, na tela Desenvolvedor: os totais, os relatos de todos e o aviso de erro e relato novos.
const NUM_KEY='plano-de-chao:numeros',DONO_KEY='plano-de-chao:dono';
// Testes e prévias no computador não entram na conta.
let numTeste=/^(localhost|127\.)/.test(location.hostname);
let numTentou=0,painelDados=null,painelErro='',painelLendo=false;
function numeros(){try{return JSON.parse(localStorage.getItem(NUM_KEY))||{}}catch{return {}}}
const guardaNumeros=x=>{try{localStorage.setItem(NUM_KEY,JSON.stringify(x))}catch{}};
function numerosRow(){const on=numeros().resp!=='nao';return SERVIDOR_AVISOS?'<div class="setting"><b>Enviar erros e uso</b><button type="button" class="switch'+(on?' on':'')+'" role="switch" aria-checked="'+on+'" data-action="'+(on?'numeros-nao':'numeros-sim')+'" aria-label="Enviar erros e uso"><i></i></button></div>':''}
// O erro pode trazer um pedaço do que foi escrito. Tudo entre aspas sai; fica só o nome técnico depois de reading ou setting.
const limpaErro=m=>String(m||'').replace(/(reading|setting) '([\w$]{1,30})'/g,'$1 $2').replace(/"[^"]*"?|“[^”]*”?|`[^`]*`?/g,'…').replace(/(^|[^A-Za-zÀ-ú])'[^']*'?/g,'$1…').replace(/\d{5,}/g,'…').slice(0,160);
const errosLimpos=l=>l.slice(0,5).map(e=>({msg:limpaErro(e.msg),tela:/^[a-z]{0,20}$/.test(e.view)?e.view:'',versao:e.v}));
// Quantas vezes cada tela abriu até agora, e o que mudou desde o último envio. Na primeira vez só guarda a conta, sem enviar.
const contaTelas=()=>state.settings.uso===false?undefined:Object.fromEntries(Object.entries(uso.telas).filter(([k])=>!FORA_DA_CONTA.includes(k)).map(([k,x])=>[k,x.n||0]));
function telasNovas(antes,conta){if(!antes||!conta)return;const l=Object.entries(conta).map(([k,n])=>[k,n<(antes[k]||0)?n:n-(antes[k]||0)]).filter(x=>x[1]>0);return l.length?Object.fromEntries(l):undefined}
// O aviso só vale se ficou na tela. Sem ele, nem o número sorteado existe; o envio começa na abertura seguinte.
const AVISO_NUMEROS='O app envia erros de uso';
function avisaNumeros(){const t=document.querySelector('#toast');if(!SERVIDOR_AVISOS||apagando||document.visibilityState!=='visible'||t.classList.contains('show')||document.querySelector('#modal-root').innerHTML)return false;toast(AVISO_NUMEROS);t.classList.add('leve');const dito=t.textContent;setTimeout(()=>{const x=numeros();if(!x.id&&!x.resp&&t.textContent===dito&&t.classList.contains('show')&&document.visibilityState==='visible')guardaNumeros(novoNumero())},1800);return false}
async function enviaNumeros(){if(numTeste)return false;const x=numeros(),h=today();
if(!x.id&&!x.resp)return avisaNumeros();
if(x.resp==='nao'||!x.id||x.dia===h||!SERVIDOR_AVISOS||apagando||navigator.onLine===false||Date.now()-numTentou<36e5)return false;numTentou=Date.now();
const l=recentErrors().filter(e=>!x.ate||e.at>x.ate),conta=contaTelas();
try{await falaServidor('/uso',{id:x.id,versao:APP_VERSION,sistema:iOS?'iPhone':/Android/.test(navigator.userAgent)?'Android':'Outro',instalado:isApp(),erros:errosLimpos(l),telas:telasNovas(x.telas,conta)});const y=numeros();if(y.id===x.id)guardaNumeros({...y,dia:h,ate:l[0]?.at||x.ate||'',telas:conta});return true}catch{return false}}
const novoNumero=()=>({id:uid().replace(/[^\w-]/g,'').padEnd(16,'0').slice(0,40),ate:now()});
async function ligaNumeros(){const x=numeros();guardaNumeros({...(x.id?x:novoNumero()),resp:'sim'});numTentou=0;render();toast('Envio ligado');await enviaNumeros()}
async function desligaNumeros(){const x=numeros();guardaNumeros({resp:'nao'});render();toast('Envio desligado');if(x.id)await falaServidor('/esquecer',{id:x.id}).catch(()=>{})}
// Dono: a senha é trocada por uma chave, e só a chave fica neste celular. Fora do backup.
const chaveDono=()=>{try{return localStorage.getItem(DONO_KEY)||''}catch{return ''}},cabecaDono=()=>({Authorization:'Bearer '+chaveDono()});
async function entraDono(senha){if(!senha)return toast('Escreva a senha');let r;try{r=await fetch(SERVIDOR_AVISOS+'/dono',{method:'POST',body:JSON.stringify({senha}),signal:AbortSignal.timeout?.(2e4)})}catch{return toast('Sem internet ou servidor fora do ar')}
if(!r.ok)return toast({401:'Senha errada',429:'Muitas tentativas. Espere uma hora.',503:'Crie a senha na Cloudflare primeiro'}[r.status]||'O servidor não respondeu direito');
try{localStorage.setItem(DONO_KEY,(await r.json()).chave)}catch{return toast('Não deu para guardar neste celular')}painelDados=null;render();lePainel()}
async function lePainel(){if(painelLendo||!chaveDono())return;painelLendo=true;painelErro='';try{painelDados=await falaServidor('/painel',null,cabecaDono())}catch(e){if(/ 401$/.test(e.message))senhaMudou();else painelErro='Não consegui ler. Confira a internet.'}painelLendo=false;if(view==='desenvolvedor')render()}
function senhaMudou(){localStorage.removeItem(DONO_KEY);painelDados=null;painelErro='A senha mudou. Entre de novo.';if(view==='desenvolvedor')render();return largaVigia()}
async function saiDono(){localStorage.removeItem(DONO_KEY);painelDados=null;painelErro='';render();await largaVigia()}
// Vigia: avisa o dono, neste celular, de erro e relato que ainda não tinham aparecido. Aqui fica só o dia em que o servidor confirmou.
const VIGIA_KEY='plano-de-chao:vigia',vigiando=()=>{try{return localStorage.getItem(VIGIA_KEY)||''}catch{return ''}};
async function pedeVigia(){const s=await assinaturaDe(await navigator.serviceWorker.ready);await falaServidor('/vigia',{assinatura:s.toJSON(),liga:true},cabecaDono());localStorage.setItem(VIGIA_KEY,today())}
async function ligaVigia(){if(Notification.permission==='default')await Notification.requestPermission().catch(()=>{});if(Notification.permission!=='granted')return toast('Notificações bloqueadas. Libere em Configurações, na parte Permissões.');
try{await sincronizando;await pedeVigia();toast('Aviso ligado')}catch(e){if(/ 401$/.test(e.message))return senhaMudou();toast('Não consegui falar com o servidor. Confira a internet.')}render()}
// O navegador pode trocar o endereço do aviso sozinho, então confirma uma vez por dia.
async function renovaVigia(){if(!vigiando()||vigiando()===today()||!chaveDono()||apagando||!recebeFechado()||Notification.permission!=='granted')return;await pedeVigia().catch(e=>{if(/ 401$/.test(e.message))return senhaMudou()})}
// Sem resposta do servidor, este endereço é jogado fora: assim o aviso para mesmo assim, e os lembretes criam outro sozinhos.
async function largaVigia(){if(!vigiando())return;localStorage.removeItem(VIGIA_KEY);if(!podeFechado())return;const s=await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();if(!s)return;
const foi=await falaServidor('/vigia',{assinatura:s.toJSON(),liga:false}).then(()=>true,()=>false);if(foi&&fechado())return;await s.unsubscribe();chaveConferida=false;if(fechado())guardaFechado({})}
// Relatos de todos, do mais novo para o mais velho. Não dá para saber quem mandou.
const relatoTxt=r=>[r.tipo==='ideia'?'Ideia':'Problema',TELAS[r.tela]||r.tela,r.versao,r.celular,dateTimeBR(r.em)].filter(Boolean).join(' · '),erroTxt=e=>'Erro: '+[e.msg,TELAS[e.tela]||e.tela,e.versao].filter(Boolean).join(' · ');
function relatosBox(){const l=painelDados?.relatos||[];if(!painelDados)return '<p class="mini muted">'+esc(painelErro||'Lendo os relatos…')+'</p>';if(!l.length)return '<p class="mini muted">Nenhum relato por enquanto.</p>';
return l.map(r=>'<div class="uso-row"><span><b class="relato">'+esc(r.texto)+'</b><small>'+esc(relatoTxt(r))+'</small>'+r.erros.map(e=>'<small>'+esc(erroTxt(e))+'</small>').join('')+'</span>'+btn('Apagar','relato-apagar','data-id="'+r.id+'"','small')+'</div>').join('')+btn(ic('share')+'<span>Enviar todos</span>','relatos-enviar','','wide uso-fim')}
async function apagaRelato(id){if(!await perguntar('Apagar este relato?','Some da lista em todos os celulares do dono. Não dá para desfazer.','Apagar'))return;try{await falaServidor('/relato/apagar',{id},cabecaDono())}catch(e){return / 401$/.test(e.message)?senhaMudou():toast('Não deu para apagar. Confira a internet.')}if(painelDados)painelDados.relatos=painelDados.relatos.filter(r=>r.id!==id);render()}
const enviaRelatos=()=>enviaTexto('*Plano de Chão · relatos*\nRELATOS1\n'+(painelDados?.relatos||[]).map(r=>'\n'+[r.texto,relatoTxt(r),...r.erros.map(erroTxt)].join('\n')).join('\n'),'Relatos copiados. Cole na conversa.');
function painelBox(){if(!SERVIDOR_AVISOS)return '';const p=painelDados,erro=painelErro?'<p class="mini muted">'+esc(painelErro)+'</p>':'';
if(!chaveDono())return erro+'<div class="form"><input class="input" type="password" name="senha" autocomplete="current-password" placeholder="Senha do dono" aria-label="Senha do dono">'+btn('Entrar','dono-entrar','','wide')+'</div>';
if(!p)return erro||'<p class="mini muted">Lendo os números…</p>';
const linhas=(t,l,max)=>l.length?'<p class="set-label">'+t+'</p>'+l.map(x=>usoLinha(x.nome,'',x.n,max)).join(''):'',maxDia=Math.max(1,...p.dias.map(x=>x.n)),cel=n=>n===1?'1 celular':n+' celulares';
const telas=p.telas||[],paradas=Object.keys(TELAS).filter(k=>!FORA_DA_CONTA.includes(k)&&!telas.some(x=>x.nome===k)).map(k=>TELAS[k]);
return erro+(recebeFechado()?chaveRow('Avisar erro e relato novos','Neste celular, das 8h às 23h, mesmo com o app fechado.',vigiando()&&Notification.permission==='granted','vigia'):'')+[['Hoje',p.hoje],['Últimos 7 dias',p.semana],['Últimos 30 dias',p.mes],['Com o app instalado',p.instalados]].map(([k,n])=>'<div class="uso-row"><span>'+k+'</span><b>'+cel(n)+'</b></div>').join('')+linhas('Tipo de celular, 30 dias',p.sistemas,p.mes)+linhas('Versão, 30 dias',p.versoes,p.mes)+linhas('Por dia',p.dias.slice(-7).map(x=>({nome:dateBR(x.dia),n:x.n})),maxDia)
+(telas.length?linhas('Telas abertas, 30 dias',telas.map(x=>({nome:TELAS[x.nome]||x.nome,n:x.n})),telas[0].n)+(paradas.length?'<p class="mini muted">Ninguém abriu: '+paradas.join(', ')+'</p>':''):'')
+'<p class="set-label">Erros de todos, 30 dias</p>'+(p.erros.length?p.erros.map(x=>'<div class="uso-row"><span><b>'+esc(x.msg)+'</b><small>'+esc([TELAS[x.tela]||x.tela,x.versao,dateBR(x.ultimo)].filter(Boolean).join(' · '))+'</small></span><b>'+x.n+'×</b></div>').join(''):'<p class="mini muted">Nenhum erro recebido.</p>')
+'<p class="mini muted">Quem desligou o envio não entra na conta.</p><div class="button-row">'+btn('Atualizar','painel-ler')+btn('Sair','dono-sair')+'</div>'}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target?.name==='senha')entraDono(e.target.value.trim())});
document.addEventListener('toggle',e=>{if(/^dev-(painel|relatos)$/.test(e.target?.dataset?.edit)&&e.target.open)lePainel()},true);
