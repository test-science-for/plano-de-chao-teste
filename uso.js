// Contador de uso e tela Desenvolvedor.
// Guarda neste celular o nome do botão e da tela. Nunca o que foi escrito, nomes, fotos ou números.
// Os toques só saem se a pessoa tocar em Enviar uso. Com o envio ligado, vai só quantas vezes cada tela abriu (telasNovas, no js/painel.js).
const USO_KEY = 'plano-de-chao:uso:v1', EQUIPE_KEY = 'plano-de-chao:uso-equipe:v1', USO_DIAS = 90;
const TELAS = { plantao: 'Plantão', lancamentos: 'Lançar', rotas: 'Rotas', tarefas: 'Tarefas', mais: 'Menu', dupla: 'Dupla checagem', usar: 'Usar primeiro', quadro: 'Passar a limpo', validades: 'Validades', relatorios: 'Relatórios', historico: 'Histórico', fotos: 'Fotos', backup: 'Dados e backup', config: 'Configurações', novidades: 'Novidades', desenvolvedor: 'Desenvolvedor', duplavoz: 'Dupla com voz (teste)' };
// Telas que não entram em nenhuma conta.
const FORA_DA_CONTA = ['novidades', 'desenvolvedor', 'duplavoz'];
const BOTOES = {
  'toggle-route': 'Marcar item de rota', 'toggle-task': 'Marcar tarefa', 'toggle-dashboard': 'Marcar no resumo por produto', 'notice-done': 'Marcar aviso', 'numeros-sim': 'Ligar envio de erros e uso', 'numeros-nao': 'Desligar envio de erros e uso', 'dono-entrar': 'Entrar como dono', 'dono-sair': 'Sair do dono', 'painel-ler': 'Atualizar números', vigia: 'Aviso de erro e relato novos', 'relato-apagar': 'Apagar relato', 'relatos-enviar': 'Enviar relatos', 'toggle-remind-due': 'Lembrete de validade', 'permite-avisos': 'Permitir avisos',
  'route-filter': 'Trocar de rota', 'task-filter': 'Trocar de lista', 'preset-filter': 'Trocar de tipo', 'check-filter': 'Trocar de quadro', 'limpo-open': 'Passar a limpo', 'limpo-row': 'Copiar linha para o quadro', 'limpo-next': 'Próxima lista', 'usar-item': 'Abrir item de Usar primeiro', 'usar-manda': 'Compartilhar Usar primeiro', 'dita-abre': 'Ditar datas', 'dita-liga': 'Ditar as datas', 'dita-para': 'Parar de ditar', 'dita-repete': 'Repetir o ditado', 'dita-pausa': 'Pausar o ditado', 'dita-proximo': 'Próximo do ditado', 'pick-ditado': 'Ritmo do ditado',
  'photo-shortcut': 'Foto', 'share-photos': 'Compartilhar fotos', 'download-photos': 'Baixar fotos', 'fotos-share': 'Compartilhar em Fotos', reenvia: 'Enviar fotos de novo', 'fotos-download': 'Baixar em Fotos', 'view-photo': 'Abrir foto', 'delete-photo': 'Apagar foto', 'foto-share': 'Compartilhar uma foto', 'foto-nota': 'Observação na foto', 'foto-volta': 'Restaurar foto', 'sel-start': 'Selecionar fotos',
  'clear-rounds': 'Salvar rodada', 'save-round': 'Salvar no Tudo feito', 'show-round': 'Ver rodada', 'order-toggle': 'Ordenar', 'so-falta': 'Só o que falta',
  'pq-plus': 'Mais (+) no Lançar', 'pq-minus': 'Menos (−) no Lançar', 'save-log': 'Salvar lote',
  'acam-luz': 'Lanterna', 'acam-shot': 'Tirar foto do relatório', 'acam-cancel': 'Fechar câmera', 'scan-usar': 'Usar pico lido na câmera', 'scan-ver': 'Ver as horas lidas', 'check-all': 'Marcar todos', 'check-clear': 'Limpar quadro', 'board-save': 'Salvar quadro lido', 'new-loja': 'Nova loja',
  'share-report': 'Compartilhar relatório', 'copy-report': 'Copiar relatório', 'clear-report': 'Limpar tempos', 'save-crew': 'Salvar G.P. e G.A.',
  'open-shift': 'Novo plantão', 'start-shift': 'Abrir plantão', 'save-shift': 'Salvar plantão', 'edit-shift': 'Editar plantão', 'hist-open': 'Ver plantão antigo', 'open-shift-id': 'Abrir plantão antigo',
  'rename-item': 'Editar item', 'task-notes': 'Editar tarefa', 'repete-tipo': 'Repetir tarefa', 'repete-dia': 'Dia da semana da tarefa', 'add-route-batch': 'Criar item de rota', 'add-task-batch': 'Criar tarefa', 'add-preset-batch': 'Criar produto', 'add-check-batch': 'Criar item de quadro',
  'passa-app': 'Passar o app para alguém', 'lig-mostra': 'Mostrar QR code para ligar', 'lig-le': 'Ler QR code para ligar', 'lig-digita': 'Digitar código para ligar', 'lig-agora': 'Trocar agora com o outro celular', 'lig-solta': 'Desligar o outro celular', 'cp-liga': 'Ligar cópia no servidor', 'cp-desliga': 'Desligar cópia no servidor', 'cp-agora': 'Guardar cópia agora', 'cp-traz': 'Trazer cópia de volta', 'cp-escolhe': 'Escolher cópia', 'cp-apaga': 'Apagar uma cópia', 'ver-excluidos': 'Ver excluídos', 'export-backup': 'Enviar backup', 'download-backup': 'Baixar backup', 'theme-toggle': 'Sol e lua no topo', 'open-feedback': 'Relatar problema', 'fb-envia': 'Enviar relato', 'check-update': 'Procurar nova versão', 'open-tour': 'Ver tour', voltar: 'Voltar', 'v-info': 'Ver validade', undo: 'Desfazer', 'voz-modo': 'Voz com ou sem internet', 'voz-baixa': 'Baixar a voz', 'voz-baixa-para': 'Parar de baixar a voz', 'voz-apaga': 'Apagar a voz baixada', 'voz-liga': 'Falar as datas', 'voz-para': 'Parar a voz', 'voz-item': 'Escolher item da voz', 'voz-volta': 'Desfazer item da voz', 'voz-levar': 'Levar datas da voz', 'ri-abre': 'Horário de pico com IA (teste)', 'scan-ia': 'Ler com IA (teste)'
};
// Caixas que abrem e fecham, pelo começo do data-edit: o resto pode ter nome escrito pela pessoa.
const CAIXAS = [['Editar lançamentos', 'Editar lançamentos'], ['Editar rotas', 'Editar rotas'], ['Editar tarefas', 'Editar tarefas'], ['Editar lista', 'Editar lista (Dupla)'], ['Envios', 'Envios'], ['avisos', 'Ver mais avisos'], ['cfg-ap', 'Aparência'], ['cfg-lb', 'Pessoas por área'], ['cfg-tq', 'Toque e fotos'], ['cfg-nt', 'Notificações e lembretes'], ['cfg-pm', 'Permissões'], ['cfg-uso', 'Uso do app'], ['rep-', 'Tempos do relatório'], ['sum-', 'Resumo por produto'], ['bk-srv', 'Cópia no servidor'], ['bk-arq', 'Cópia em arquivo'], ['bk-traz', 'Trazer de volta'], ['bk-apaga', 'Apagar dados']].map(([p, n], i) => [p, n, 'c' + i]);
const USO_ID = /^[a-z0-9:-]{1,40}$/i;
const usoNovo = () => ({ desde: refHoje(), telas: {}, toques: {}, dias: {} });
const refHoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const usoLer = (k, vazio) => { try { const x = JSON.parse(localStorage.getItem(k)); return x && typeof x === 'object' ? { ...vazio, ...x } : vazio } catch { return vazio } };
let uso = usoLer(USO_KEY, usoNovo()), usoT = 0, usoVista = '', usoAntes = 0, usoVer = '', usoAba = 'Telas', devTaps = 0, devTapT = 0;

