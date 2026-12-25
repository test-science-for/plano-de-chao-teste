// Ditado: o celular fala o produto e a data, na ordem da lista, e a pessoa escreve no quadro da loja.
// Usa a linha da vez do Passar a limpo (limpoAt, no js/dupla.js) e a voz do próprio celular: nada é enviado.
const DITA_RITMO = { rapido: { vezes: 1, espera: 4000 }, normal: { vezes: 2, espera: 3000 }, devagar: { vezes: 2, espera: 6000 } };
const DITA_SEM_VOZ = 'O celular não falou. Veja o volume e se ele tem voz em português';
// dita = null quando desligado. `vez` conta quantas vezes o item já foi falado; `ordem` faz valer só a última fala pedida.
let dita = null, ditaOrdem = 0, ditaT = 0, ditaVigia = 0;
const ditaRitmo = () => Object.hasOwn(DITA_RITMO, state.settings.ditado) ? state.settings.ditado : 'normal';
const ditaLista = () => state.checks[checkFilter] || [];
const ditaPos = () => Math.min(limpoAt[checkFilter] || 0, ditaLista().length);
const ditaTemData = c => (state.checks[c] || []).some(x => parseBR(x.date));

// "10/01/27" vira "10 do 1 de 27", que é como se escreve no quadro. Vermelho é a caneta de quem vence no prazo escolhido.
function ditaFrase(x) {
  const d = dueInfo(x.date);
  if (!d) return nice(x.name) + ', sem data';
  const [dia, mes, ano] = x.date.split('/').map(Number);
  return nice(x.name) + ', ' + dia + ' do ' + mes + ' de ' + ano + (d.diff < 0 ? ', vencido' : d.cls ? ', vermelho' : '');
}
function ditaCala() {
  ditaOrdem++;
  clearTimeout(ditaT); clearTimeout(ditaVigia);
  const s = window.speechSynthesis;
  if (s && (s.speaking || s.pending)) { s.cancel(); return true; }
  return false;
}
// Fala e chama `depois` quando termina. O celular às vezes não avisa que terminou: a vigia segue pelo tamanho da frase.
function ditaDiz(texto, depois) {
  const cortou = ditaCala(), eu = ditaOrdem, u = new SpeechSynthesisUtterance(texto);
  let comecou = false;
  const fim = () => { if (eu !== ditaOrdem) return; ditaOrdem++; clearTimeout(ditaVigia); depois?.(); };
  const falhou = () => { if (eu !== ditaOrdem) return; ditaPara(); toast(DITA_SEM_VOZ); };
  u.lang = 'pt-BR';
  u.onstart = () => { if (eu !== ditaOrdem) return; comecou = true; clearTimeout(ditaVigia); ditaVigia = setTimeout(fim, 5000 + texto.length * 150); };
  u.onend = () => comecou ? fim() : falhou();
  u.onerror = falhou;
  dita.fala = u; // sem guardar, o navegador pode descartar a fala antes do fim
  const vai = () => { if (eu !== ditaOrdem) return; ditaVigia = setTimeout(falhou, 6000); speechSynthesis.speak(u); };
  // Falar logo depois de cortar outra fala não sai em alguns celulares.
  if (cortou) ditaT = setTimeout(vai, 120); else vai();
}
// Fala o item da vez. Pausado, fala uma vez só e espera o toque.
function ditaItem(antes = '') {
  if (!dita) return;
  const x = ditaLista()[ditaPos()];
  if (!x) { dita.pausa = false; ditaDiz(ditaLista().length ? 'Fim de ' + checkFilter : checkFilter + ', lista vazia'); return; }
  ditaDiz(antes + ditaFrase(x), () => {
    if (!dita || dita.pausa) return;
    const r = DITA_RITMO[ditaRitmo()];
    dita.vez++;
    const repete = parseBR(x.date) && dita.vez < r.vezes;
    ditaT = setTimeout(() => repete ? ditaItem() : ditaVai(1), parseBR(x.date) ? r.espera : 1000);
  });
}
function ditaVai(passo) {
  dita.vez = 0;
  limpoVai(Math.max(0, ditaPos() + passo));
  ditaItem();
}
// Trocou de lista ou tocou em outra linha com o ditado ligado: ele segue de lá.
function ditaMudou(lista) {
  if (!dita || view !== 'quadro') return;
  dita.vez = 0;
  if (lista && ditaPos() >= ditaLista().length) limpoVai(0);
  ditaItem(lista ? checkFilter + '. ' : '');
}
function ditaComeca() {
  if (!window.speechSynthesis) { toast('Este celular não deixa o app falar'); return; }
  dita = { vez: 0, pausa: false };
  if (ditaPos() >= ditaLista().length) limpoAt[checkFilter] = 0;
  limpoVai(ditaPos());
  ditaItem(checkFilter + '. ');
}
function ditaPara() {
  if (!dita) return;
  ditaCala();
  dita = null;
  if (view === 'quadro') render();
}
// Pelo Plantão: abre a lista onde parou; se ela acabou ou não tem data, a primeira que ainda tem o que ditar.
function ditaAbre() {
  const com = state.checkCats.filter(ditaTemData), falta = c => (limpoAt[c] || 0) < state.checks[c].length;
  if (!com.length) { go('dupla'); toast('Ponha as datas aqui primeiro. Depois o celular dita'); return; }
  if (!com.some(falta)) limpoAt = {};
  if (!com.includes(checkFilter) || !falta(checkFilter)) checkFilter = com.find(falta);
  go('quadro');
  ditaComeca();
}
// Saiu da tela ou do app: para de falar. Na volta ao app, fica pausado no mesmo item.
function ditaSync() {
  if (!dita) return;
  if (view !== 'quadro') { ditaPara(); return; }
  if (document.visibilityState === 'hidden') { ditaCala(); dita.pausa = true; render(); }
}
const ditaBotao = () => state.checkCats.some(c => state.checks[c]?.length) ? '<div class="section dita-entra">' + btn(ic('sound') + '<span>Ditar datas para o quadro</span>', 'dita-abre', '', 'wide') + '</div>' : '';
function ditaBarra(nx) {
  if (!ditaLista().length && !dita) return '';
  if (!dita) return '<div class="voz-bar dita-bar">' + btn(ic('sound') + '<span>Ditar as datas</span>', 'dita-liga', '', 'wide') + '</div>';
  const x = ditaLista()[ditaPos()], sim = ditaRitmo();
  if (!x) return '<div class="voz-bar dita-bar"><p class="dita-vez"><b>Fim de ' + esc(checkFilter) + '</b></p>' + (nx ? btn('Ditar ' + esc(nx), 'limpo-next', 'data-category="' + esc(nx) + '"', 'primary wide') : '') + btn('Parar de ditar', 'dita-para', '', 'wide') + '</div>';
  return '<div class="voz-bar dita-bar"><div class="dita-topo"><p class="dita-vez"><small>' + (ditaPos() + 1) + ' de ' + ditaLista().length + (dita.pausa ? ' · pausado' : '') + '</small><b>' + esc(nice(x.name)) + '</b></p>' + iconBtn('Parar de ditar', 'dita-para', '', 'x') + '</div>'
    + '<div class="button-row">' + btn('Repetir', 'dita-repete') + btn(dita.pausa ? 'Continuar' : 'Pausar', 'dita-pausa') + btn('Próximo', 'dita-proximo', '', 'primary') + '</div>'
    + seg('ditado', [['rapido', 'Rápido'], ['normal', 'Normal'], ['devagar', 'Devagar']], sim) + '</div>';
}
function ditaAcao(a, el) {
  if (a === 'dita-abre') { ditaAbre(); return true; }
  if (a === 'dita-liga') { ditaComeca(); return true; }
  if (a === 'dita-para') { ditaPara(); return true; }
  if (a === 'pick-ditado') { state.settings.ditado = el.dataset.v; save(); render(); return true; }
  if (!dita || !/^dita-/.test(a)) return false;
  if (a === 'dita-repete') { dita.vez = 0; ditaItem(); }
  if (a === 'dita-proximo') ditaVai(1);
  if (a === 'dita-pausa') { dita.pausa = !dita.pausa; render(); if (dita.pausa) ditaCala(); else { dita.vez = 0; ditaItem(); } }
  return true;
}
