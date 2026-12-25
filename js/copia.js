// Cópia no servidor, um dos tipos de backup: o app guarda sozinho uma cópia dos dados, trancada aqui no celular.
// A chave nasce da digital da pessoa e não passa pelo servidor. Em outro celular da mesma conta, a digital abre a cópia. Fotos não vão.
const COPIA_KEY = 'plano-de-chao:copia', CP_SAL = ligEnc.encode('plano-de-chao:copia:1'), CP_USANDO = 3 * 36e5, CP_SAINDO = 18e5, CP_INSISTE = 6e5;
let cpOcupado = null, cpErro = '', cpTentou = 0, cpMexeu = true, cpAberta = null, cpVez = false;
// Fica neste celular, fora do backup: o segredo que abre a cópia, o nome sorteado deste celular e quando foi a última.
function cpLe() { try { return JSON.parse(localStorage.getItem(COPIA_KEY)) } catch { return null } }
function cpPoe(c) { try { if (c) localStorage.setItem(COPIA_KEY, JSON.stringify(c)); else localStorage.removeItem(COPIA_KEY) } catch { /* celular cheio: quem chama confere com cpLe */ } }
const cpSorteia = n => crypto.getRandomValues(new Uint8Array(n)), cpChaves = c => ligDeriva(ligDe64(c.mestre), 'copia');
const cpCod = e => +(/ (\d{3})$/.exec(e.message) || [])[1] || 0;
const cpFala = (caminho, k, mais) => falaServidor('/copia/' + caminho, { copia: k.sala, senha: k.senha, ...mais }).catch(e => { throw cpCod(e) ? e : new Error('sem internet') });

// ---- A digital ----
async function cpPode() {
  const P = window.PublicKeyCredential;
  // Antes do iOS 18 a chave nasce, mas não abre nada: pediria a digital duas vezes à toa e deixaria uma chave sem uso no iPhone.
  if (!P || !window.CompressionStream || iOS && +(/ OS (\d+)_/.exec(navigator.userAgent) || [])[1] < 18) { toast(iOS ? 'A cópia precisa do iOS 18 ou mais novo. Atualize o iPhone.' : 'Este navegador ainda não tem chave por digital. Atualize o Chrome.'); return false }
  if (!await P.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => true)) { toast('Ligue o bloqueio de tela do celular, com digital ou senha, e tente de novo.'); return false }
  return true;
}
const cpCelular = async () => { if (iOS) return 'iPhone'; const m = (await celularDe()).modelo || 'Android'; return m[0].toUpperCase() + m.slice(1) };
async function cpCria() {
  const nome = 'Cópia do ' + await cpCelular();
  return navigator.credentials.create({ publicKey: {
    rp: { id: location.hostname, name: 'Plano de Chão' }, user: { id: cpSorteia(16), name: nome, displayName: nome }, challenge: cpSorteia(32), pubKeyCredParams: [-7, -257].map(alg => ({ type: 'public-key', alg })),
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, extensions: { prf: {} },
  } });
}
// A digital devolve sempre os mesmos 32 bytes para a mesma chave, em qualquer celular da conta. É deles que sai tudo.
async function cpDigital(id) {
  const x = await navigator.credentials.get({ publicKey: { challenge: cpSorteia(32), rpId: location.hostname, userVerification: 'required', ...(id ? { allowCredentials: [{ type: 'public-key', id }] } : {}), extensions: { prf: { eval: { first: CP_SAL } } } } });
  const r = x.getClientExtensionResults().prf?.results?.first;
  if (!r) throw new Error('sem prf');
  return { mestre: lig64(r), cred: x.id, celular: lig64(cpSorteia(16)), em: 0 };
}
// O iPhone recusa na hora o pedido feito enquanto a janela da digital anterior ainda está saindo da frente do app.
async function cpNaFrente() { for (let i = 0; i < 25 && !document.hasFocus(); i++) await new Promise(r => setTimeout(r, 200)) }
// Chave que não abre mais nada sai do cofre de senhas do celular, para não aparecer na lista da próxima vez.
function cpTiraChave(id) { window.PublicKeyCredential?.signalUnknownCredential?.({ rpId: location.hostname, credentialId: id })?.catch(() => {}) }
function cpMotivo(e) {
  if (e.name === 'NotAllowedError' || e.name === 'AbortError') return 'A digital não foi confirmada. Nada mudou.';
  const n = cpCod(e), t = { 'sem prf': 'O gerenciador de senhas deste celular não serve para a cópia. Use o ' + (iOS ? 'da Apple.' : 'do Google.'), 'sem espaço': 'Este celular está sem espaço. Nada mudou.', 'sem internet': 'Não consegui falar com o servidor. Confira a internet.' }[e.message];
  if (t || n) return t || { 410: 'Nenhuma cópia guardada com esta digital.', 429: 'O servidor chegou ao limite de hoje. Tente amanhã.' }[n] || 'O servidor não respondeu direito. Tente mais tarde.';
  logError('cópia: ' + e.message); return 'Não deu certo. Tente de novo.';
}