function usoSalvar() { clearTimeout(usoT); usoT = 0; try { localStorage.setItem(USO_KEY, JSON.stringify(uso)) } catch {} }
function usoTela(v) { return uso.telas[v] ||= { n: 0, s: 0 } }

// O nome do botão vem do código do app (data-action), nunca do texto da tela, que pode ter nome de produto ou de pessoa.
function usoId(alvo) {
  const el = alvo.closest?.('[data-action],summary'); if (!el) return '';
  if (el.tagName === 'SUMMARY') { const k = el.parentElement?.dataset.edit || ''; const c = CAIXAS.find(([p]) => k.startsWith(p)); return c ? 'abrir:' + c[2] : '' }
  const a = el.dataset.action; return ['row-check', 'close', 'dev-tap'].includes(a) || el.dataset.view ? '' : a;
}
function usoContar(e) {
  if (!e.isTrusted || state.settings.uso === false) return;
  const agora = Date.now(), v = view, id = usoId(e.target);
  // Tempo na tela: só conta até 60 s depois de um toque, para celular parado na bancada não virar uso.
  if (usoAntes) usoTela(usoVista || v).s += Math.min(60, Math.round((agora - usoAntes) / 1000));
  usoAntes = agora;
  if (usoVista !== v) usoTela(v).n++;
  usoVista = v;
  if (id && USO_ID.test(id)) { const k = v + '|' + id; uso.toques[k] = (uso.toques[k] || 0) + 1 }
  const h = refHoje(); uso.dias[h] = (uso.dias[h] || 0) + 1;
  const ds = Object.keys(uso.dias).sort(); while (ds.length > USO_DIAS) delete uso.dias[ds.shift()];
  setTimeout(() => { if (view !== usoVista) { usoVista = view; usoTela(view).n++ } }, 0);
  if (!usoT) usoT = setTimeout(usoSalvar, 1500);
}
document.addEventListener('click', usoContar, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { usoAntes = 0; if (usoT) usoSalvar() } });

