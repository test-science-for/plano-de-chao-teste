// O código do app fica na pasta js/, um arquivo por tela (a ordem está no index.html).
// Este arquivo só serve à página da v0.86 ou anterior que ainda esteja guardada no celular: ela pede o app.js,
// e sem ele abriria em branco. Carrega as mesmas partes, na mesma ordem.
for (const f of ['base', 'estado', 'tela', 'acesso', 'ordenar', 'plantao', 'avisos','fechado','painel', 'foto-relatorio', 'rotas', 'tarefas', 'lancar', 'dupla', 'voz', 'voz-grava', 'voz-local', 'ditado', 'usar', 'quadro-datas', 'relatorio-ia', 'validades', 'relatorios', 'fotos', 'historico', 'backup', 'qr', 'ligar', 'copia', 'novidades', 'config', 'acoes', 'inicio']) {
  const s = document.createElement('script');
  s.src = 'js/' + f + '.js?v=146';
  s.async = false;
  document.head.append(s);
}