// ---- Trancar e guardar ----
const cpPassa = (dados, fluxo) => new Response(new Blob([dados]).stream().pipeThrough(fluxo));
// O lacre prende cada pedaço ao celular e à hora dele: trocado de lugar, não abre.
const cpLacre = (parte, x) => parte + ':' + x.celular + ':' + x.vez;
// Uma conversa de cada vez: guardar e apagar nunca se cruzam. Quem tocou no botão espera a que estiver no meio.
function cpFila(faz) { const p = faz().finally(() => { cpOcupado = null }); cpOcupado = p.catch(() => {}); return p }
async function cpManda(ja = false, saindo = false) {
  while (cpOcupado) { if (!ja) return false; await cpOcupado }
  return cpFila(() => cpGuarda(ja, saindo));
}
// Quanto espera entre uma e outra: 3 horas com o app aberto, meia hora ao sair dele. Cópia grande espera mais, para não gastar a internet do celular: meia hora a cada 100 KB.
const cpEspera = (c, saindo) => Math.max(saindo ? CP_SAINDO : CP_USANDO, (c.peso || 0) * 18);
// Sozinha, só quando algo mudou.
// Celular que perdeu os dados e voltou ao começo não manda nada, para não pôr uma cópia vazia no lugar da boa.
async function cpGuarda(ja, saindo) {
  const c = cpLe(), vez = Date.now(), faz = vez - (c?.em || 0);
  if (!c || apagando) return false;
  if (!ja && (!cpMexeu || faz >= 0 && faz < cpEspera(c, saindo) || Math.abs(vez - cpTentou) < CP_INSISTE || navigator.onLine === false || semUso())) return false;
  cpMexeu = false;
  const marca = await ligResumo(JSON.stringify({ ...state, photos: 0, photoTrash: 0 }));
  if (!ja && marca === c.marca) return false;
  const { nova, ...resto } = c, x = { celular: c.celular, vez };
  try {
    const k = await cpChaves(c);
    const rotulo = await ligFecha(k.dados, JSON.stringify({ nome: await cpCelular(), plantoes: state.shifts.length, tarefas: state.tasks.filter(i => !i.archived).length }), cpLacre('rotulo', x));
    const corpo = await ligFecha(k.dados, new Uint8Array(await cpPassa(textoBackup(), new CompressionStream('gzip')).arrayBuffer()), cpLacre('corpo', x));
    await cpFala('guardar', k, { ...x, rotulo, corpo, nova });
    cpErro = ''; cpPoe({ ...resto, em: vez, marca, peso: corpo.length }); return true;
  } catch (e) {
    const n = cpCod(e); cpMexeu = true; cpTentou = vez; cpErro = n === 413 ? 'grande' : e.message === 'sem internet' ? 'internet' : 'servidor';
    // Saiu do servidor: a chave daqui não abre mais nada. Voltar a guardar com ela faria uma cópia que ninguém abre.
    if (n === 410) { cpErro = 'sumiu'; cpPoe(null); cpTiraChave(c.cred); if (!ja || !nova) toast('Cópia desligada: ela não está no servidor. Para voltar a guardar, ligue de novo.') }
    else if (!n && cpErro === 'servidor') logError('cópia: ' + e.message);
    return false;
  } finally { cpDesenha() }
}
// Não redesenha por cima de quem está escrevendo ou com uma janela aberta.
function cpDesenha() { if (view === 'backup' && ligLivre() && !ligEscrito()) render() }