const usoTotal = u => Object.values(u.dias || {}).reduce((n, x) => n + x, 0);
function usoTexto() {
  const n = usoTotal(uso), d = Object.keys(uso.dias).length;
  const T = Object.entries(uso.telas).map(([k, x]) => k + '=' + x.n + '.' + x.s).join(','), B = Object.entries(uso.toques).map(([k, x]) => k + '=' + x).join(',');
  return 'Uso do Plano de Chão ' + APP_VERSION + '\nDesde ' + dateBR(uso.desde) + ' · ' + n + ' toques em ' + d + (d === 1 ? ' dia' : ' dias') + '\n\nUSO1;' + uso.desde + ';' + d + ';' + n + ';' + T + ';' + B;
}
function usoDoTexto(txt) {
  const m = String(txt || '').match(/USO1;(\d{4}-\d{2}-\d{2});(\d{1,4});(\d{1,7});([^;\s]*);([^;\s]*)/); if (!m) return null;
  const num = x => Math.min(1e7, parseInt(x, 10) || 0), out = { desde: m[1], nDias: num(m[2]), dias: { total: num(m[3]) }, telas: {}, toques: {} };
  for (const p of m[4].split(',')) { const [k, v] = p.split('='), [n, s] = String(v || '').split('.'); if (Object.hasOwn(TELAS, k)) out.telas[k] = { n: num(n), s: num(s) } }
  for (const p of m[5].split(',')) { const [k, v] = p.split('='), [t, id] = String(k).split('|'); if (Object.hasOwn(TELAS, t) && USO_ID.test(id || '')) out.toques[t + '|' + id] = num(v) }
  return out;
}
const equipe = () => usoLer(EQUIPE_KEY, {});
function usoSoma(l) {
  const o = { telas: {}, toques: {}, dias: { total: 0 } };
  for (const u of l) { o.dias.total += usoTotal(u); for (const [k, x] of Object.entries(u.telas)) { const t = o.telas[k] ||= { n: 0, s: 0 }; t.n += x.n; t.s += x.s } for (const [k, x] of Object.entries(u.toques)) o.toques[k] = (o.toques[k] || 0) + x }
  return o;
}
const usoTempo = s => s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1).replace('.', ',') + ' h';
const usoBotao = id => BOTOES[id] || (id.startsWith('abrir:') ? 'Abrir ' + (CAIXAS.find(c => c[2] === id.slice(6)) || ['', id.slice(6)])[1] : id);
const usoLinha = (nome, sub, n, max) => '<div class="uso-row"><span><b>' + esc(nome) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><b>' + n + '</b><progress class="pbar" max="' + (max || 1) + '" value="' + n + '" aria-hidden="true"></progress></div>';

