import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const root = new URL('./', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
assert.equal(manifest.name, 'Plano de Chão');
assert.equal(manifest.lang, 'pt-BR');
assert.equal(manifest.display, 'standalone');
assert.deepEqual(manifest.icons.map(x=>x.sizes), ['192x192','512x512','512x512']);
const html=await readFile(new URL('index.html',root),'utf8');
assert.match(html,/data-view="plantao"/);assert.match(html,/seed-data\.js/);assert.match(html,/manifest.webmanifest/);assert.match(html,/brand-mark/);assert.match(html,/app\.js\?v=87/);
const js=await readFile(new URL('app.js',root),'utf8');
for(const marker of ['currentShiftId','add-route-batch','add-task-batch','save-log','copy-report','export-backup','import-file','toggle-check','routeCats','taskCats','checkCats','pick-theme','formatDateInput','installPrompt','preset','multiple','navigator.share','download-photos','save-category','edit-category','peak','reportMetrics','data-photo-input','parseDuration','reportLimits','reportSections','Pronto','Sem acesso']) assert.match(js,new RegExp(marker));
assert.match(js,/\nlet state=load\(\)/);
assert.doesNotMatch(js,/\\nlet state=load\(\)/);
const used=new Set([...(js+html).matchAll(/data-action="([a-z-]+)"|btn\('[^']*','([a-z-]+)'|icon\('[^']*','([a-z-]+)'/g)].map(m=>m[1]||m[2]||m[3]));
for(const act of used) assert.ok(js.includes("a==='"+act+"'"),'Ação sem código: '+act);
const css=await readFile(new URL('styles.css',root),'utf8');
for(const marker of ['--mcd-red','--mcd-yellow','.compact-row.is-done','prefers-reduced-motion']) assert.match(css,new RegExp(marker.replace(/[.*+?^${}()|[\\]\\]/g,'\\$&')));
const sw=await readFile(new URL('sw.js',root),'utf8');
assert.match(sw,/addEventListener\('install'/);assert.match(sw,/addEventListener\('activate'/);assert.match(sw,/addEventListener\('fetch'/);assert.match(sw,/plano-de-chao-v87/);assert.match(sw,/seed-data\.js/);
for(const file of ['styles.css','app.js','seed-data.js','sw.js','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/icon.svg']) await readFile(new URL(file,root));
assert.match(js,/name=\"products-.*?name=\"people-/s,'Produtos devem vir antes de Pessoas no editor do plantão');
assert.doesNotMatch(js,/Mostrar os 7 dias|Produtos por lote|routeFilter==='Todas'\?'Todos os itens'/,'Remover rótulos e filtro Todas da interface');
assert.match(js,/toggle-dashboard/,'Cada lote precisa permitir marcar envio manual ao dashboard');
assert.match(js,/clear-rounds/,'Rotas precisam expor ação de limpar checks com proteção');
assert.match(js,/dateTimeBR\(x\.at/,'Rodadas precisam mostrar data e hora');
assert.match(js,/data-check-date/,'Dupla checagem deve salvar data inline');
assert.match(js,/reportSaveT=setTimeout\(save/,'Relatórios salvam sozinho o que foi digitado');assert.doesNotMatch(js,/save-report|Salvo neste aparelho|sumMode/,'Sem Salvar relatório, sem aviso Salvo neste aparelho, sem filtro Todos os lotes');
assert.match(js,/contrast/,'Configuração de contraste deve existir');
const seedSource=await readFile(new URL('seed-data.js',root),'utf8');
const seedContext={};vm.runInNewContext(seedSource,seedContext);
const seeded={routes:[],routeCats:['Cozinha','Balcão'],checks:{},settings:{}};
assert.equal(seedContext.PlanoSeeds.apply(seeded,()=>`id-${Math.random()}`),true);
assert.equal(seeded.routes.length,76,'Todas as rotas fornecidas devem ser pré-carregadas');
assert.ok(seeded.routeCats.includes('Rota Salão'));
assert.ok(seeded.routes.some(x=>x.name==='Ketchup bag'&&x.categories.includes('Rota Salão')));
assert.ok(seeded.routes.some(x=>x.name==='Cheddar Pouch'&&x.categories.includes('Balcão')));
assert.ok(seeded.routes.some(x=>x.name==='Cheddar Pouch'&&x.categories.includes('Cozinha')));
assert.equal(seeded.checks['Estoque seco'].length,52,'Itens de estoque seco devem ser pré-carregados');
assert.ok(seeded.checks['Estoque seco'].every(x=>x.date===''&&!x.done),'Datas vazias e itens pendentes');
const beforeRoutes=seeded.routes.length,beforeChecks=seeded.checks['Estoque seco'].length;
assert.equal(seedContext.PlanoSeeds.apply(seeded,()=>`again-${Math.random()}`),false,'Migração só executa uma vez');
assert.equal(seeded.routes.length,beforeRoutes);assert.equal(seeded.checks['Estoque seco'].length,beforeChecks);

// v11
assert.match(js,/PlanoSeeds\?\.applyAll/,'App deve aplicar todas as listas iniciais');
assert.match(js,/indexedDB\.open\('plano-de-chao-fotos'/,'Fotos devem ficar em banco próprio');
for(const act of ['clear-rounds','confirm-clear','show-round','delete-photo','fotos-delete-all','pick-theme','pick-contrast','toggle-awake','delete-task','ref-today']) assert.ok(js.includes("a==='"+act+"'"),'Ação sem código: '+act);
assert.doesNotMatch(js,/a==='save-theme'|a==='archive-task'/,'Sem botão salvar no tema e sem arquivar tarefa');
assert.match(js,/Automático/,'Tema deve se chamar Automático');
const all=seedContext.PlanoSeeds;const fresh={settings:{},routes:[],routeCats:['Rota de Validade','Rota 1h a 1h','Cozinha'],checks:{},checkCats:['Estoque seco','Câmara de resfriados','Câmara de congelados']};
assert.equal(all.applyAll(fresh),true);assert.equal(all.applyAll(fresh),false,'Listas iniciais só entram uma vez');
const ck=all.prePeakChecklists,ckTotal=Object.values(ck).reduce((n,l)=>n+l.length,0);assert.equal(fresh.routes.length,92+ckTotal);assert.equal(Object.keys(ck).length,5);assert.ok(Object.keys(ck).every(c=>fresh.routeCats.includes(c)),'Rotas de checklist pré-pico criadas');assert.equal(fresh.checks['Câmara de congelados'].length,24);assert.equal(fresh.checks['Câmara de resfriados'].length,21);assert.equal(fresh.checks['Estoque seco'].length,52);
assert.ok(fresh.routeCats.includes('Rota hora a hora')&&!fresh.routeCats.includes('Rota 1h a 1h'));
assert.ok(fresh.routes.every(r=>!/^quadros?\s+(de\s+)?validades?/i.test(r.name)||r.name.startsWith('Quadro Validade: ')),'Todo quadro de validade deve seguir o padrão');
// v12: compartilhar fotos
for(const act of ['share-photos','share-lot']) assert.ok(js.includes("a==='"+act+"'"),'Ação sem código: '+act);
assert.match(js,/function shareText/,'Mensagem padrão das fotos');assert.match(js,/SHARE_LOT=30/,'Lotes de até 30 fotos');
assert.match(js,/AbortError/,'Cancelar o envio deve avisar e manter as fotos');assert.match(js,/sharedAt/,'Fotos enviadas ficam marcadas');
// v13: caixas de editar minimizáveis e atualização mais rápida
assert.ok(js.includes('data-edit="Editar lista"')&&js.includes('class="section card edit-box" data-edit="\'+o.key+\'"'),'Caixa minimizável: Editar lista e editBox');for(const n of ['Editar rotas','Editar tarefas','Editar lançamentos']) assert.ok(js.includes("editBox({key:'"+n+"'"),'Caixa minimizável: '+n);
assert.match(js,/openEdits/,'Caixa aberta continua aberta depois de salvar');assert.match(sw,/Rede primeiro/,'Service worker busca a versão nova primeiro');
// v14: renomear itens
for(const act of ['rename-item','save-rename']) assert.ok(js.includes("a==='"+act+"'"),'Ação sem código: '+act);
for(const k of ['route','check','preset']) assert.ok(js.includes('data-kind="'+k+'"'),'Renomear '+k);
assert.match(js,/name="name" value="'\+esc\(t\.name\)/,'Editar tarefa permite mudar o nome');
assert.match(js,/shareMsgs/,'Mensagem fixa por área');assert.match(js,/msgField\(o.ctx\)/,'Mensagem editável nas caixas Editar');assert.match(js,/ctx:'Rotas'/);
{const m=js.match(/function weekPrevBR[^\n]*/);assert.ok(m,'Data da semana -1');const f=new Function(m[0]+';return weekPrevBR')();assert.equal(f('2026-12-14'),'07/12');assert.equal(f('2027-01-03'),'27/12');}
assert.match(js,/checklist:rotas/,'Tela Check-list');assert.match(js,/data-view="checklist"/,'Check-list no menu Mais');assert.match(js,/function routeCatsHere/,'Rotas e Check-list com categorias separadas');
assert.match(js,/a==='preset-filter'/,'Filtro de lançamentos em botões');assert.match(js,/defaultsV18/,'Padrões novos para quem já usa');assert.match(js,/'Promoção':\[\]/,'Categoria Promoção');assert.match(js,/taskCats=\['Tarefas'/,'Categoria Tarefas');
assert.match(js,/function agora\(/,'Painel Agora no Plantão');assert.match(js,/function progLine/,'Barra de progresso');assert.match(js,/navigator\.vibrate/,'Vibração ao marcar');assert.doesNotMatch(js,/icon\('Excluir','delete-route'/,'Sem lixeira na lista de rotas');
assert.doesNotMatch(js,/style="/,'Sem estilo inline (o CSP bloqueia)');assert.match(js,/<progress class="pbar/,'Barra de progresso nativa');assert.match(js,/now-tiles/,'Painel Agora compacto');
assert.match(js,/function orderBox/,'Ordenar rotas e check-list');assert.match(js,/a==='move-cat'/,'Ordenar categorias');assert.match(js,/a==='move-item'/,'Ordenar itens');
assert.match(js,/function stampCanvas/,'Carimbo nas fotos');assert.match(js,/head\('Dados e backup'/,'Tela Dados e backup');assert.doesNotMatch(js,/const TONES=/,'Sem Cor do app (Clássico saiu)');assert.match(css,/\[data-radius=reto\]/,'Cantos');assert.match(css,/\[data-density=compacta\]/,'Densidade');
assert.match(js,/function remindTick/,'Lembretes');assert.match(js,/const TOUR=/,'Tour rápido');assert.match(js,/function feedback\(/,'Relatar problema');assert.match(css,/\[data-motion=off\]/,'Desligar animações');assert.match(sw,/notificationclick/,'Toque na notificação abre o app');
assert.match(html,/styles\.css\?v=87/,'CSS com versão, para não ficar o visual antigo');assert.match(js,/FEEDBACK_WA='5587991180892'/,'Relato vai para o WhatsApp');assert.doesNotMatch(js,/FEEDBACK_REPO|issues\/new/,'Relato sem GitHub (pede conta)');
assert.match(js,/function undoToast/,'Desfazer');assert.match(js,/start-shift-force/,'Aviso de plantão na mesma data');assert.match(js,/function hourCat/,'Agora conta a rota de hora em hora');assert.match(js,/navigator\.canShare\?\.\(\{files/,'Backup só conta quando salvo');assert.doesNotMatch(js,/preview-box/,'Sem prévia');assert.doesNotMatch(js,/await removePhotos\(ph\)/,'Limpar não apaga fotos');
assert.match(js,/APP_BUILD=87/,'Número da versão no app bate com o cache');assert.match(js,/function checkUpdate/,'Procurar atualização');assert.match(js,/APP_VERSION='v0\.'\+APP_BUILD/,'Versão no formato v0.N');
assert.match(js,/remindReport/,'Lembrete do relatório');
assert.match(js,/isFreshInstall/,'Padrão só em instalação nova');
assert.doesNotMatch(js,/role="tablist"/,'Filtros com papel de grupo');assert.match(js,/aria-pressed/,'Filtro selecionado anunciado');
assert.match(js,/class=\\?"cat-pick/,'Categoria em caixa que abre');assert.match(js,/function nice\(/,'Nomes em maiúsculas mais legíveis');
assert.match(html,/<path d="M4 6h16M4 12h16M4 18h16"\/><\/svg><\/span><b>Menu<\/b>/,'Aba Menu com três linhas (v0.82, era Mais)');
assert.match(css,/@font-face{font-family:Letreiro/,'Fonte de letreiro local');assert.match(sw,/barlow-condensed-700.woff2/,'Fonte no cache offline');
assert.match(js,/dataset\.pqi!==undefined/,'Quantidade digitada no Lançar conta');assert.match(js,/d\.category!==old/,'Salvar o mesmo nome não apaga a categoria');assert.match(js,/type==='check'\?state\.checkCats:Object\.keys/,'Categorias certas na Dupla checagem');assert.match(js,/function cleanItems/,'Backup importado é limpo');assert.match(js,/recuperar-/,'Cópia dos dados danificados');assert.match(sw,/version\.json'\)\)return/,'version.json fora do cache');
assert.doesNotMatch(js,/function (logPresets|pendLogs|progressRoutes|progressTasks|weekRange)\(|a==='save-preset'|a==='use-preset'/,'Sem código morto');
// v50: +0,9 KB para Aparência compacta e linhas de Permissões
assert.ok(css.length<54000,'CSS enxuto');assert.doesNotMatch(css,/\.(preview-box|share-box|week-strip|now-list)\b/,'Sem estilos de telas que não existem mais');
assert.doesNotMatch(js,/Salvar presets|Excluir preset|Nenhum preset|preset\(s\)|Presets salvos/,'Sem a palavra preset na tela');assert.doesNotMatch(js,/Mensagem pronta para compartilhar|Arquivo inválido'/,'Avisos claros');
assert.match(js,/catch\{\}const app=document\.querySelector\('#app'\);app\.classList\.remove\('view-enter'\)/,'Animação de tela só ao trocar de tela');assert.match(css,/edit-box\.opening/,'Caixa Editar anima só ao abrir');
assert.match(seedSource,/cleanCache\.get\(key\)/,'Lista inicial guarda os nomes já normalizados (primeira abertura rápida)');
assert.match(js,/class="check-hit"/,'Área de toque de 44 px para marcar');assert.match(await readFile(new URL('papel.css',root),'utf8'),/\.compact-row \.check-hit\{order:9/,'Caixinha na direita');assert.match(css,/\.summary-head\{font-size:\.8125rem\}/,'Cabeçalho do Resumo legível');
assert.doesNotMatch(js,/function missionCard/,'Quadro de missão retirado a pedido');assert.match(js,/'trash','missions'/,'Backup leva a missão');
assert.match(js,/a==='move-task'/,'Ordenar tarefas');assert.match(js,/a==='move-task-cat'/,'Ordenar categorias de tarefas');
assert.match(js,/function buzz\(p\)\{if\(state\.settings\.haptics===false/,'Vibração com liga/desliga');assert.match(js,/a==='test-haptics'/,'Testar vibração');assert.match(js,/renotify:true,vibrate:/,'Aviso vibra pelo Android');
assert.match(js,/function doneCard\(lab,ctx\)/,'Aviso de lista completa');assert.doesNotMatch(js,/order-bar/,'Ordenar na barra de progresso');
assert.match(js,/function dragTo\(cy\)/,'Arrastar para ordenar');assert.match(js,/class="drag-h"/,'Alça de arrastar');
assert.deepEqual(manifest.shortcuts.map(x=>x.url),['./?go=foto','./?go=rotas','./?go=lancamentos'],'Atalhos Foto, Rotas, Lançar');assert.equal(manifest.share_target.method,'POST','Receber fotos da galeria');assert.match(sw,/share-target'\)\)return/,'SW recebe fotos compartilhadas');assert.match(sw,/x!=='plano-share'/,'Fotos recebidas não somem ao atualizar');assert.match(sw,/sobre\.html/,'Página Sobre offline');
assert.match(js,/function logError\(/,'Registro de erros');assert.match(js,/Erros recentes/,'Erros vão no Relatar problema');assert.match(js,/function taskRows\(/,'Tarefas com horário');assert.doesNotMatch(js,/class="chk-time"/,'Hora do check não ocupa a linha (v0.82)');assert.match(js,/function shareHistory\(/,'Histórico de envios');assert.match(js,/id="persist-state"/,'Selo de dados protegidos');assert.match(js,/getHours\(\)\+19\)%24/,'Pico depois da meia-noite');assert.match(js,/undoAfter/,'Desfazer não apaga mudanças novas');assert.match(js,/'Sem categoria'/,'Itens sem categoria aparecem');
assert.deepEqual(manifest.shortcuts.map(x=>x.icons[0].src),['icons/atalho-foto.png','icons/atalho-rotas.png','icons/atalho-lancar.png'],'Ícone próprio em cada atalho');assert.match(sw,/atalho-foto\.png/,'Ícones dos atalhos offline');
assert.match(js,/class=\"mais-group\"/,'Mais em grupos');assert.match(js,/Notificações e lembretes/,'Lembretes com título claro');assert.match(js,/15 minutos antes do pico/,'Pico com 15 min');assert.match(js,/remindHourlyMin/,'Minuto da rota da hora');assert.match(js,/appinstalled/,'Aviso depois de instalar');assert.match(js,/function permRows/,'Permissões');assert.match(js,/wipe-do/,'Apagar dados com confirmação');assert.match(js,/function timePicker/,'Seletor de horário');assert.match(js,/same\.times=/,'Envios repetidos somam');assert.match(js,/class=\"done-sheet/,'Painel Tudo feito embaixo');assert.doesNotMatch(js,/'<span>Limpar<\/span>','clear-rounds'/,'Limpar virou Salvar');
{const sobre=await readFile(new URL('./sobre.html',import.meta.url),'utf8');assert.equal((sobre.match(/class="cta"/g)||[]).length,1,'Sobre com um só Abrir o app');assert.doesNotMatch(sobre,/Rota feita|check-list/i,'Sobre sem a frase final e sem Check-lists (em teste)');assert.match(sobre,/O que ele faz no turno/);assert.ok(manifest.share_target.params.files[0].accept.includes('.txt'),'Backup .txt pelo Compartilhar')}
{const papel=await readFile(new URL('papel.css',root),'utf8');assert.match(html,/papel\.css\?v=87/,'Estilo Papel carregado');assert.ok(sw.includes('./papel.css?v=87'),'Estilo Papel offline');assert.match(papel,/:root\[data-skin=papel\]/,'Papel só vale com o estilo ligado');assert.match(papel,/\[data-theme=dark\]/,'Papel tem modo escuro');assert.match(js,/a==='pick-skin'/,'Trocar estilo');assert.match(js,/dataset\.skin=/,'Estilo vai para a página');assert.doesNotMatch(papel,/@import|url\((?!"data:)/,'Papel sem arquivos de fora (só desenhos embutidos)');assert.ok(papel.length<25000,'Papel enxuto (Carimbo, Cápsula, avisos e validades)')}
assert.match(html,/<html lang="pt-BR" data-skin="papel">/,'Abre no Papel antes do JavaScript');assert.equal(manifest.background_color,'#F2F0E9','Tela de abertura no papel');assert.match(js,/badge:'icons\/badge-96\.png'/,'Ícone pequeno das notificações');assert.ok(sw.includes('./icons/badge-96.png'),'Ícone das notificações offline');await readFile(new URL('icons/badge-96.png',root));assert.doesNotMatch(js,/'classico'/,'Clássico saiu');{const pc=await readFile(new URL('papel.css',root),'utf8'),sc=await readFile(new URL('sobre.css',root),'utf8');assert.match(pc,/--drop:1px 1px 0 var\(--stripe\),2px 2px 0 var\(--stripe\),3px 3px 0 var\(--stripe\),4px 4px 0 var\(--stripe\)/,'Sombra como no logo, contínua em 45°');assert.doesNotMatch(pc+sc,/--hard:3px 3px 0/,'Sombra dos botões sem o canto solto');assert.match(pc,/:is\(\.card,\.item-box,\.cat-pick,\.ref-box,\.badge\):not\(\.hero\)\{box-shadow:var\(--drop\)/,'Sombra em todas as caixas');assert.doesNotMatch(pc+sc,/-10px 0 0 -4px/,'Sem faixa na esquerda no Papel');assert.match(pc,/\.quick-list \.quick\{border:0!important;border-radius:0!important/,'Mais sem traço duplo nas laterais');}
{const sc=await readFile(new URL('sobre.css',root),'utf8'),sj=await readFile(new URL('sobre.js',root),'utf8'),so=await readFile(new URL('sobre.html',root),'utf8'),pc=await readFile(new URL('papel.css',root),'utf8');for(const [n,h] of [['app',html],['Sobre',so]])assert.match(h,/name="viewport" content="[^"]*maximum-scale=1, user-scalable=no/,'Sem zoom de pinça no '+n);assert.match(css,/html\{touch-action:manipulation;-webkit-tap-highlight-color:transparent\}/,'Sem zoom de dois toques nem realce azul ao tocar no app');assert.match(sc,/html\{touch-action:manipulation;-webkit-user-select:none;user-select:none/,'Sem zoom de dois toques nem seleção de texto no Sobre');assert.match(sc,/--bg:#F2F0E9/,'Sobre com o mesmo fundo do app');assert.doesNotMatch(pc,/margin-top:-18px/,'Aba aberta sem bola saindo da barra (v0.83)');assert.match(pc,/\.nav-item\.is-active \.ic\{transform:scale\(1\.3\)\}/,'Aba aberta: ícone no meio e maior');assert.match(pc,/\.nav-item\.is-active b\{opacity:0;transform:scale\(\.6\)\}/,'O nome some com animação');assert.match(pc,/\.nav-item\.is-active span\{transform:translateY\(10px\)\}/,'O ícone desce para o meio');assert.doesNotMatch(pc,/\.bottom-nav\{[^}]*border-radius/,'Barra reta como na v0.81 (v0.84)');assert.doesNotMatch(js,/quick-grid/,'Menu: Turno em lista, como na v0.81');assert.match(js,/data-board/,'Dupla: ler o quadro pela foto');assert.match(js,/function boardSave/,'Dupla: salvar na ordem do quadro');assert.match(await readFile(new URL('./ocr.js',import.meta.url),'utf8'),/readBoard/,'Leitor do quadro');assert.match(await readFile(new URL('./ocr/paddle/leitor.js',import.meta.url),'utf8'),/items:\(i\.lines/,'Leitor devolve posição das palavras');assert.match(sc,/-webkit-tap-highlight-color:transparent/,'Sobre sem realce azul ao tocar');assert.match(sj,/contextmenu.*a\[href\].*preventDefault/,'Segurar Abrir o app não abre o menu de link');assert.match(sj,/'#111110':'#F2F0E9'/,'Barra do topo do Sobre na cor do fundo');assert.match(js,/contextmenu.*a\[href\]/,'Segurar Sobre o app não abre o menu de link');assert.match(so,/<link rel="stylesheet" href="sobre\.css\?v=\d+">\s*<script src="sobre\.js\?v=\d+"><\/script>/,'Sobre lê o estilo antes de desenhar');assert.ok(sw.includes("'./sobre.js?v="),'Sobre com estilo também offline');assert.match(sj,/plano-de-chao:data:v6/,'Sobre lê os ajustes do app');assert.doesNotMatch(sc,/data-skin=classico/,'Sobre sem Clássico');assert.match(sc,/:root\[data-theme=dark\]\{color-scheme:dark;--bg:#111110/,'Sobre segue o Escuro escolhido no app');assert.match(pc,/:root\[data-skin=papel\]\[data-theme=light\]\{--green:#1A1A18;--muted:#5E5C55\}/,'Sem verde escuro no tema Claro (letras pretas)');assert.match(pc,/prefers-color-scheme:light\)\{:root\[data-skin=papel\]\[data-theme=system\]\{--green:#1A1A18/,'Sem verde escuro no Automático claro');assert.match(pc,/\.check\{appearance:none;-webkit-appearance:none/,'Caixinha Carimbo');assert.match(pc,/\.check:checked\{background:var\(--accent\)/,'Caixinha marcada em limão');assert.match(pc,/\[data-skin=papel\]\[data-kit=capsula\] \.seg\{gap:0;padding:4px;border-radius:20px/,'Seletores em cápsula só no Cápsula');assert.doesNotMatch(pc,/\[data-skin=papel\] \.seg\{/,'Carimbo sem seletor de cápsula');assert.match(pc,/\[data-skin=papel\] :is\(\.chip,\.seg-btn\)\.is-active\{box-shadow:none;transform:translate\(2px,2px\)\}/,'Escolhido afunda no Carimbo');assert.match(js,/\['papel','<span>Carimbo<\/span>'\],\['capsula','<span>Cápsula<\/span>'\]\]/,'Dois estilos: Carimbo e Cápsula');assert.match(js,/dataset\.kit=st\.skin==='capsula'\?'capsula':'carimbo'/,'Cápsula liga as peças redondas');assert.match(pc,/:root\[data-skin=papel\]\[data-theme=dark\]\{[^}]*--box:#A3A197/,'Contorno das peças visível no escuro')}
{const m=/NOVIDADES=\[\['[^']+','([\d.]+)'/.exec(js);assert.ok(m,'Novidades no app');assert.equal(m[1],'0.'+/APP_BUILD=(\d+)/.exec(js)[1],'Novidades: cartão da versão atual no topo')}
console.log('PWA, fluxos v87 e listas iniciais: OK');