// ---- Ligar, desligar e trazer de volta ----
async function cpLiga() {
  if (!await cpPode()) return;
  let id = '';
  try {
    const nova = await cpCria(); id = nova.id;
    if (nova.getClientExtensionResults().prf?.enabled === false) throw new Error('sem prf');
    // A segunda vez prova que a chave abre mesmo. Tem cofre de senhas que cria e depois não abre, e aí a cópia seria inútil.
    toast('Mais uma vez, para conferir que ela abre'); await new Promise(r => setTimeout(r, 1200)); await cpNaFrente();
    cpPoe({ ...await cpDigital(nova.rawId), nova: true }); if (!cpLe()) throw new Error('sem espaço');
  } catch (e) { if (id) cpTiraChave(id); return toast(cpMotivo(e)) }
  cpErro = ''; const foi = await cpManda(true);
  if (cpErro === 'sumiu') { cpErro = ''; toast('O servidor não aceitou a cópia. Tente de novo em alguns minutos.') }
  else toast(foi ? 'Cópia ligada' : 'Cópia ligada, mas a primeira ainda não foi. O app tenta de novo sozinho.');
  render();
}
async function cpAgora() {
  if (semUso()) return toast('Este celular está sem dados para guardar. Para ter os seus, toque em Trazer de volta.');
  if (await cpManda(true)) toast('Cópia guardada'); else if (cpLe()) toast('Não consegui guardar agora. O app tenta de novo sozinho.');
}
// Apaga o que é deste celular. Se sobrou cópia de outro, pergunta: a chave continua no gerenciador de senhas enquanto abrir alguma.
async function cpDesliga() {
  if (!await perguntar('Desligar a cópia?', 'O que este celular guardou no servidor é apagado agora. Seus dados continuam aqui.', 'Desligar')) return;
  while (cpOcupado) await cpOcupado;
  const c = cpLe(); if (!c) return render();
  const apaga = mais => cpFila(async () => {
    const { vazia } = await cpFala('apagar', await cpChaves(c), mais).catch(e => { if (cpCod(e) === 410) return { vazia: true }; throw e });
    if (vazia) cpTiraChave(c.cred);
    return vazia;
  });
  try {
    const vazia = await apaga({ celular: c.celular }); cpPoe(null); cpErro = ''; render(); toast('Cópia apagada do servidor');
    if (!vazia && await perguntar('Apagar também as do outro celular?', 'Ainda há cópias guardadas com a mesma digital por outro celular seu, ou por este antes de apagar os dados.', 'Apagar')) { await apaga({ tudo: true }); toast('Tudo apagado do servidor') }
  } catch (e) { toast(cpMotivo(e)) }
}
// Pede sempre a digital, mesmo com a cópia ligada: a conta pode ter a chave de outro celular, e quem escolhe é a pessoa.
async function cpTraz() {
  if (!await cpPode()) return;
  try {
    const c = await cpDigital(), k = await cpChaves(c), l = [], conta = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
    for (const x of (await cpFala('listar', k)).copias) l.push({ ...JSON.parse(await ligAbreTexto(k.dados, x.rotulo, cpLacre('rotulo', x))), id: x.id, em: x.em });
    cpAberta = { c, k };
    modal('Cópias no servidor', l.map(x => '<div class="uso-row"><span><b>' + esc(x.nome) + ' · ' + dateTimeBR(x.em) + '</b><small>' + [conta(x.plantoes, 'plantão', 'plantões'), conta(x.tarefas, 'tarefa', 'tarefas')].join(' · ') + '</small></span>' + btn('Trazer', 'cp-escolhe', 'data-id="' + x.id + '"', 'small') + '</div>').join('') + '<p class="mini muted">' + (semUso() ? 'Este celular ainda está sem uso: ele fica igual ao da cópia, com as configurações.' : 'Junta com os dados deste celular. Não apaga nada.') + (cpLe() ? '' : ' Depois, ele também guarda sozinho.') + '</p>');
  } catch (e) {
    // O celular não conta se a chave existe: cancelar e não ter a chave chegam aqui iguais.
    toast(e.name === 'NotAllowedError' ? 'Nada foi trazido. Confira se este celular usa a mesma conta ' + (iOS ? 'da Apple' : 'do Google') + ' que o antigo.' : cpMotivo(e));
  }
}
async function cpEscolhe(id) {
  const { c, k } = cpAberta; toast('Trazendo a cópia…');
  try {
    const x = await cpFala('trazer', k, { id }), raw = await cpPassa(await ligAbreBytes(k.dados, x.corpo, cpLacre('corpo', x)), new DecompressionStream('gzip')).text();
    document.querySelector('#modal-root').innerHTML = '';
    // Daqui para a frente este celular também guarda, com a mesma chave e um lugar só dele.
    if (!cpLe()) cpPoe({ ...c, em: Date.now() });
    restoreBackup(raw);
  } catch (e) { toast(cpMotivo(e)) }
}