// Este aparelho: o que ajuda a melhorar o app em cada celular. Lido na hora; nada é guardado nem sai sozinho.
let apDados = null, apLendo = false;
let abriu;
const abriuEm = new Promise(ok => { abriu = ok }); // quem avisa é o js/inicio.js, depois da primeira tela
// Modelo, sistema e navegador, do jeito que o próprio navegador conta. Nada disso diz de quem é o celular.
async function celularDe() {
  const ua = navigator.userAgent; let hi = {}; try { hi = await navigator.userAgentData?.getHighEntropyValues(['model', 'platformVersion']) || {} } catch {}
  const nav = ua.match(/(Edg|SamsungBrowser|Chrome|CriOS|Firefox|Version)\/(\d+)/) || ['', '?', ''];
  const so = iOS ? 'iOS ' + ((ua.match(/OS (\d+[_\d]*)/) || [])[1] || '').replace(/_/g, '.') : hi.platform ? hi.platform + ' ' + (hi.platformVersion || '').replace(/(\.0)+$/, '') : (ua.match(/Android [\d.]+|Windows|Linux|Mac OS X/) || ['?'])[0];
  return { modelo: hi.model || (iOS ? 'iPhone ou iPad' : ''), sistema: so.trim(), navegador: ({ Version: 'Safari', CriOS: 'Chrome no iPhone', Edg: 'Edge', SamsungBrowser: 'Samsung' }[nav[1]] || nav[1]) + ' ' + nav[2] };
}
async function apLer() {
  const n = navigator, tenta = async f => { try { return await f() } catch { return null } };
  const cel = await celularDe(), est = await tenta(() => n.storage.estimate()) || {}, prot = await tenta(() => n.storage.persisted());
  const perm = async k => ({ granted: 'liberada', denied: 'bloqueada', prompt: 'ainda não pedida' })[(await tenta(() => n.permissions.query({ name: k })))?.state] || 'o navegador não informa';
  const leitor = await tenta(async () => (await caches.has('plano-ocr')) && (await (await caches.open('plano-ocr')).keys()).length), con = n.connection, st = state.settings;
  return [
    ['Versão', APP_VERSION + ' (' + APP_BUILD + ')'],
    ['Celular', cel.modelo || 'não informado'],
    ['Sistema', cel.sistema],
    ['Navegador', cel.navegador],
    ['Aberto como', isApp() ? 'app instalado' : 'página no navegador'],
    ['Tela', innerWidth + ' × ' + innerHeight + ' · densidade ' + String(Math.round(devicePixelRatio * 100) / 100).replace('.', ',')],
    ['Tamanho da letra', getComputedStyle(document.documentElement).fontSize],
    ['Memória', n.deviceMemory ? n.deviceMemory + ' GB ou mais' : 'não informada'],
    ['Núcleos do processador', n.hardwareConcurrency ? String(n.hardwareConcurrency) : 'não informado'],
    ['Internet', n.onLine === false ? 'sem internet' : con?.effectiveType ? 'ligada · sinal ' + con.effectiveType : 'ligada'],
    ['Tempo para abrir', (await abriuEm / 1000).toFixed(1).replace('.', ',') + ' s'],
    ['Leitor de relatórios', leitor ? 'guardado no celular' : 'ainda não baixado'],
    ['Leitura com vários núcleos', window.crossOriginIsolated ? 'sim' : 'não'],
    ['Fotos', state.photos.length + (lixo().length ? ' e ' + lixo().length + ' na lixeira' : '')],
    ['Espaço usado', est.usage ? mbTxt(est.usage) : 'não informado'],
    ['Dados do app', Math.round(JSON.stringify(state).length / 1024) + ' KB'],
    ['Dados protegidos', prot === null ? 'não informado' : prot ? 'sim' : 'não'],
    ['Câmera', await perm('camera')],
    ['Notificações', 'Notification' in window ? { granted: 'liberadas', denied: 'bloqueadas' }[Notification.permission] || 'ainda não pedidas' : 'não existem aqui'],
    ['Aparência', [{ dark: 'Escuro', system: 'Automático' }[st.theme] || 'Claro', { reto: 'cantos Retos', redondo: 'cantos Redondos' }[st.radius] || 'cantos Médios', st.density === 'normal' ? 'Confortável' : 'Compacta'].join(', ')],
    ['Erros guardados', String(recentErrors().length)]
  ];
}
// A mensagem leva também os erros, sem texto da pessoa. Uma linha por dado: serve para ler e, no futuro, para um servidor nosso.
function apTexto(l) {
  return '*Plano de Chão · dados do aparelho*\nAPARELHO1\n' + l.map(([k, v]) => k + ': ' + v).join('\n') + recentErrors().slice(0, 5).map(x => '\nErro: ' + [x.msg, TELAS[x.view] || x.view, x.v, dateTimeBR(x.at)].filter(Boolean).join(' · ')).join('');
}
function apAtualiza() { if (apLendo) return; apLendo = true; apLer().then(l => { apDados = l; apLendo = false; if (view === 'desenvolvedor') render() }, () => { apLendo = false }) }

