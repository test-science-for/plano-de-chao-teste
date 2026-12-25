// Acessibilidade: o que o leitor de tela (TalkBack, VoiceOver) e o teclado precisam e que não aparece na tela.
// Fala uma frase curta no leitor de tela, sem mostrar nada.
function fala(t){const x=document.querySelector('#fala');if(x)x.textContent=t}
// Quem usa o dedo não vê o contorno de foco nos botões; quem anda com o teclado vê (regra em styles.css e papel.css).
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.toque=''},true);
document.addEventListener('keydown',e=>{if(/^(Tab|Arrow|Escape)/.test(e.key))delete document.documentElement.dataset.toque},true);
const focaEm=e=>e?.focus({preventScroll:true});
// Trocou de tela: o leitor vai para o título novo, em vez de ficar num botão que sumiu.
const focaTitulo=()=>focaEm(document.querySelector('#app h1'));
// Janela ou câmera aberta: o que está atrás fica fora do alcance, e ao fechar o foco volta para o botão que abriu.
let janelaAberta=null,focoAntes=null,tocou={};
// O iPhone não põe o foco no botão tocado: guarda qual foi.
document.addEventListener('click',e=>{tocou={el:e.target.closest?.('button,summary,a'),em:Date.now()}},true);
const acheDeNovo=el=>{if(!el)return null;if(el.isConnected)return el;const d=el.dataset||{};return d.action?[...document.querySelectorAll('#app [data-action="'+d.action+'"]')].find(x=>x.dataset.id===d.id&&x.dataset.view===d.view):null};
function cuidaJanela(){const raiz=document.querySelector('#modal-root'),cam=document.querySelector('body>.acam'),topo=cam||raiz.firstElementChild,antes=janelaAberta;
if(topo===antes)return;
if(topo&&!antes)focoAntes=document.activeElement!==document.body?document.activeElement:Date.now()-tocou.em<1000?tocou.el:null;
document.querySelectorAll('.app-shell,.skip-link').forEach(x=>{x.inert=!!topo});raiz.inert=!!cam;janelaAberta=topo;
if(topo){if(!topo.contains(document.activeElement))focaEm(topo.querySelector('.modal-head h2,.icon-button,.button'));return}
const tinha=focoAntes,volta=acheDeNovo(tinha);focoAntes=null;
// Só devolve se ninguém já escolheu outro lugar. Janela que abriu sozinha não mexe no foco.
if(tinha&&document.activeElement===document.body)volta?focaEm(volta):focaTitulo()}
{const vigia=new MutationObserver(cuidaJanela);vigia.observe(document.querySelector('#modal-root'),{childList:true});vigia.observe(document.body,{childList:true})}
// Esc fecha o que está por cima, como o Voltar do celular.
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented)return;const t=document.querySelector('.hour-pop [data-action="peak-close"]')||janelaAberta?.querySelector('.modal-close,[data-action="acam-cancel"],[data-action="close"]');if(t){e.preventDefault();t.click()}});