// ---- Caixa na tela Dados e backup ----
function cpBox() {
  const c = cpLe(), falha = { internet: 'Sem internet na última tentativa. O app tenta de novo sozinho.', servidor: 'Não deu certo na última tentativa. O app tenta de novo sozinho.', grande: 'A cópia ficou grande demais para o servidor. Use o backup em arquivo.' }[cpErro];
  const caixa = dentro => '<section class="section card"><p class="kicker">Cópia no servidor</p>' + dentro + '</section>';
  if (!c) return caixa('<p class="mini muted">O app guarda tudo sozinho, menos as fotos.</p><div class="btn-stack">' + btn(ic('shield') + '<span>Ligar com ' + (iOS ? 'o Face ID' : 'a digital') + '</span>', 'cp-liga', '', 'primary') + '<small class="btn-note">Só abre com ' + (iOS ? 'o seu Face ID ou o código do iPhone' : 'a sua digital ou a senha da tela') + ', neste ou em outro ' + (iOS ? 'iPhone' : 'Android') + ' seu. Some se você desligar, ou depois de 6 meses sem uso.</small>' + btn('Trazer de volta', 'cp-traz') + '</div>');
  return caixa('<div class="uso-row"><span><b>Última cópia</b><small>' + (c.peso ? Math.ceil(c.peso / 1024) + ' KB, sem as fotos' : 'Sem as fotos') + '</small></span><b>' + (c.peso ? dateTimeBR(c.em) : 'Ainda não foi') + '</b></div>' + (falha ? '<p class="mini">' + falha + '</p>' : '') + '<div class="button-row">' + btn('Desligar', 'cp-desliga') + btn('Guardar agora', 'cp-agora') + '</div>' + btn('Trazer de volta', 'cp-traz', '', 'wide uso-fim'));
}
// Devolve true quando o toque era daqui.
function cpAction(a, el) {
  if (!a.startsWith('cp-')) return false;
  // Um toque por vez: a janela da digital demora um instante para abrir.
  const vai = f => { if (cpVez) return; cpVez = true; f().finally(() => { cpVez = false }) };
  if (a === 'cp-liga') vai(cpLiga);
  if (a === 'cp-traz') vai(cpTraz);
  if (a === 'cp-escolhe') vai(() => cpEscolhe(+el.dataset.id));
  if (a === 'cp-agora') vai(cpAgora);
  if (a === 'cp-desliga') cpDesliga();
  return true;
}
setInterval(() => { if (document.visibilityState === 'visible') cpManda() }, 6e4);
document.addEventListener('visibilitychange', () => cpManda(false, document.visibilityState === 'hidden'));
window.addEventListener('online', () => { cpTentou = 0; cpManda() });