function desenvolvedor() {
  const caixa = (k, t, dentro) => '<details class="section card edit-box set-box" data-edit="' + k + '"' + (openEdits.has(k) ? ' open' : '') + '><summary><h2>' + t + '</h2></summary>' + dentro + '</details>';
  const erros = recentErrors();
  if (!apDados) apAtualiza();
  if (!painelDados && !painelErro) lePainel();
  return head('Desenvolvedor') +
    '<section class="card"><h2>Em teste</h2><p class="mini muted">Só aparece aqui, para você testar antes de ir para todos.</p>' + btn(ic('mic') + '<span>Dupla com voz</span>', 'go', 'data-view="duplavoz"', 'primary wide voz-btn') + (SERVIDOR_AVISOS ? qdBotao() + btn(ic('cam') + '<span>Horário de pico com IA</span>', 'ri-abre', '', 'wide voz-btn') : '') + chaveRow('Próximo trabalho no Plantão', 'Um cartão no lugar dos avisos amarelos.', proxLigado(), 'prox-liga') + '</section>' +
    (SERVIDOR_AVISOS && chaveDono() ? caixa('dev-relatos', 'Relatos' + (painelDados?.relatos?.length ? ' · ' + painelDados.relatos.length : ''), relatosBox()) : '') +
    (SERVIDOR_AVISOS ? caixa('dev-painel', 'Quem usa o app', painelBox()) : '') +
    caixa('cfg-uso', 'Uso do app', usoBox()) +
    (SERVIDOR_AVISOS ? caixa('dev-ligar', 'Ligar outro celular', ligBox()) : '') +
    laborBox() +
    caixa('dev-erros', 'Erros recentes · ' + erros.length, erros.length ? erros.map(x => '<div class="uso-row"><span><b>' + esc(x.msg) + '</b><small>' + esc([TELAS[x.view] || x.view, x.v, dateTimeBR(x.at)].filter(Boolean).join(' · ')) + '</small></span></div>').join('') : '<p class="muted mini">Nenhum erro guardado.</p>') +
    caixa('dev-voz', 'Voz da Dupla · ' + vozFrases().length, '<p class="mini muted">O que o app ouviu e o item que achou. Só sai se você tocar em Enviar.</p>' + vozFrases().slice(-10).reverse().map(([a, b, c]) => '<div class="uso-row"><span><b>' + esc(a || '?') + '</b><small>' + esc(b) + '</small></span><b>' + esc(nice(c)) + '</b></div>').join('') + (vozFrases().length ? btn(ic('share') + '<span>Enviar o que a voz ouviu</span>', 'voz-enviar', '', 'wide') : '')) +
    caixa('dev-ap', 'Este aparelho', (apDados ? apDados.map(([k, v]) => '<div class="uso-row"><span>' + k + '</span><b>' + esc(v) + '</b></div>').join('') : '<p class="muted mini">Lendo o celular…</p>') + '<p class="mini muted">Só dados do celular e do app. Nenhum nome, foto ou texto seu. Só sai se você tocar em Enviar.</p>' + btn(ic('share') + '<span>Enviar dados do aparelho</span>', 'ap-enviar', '', 'wide')) +
    btn('Esconder tela', 'dev-off', '', 'wide uso-fim');
}
// Tudo sobre toques numa caixa só: a chave, de quem é a contagem e uma lista por vez.
const USO_ABAS = ['Telas', 'Botões', 'Sem uso', 'Equipe'];
function usoBox() {
  const on = state.settings.uso !== false, eq = equipe(), nomes = Object.keys(eq), op = ['Este celular', ...(nomes.length ? ['Todos juntos', ...nomes] : [])];
  if (!op.includes(usoVer)) usoVer = op[0];
  const u = usoVer === op[0] ? uso : usoVer === 'Todos juntos' ? usoSoma([uso, ...Object.values(eq)]) : eq[usoVer];
  const telas = Object.entries(u.telas).filter(([k]) => TELAS[k] && !FORA_DA_CONTA.includes(k)).sort((a, b) => b[1].n - a[1].n), toques = Object.entries(u.toques).filter(([k]) => !k.startsWith('desenvolvedor|')).sort((a, b) => b[1] - a[1]);
  const vazio = '<p class="muted mini">Use o app e volte aqui.</p>', lista = {
    Telas: () => telas.map(([k, x]) => usoLinha(TELAS[k] || k, usoTempo(x.s) + ' de uso', x.n, telas[0][1].n)).join('') || vazio,
    'Botões': () => toques.slice(0, 15).map(([k, n]) => { const [t, id] = k.split('|'); return usoLinha(usoBotao(id), TELAS[t] || t, n, toques[0][1]) }).join('') || vazio,
    'Sem uso': () => { const ids = new Set(toques.map(([k]) => k.split('|')[1])); return '<ul class="news-list">' + Object.keys(TELAS).filter(k => !FORA_DA_CONTA.includes(k) && !u.telas[k]?.n).map(k => 'Tela ' + TELAS[k]).concat(Object.keys(BOTOES).filter(k => !ids.has(k)).map(k => BOTOES[k])).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' },
    Equipe: () => '<form class="form"><input class="input" name="nome" maxlength="30" placeholder="Nome da pessoa" aria-label="Nome da pessoa"><textarea class="textarea" name="codigo" placeholder="Cole aqui a mensagem de uso que a pessoa mandou" aria-label="Mensagem de uso"></textarea>' + btn('Somar', 'uso-somar', '', 'wide') + '</form>' + nomes.map(n => '<div class="uso-row"><span><b>' + esc(n) + '</b><small>' + usoTotal(eq[n]) + ' toques desde ' + dateBR(eq[n].desde) + '</small></span>' + btn('Tirar', 'uso-tirar', 'data-nome="' + esc(n) + '"', 'small') + '</div>').join('')
  };
  return '<div class="setting"><span><b>Contar toques</b><small>Não guarda o que você escreve. Com “Enviar erros e uso” ligado, sai só quantas vezes cada tela abriu.</small></span><button type="button" class="switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + on + '" data-action="uso-liga" aria-label="Contar toques"><i></i></button></div>' +
    (nomes.length ? catPick(usoVer, op.length, chips(op, usoVer, 'uso-ver', undefined, true), 'opções') : '') +
    '<p class="mini muted">' + usoTotal(u) + ' toques' + (u.desde ? ' desde ' + dateBR(u.desde) : '') + '</p>' + '<div class="uso-abas">' + chips(USO_ABAS, usoAba, 'uso-aba', undefined, true) + '</div>' + lista[usoAba]() +
    '<div class="button-row uso-fim">' + btn('Zerar', 'uso-zerar') + btn('Enviar', 'uso-enviar') + '</div>';
}
function enviaTexto(text, copiado) {
  const copia = () => navigator.clipboard?.writeText(text).then(() => toast(copiado), () => toast('Não deu para copiar'));
  if (navigator.share) navigator.share({ text }).catch(e => { if (e?.name !== 'AbortError') copia() }); else copia();
}
// Reabrir a tela lê o celular de novo.
document.addEventListener('toggle', e => { if (e.target?.dataset?.edit === 'dev-ap' && e.target.open) apAtualiza() }, true);
// Devolve true quando o toque era desta tela.
function usoAction(a, el) {
  if (a === 'dev-tap') {
    const t = Date.now(); devTaps = t - devTapT < 800 ? devTaps + 1 : 1; devTapT = t;
    if (devTaps === 7) { devTaps = 0; state.settings.dev = true; save(); render(); toast('Tela Desenvolvedor liberada no Menu') }
    return true;
  }
  if (a === 'prox-liga') { state.settings.proximo = !state.settings.proximo; save(); render(); toast(state.settings.proximo ? 'Ligado: veja no Plantão' : 'Os avisos amarelos voltaram'); return true }
  if (a === 'dev-off') { state.settings.dev = false; save(); go('mais'); toast('Tela Desenvolvedor escondida'); return true }
  if (a === 'uso-ver') { usoVer = el.dataset.filter; render(); return true }
  if (a === 'uso-aba') { usoAba = el.dataset.filter; render(); return true }
  if (a === 'uso-liga') { state.settings.uso = state.settings.uso === false; save(); render(); return true }
  if (a === 'uso-zerar') { perguntar('Zerar a contagem?', 'Só a deste celular. Não dá para desfazer.', 'Zerar').then(ok => { if (ok) { uso = usoNovo(); usoVista = ''; usoSalvar(); render() } }); return true }
  if (a === 'voz-enviar') { enviaTexto('*Plano de Chão · voz da Dupla*\nVOZ1\n' + vozFrases().map(l => l.join(' | ')).join('\n'), 'Frases copiadas. Cole na conversa.'); return true }
  if (a === 'ap-enviar') { if (apDados) enviaTexto(apTexto(apDados), 'Dados copiados. Cole na conversa.'); return true }
  if (a === 'uso-enviar') {
    enviaTexto(usoTexto(), 'Uso copiado. Cole na conversa.');
    return true;
  }
  if (a === 'uso-somar') {
    const d = read(el.closest('form')), nome = (d.nome || '').trim().replace(/\s+/g, ' '), u = usoDoTexto(d.codigo);
    if (!nome || BAD_KEYS.has(nome)) { toast('Escreva o nome da pessoa'); return true }
    if (!u) { toast('Mensagem de uso não reconhecida. Copie ela inteira.'); return true }
    // Mandar de novo troca o anterior: a contagem já vem acumulada, somar duas vezes daria em dobro.
    const eq = equipe(); eq[nome] = u; localStorage.setItem(EQUIPE_KEY, JSON.stringify(eq)); usoVer = nome; render(); rolagem().scrollTo(0, 0); toast('Uso de ' + nome + ' somado'); return true;
  }
  if (a === 'uso-tirar') { const eq = equipe(); delete eq[el.dataset.nome]; localStorage.setItem(EQUIPE_KEY, JSON.stringify(eq)); render(); return true }
  return false;
}
