// Usar primeiro: o que vence antes em todas as listas da Dupla checagem, junto e em ordem.
// Abre pelo aviso vermelho do Plantão, pelo lembrete de validade ou em Trocar, na Dupla checagem.
// Cada grupo: o sinal dele no texto, o título e de quantos até quantos dias falta. O vermelho do Plantão também vai até 7 dias.
const USAR = [['❌', 'Vencido', -Infinity, -1], ['⚠️', 'Vence hoje', 0, 0], ['⏳', 'Vence amanhã', 1, 1], ['📅', 'Próximos 7 dias', 2, 7]];
function usarGrupos() {
  const itens = state.checkCats.flatMap(c => (state.checks[c] || []).map(x => ({ c, id: x.id, nome: lower(x.name).replace(/^./, l => l.toUpperCase()), dia: String(x.date).slice(0, 5), falta: dueInfo(x.date)?.diff })))
    .filter(x => x.falta !== undefined).sort((a, b) => a.falta - b.falta || a.nome.localeCompare(b.nome, 'pt'));
  return [...USAR, ['📅', 'Até ' + warnDays() + ' dias', 8, warnDays()]]
    .map(([sinal, titulo, de, ate]) => ({ sinal, titulo, de, itens: itens.filter(x => x.falta >= de && x.falta <= ate) })).filter(g => g.itens.length);
}
function usar() {
  const g = usarGrupos();
  return head('Dupla checagem') + duplaPick('') + (g.length ? btn(ic('share') + '<span>Compartilhar</span>', 'usar-manda', '', 'primary wide up-manda') + g.map(usarCaixa).join('')
    : state.checkCats.some(ditaTemData) ? empty('Nada perto de vencer', 'Nenhum item vence em até ' + Math.max(7, warnDays()) + ' dias.')
    : empty('Nenhuma data ainda', 'Ponha as datas nas listas. O que vence antes aparece aqui.'));
}
const usarCaixa = g => '<section class="mais-group v-g up' + (g.de < 0 ? ' vencido' : '') + '" aria-label="' + g.titulo + '"><p class="kicker">' + g.titulo + '</p><div class="item-box v-box">' + g.itens.map(x =>
  '<button type="button" class="v-row" data-action="usar-item" data-list="' + esc(x.c) + '" data-id="' + esc(x.id) + '"><span>' + esc(x.nome) + '<small>' + esc(x.c) + '</small></span><span class="vt">' + x.dia + '</span></button>').join('') + '</div></section>';
// O texto para o grupo da loja: até 7 dias. Só o que está mais longe, vai o que tem.
function usarTexto() {
  const g = usarGrupos(), perto = g.filter(x => x.de < 8), nome = n => n.charAt(0).toLowerCase() + n.slice(1);
  return ['*Usar primeiro, ' + dateBR(refToday()).slice(0, 5) + '*', ...(perto.length ? perto : g).map(({ sinal, titulo, de, itens }) =>
    sinal + ' ' + titulo + (de < 0 ? ', não usar' : '') + ': ' + [...new Set(itens.map(x => nome(x.nome) + (de > 1 ? ' (' + x.dia + ')' : '')))].join(', '))].join('\n');
}
function usarAcao(a, el) {
  if (a === 'usar-manda') { enviaTexto(usarTexto(), 'Lista copiada. Cole no WhatsApp.'); return true; }
  if (a === 'usar-item') { usarItem(el.dataset.list, el.dataset.id); return true; }
  return false;
}
// Abre a lista do item, já com a data dele escolhida: digitar troca.
function usarItem(lista, id) {
  checkFilter = lista; checkQ = ''; go('dupla');
  const data = document.querySelector('[data-check-date][data-id="' + CSS.escape(id) + '"]');
  focaEm(data); data?.closest('.compact-row').scrollIntoView({ block: 'center' });
}
