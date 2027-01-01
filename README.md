# Plano de Chão

PWA mobile-first em português brasileiro para organizar plantões de cozinha. A versão publicada está em `version.json`, e o que mudou em cada uma, no histórico no fim desta página.

## O que o app faz

- Organiza plantões, rotas, tarefas, lançamentos, dupla checagem e validades.
- Ajuda a acompanhar picos e tarefas no painel do Plantão; inclui relatórios, fotos e compartilhamento.
- Pode ser instalado como PWA. O app shell e os dados principais ficam no aparelho; funções que usam o servidor, como voz por IA e avisos com o app fechado, precisam de internet.
- Não exige conta para o uso local. O servidor oferece recursos auxiliares; o que cada recurso envia e por quanto tempo fica guardado está descrito em [servidor/README.md](servidor/README.md).

## Dados e cópias

- Os dados operacionais ficam no armazenamento do navegador deste aparelho. Fotos ficam no IndexedDB.
- O backup em arquivo não inclui fotos. Exporte-o para outro local regularmente; fotos podem ser baixadas separadamente.
- A cópia no servidor é opcional: depois de ligada com a digital, o app guarda sozinho, sem as fotos. Ela sai trancada do aparelho e só abre com a chave da pessoa. Depende de suporte a WebAuthn PRF no gerenciador de credenciais, e quem perde essa chave perde a cópia: mantenha também o backup em arquivo.
- Apagar dados do navegador ou perder o aparelho pode apagar os dados locais que não tenham outra cópia.

## Testes para quem desenvolve

Requer Node.js e as dependências do projeto. Os testes de navegador usam Playwright; o teste de iPhone simula o Safari com WebKit e precisa dos pré-requisitos do navegador no sistema.

```sh
npm install
npx playwright install chromium webkit
npm test
npm run lint
npm run juiz
npm run test:e2e
npm run test:iphone
npm run test:atualiza
npm run test:acaso
npm run test:velocidade
```

- `test:atualiza`: celular parado em versões antigas (da v0.48 à anterior) atualiza sem perder dados, fotos nem o backup. Tira as versões antigas do histórico do git.
- `test:acaso`: 4 mil toques sem ordem, com o Voltar no meio. Cada caminho tem um número; `SEMENTE=3` refaz só ele.
- `test:velocidade`: compara com o main o que o celular baixa e o tempo para abrir. Avisa com 10% a mais para baixar, ou 25% e 0,1 s a mais para abrir.

`npm test` também executa os testes do servidor, da ligação entre aparelhos e da cópia. O CI executa os testes de iPhone/WebKit na imagem Playwright indicada em `.github/workflows/testes.yml`. Testes simulados não substituem a validação de câmera, notificações ou autenticação biométrica em aparelhos físicos.

## Organização do código

- `index.html` define a ordem dos scripts: os arquivos de `js/` compartilham escopo e dependem dessa sequência; `js/inicio.js` inicializa o app por último.
- A lista de arquivos offline também fica em `sw.js`. Ao adicionar um script, atualize as duas listas e rode `npm test` e `npm run lint`; o teste de PWA confere a montagem e a ordem.
- `npm run lint` combina os scripts para detectar nomes duplicados entre arquivos. No código de voz, o interpretador mantém tabelas e funções auxiliares privadas e expõe só as operações de leitura e limpeza.
- `save()` retorna `true` só quando os dados foram gravados no aparelho. Ações que anunciam sucesso devem tratar `false` e preservar o último estado persistido.

## Histórico de versões

## v11

- Tema e contraste mudam na hora (Automático / Claro / Escuro), sem botão Salvar. "Instalar app" em cartão separado.
- Fotos guardadas no IndexedDB (sem o limite de ~5 MB). Tela Fotos com apagar uma ou todas, baixar e compartilhar.
- Rodadas por categoria: "Limpar" grava a rodada, zera os checks e apaga as fotos da categoria. Toque na rodada para ver só os itens não marcados.
- Resumo por produto em Lançar, tela sempre ligada (opcional), aviso de backup antigo.
- Dupla checagem com datas na linha e destaque de vencidos/próximos, usando a data real de hoje.
- Tarefas: "Excluir" no lugar de "Arquivar"; tarefas aparecem em todos os plantões.
- Listas iniciais: Rota hora a hora, Câmaras (congelados/resfriados), nomes "Quadro Validade: ...".

## v12

- Rotas, Tarefas e Lançamentos ganharam o botão **Compartilhar** ao lado de Foto e Baixar.
- A mensagem padrão vai junto com as fotos e também é copiada: "Rota Cozinha✅" nas rotas, "<categoria>✅" nas outras telas.
- Mais de 30 fotos são divididas em partes de até 30, e cada parte é enviada com um toque.
- Se o envio for cancelado ou der erro, o app avisa e as fotos continuam salvas. As fotos enviadas ficam marcadas com ✓.

## v13

- As áreas de editar (Editar rotas, Editar tarefas, Editar lançamentos e Editar lista) agora ficam em caixas que minimizam. Elas começam fechadas, e uma caixa aberta continua aberta depois de salvar.
- O app busca a versão nova na internet primeiro e espera até 3 s. Assim a atualização aparece já na primeira abertura. Sem internet, ele abre a versão guardada no aparelho.

## v14

- **Renomear**: toque no nome de um item de rota ou da Dupla checagem para mudar o nome. Os presets de lançamentos ganharam um lápis em Editar lançamentos. Em Tarefas, o botão Editar agora também muda o nome da tarefa. As categorias já podiam ser renomeadas antes.
- Os lançamentos que já foram salvos continuam com o nome antigo do produto.
- **Mensagem ao compartilhar**: cada área tem a sua mensagem fixa, que você muda dentro da caixa Editar (Rotas, Tarefas e Lançamentos). Por exemplo: "Rota cozinha✅" ou "Pães ambientados✅". Se deixar vazio, vão só as fotos.

## v15

- **Rotas de checklist pré-pico**: novas categorias em Rotas, separadas das rotas de validade: Checklist Cozinha (28 itens), Checklist Balcão (24), Checklist Bebidas (15), Checklist Dessert Center (27) e Checklist Drive-Thru (21). Os itens foram copiados dos PDFs oficiais de checklist pré-pico. Elas entram uma vez só e não apagam nada do que já existe. Dá para renomear, excluir e marcar cada item, como nas outras rotas.

## v16

- **Semana −1**: a tela Plantão mostra, ao lado da data do plantão, a data de 7 dias antes (por exemplo, plantão de 14/12 mostra 07/12). A data é calculada sozinha.
- O título "Plano de Chão" e o ícone ficam centralizados no topo de todas as telas.

## v17

- **Tela Check-list** (menu Mais): as listas de checklist pré-pico saíram da tela Rotas e ganharam uma tela própria. Os filtros mostram só o nome da área: Cozinha, Balcão, Bebidas, Dessert Center e Drive-Thru. Os dados continuam os mesmos e nada foi apagado.
- Uma categoria nova criada na tela Check-list fica nela. A tela Rotas mostra só as rotas de validade.
- Um item novo entra na categoria que está aberta na tela, em vez de cair sempre na primeira.
- O progresso de Rotas na tela Plantão não conta mais os itens de checklist.

## v18

- **Filtros sem rolar de lado**: em Lançar, Rotas e Check-list as categorias aparecem todas de uma vez, em botões lado a lado. Em Lançar, os botões substituem a caixa de seleção. Em Tarefas continua a fileira compacta.
- **Padrões novos**: "Rota de Validade" não vem mais por padrão em Rotas. Para quem já usa o app, ela só sai se estiver vazia. Tarefas ganhou a categoria "Tarefas" e Lançar ganhou a categoria "Promoção". Nenhum dado é apagado.

## v19

- **Painel "Agora" no Plantão**: mostra o pico atual ou o próximo e quanto falta em Rotas, Check-list, Tarefas e Lançamentos. Tocar em uma linha abre a tela.
- **Listas sem lixeira**: para excluir um item, toque no nome dele e use "Excluir item" (ou "Excluir tarefa") dentro da caixa de edição. Assim não se apaga nada sem querer.
- **Barra de progresso fina** no lugar do texto "x de y marcados".
- **Vibração curta** ao marcar um item (em celulares que suportam).

## v20

- **Barra de progresso corrigida**: agora enche conforme os itens marcados (antes aparecia toda verde).
- **Vibração mais forte** ao marcar um item (40 ms em vez de 12 ms). Ao desmarcar não vibra.
- **Painel "Agora" compacto**: o pico numa linha e quatro quadradinhos com quanto falta em Rotas, Check-list, Tarefas e os lotes do dia.

## v21

- **Ordenar** em Rotas e Check-list: toque em "↕ Ordenar" acima da lista. Aparecem setas ↑ ↓ para mudar a ordem das categorias e dos itens da categoria escolhida. Toque em "Pronto" para voltar. A ordem fica salva no aparelho.

## v22

- **Carimbo nas fotos**: data, hora e área escritas no canto de cada foto nova (câmera ou galeria). Liga e desliga em Configurações.
- **Dados e backup** (menu Mais): quando foi o último backup, com aviso depois de 7 dias; quantos plantões, itens, tarefas, lançamentos e fotos estão no celular; espaço usado e quanto cabe; botões Fazer backup, Restaurar, Baixar todas as fotos e Proteger dados.
- **Aparência** (Configurações): cor do app (verde, azul, vermelho, laranja, roxo), cantos (retos, médios, redondos) e densidade (confortável, compacta), com prévia na própria tela.

## v23

- **Lembretes** (Configurações): rota de hora em hora (13:01, 14:01…) com quantos itens faltam, e aviso 10 minutos antes do pico de cada área. Aparecem como notificação, aviso no app e vibração. Botão "Testar aviso".
- **Animações** suaves ao trocar de tela, abrir caixas e marcar itens, com botão para desligar.
- **Tour rápido** de 5 telas na primeira vez (e em Configurações › Ver tour rápido).
- **Relatar problema ou ideia** (menu Mais): monta o texto com a versão do app e o celular; você escolhe para quem enviar ou copia. Nada é enviado sozinho.

## v24

- **Visual sempre atualizado**: o arquivo de estilo agora tem versão, então o celular não fica com a aparência antiga guardada. Era por isso que cor, cantos, densidade, prévia e animações pareciam não funcionar.
- **Amarelo** no lugar do roxo, no tom do app.
- **Tour** explica o que é o app e para que serve cada parte.
- **Relatar problema ou ideia** abre o WhatsApp direto na conversa do responsável, com o texto pronto.
- Animações um pouco mais visíveis.

## v25

- Texto da primeira tela do tour: "Um app para ajudar o coordenador..."

## v26

- Botões liga/desliga não ficam mais espremidos.
- Relatórios: caixinha de marcar ao lado do título de cada bloco e dicas curtas nos campos.
- Novo plantão avisa quando já existe um na mesma data, com opção de abrir o existente ou criar outro.
- Painel Agora e lembrete contam só a rota de hora em hora. Tocar no quadradinho abre essa rota.
- Fazer backup abre o compartilhar (Drive, WhatsApp…) e só conta como feito quando o arquivo é salvo. "Baixar arquivo" salva em Downloads.
- Limpar não apaga mais fotos: elas ficam em Mais › Fotos e saem da próxima rodada.
- Contraste aumentado também troca a cor do app.
- Prévia removida das Configurações.
- **Desfazer** por 6 segundos depois de excluir item ou tarefa e depois de Limpar.
- A barra de progresso, com o nome da categoria, fica fixa no topo ao rolar a lista.

## v1.43 (PR 143)

- **Rotas, Tarefas e Dupla checagem**: o botão **Só o que falta**, que já diz quantos faltam, esconde o que foi marcado; **Ver tudo** traz de volta. O que se marca com ele ligado sai da lista um instante depois, com Desfazer. Na Dupla, digitar uma data leva ao próximo item sem data, e a busca continua olhando a lista inteira.
- **Usar primeiro** (na Dupla checagem, em Trocar): o que vence antes em todas as listas, junto e em grupos, do vencido até o prazo que a pessoa escolheu. Abre também pelo aviso vermelho do Plantão e pelo lembrete de validade. Compartilhar monta o texto para o grupo; tocar num item abre a data dele na lista. Fica em `js/usar.js`.

## v1.42 (PR 142)

- **Relatórios**: número com vírgula vale igual ao com ponto.
- **Lançar**: quantidade não salva fica no plantão em que foi digitada, com aviso; mudar o nome de um produto leva o que já foi lançado no plantão atual.
- **Editar listas**: avisa quando salvou, não repete item na mesma lista e não aceita categoria em branco ou repetida.
- **Tarefas**: a legenda da última tarefa vale só na lista dela, e a mensagem salva pela pessoa vale mais.
- **Lembretes**: com o app aberto, só no horário do turno e nunca por plantão de outro dia.
- **Fotos**: a da galeria leva a hora em que foi tirada. **Plantão**: "1 Falta" no singular.

## v1.41 (PR 141)

- **Dupla com voz sem internet** (em teste, no Desenvolvedor): a tela ganha a escolha Com internet ou Sem internet. A segunda baixa 35 MB no toque e depois transforma a fala em texto no próprio celular (`js/voz-local.js`). A voz de hoje não muda.
- O reconhecedor é o TinyASR, em `tinyasr/`: peça separada, num Worker próprio, com a licença dela (GPL-3.0). O app só manda o som e recebe o texto. Origem e licenças em `tinyasr/LEIA-ME.md`.
- Os arquivos grandes ficam no cache `plano-tinyasr`, que continua quando o app atualiza e sai em Apagar a voz baixada.

## v1.40 (PR 140)

- **Ditar datas** saiu do Plantão e foi para a Dupla checagem, ao lado de Passar a limpo. Dita a lista que está na tela.

## v1.39 (PR 139)

- **Ditar datas para o quadro:** botão no Plantão. O celular fala o produto e a data na ordem da lista (`js/ditado.js`), com Repetir, Pausar, Próximo e três ritmos. Usa a linha da vez do Passar a limpo e a voz do próprio celular (`speechSynthesis`); nada é enviado.

## v1.38 (PR 138)

Consertos da vistoria de 25/12:

- **Leitor de relatório sem internet depois de atualizar:** o `ocr.js` agora faz parte da versão (lista `SHELL` do `sw.js`). Os arquivos grandes de `ocr/` continuam no cache `plano-ocr`, que não muda a cada versão.
- **Convite de instalar:** espera a janela aberta fechar e a pessoa parar de digitar, em vez de entrar no lugar dela.
- **Compartilhar com o celular cheio:** o app diz quantos arquivos não chegaram.
- **Lembrete tocado com a tela Sobre aberta:** leva à tela do lembrete.
- **Novidades:** saiu a linha do logo na abertura do iPhone, porque no iPhone 11 ele não apareceu. As imagens continuam no app.

## v1.37 (PR 137)

- Revisão do design: no escuro, o exemplo dentro dos campos vazios passa a ter o contraste mínimo de leitura (era 3,6; o mínimo é 4,5).
- Linhas dobradas entre as caixas seguidas (Configurações, Dados e backup, Novidades, Desenvolvedor) e antes de "De hora em hora" viram uma só.
- Campos, textos e botões que encostavam no de cima ganham respiro: Relatórios, Testar vibração, tour, Dados e backup, Instalar app.
- Dados e backup, Configurações e Novidades começam na mesma altura das outras telas na densidade Compacta. "Ver tour rápido" fica centralizado e "Excluir" do Histórico fica em vermelho, como nos outros lugares. Rotas sem plantão perde o aviso repetido.
- O juiz passa a medir isso: exemplo de campo apagado, peça encostada na de cima e linha dupla entre caixas.

## v1.36 (PR 136)

- **Tela de abertura no iPhone:** o logo no fundo do Papel enquanto o app carrega, no lugar da tela vazia. São 11 imagens em `icons/abertura/`, uma para cada tamanho de tela, porque o iPhone só usa a que tem o tamanho exato. iPhone de tamanho novo: acrescentar a imagem e a linha no `index.html`. No Android nada muda: ele monta a dele pelo manifest.

## v1.35 (PR 135)

- Em teste, só com a chave ligada na tela Desenvolvedor: no Plantão, um cartão com o próximo trabalho (Já fiz e Começar) no lugar dos avisos amarelos. O mais atrasado vem primeiro, e o resto fica em "Depois". Os avisos vermelhos de validade não mudam.
- A senha do dono não some mais da caixa quando a tela Desenvolvedor se redesenha sozinha no meio da digitação.

## v1.34 (PR 134)

- **O nome da tela no topo**, no lugar do nome do app, preso ao rolar. No Plantão continua o nome do app. O `h1` de cada tela segue no conteúdo, só para o leitor de tela; quem aparece é `.topo-tela`.
- **Puxar a janela para baixo fecha**, pela parte de cima dela (tracinho e título). Passa pelo mesmo caminho do X, então uma pergunta puxada vale como Cancelar.
- **Dupla checagem:** a data já posta fica sem caixa, com um risco embaixo; no toque a caixa volta com o número escolhido, e digitar troca. Caixa à mostra só onde falta data.
- **Configurações, Dados e backup e Relatórios:** as caixas que abrem viraram uma lista só. Nada mudou de lugar.

## v1.33 (PR 133)

- **Passar o app para alguém**, no Menu: um QR code com o endereço do app (`icons/qr-app.svg`), que funciona sem internet neste celular. Os dados não vão junto.
- **Ligar outro celular por QR code** (em teste, na tela Desenvolvedor): um celular mostra, o outro lê com a câmera dentro do app. O número de conferência continua, e o código de 6 números fica como reserva. O servidor não mudou.
- O desenho do QR e a câmera estão em `js/qr.js`. A leitura usa o jsQR 1.4.0 (Apache-2.0, pasta `qr/`), baixado só quando a câmera abre. É lido dentro do app porque a câmera do iPhone abriria o Safari, que não vê os dados do app instalado.

## v1.32 (PR 132)

- **Última vez**: a tarefa que repete mostra embaixo o dia em que foi feita pela última vez ("última vez: terça, 22/12"), na lista e em Editar tarefa. Sai das marcações que já estavam guardadas (`ultimaVez`, no `js/tarefas.js`).

## v1.31 (PR 131)

- **Tarefa que repete**: em Editar tarefas, cada uma pode ser de todo plantão (como antes), de um ou mais dias da semana, ou de um dia do mês. Mês sem aquele dia usa o último.
- Fora do dia dela, a tarefa sai da lista, da conta do Plantão, dos avisos e dos lembretes. Se passou do dia sem ser feita, continua na lista com "era terça, 29/12" até ser marcada.
- Nada muda nas tarefas que já existem: sem escolha, valem para todo plantão. Guardado em `repete` (`s:2,5` ou `m:15`) e `repeteDesde`; a regra está em `tarefaVale`, no `js/tarefas.js`.

## v1.30 (PR 130)

- Limite de espera: com o sinal travado, a ligação entre celulares desiste em 20 segundos e tenta de novo (a cada desistência espera o dobro, até 160 s, para o sinal lento conseguir). A senha do dono desiste em 20 s, e cada folha das datas do quadro, em 60 s, com aviso na tela.
- Falha do servidor não desfaz mais a ligação: o app só se desliga quando o servidor diz que a sala foi fechada (`404` com `fechada`). Qualquer outro `404` fica como "Servidor sem resposta" e ele tenta de novo.

## v1.27 (PR 127)

Acessibilidade. O `npm run juiz` já media toque, contraste e letra; faltava o que só aparece usando leitor de tela, teclado ou letra maior.

- **Janelas e câmera**: são anunciadas pelo título, o que está atrás fica fora do alcance e, ao fechar, o foco volta para o botão que abriu. Esc fecha. Vale para toda janela, em `js/acesso.js`.
- **Troca de tela**: o leitor vai para o título da tela nova, e a barra de baixo diz qual está aberta.
- **Nomes dos botões**: + e − do Lançar dizem o produto e o total; as fotos dizem a lista e a hora.
- **Visual**: nome comprido de lista aparece inteiro, picos que já passaram ficaram legíveis, e a janela da hora do pico fecha no ✕, com botões maiores em tela pequena.
- **Letra**: o tamanho base é `1rem`, para tudo crescer junto se a letra do navegador for maior.

## v1.26 (PR 126)

- **Seta do topo e Voltar do celular**: depois de fechar uma janela, levam para a tela de onde a pessoa veio, sem o toque que não fazia nada. Na fila do Voltar entra sempre por `empurra()` (`js/tela.js`).
- **Ler o quadro pela foto**: fechar a janela no meio cancela a leitura.
- Em teste, só na tela Desenvolvedor: **Horário de pico com IA**, no lugar de Relatório com IA. É o mesmo formulário e a mesma câmera do plantão, com o botão Ler com IA: a inteligência artificial do servidor lê o papel e preenche pico, GCs, produtos e pessoas da área (`js/relatorio-ia.js`). A câmera não lê sozinha: a foto só sai do celular no toque, e vai só o papel recortado. Foto muito tremida ou muito escura nem é enviada. Hora sem ler, ou que não fecha a conta, perto do tamanho do pico: em vez de preencher, mostra as horas para conferir. No Plantão, o scanner continua o mesmo, com o leitor do celular.

## v1.25 (PR 125)

- **Dados e backup** mais simples, a pedido do dono: a situação numa linha e o resto em três caixas fechadas (Cópia em arquivo, Trazer de volta, Apagar dados). Com a cópia no servidor ligada, a linha abre e mostra Desligar e Guardar agora. Saíram os selos, a contagem de itens e o espaço ocupado.
- **Apagar uma cópia só** do servidor, na lista de cópias, sem pedir a digital de novo. O app pergunta antes. No servidor, `/copia/apagar` passa a aceitar o número da cópia (`id`).
- **Excluídos** abrem numa janela, com Restaurar em cada um.
- **Duas janelas do app no mesmo celular** (o app instalado e uma aba do Chrome): uma não apaga mais o que a outra fez. Antes de gravar, `save()` junta o que mudou do outro lado (`js/estado.js`).
- **Voltar do celular**: depois de abrir e fechar mais de uma janela, volta para a tela certa, não mais para o Plantão (`marcaJanela`, em `js/tela.js`).

## v1.24 (PR 124)

- **Cópia no servidor** sai do teste e vira um tipo de backup em Dados e backup, para todos, sem a senha do dono. Aprovada pelo dono em 25/12.
- A cópia no servidor conta como backup em dia: some o ponto no Menu e o aviso Fazer backup do Plantão. Volta a avisar se passar 7 dias sem conseguir guardar (`ultimoBackup`, em `js/avisos.js`).
- Cópia grande espera mais entre uma e outra, para não gastar a internet do celular: meia hora a cada 100 KB (`cpEspera`, em `js/copia.js`).
- No servidor, o limite do dia da cópia passa a ser por tamanho, por lugar e no total. Se o total acabar, o dono recebe um aviso.
- No iPhone, o segundo pedido de Face ID espera o app voltar para a frente, porque o Safari recusa pedido de página sem foco.
- No iPhone com iOS antes do 18, que não tem a chave que a cópia usa, o app manda atualizar antes de pedir o rosto.
- **Relatórios**: Copiar só diz que copiou quando copiou. Se o celular negar, manda usar o Compartilhar, e o relatório não conta como enviado. E quem sai do app logo depois de digitar um número não perde o número (`saveRel`).

## v1.23 (PR 123)

- **Sem espaço no celular**, o app não diz mais que guardou: "Lote salvo", "Rodada salva" e parecidos não cobrem o aviso de falta de espaço (`cobreCheio`, em `js/tela.js`).
- **Padrão da loja** que chega sem espaço não fica marcado como recebido: entra na próxima abertura em que couber.
- **Ligação entre dois celulares** (em teste): voltar para a cópia sem espaço não perde mais a cópia.
- **Cópia no servidor** (em teste): dá tempo de ler por que a digital é pedida de novo, e o celular novo que não tem a chave diz o que conferir.

## v1.21 (PRs 120, 121 e 122)

- **Restaurar backup** sem espaço avisa e volta aos dados de antes. `save()` passa a dizer se gravou.
- **Ligação entre dois celulares** (em teste): trazer de volta e voltar para a cópia sem espaço não mexem nos dados.
- **Voz** (em teste): avisos diferentes para microfone bloqueado, sem microfone e idioma que falta. O texto ouvido é anunciado pelo leitor de tela.

## v1.18 (PR 118)

- **Nome da versão** mais curto, escolha do dono: o número da PR com um ponto antes dos dois últimos. PR 118 é a v1.18 e PR 205 será a v2.05. Quem manda na atualização continua sendo o `APP_BUILD`, que só sobe.
- **Novidades** é de novo uma tela do Menu, entre Sobre o app e Desenvolvedor, e só aparece com o modo Desenvolvedor liberado. Continua separada por dia.
- **Cópia no servidor** (em teste, na tela Desenvolvedor): o app guarda sozinho uma cópia dos dados, sem as fotos, trancada no celular com uma chave que nasce da digital (extensão PRF do WebAuthn). Outro celular da mesma conta abre com a mesma digital, sem código para anotar. Guarda só quando algo mudou: de 3 em 3 horas com o app aberto, e ao sair se a última tem mais de meia hora. Ao ligar, a digital é pedida duas vezes: a segunda prova que a chave abre. Código em `js/copia.js` e `servidor/copia.js`; `npm run test:copia` testa os dois lados juntos.

## v0.117 (PR 117)

Pedidos do dono em 25/12, vendo o app no celular.

- **Seta de voltar** no canto de cima de toda tela que não está na barra de baixo, igual à do Sobre o app. Volta para a tela de onde a pessoa veio, na mesma altura; sem tela anterior, vai para o Menu (`voltar`, em `js/acoes.js`).
- **Validades**: as mesmas faixas (Até 1h, 2h, 4h a 6h, 8h a 23h), uma caixa para cada uma, sem linha entre os produtos e com os tempos terminando na mesma coluna. O "?" de tempo a confirmar fica depois da coluna.
- **Relatar problema**: só o campo e o Enviar, que manda pelo servidor. O WhatsApp saiu. Se o envio falhar, o texto fica guardado para a próxima vez.
- **Aparência** sem Estilo: ficou só o Carimbo. Quem usava a Cápsula passa para ele, sem mudar cantos, tema nem densidade.
- **Pessoas por área** saiu de Configurações, porque a tabela é padrão. Continua na tela Desenvolvedor, e o que a pessoa já tinha mudado continua valendo.
- **Novidades** saiu do Menu e ficou na tela Desenvolvedor, uma caixa por dia, só com o que deu certo e ainda está no app. Tirou algo do app? A linha sai daqui na mesma versão (`SAIU`, em `test-pwa.mjs`, confere). Versão nova não ganha mais cartão: a linha entra no dia.
- **Caixas**: redesenhar a tela no instante do toque não fecha mais a caixa que a pessoa acabou de abrir (`tocadas`, em `js/tela.js`). Vale para todas.
- Testes: a atualização por trás é acompanhada até o fim da instalação, em vez de esperar um tempo fixo, e dois testes da v0.115 não dependem mais do instante em que o app mostra um recado.

## v0.115 (PR 115)

- **Backup em celular sem uso**: restaurar deixa o app igual ao do arquivo, com configurações, textos de compartilhar e lojas da Dupla. `settings.inicio` guarda um resumo das listas do primeiro dia; se nada mudou e não há plantão com dados, o celular está sem uso (`semUso`, em `js/backup.js`). O que havia antes fica em `plano-de-chao:data:v6:antes-restaurar`. Celular em uso continua juntando, agora sem repetir tarefa ou item de mesmo nome.
- **Tarefa sem plantão aberto**: avisa e oferece abrir o plantão, em vez de mostrar um check que não era guardado.
- **Compartilhar fotos**: vão só as que ainda não foram. Se todas já foram, pergunta se é para enviar de novo.
- **Lembrete de validade** (`avisoValidade`, em `js/fechado.js`): uma vez por plantão, uma hora depois de abrir, com o que vence até amanhã na Dupla. Toca com o app fechado. Veio ligado só para quem já usava algum lembrete.
- **Relatar problema**: o botão Enviar manda pelo servidor, sem dizer quem mandou, com a versão, o modelo do celular e os últimos erros. O WhatsApp continua ao lado, para quem quer resposta.
- **Telas abertas**: com o envio de erros e uso ligado, vai também quantas vezes cada tela abriu desde o último envio. Nada diz qual celular abriu o quê.
- **Voz**: cada celular tem um limite por dia no servidor, para um só não gastar a cota de todos.
- Tela Desenvolvedor, só com a senha do dono: caixa Relatos, telas mais abertas e as que ninguém abriu, e a chave que avisa no celular dele quando chega erro ou relato novo.
- Janelas de editar com Excluir na esquerda e Salvar na direita; item vencido da Dupla sem o ✓; avisos do Plantão com a mesma largura e 40 px de altura; Novidades com as cinco mais novas à vista e o resto em Ver mais.
- Ritmo combinado com o dono (25/12): uma versão por dia. Conserto urgente continua saindo na hora.

## v0.114 (PR 114)

- iPhone: depois de deitar e voltar, o app ficava uns 48 pontos para baixo, com a barra cortada, até ser fechado. Vinha da tela preta da v0.113. Saiu tudo o que mexia na tela quando o celular deita (`em-pe.js` e `em-pe.css`, das versões 0.109, 0.112 e 0.113). A tela do iPhone volta a acompanhar o celular.
- No Android instalado o app continua só na vertical, pelo `orientation: portrait` do manifest. O iPhone ignora esse campo.
- Decisão do dono (24/12): "se der para travar, trave; se não, não". Não voltar com aviso, giro ao contrário nem tela preta.
- Fica o conserto das letras que cresciam ao deitar (`text-size-adjust`, em `iphone.css`).

## v0.112 e v0.113 (PRs 112 e 113)

- O app era girado ao contrário quando a tela deitava, e a virada ficava escondida por uma tela preta. Retirado na v0.114.

## v0.111 (PR 111)

- iPhone: a barra de baixo não solta mais. A página fica parada e quem rola é `.app-shell` (`iphone.css`), porque o iOS deixava arrastar a tela inteira, com o topo e a barra. Para rolar pelo código, use `rolagem()` e `rolou()`, de `js/tela.js`, e não `scrollTo` ou `scrollY`. Android e computador não mudam.
- Relatório: o bloco recém-aberto não fecha mais quando o primeiro número é digitado muito depressa. Era o que deixava os testes do main vermelhos às vezes.

## v0.110 (PR 110)

Cinco consertos da avaliação da v0.109, escolhidos pelo dono.

- Regra comum: tocar num campo de número deixa o valor escolhido, e digitar troca (`escolheNum`, em `js/tela.js`). O segundo toque só põe o cursor. Vale também para validade e para as datas da Dupla.
- Relatórios: os tempos são do plantão (`shift.tempos`, ou `state.avulso.tempos` sem plantão). Plantão novo começa em branco e o antigo guarda os dele. Digitou, o bloco entra no relatório (`noRel`); a caixinha tira e põe. A última hora já nasce aberta. A migração `temposV110` passa os tempos que estavam guardados para o plantão aberto e não apaga os campos antigos.
- Lançar: "Lote salvo" tem Desfazer, que devolve também o que estava digitado (`undoVolta`). O total do Resumo é um campo: `corrigeTotal` mexe só na diferença, tira primeiro do que falta lançar e deixa faltando o que aumentou.
- Validades: número sem unidade segue a que já estava (`vNorm(texto, antes)`). `renomeiaCat` leva tudo o que é guardado pelo nome da categoria: tempos, rodadas, lotes, datas, fotos, mensagem das fotos e lixeira.
- Dupla: ano com 2 ou 4 números, digitar por cima sem desmarcar, Limpar pergunta antes e mantém o Desfazer, e "Data de hoje" mudada vale só naquele dia da loja (`settings.refDia`).
- Plantão: Tarefas conta e abre a lista do turno (`listaTurno`); atrasada vale de qualquer lista, mas só no turno dela. Rotas mostra "Feito 20:03" até a hora seguinte (`valeNaHora`), mesmo depois de salvar a rodada. Rodada salva com item faltando mostra "16/17" e a hora. "Rota de validades" e "Estocagem" fecham sozinhas quando as rotas delas foram feitas (`fechaSozinha`), sem gravar nada na tarefa.

## v0.109 (PR 109)

- No Android instalado, o app fica só na vertical (`orientation: portrait` do manifest). O aviso "Vire o celular em pé", que cobria o app no iPhone, saiu na v0.112.

## v0.108 (PR 108)

- Em teste, só na tela Desenvolvedor: Relatório com IA. A mesma foto é lida pelo celular e pela inteligência artificial do servidor, lado a lado, com o que não bate marcado. A foto só sai do celular no toque em Ler com IA, e vai só o papel recortado. Foto muito tremida ou muito escura nem é enviada, porque nela a IA inventa número. Precisa da senha do dono.

## v0.107 (PR 107)

- Plantão: na fila dos picos, "Próximo" virou o tempo que falta ("em 25 min", "em 1h25"), em todos os picos que ainda vêm. "Agora" e ✓ continuam. `paintPico()` atualiza a caixa a cada 20 segundos e quando o app volta para a tela.

## v0.106 (PR 106)

- Lembrete ligado chega com o app fechado, sem chave à parte (pedido do dono). Sem nenhum lembrete ligado, o app avisa o servidor para esquecer o celular. Testar aviso manda pelo servidor quando o celular aceita.
- Se o servidor não responde, o app espera 2 minutos para tentar de novo.

## v0.105 (PR 105)

- Em teste, só na tela Desenvolvedor: Datas do quadro pela foto. O celular recorta as datas, a inteligência artificial do servidor lê duas vezes, e o que der dúvida fica vazio. A pessoa confere ao lado do recorte antes de levar para a Dupla. Precisa da senha do dono.
- Ler o quadro pela foto não se perde mais quando há outro cartaz com a palavra "gerente" na foto, nem quando o título Validades é lido junto com Produtos.

## v0.104 (PR 104)

- Avisos com o app fechado para todos, depois do teste do dono no Moto G34 e no iPhone 11. A chave saiu do Desenvolvedor e fica em Configurações › Notificações e lembretes, desligada até a pessoa tocar nela ou ligar um lembrete. Vale para todos os lembretes: pico, tarefas, rota e relatório da hora. Quem desliga a chave não é ligado de novo sozinho.
- Testar aviso, com a chave ligada, manda pelo servidor em 15 segundos.

## v0.102 (PR 102)

- Permissões: a linha do envio fica só com "Enviar erros e uso" e a chave (escolha do dono). A frase sobre o Chrome saiu; os botões Desativar e Conferir já mostram o caminho.

## v0.100 (PR 100)

- Ligar outro celular (`js/ligar.js`, `servidor/ligar.js`), em teste na tela Desenvolvedor. Um celular mostra um código de 6 números, o outro digita, os dois conferem o mesmo número e passam a trocar o que mudou. Quem não liga não manda nada.
- Cada dado leva a hora em que mudou: quando os dois mexem na mesma coisa, vale a mais nova; o resto se soma. Sem internet, guarda e manda depois. Antes de juntar, guarda uma cópia dos dados de cada celular (`ligar:antes`, no mesmo banco das fotos). Se muita coisa some de uma vez, para e pergunta.
- O servidor recebe tudo embaralhado (AES-GCM) com uma chave que só os dois celulares têm. Fotos, aparência e lembretes ficam em cada celular.
- `npm run test:ligar`: dois celulares simulados com o servidor de mentira.

## v0.101 (PR 101)

- O aviso de envio de erros aparece leve: letra pequena em cinza, sem caixa escura (`#toast.leve`). Continua legível nos dois temas.
- Novidades mostra só o que dá para usar no app. Saíram os cartões 0.96, 0.98 e 0.99, e versão sem novidade para quem usa não ganha mais cartão.

## v0.99 (PR 99)

- Envio de erros e uso ligado de padrão, por escolha do dono. A pergunta saiu do Plantão e deu lugar a um aviso curto, uma vez só. Nada sai antes dele, e o envio começa na abertura seguinte. O que vai está escrito por inteiro em Configurações › Permissões, junto da chave de desligar; as Novidades apontam para lá. Quem já tinha tocado em Não enviar continua desligado, também depois de Apagar dados.

## v0.98 (PR 98)

- Dupla com voz no app instalado do iPhone (`js/voz-grava.js`, `voz-micro.js`, `servidor/voz.js`), em teste na tela Desenvolvedor. O app grava depois do toque, corta cada fala no silêncio e o servidor devolve o texto (Whisper, na Cloudflare). O som não é guardado. Sem internet ou sem cota, volta para o microfone do teclado.
- Data mal ouvida aparece como "Faltou a data certa" e não é anotada.
- Desenvolvedor: tudo sobre toques numa caixa só, Uso do app, com Telas, Botões, Sem uso e Equipe.

## v0.97 (PR 97)

- Números de uso (`js/painel.js`): o app pergunta no Plantão e só envia depois de Pode enviar, uma vez por dia. Vão um número sorteado, a versão, o tipo de celular, se está instalado e os erros, sem o texto entre aspas nem números longos. Desliga em Configurações › Permissões, que também apaga o que foi enviado, e em Apagar dados.
- Os totais aparecem na tela Desenvolvedor só com a senha do dono (segredo `SENHA_DONO` na Cloudflare). A senha não fica guardada no celular, só a chave que ela gera.

## v0.96 (PR 96)

- Novidades e o texto da atualização não citam a tela Desenvolvedor nem o que está em teste nela (pedido do dono). O teste confere.

## v0.94 (PR 94)

- `sw.js`: o app abre sempre pela versão guardada. A nova é baixada inteira por trás, conferida, e vale na abertura seguinte.
- Atualizar agora espera a versão nova chegar inteira antes de recarregar. Se o sinal falhar, avisa e continua na atual.
- O tempo para abrir, em Este aparelho, agora conta até a primeira tela estar pronta.

## v0.93 (PR 93)

- Avisos com o app fechado (`js/fechado.js` e `servidor/`), em teste na tela Desenvolvedor e desligados até a pessoa ligar. O app manda só os horários e o tipo; os textos ficam no celular (`plano-avisos`) e o `sw.js` junta os dois quando o aviso chega. Só toca no horário do turno: 7h às 18h ou 18h às 4h.

## v0.92 (PR 92)

- Desenvolvedor vira o lugar dos testes: Telas e Botões começam fechados e há a Dupla com voz (`js/voz.js`), com datas à parte (`plano-de-chao:voz-teste`). A Dupla do app só muda em Levar para a Dupla.

## v0.90 (PR 90)

- Aviso quando o plantão aberto é de outro dia (uma pergunta por dia e uma linha no Plantão). O dia da loja vira às 5h (`diaLoja`), também nas tarefas com horário e na data do plantão novo.
- Carimbo das fotos com nome e data centralizados.
- Segurar uma foto da Lixeira não liga mais a seleção.

## v0.89 (PR 89)

- Fotos: um grupo por plantão (o mais novo aberto), com Baixar e Compartilhar em cada um. Visualizador em tela cheia com o PhotoSwipe 5.4.4 (MIT, pasta `photoswipe/`, carregado só ao abrir a primeira foto), observação por foto, lixeira de 7 dias e miniaturas guardadas em `mini-<id>`.
- Lançar e Rotas: as quantidades não salvas e a rota, lista e tipo abertos ficam em `plano-de-chao:agora` e valem só para o mesmo plantão.
- Uso do app saiu de Configurações e fica na tela Desenvolvedor. Este aparelho mostra 21 dados do celular e do app, com Enviar (`APARELHO1`, sempre com o toque da pessoa).

## v0.88 (PR 88)

- `sw.js`: ao abrir, a página espera a rede por no máximo 1 s (eram 3 s). Se a rede demorar mais, a versão nova pode aparecer só na abertura seguinte.

## v0.87 (PR 87)

- O `app.js` (200 KB) virou a pasta `js/`, com um arquivo por tela. As instruções são as mesmas, sem mudança no que aparece.
- Os arquivos dividem o mesmo escopo e carregam na ordem do `index.html`: `base`, `estado` e `tela` primeiro, `inicio` por último.
- Arquivo novo em `js/` precisa entrar no `index.html`, no `sw.js` e no `app.js`. O teste confere as três listas.
- O `app.js` ficou só para a página antiga guardada no celular não abrir em branco durante a atualização.
- `sw.js`: arquivo com `?v=` abre do que já está guardado no celular, sem esperar a rede. Só a página pergunta à rede primeiro (até 3 s), para achar versão nova. Quem guarda uma versão é o `install`, tudo junto.
- `npm run lint` junta as partes antes de conferir, para achar nome repetido entre arquivos.

## v0.86 (PR 86)

- Visual mais leve: `.card`, `.item-box`, `.badge`, `.peak-queue`, `.quick-list`, `.order-list`, `.news-card`, `.data-counts` e a marca do topo têm linha fina (`--line`) e nenhuma sombra. Contorno de tinta e sombra (`--drop`, `--hard`) ficam no que se toca: botões, caixinhas, seletor de categoria (`.cat-pick`), `.ref-box` e quadradinhos do Plantão. O cartão da data (`.hero`) não mudou.
- Caixas que abrem (Configurações, Editar) ficam lisas com a seta, como as linhas do Menu. Sobre igual.

## v0.85 (PR 85)

- Procurar nova versão: confere a cada 3,5 s por cerca de 10 s e para assim que acha. Uma falha no meio não apaga o resultado bom.
- `.spin` e os botões da câmera do relatório saíram do `corner-shape:squircle`, que deixava os círculos meio quadrados no Chrome.

## v0.84 (PR 84)

- Scanner: a lanterna não acende mais sozinha. A câmera abre sempre com ela apagada e só o botão manda (`acamLuz`). No escuro, sem leitura, o topo mostra "Pouca luz".

## v0.83 (PR 83)
- Scanner do relatório ao vivo, no jeito do leitor de QR do iPhone (vídeo do dono): `scanner.js` e `scanner.css`, fora do `app.js`.
- `OCR.live(area, turno)`: cada quadro nítido vai inteiro para o leitor novo e as horas se juntam (`combine`) até conferir. Hora em dúvida que não chega a 60% do pico não segura a leitura.
- `acharPapel`: caixa do papel numa amostra de 208 px. `OCR.tilt`: ângulo das linhas e o quanto elas aparecem (`rows`); texto em linhas passa de 2, granito fica perto de 1. Os cantos só grudam com `rows` > 1,8, e o papel torto (até 12 graus) é endireitado antes de ler.
- Papel achado e nítido: o quadro congela enquanto é lido; o fundo embaçado é uma cópia de 36 px esticada, sem filtro pesado.
- Papel deitado ou de cabeça para baixo: o quadro seguinte já vai virado. Cinco quadros com letra e sem horas: cai no caminho da foto (`runOcr`).
- Sem o leitor novo (celular antigo ou sem internet na primeira vez), a câmera tira a foto sozinha, como antes.
- Resultado na câmera: Usar preenche a área; Ver as horas volta ao formulário. Papel de outra área ou pico em dúvida volta direto para o formulário.

## v0.82 (PR 82)
- Vem de três vídeos do app instalado num iPhone 11. Cada ponto tem teste em `test-iphone.mjs` (`SO="parte do nome"` roda um só).
- iPhone: Baixar fotos e Salvar no celular (backup) usam `navigator.share` com os arquivos (`folha()`). Lá o `a.download` do app instalado abre uma página por arquivo (WebKit 275288). Não conta como envio de fotos.
- Câmera no iPhone: o vídeo só aparece (`.acam-v.on`) depois de 350 ms sem mudar de tamanho, porque o Safari gira a imagem depois do primeiro quadro.
- `button{color:inherit}`: sem cor própria, o iPhone pinta o botão de azul.
- Aviso (`#toast`) fica no alto quando há janela aberta e some ao trocar de tela ou abrir janela (`somAviso`).
- `.topbar` acima de `.lot-save`; `.ios:has(…:focus)` esconde a barra de baixo com o teclado do iPhone; Sobre tem Voltar no app instalado (`./?go=mais`).
- Leitura do relatório: a barra só anda para a frente, somando as etapas.
- O leitor segue com um núcleo no iPhone de propósito: módulos em paralelo com COOP/COEP vindos do service worker falham no Safari 26 e 27 (WebKit 322883).

## v0.81 (PR 81)
- Câmera do relatório (`autoCam`): nitidez, movimento e a régua `OCR.quality` valem em proporção à luz do papel. Antes, no escuro, a foto automática não saía.
- Lanterna (`torch`) acende sozinha quando o papel está escuro ou o foco não fecha em 1,5 s; o botão do raio manda nela até o app fechar. Aparece só em câmera que tem lanterna.
- Prazo: sem foco perfeito em 2,6 s, sai o quadro mais nítido que passou. "Tirar agora" usa o quadro da câmera, sem `takePhoto`.
- Leitura: primeiro o leitor novo lê a foto inteira de pé, sem preparo. Só prepara (girar, endireitar, recortar) se faltar conferir hora. Foto ruim não abre mais o Tesseract.
- `sw.js` isola a página no Chrome (COOP/COEP) para o leitor usar até 4 núcleos; se não abrir assim, volta para um neste celular.
- Fonte do `ocr/paddle/leitor.js` em `ocr/paddle/fonte/`.

## v0.80 (PR 80)

- Dupla checagem › Passar a limpo: a lista na ordem do quadro, em letra grande, para copiar com a caneta. Vermelho para o que vence no prazo escolhido (o mesmo número da Dupla), azul para o resto. A linha da vez fica em limão e a tela não apaga nessa tela.
- Dupla checagem › Editar lista: mesma caixa de Editar tarefas (`editBox`), com a foto do quadro e a Loja fechada no fim.

## v0.79

A partir desta versão, o nome segue o número da PR (PR 79 = v0.79). `APP_BUILD` continua só subindo, porque é ele que faz o celular achar a versão nova.

- iPhone: câmera das fotos em tela cheia, câmera do relatório sem cobrir os botões, passo a passo de instalação do Safari, ícone da Tela de Início, sem opções que o iPhone não permite. `npm run test:iphone` testa no WebKit, o motor do Safari, e roda em toda PR.
- Dupla checagem sem fundo limão nos itens conferidos; Histórico do mais novo para o mais antigo, com resumo ao tocar; Tarefas sem lápis na linha; Lançar mostra o menos e o Salvar lote só quando há quantidade.
- Avisos e perguntas com um formato só, sem as janelas do navegador.
- Tela Check-list removida. Os dados continuam guardados no celular.
- `uso.js`: contagem de toques e tempo por tela, só no aparelho. Menu, 7 toques no número da versão, abre Desenvolvedor. Enviar uso fica em Configurações.
- `npm run juiz`: mede borda, área de toque, larguras de botão, letra, limão e contraste em 5 aparências. `npm run lint`: Biome.

## v0.88

- Dupla checagem › Editar lista › Loja: mais de uma loja. A loja aberta usa state.checks e state.duplaFora; as outras ficam em state.duplaLojas.outras[nome] = {cats, checks, fora}. Trocar de loja guarda a atual e carrega a outra; Nova loja começa com as listas vazias (mesmas categorias). Nada é apagado, e tudo vai junto no backup.

## v0.87

- Dupla checagem › Editar lista › Ler o quadro pela foto: o leitor (Paddle) devolve palavras com posição; o app pega a coluna de PRODUTOS até ATUALIZADO, separa impresso (preto) do escrito à mão (azul/vermelho, pela cor da tinta no começo da palavra), casa com os itens que já existem e mostra uma lista para conferir. Salvar põe a lista na ordem do quadro; itens fora vão para state.duplaFora com a data e voltam se reaparecerem. Sem lista fixa por loja (padrao-loja.json não tem mais `dupla`).

## v0.86

- Menu: Turno em lista, como na v0.81. Instalar app na largura toda. Sobre: no navegador o botão do fim é Instalar app; no app instalado, Abrir o app.

## v0.85

- Aparência padrão (pedido dele): Carimbo, tema Claro, contraste Automático, cantos Médios, densidade Compacta, animações ligadas. Só vale para o que ainda não foi escolhido; escolhas salvas continuam.

## v0.84

- Barra de baixo de volta ao desenho da v0.81: reta, só com a borda de cima, e o destaque limão dentro da barra (nada passa da borda). A única mudança é a aba aberta: o nome some (diminui e apaga) e o ícone desce para o meio da aba e cresce 1,3x, com transição de 0,22 s. O Menu continua com o Turno em grade de 2 colunas.

## v0.83

- Barra de baixo: sem a bola que saía da barra (ele não gostou). Do PicPay ficou só o jeito da aba aberta: o nome some e o ícone fica no meio, um pouco maior (cresce com transição). O destaque limão volta a ser o bloco dentro da barra (Carimbo) ou a cápsula (Cápsula).

## v0.82

- Barra de baixo: "Mais" vira **Menu** (ícone de três linhas). A aba aberta vira um círculo limão que sobe da barra, sem o nome (o nome fica só para leitor de tela), como no PicPay; nos Cantos Retos é um quadrado, no Cápsula sem a sombra dura. A barra tem cantos grandes em cima.
- Menu: as ferramentas do Turno (Check-list, Dupla checagem, Validades, Relatórios) ficam numa grade de 2 colunas; Registros e App continuam em lista. Textos que diziam "Mais ›" agora dizem "Menu ›".
- Check-list só na versão curta: `padrao-loja.json` ganhou `checklistCurto` (versão própria, `settings.ckCurto`), com cada linha `[curta, ...textos antigos]`. A curta fica no lugar da longa e da curta antiga, com a marcação; o que ele criou continua. O formato antigo `checklists` ([longa, curta]) do arquivo particular passa pelo mesmo caminho. Linhas escritas por ele no doc "checklist" e revisadas no documento de 22/12 (Tostadeira 4D).
- Rotas: a hora do check não aparece mais embaixo do item (a linha não cresce); a hora continua guardada.
- Editar plantão sem "Foto da galeria" (os nomes das áreas abrem a câmera). Relatar problema sem "Copiar texto": Enviar no WhatsApp na largura toda.
- Dados e backup › Neste celular: itens de rota e itens de check-list contados separados; o espaço usado vai na frase de baixo. O backup recebido também separa.
- Sem o realce azul do Chrome ao tocar (app e Sobre) e sem o menu de link ao segurar "Abrir o app" e "Sobre o app". A barra do topo do Sobre usa a cor do fundo (#F2F0E9 / #111110).

## v0.81

- Tempos de validade editáveis: `state.validadesMinhas` guarda o que ele muda (`itens` por rota|item, `produtos` por nome, em horas), à parte do padrão da loja, e vale antes dele em `vOf` e na tela Validades. Vazio num item = sem validade. Salvar com "?" confirma o tempo. Renomear leva o tempo junto. O backup traz esses tempos no merge (os do aparelho ganham).
- Editar rotas: a janela do item vira "Editar item" com Nome e Validade (fora do Check-list). Validades: tocar no produto abre o tempo para mudar.

## v0.80

- Câmera automática do relatório: o movimento passa a ser medido em blocos de 8x8 de uma amostra de 144 px de largura (média de blocos), que não confunde o tremor da mão e o serrilhado das letras com movimento. Antes, a amostra de 96x72 sem média fazia o "parado" quase nunca ficar baixo no Moto G34 (no vídeo dele, 13 s com o papel nítido sem disparar).
- Disparo: nitidez perto do pico dos últimos 2 s, pouco movimento e dois quadros seguidos; então o miolo do quadro (a moldura) passa pela mesma régua de foco do leitor (`OCR.quality`: sharp ≥ 0,22 e texto ≥ 0,2). Quadros do vídeo dele: em foco 0,38-0,42 / 0,42-0,48; desfocados 0,12-0,17 / 0,08-0,14. Enquanto não passa, a tela diz "Focando…".
- A foto automática é o próprio quadro conferido (sem `takePhoto`, que levava uns 3 s no Moto G34). A câmera pede 2560x1440 (o celular escolhe o mais perto). "Tirar agora" continua usando `takePhoto`.
- Teste com câmera de mentira no tamanho do celular (a foto do relatório Delivery com o tremor medido no vídeo): dispara 0,06 s depois de o foco travar; antes, 4,8 s. Leitura em fotos com o papel a 45% do tamanho: 8/8 picos e 75/75 horas.
- Barra de progresso e contador N/M mudam no mesmo toque ao marcar um item.
- Validades de 2h ou menos nas rotas: sem a linha inteira em limão (`is-hot` saiu). Limão fica só no botão principal e no que acontece agora.
- Linha marcada na primeira ou última posição não passa da borda arredondada: `.item-box{overflow:clip}`.
- Sobre: fundo #F2F0E9 / #111110 como o app, nome sem limão no escuro e sem seleção de texto.

## v0.79

- Padrão da loja: `padrao-loja.json` (validades das rotas, check-lists curtos e Preventivas) entra sozinho na primeira abertura, uma vez por versão do padrão (`versao`), sem apagar nem renomear itens do usuário. A importação por arquivo continua aceitando o mesmo formato, e o seletor de arquivo aceita qualquer arquivo (o conteúdo é conferido).
- Toque: a linha inteira marca o item em Rotas, Check-list e Tarefas (renomear fica em Editar). Marcar e somar no Lançar mudam a linha na hora; salvar e redesenhar o resto vêm logo depois. Na mesma tela, o redesenho troca só o que mudou.
- Cores: no tema escuro, títulos, "Trocar · N", "Atualizado" e ícones do Mais seguem o claro (cor do texto). Limão só no botão principal, aba atual e no que acontece agora.
- Cantos: fundo único (o dos Médios) para todos; Retos e Redondos cobrem as mesmas peças dos Médios; formato squircle só nos Médios.
- Densidade Compacta: botões, campos, linhas, caixas e espaços encolhem juntos, toque mínimo de 40px.
- Procurar nova versão: botão na largura toda, fica procurando 3,5 s e não aceita toques repetidos; também pede ao service worker para conferir.
- Botão de tema: ícones sol/lua definidos antes do primeiro desenho.
- Histórico abre pela linha; Salvar rodada e Testar aviso na largura toda; Novidades em tópicos e com a aba Mais acesa; ajustes em Backup, Relatórios e Dupla.

## v0.78

- Aviso vermelho: 7 dias para todas as listas da Dupla checagem (a câmara de resfriados tinha 3), para dar tempo de trocar com outra loja.
- Avisos por turno: o Plantão Diurno usa só a lista "Diurno" de Tarefas e o Noturno só a "Noturno" (antes o Diurno usava a do Noturno quando não tinha a sua). Na primeira abertura, o app cria a lista que faltar, na ordem da rotina: Diurno = rota de validades, check-list, estocagem; Noturno = rota de validades, estocagem, ambientar pães (se necessário), atualizar tabela chart, relatório de tempos. Lista que já existe não é tocada.
- Aviso "Check-list" leva para a tela Check-list; "Estocagem" leva para a rota com "estocagem" no nome, se houver, e some quando ela for feita.
- Arquivo particular: os check-lists curtos entram como itens novos ao lado dos itens dele (nada é renomeado nem apagado; importar de novo não repete).
- Leitura por foto: tocar no nome da área abre a câmera do próprio app (getUserMedia), com uma moldura na tela. A cada 120 ms o app compara o quadro com o anterior (movimento) e mede a nitidez no centro; com 5 quadros seguidos parados e nítidos (cerca de 0,6 s), tira a foto sozinho (ImageCapture.takePhoto em resolução cheia, ou o quadro do vídeo) e manda para o leitor. Tem Tirar agora e Cancelar. Sem câmera no navegador, abre a câmera do celular como antes.
- Cantos: o fundo do item marcado tem o canto da caixa menos o recuo da linha, nos três estilos de canto (Médios com squircle 29 px, sem squircle 18 px; Retos 2 px; Redondos 20 px).

## v0.77

- Avisos no Plantão, embaixo dos quadradinhos Lançar, Tarefas e Rotas. Vermelho: item da Dupla checagem que vence em até 7 dias (3 na câmara de resfriados); toca e abre a Dupla. Amarelo: a rotina do turno, na ordem da lista de Tarefas com o nome do turno (Noturno ou Diurno). Rota da hora e relatório voltam 1 h depois da última vez; desperdício, 2 h. Mostra 2 amarelos e o resto em "Ver mais". Some quando a tarefa é feita em qualquer tela; a lista se atualiza sozinha a cada 20 s e ao voltar para o app. Sem nada pendente, não aparece nada.
- Lembretes: não avisam a rota da hora nem o relatório quando já foram feitos nos últimos 50 min. Copiar o relatório também conta como enviado. Rodada salva com item faltando não conta como rota feita.
- Arquivo particular: um arquivo `plano-de-chao-particular` importado pelo mesmo botão "Restaurar backup". Ele traz material da rede que não pode ir para o repositório público, por isso o app publicado não tem nenhum desses dados: validades por item de rota, produtos com menos de 24 h, versões curtas dos check-lists (o texto completo fica guardado no item) e a categoria Preventivas em Tarefas. Importar de novo troca os tempos e não repete tarefas. Antes de aplicar, o app guarda uma cópia dos dados no próprio celular.
- Validades ao lado do item nas rotas (uma linha por item, tempo em negrito numa coluna fixa, "?" no que ainda falta confirmar); o que dura 2 h ou menos fica em destaque. Mais › Validades lista os produtos por faixa de tempo (até 1 h, 2 h, 4 a 6 h, 8 a 23 h).
- Leitura por foto: o número com "?" é um botão. Ele abre a foto (arrastável, em tamanho dobrado), o campo com o número lido e Confirmar. O número corrigido conta como conferido e o pico é refeito.
- Rolar a tela com o teclado aberto fecha o teclado e o cursor (evita a lupa do Android).
- Restaurar backup em celular novo traz as datas da Dupla checagem para itens que estavam sem data.
- Cantos estilo iPhone (squircle) onde o navegador suporta `corner-shape`.
- Listas (Rotas, Check-list, Lançar, Tarefas, Dupla checagem): item marcado não fica mais riscado nem cinza; o nome aparece normal e o fundo verde mostra o que está feito.
- Leitura por foto: as horas do resultado aparecem numa linha só, de 7 horas, com o pico no centro (3 antes e 3 depois). As vizinhas podem ser de fora do turno, só para mostrar; o pico continua sendo escolhido dentro do turno. Hora que não saiu na foto aparece com —.

## v0.76

- Leitor novo: a foto do relatório é lida primeiro pelo PaddleOCR (modelo PP-OCRv6 tiny, rodando no próprio celular, num Worker, em `ocr/paddle/`). Quando todas as horas do plantão conferem (Vendas ÷ TM, ou SN# = G/C × AVG# no MFY), a leitura termina ali. Se alguma hora fica em dúvida, o leitor anterior (Tesseract) lê a mesma foto na mesma posição e os dois votam. Se o leitor novo não abrir, o anterior lê sozinho, como antes.
- Leitores no Wi-Fi: alguns segundos depois de abrir o app, com Wi-Fi e sem economia de dados, os arquivos dos dois leitores (cerca de 14 MB) são baixados uma vez para o aparelho.
- Botões: em todas as telas, botões lado a lado têm a mesma largura e preenchem a linha (`.button-row` virou grade de colunas iguais); botão sozinho vai na largura toda (Foto da galeria, Ver histórico, Limpar tempos, Testar vibração). Barra Baixar | Compartilhar | Foto com ícone em cima, como no Tudo feito. Botões ao lado de um texto, ou no título da seção, continuam como estavam.

## v0.75

- Editar plantão: os nomes Cozinha, Balcão, Delivery e Drive viraram os botões que abrem a câmera para ler o relatório. A grade "Ler relatório por foto" saiu, e o resultado aparece logo embaixo da linha da área.
- Foto ruim: antes de ler, o app mede o foco das letras e o tamanho do relatório na foto. Se a foto saiu tremida ou de longe, avisa na hora com uma dica e os botões "Tirar outra" e "Ler assim mesmo". Quando a leitura sai fraca, diz o motivo provável (tremida, escura ou de longe).
- Papel de outra área: o cabeçalho do relatório de vendas (POS:DLV, POS:DT, POS:TODOS) é lido junto. Se o papel é de outra área, o app avisa e oferece "Usar no Delivery" (por exemplo) ou na área tocada. Os 4 botões continuam; nada é trocado sozinho.
- Galeria: "Foto da galeria", embaixo da tabela, lê uma foto já tirada e pergunta de qual área ela é.
- Leitor no Wi-Fi: alguns segundos depois de abrir o app, com Wi-Fi e sem economia de dados, os arquivos do leitor (cerca de 7 MB) são baixados uma vez para o aparelho.
- Testado e não levado: endireitar a folha com o Scanic piorou a leitura nas fotos tiradas de lado (o leitor atual já endireita a inclinação e recorta a tabela).

## v0.74

- Fotos: ao desmarcar a última foto selecionada, ou tocar em "Desmarcar todas", a tela sai da seleção e volta ao normal (antes ficava em "0 selecionadas").
- Fotos: "Marcar todas" e "Cancelar" agora ficam lado a lado, com espaço abaixo de "Envios de fotos" e no mesmo formato da fileira "Selecionar | Apagar todas".
- Plantão sem turno aberto: "Ver histórico" ganhou espaço e fica centralizado abaixo de "Iniciar plantão" (antes encostava na sombra do botão).

## v0.73

- Fotos: segurar o dedo numa foto não abre mais o menu do navegador (Copiar/Baixar/Compartilhar imagem). Agora entra no modo de seleção com a foto marcada.
- Botão "Selecionar" ao lado de "Apagar todas". Na seleção, cada toque marca ou desmarca, em cima ficam "Marcar todas" e "Cancelar", e embaixo uma barra fixa com o número de fotos e Baixar | Compartilhar | Apagar.
- A hora da foto fica em cima, à esquerda, na altura da lixeira; embaixo só o nome.

## v0.72

- Leitura por foto mais precisa e mais rápida: dois leitores trabalham juntos, cada um com uma versão da foto (tinta normal suave e tinta fina; se faltar conferir alguma hora, mais duas versões), e em cada hora fica o número conferido pela conta do relatório (Vendas ÷ TM = TCs; produtos = G/C × média) ou o que mais leituras viram. O app também adivinha de primeira se a foto está deitada ou de cabeça para baixo.
- Conserta hora lida fora de ordem, número grudado em letra, TM lido errado e G/C apagado no relatório MFY.
- Botões "Ler relatório por foto" abrem a câmera direto. Horas que não deu para conferir aparecem com "?".
- Teste com 20 fotos (os 4 relatórios em fotos boas, escuras, borradas, tortas e com sombra), nos dois plantões: pico certo em 40 de 40 (eram 28), números certos em 352 de 375 (eram 246), tempo médio 2,1 s (era 3,3 s).

## v0.71

- Editar plantão: turno Diurno (07–17) ou Noturno (18–04) e "Ler relatório por foto" por área. O leitor (tesseract.js, pasta ocr/, baixado só no primeiro uso e guardado para funcionar sem internet) lê o relatório de tempos MFY (Cozinha: pico pelos produtos SN#) ou o de vendas por hora (Balcão, Delivery, Drive: pico pelos TCs) e acha o pico só nas horas do plantão.
- Pessoas por área calculadas pela tabela de projeção de cada área, arredondando para cima. Tabelas editáveis em Configurações › Pessoas por área.

## v0.70

- Campo de texto em foco: contorno por dentro da caixa, sem invadir os botões ao lado (Lançar).

## v0.69

- Dados e backup: "Excluídos nos últimos 7 dias" aparece sempre, com aviso quando está vazio (antes só aparecia depois de excluir algo).

## v0.68

- Mais › Novidades: linha do tempo com as principais mudanças de cada versão. A cada versão com mudança visível, entra um cartão novo no topo (o teste confere).

## v0.67

- Plantão: GCs, Produtos e Pessoas aceitam só números, até 4 dígitos.

## v0.66

- Botão do canto de cima à direita agora troca o tema na hora: sol no claro, lua no escuro. Configurações continua em Mais.

## v0.65

- Sobre: "Abrir o app" leva sempre para o Plantão (antes voltava para a última tela aberta, como Mais).
- Mais: Fotos passa de Turno para Registros, junto do Histórico.

## v0.64

- Relatórios: no Delivery os dois-pontos aparecem já no primeiro número (4 → 0:04, 41 → 0:41, 418 → 4:18).

## v0.63

- Tarefas: a linha atrasada (vermelha) ocupa a mesma largura e tem os mesmos cantos da linha feita (verde).
- Relatórios: a caixinha "Incluir no relatório" fica na direita, como nas listas.

## v0.62

- Lançar: "Salvar lote" fica fixo embaixo e mostra quantos produtos vão no lote.
- Tarefas atrasadas em destaque na tela Tarefas; o quadradinho Tarefas do Plantão diz quantas estão atrasadas.
- Quadradinho Lançar sem nada lançado mostra "—" e "Nada ainda".
- Fotos: botões na ordem Baixar | Compartilhar | Câmera | Galeria.
- Excluir plantão no Histórico tem Desfazer; plantões, tarefas e itens de rota excluídos ficam 7 dias em Mais › Dados e backup › "Excluídos nos últimos 7 dias", com Restaurar.
- Relatórios: Delivery abre o teclado de números e põe os dois-pontos sozinho (418 vira 4:18).
- Resumo da operação vazio mostra o botão "Preencher picos" no lugar da tabela de traços.

## v0.61

- Plantão: a linha "Agora" (pico acontecendo) em limão sem o contorno preto grosso.
- Relatórios: botão "Limpar tempos" apaga só os tempos (MFY, OEPE, R2P, Delivery, Pronto), com Desfazer; seções marcadas e Informações ficam.
- Sobre: blocos surgem ao descer (só com Animações ligadas), "Abrir o app" no final, textos mais curtos e o aviso de backup em destaque dentro de "Seus dados".

## v0.60

- Plantão: a linha do pico "Próximo" fica em limão, sem o bloco preto na esquerda. Quadradinhos na ordem Lançar | Tarefas | Rotas, com nome, número e "Faltam", brancos com sombra como os outros botões.
- Tema claro sem o verde escuro: o que era verde nas letras fica preto (app em preto, branco e limão).
- Sem o quadradinho limão depois do título das telas e sem o aviso "Salvo neste aparelho" no topo.
- Lançar: resumo e lotes num quadro só, com caixinha por produto (marca todas as unidades daquele produto no plantão; se entrar mais, volta a faltar). Saíram "Todos os lotes" e "Falta lançar". Linhas de produto mais baixas. "Outro produto" abre uma linha nova sempre que a última é usada.
- Lançar, Rotas e Tarefas: botões na ordem Baixar | Compartilhar | Foto.
- Editar (Lançar, Rotas e Tarefas): categoria escolhida no topo com o mesmo menu da tela, um campo de nome que vai abrindo outro, listas de itens e de categorias fechadas, toque no nome para renomear ou excluir (sem lápis e lixeira).
- Relatórios: sem o botão Salvar relatório; o que é digitado fica salvo sozinho.
- Cantos Retos e Redondos voltam a valer na tela Mais (e em outros cartões que usavam o canto padrão).

## v0.59

- Aparência: dois estilos, Carimbo (padrão) e Cápsula. O Clássico saiu; quem usava passa para o Carimbo. Estilo e Tema ficam em cima e o resto em "Mais ajustes".
- Cantos suaves (cartões de 22 px, fundo #F2F0E9) quando Cantos = Médios. Retos e Redondos continuam.
- Caixinha de marcar no lado direito em Rotas, Check-list, Tarefas e lotes; o lápis da tarefa fica antes do nome.
- Dupla checagem sem caixinha: data válida (dd/mm/aa) marca o item e pula para o próximo, com Desfazer.
- Carimbo das fotos novo: cartão escuro no meio de baixo, área em branco e data/hora em limão.
- Compartilhar: se o Android recusar a parte com legenda, manda só as fotos e copia a legenda.
- Fotos: contagem e tamanho no filtro "Mostrando". Ordenar sem a frase de ajuda, com o acabamento das caixas.
- Plantão: linha "Agora" em limão. Categorias para marcar no mesmo molde em todas as telas.
- Mais cor (limão e verde) em títulos, números e ícones. Pontinho no Mais quando o backup está atrasado.
- Letras de no mínimo 13 px; botão Ordenar e aviso de backup com 44 px; sem seleção de texto fora dos campos.

## v0.58

- Papel: a sombra dura passou a ser contínua (camadas de 1 px até 4 px), ligando a caixa à sombra em 45°. Antes, no canto de baixo à esquerda, a curva da caixa e a curva da sombra formavam um "coração". Vale para caixas (`--drop`), botões (`--hard`), logo do topo e o cartão do Sobre.
- Aparência › Estilo agora tem três opções: **Carimbo** (padrão, `settings.skin` `'papel'`), **Cápsula** (`'capsula'`) e **Clássico** (`'classico'`). Carimbo e Cápsula usam a mesma pele Papel (`html[data-skin=papel]`: cores, fonte, cartões e sombra); o `applyTheme` põe `data-kit=carimbo|capsula` e o `papel.css` muda só as peças. Cada estilo é puro, sem misturar peças (pedido dele). Prévias em `feedback/identidade-papel/v58-tres-estilos-*.png`.
  - Carimbo: caixinha quadrada com contorno e sombra, limão com ✓ de tinta quando marcada; chave retangular; filtros, seletores e botões com sombra de 2 px; o que está escolhido ou marcado afunda (sem sombra, deslocado 2 px; na caixinha com `translate`, para somar com a animação do toque). Campos com contorno de 2 px. Aviso de Desfazer em tinta com o botão limão.
  - Cápsula: caixinha redonda, chave de cápsula, botões e filtros em cápsula, seletores num trilho com o escolhido em destaque, campos preenchidos, aba ativa com cápsula limão no ícone.
  - A cor do contorno das peças é `--box` (tinta no claro, cinza claro no escuro, sempre 3:1 ou mais sobre o fundo).
- Sobre o app segue o Estilo (Carimbo, Cápsula ou Clássico), o Tema (Automático, Claro ou Escuro) e a Cor do app do Clássico. `sobre.js` lê os ajustes salvos (`plano-de-chao:data:v6`) antes de desenhar a página. As cores de `TONS` em `sobre.js` precisam ficar iguais às de `TONES` no `app.js` (o teste confere).
- Sem zoom: `maximum-scale=1, user-scalable=no` no app e no Sobre, e `touch-action:manipulation` para o toque duplo. Quem precisar de zoom ainda pode ligar "Forçar zoom" na acessibilidade do Android.
- Correção: no Papel com tema Claro (ou Automático com o celular no claro), o verde e o cinza de texto vinham do Clássico (`#08703f`/`#55655d`). Agora são os do Papel (`#3F6E0E`/`#5E5C55`).

## v0.57

- Papel: a faixa da lateral esquerda saiu. Cartões, listas, caixa de categoria, aviso da Dupla, selos do Backup, data do plantão, fila de picos e painel Tudo feito têm a mesma sombra dura embaixo e à direita, como o quadro limão do logo (`--drop: 4px 4px 0 var(--stripe)`: Tinta no claro, cinza no escuro, mais forte no contraste aumentado). Sobre igual. O Clássico continua como era.
- Papel: a lista da tela Mais tinha um traço duplo nas laterais (cada item ganhava contorno próprio dentro do grupo). Agora o grupo tem um contorno só, com sombra, e linhas finas entre os itens.

## v0.56

- Identidade Papel completa: o estilo Papel é o padrão para todo mundo (quem já usava passa para ele também). O visual verde antigo continua em Configurações › Aparência › Estilo › **Clássico** (`settings.skin='classico'`; o valor antigo `atual` vira Papel).
- Ícone novo (Papel, fundo claro, último quadro em limão com sombra dura) no app, nos atalhos, no ícone da aba e na tela de abertura (`background_color`/`theme_color` #FBFAF7). No Android o ícone da tela inicial troca quando o Chrome atualiza o app (pode levar até um dia; reinstalar troca na hora).
- Ícone pequeno das notificações (`icons/badge-96.png`), só o desenho em branco, como o Android pede.
- Página Sobre no Papel (claro e escuro).
- Foco do teclado com contorno de 2,5 px em Tinta em todas as telas do Papel.

## v0.55

- Dupla checagem: Limpar (datas e ✓ da lista, com Desfazer) ao lado de Marcar todos; o cartão Nova checagem saiu.
- Faixa na cor do app (muda com Cor do app e tema) por trás da lateral esquerda dos cartões e listas, sumindo nos cantos (também no Sobre, no lugar da faixa de cima).
- Estilo Papel (opcional): Configurações › Aparência › Estilo › Papel. Fundo de papel, contorno de tinta, limão só no botão principal e na aba ativa, cores cheias só para status (amarelo = atenção, coral = vencido). Claro, escuro e contraste aumentado. Fica em `papel.css`, ligado por `html[data-skin=papel]` (`settings.skin`); no Papel a Cor do app não aparece. O estilo Atual não muda.

## v0.54

- Dupla checagem: cartão Nova checagem com Limpar datas (apaga datas e ✓ da lista, mantém os itens, com Desfazer). As datas continuam salvas entre os dias.
- Plantão: linha do próximo pico destacada (barra verde e hora maior).
- Ajustes finos visuais: texto das listas no mesmo tamanho, linhas em destaque alinhadas, Dupla checagem com caixinha de 44 px.
- Resumo da operação com rótulos curtos (Pico, GCs, Prod., Pess.).
- Tarefas sem repetir o nome da lista embaixo de cada tarefa.
- Sem botão Voltar no topo (o voltar do Android e a aba Mais já fazem isso); Relatórios acende a aba Mais.
- Fotos com o menu de categorias padrão; Histórico com selo "ativo" e "Aberto às".
- Backup com os avisos lado a lado; Relatórios com o período do mês numa linha própria e o botão Salvar G.P. e G.A. à direita.
- Toques de 44 px em Resumo do Lançar, Ordenar, Incluir no relatório, Proteger agora e datas; botão fechar com ícone.

## v0.53

Dupla checagem (pedido de 18/12):

- **Desfazer**: ao marcar ou desmarcar um item aparece "Marcado: nome" com o botão Desfazer por 6 segundos.
- **Buscar item**: campo acima da lista, filtra enquanto digita, sem diferenciar maiúscula nem acento. Mostra "2 de 4 itens". Trocar de lista limpa a busca.
- **Marcar todos**: marca só os itens que aparecem (com a busca, só os achados). Com todos marcados o botão vira "Desmarcar todos". Também tem Desfazer.

## v0.27

- **Lembrete do relatório** de hora em hora em Configurações › Lembretes, no minuto escolhido (:00, :05…). Tocar na notificação abre Relatórios.
- **Atualizações** em Configurações: mostra a versão (agora no formato v0.27), procura versão nova sozinho ao abrir o app e com o botão Procurar. Quando tem versão nova, mostra o que muda e o botão "Atualizar agora". Quando está em dia, mostra "✓ Você está na versão mais recente".
- Bolinha amarela no Mais quando há atualização.
- A cada versão, as novidades ficam em `notes` no `version.json`, e `APP_BUILD` no app.js acompanha o número do cache.

## v0.28

- **Padrão novo para quem instala do zero**: as categorias e itens de Rotas (incluindo os Check-lists), os presets do Lançar e as tarefas vêm iguais ao backup do Vinicius de 17/12, na mesma ordem (`userDefaults` em `seed-data.js`).
- Quem já usa o app não muda nada: o padrão só entra quando o aparelho não tem dados salvos.

## Testes

- `npm test`: confere os arquivos (versões, cache, textos e regras básicas).
- `npm run test:e2e`: abre o app num navegador do tamanho do Moto G34 (360 x 780) e usa as telas como o coordenador. Ele inicia o plantão, marca rotas, usa Limpar e Desfazer, lança quantidades, edita categorias, renomeia, preenche relatórios, restaura um backup com defeito e testa dados danificados. Precisa do Playwright (`npm install` e depois `npx playwright install chromium`).
- No GitHub, os dois rodam sozinhos em cada PR (aba Actions). Um PR com X vermelho tem algo quebrado.

## v0.36

Etapa 6 do roteiro (ux-copy). Revisão dos textos que aparecem na tela:

- "Preset" virou "produto" em tudo que aparece: Salvar produtos, Produtos salvos, Excluir produto, "3 produtos salvos".
- Avisos dizem o que aconteceu e o que fazer:
  - "Este arquivo não é um backup do Plano de Chão."
  - "Celular sem espaço. Faça um backup e apague fotos antigas em Mais › Fotos."
  - "Coloque a quantidade de pelo menos um produto."
  - "Foto muito grande (mais de 40 MB). Escolha outra."
  - "Para instalar, abra o menu ⋮ do Chrome e toque em Instalar app."
- Erro ao compartilhar fotos não mostra mais o nome técnico do erro.
- Compartilhar relatório: antes aparecia "Mensagem pronta para compartilhar" mesmo quando você cancelava. Agora não aparece nada no compartilhar; e, sem compartilhar, aparece "Relatório copiado. Cole no WhatsApp."
- Telas vazias com instrução: Histórico ("Os plantões que você abrir aparecem aqui."), Dupla ("Adicione itens em Editar lista, abaixo.") e Lançar sem produtos.
- Agora: "s/ dash" virou "sem dash".

## v0.35

Etapa 5 do roteiro (design-system + simplify):

- styles.css reorganizado: os blocos que cada versão empilhava por cima da anterior viraram uma regra só por elemento, com uma regra por linha (527 linhas). Saíram 64 regras de telas e componentes que não existem mais. O arquivo caiu de 46,6 KB para 38,9 KB.
- Conferido pixel a pixel: 117 capturas (12 telas e o formulário do plantão, em claro, escuro, tons azul e amarelo, cantos retos e redondos, densidade compacta, contraste aumentado e sem animações) ficaram idênticas antes e depois.
- Única mudança visível de propósito: as quantidades do Lançar agora usam a letra de letreiro, como os outros números.

## v0.34

Etapa 4 do roteiro (tech-debt):

- Remover categoria (Rotas, Tarefas, Dupla, Lançar): o aviso diz quantos itens vão junto. Itens só daquela categoria vão para a lixeira interna, e os que têm outra categoria ficam nela. Dá para desfazer. Antes, os itens ficavam escondidos para sempre.
- Código morto removido: 5 funções que ninguém chamava (logPresets, pendLogs, progressRoutes, progressTasks, weekRange) e 4 ações sem botão (use-preset, save-preset, save-check-date, modal-start).
- Salvar relatório usa a mesma função que lê o formulário (antes o código estava copiado duas vezes).
- Ficou para depois: picos que passam da meia-noite contam como encerrados; o Desfazer volta o estado inteiro dos últimos 6 s; o app.js continua em linhas muito longas.

## v0.33

Revisão de bugs e segurança:

- Lançar: o número digitado direto no campo de quantidade agora vale ao salvar o lote (antes só + e − contavam).
- Editar categoria: salvar sem mudar o nome apagava a categoria e todos os itens dela (Lançar e Dupla checagem). Agora nada some, e nome repetido é recusado.
- Nova categoria na Dupla checagem com nome que já existe não zera mais a lista.
- Dupla checagem: o bloco Categorias mostrava as categorias do Lançar; agora mostra as listas da Dupla.
- Restaurar backup ignora itens quebrados (sem id ou sem nome) e chaves perigosas do arquivo.
- Se os dados salvos estiverem danificados, o app guarda uma cópia antes de começar do zero.
- Nome de categoria no painel Agora passa por escape de HTML.
- Lembrete de pico das 00h agora avisa às 23:50.
- O arquivo version.json não é mais guardado no cache a cada verificação.

## v0.32

- Letra de letreiro (Barlow Condensed, licença OFL, guardada em fonts/ para funcionar offline) nos títulos das telas e nos números: data do plantão, Semana −1, Agora, quantidades.
- Cartão do plantão como comanda: Semana −1 separada por linha picotada.
- Rótulos pequenos sem MAIÚSCULAS.

## v0.31

- Botão Mais da barra de baixo com três pontinhos.
- Configurações (dentro de Mais) com o ícone de engrenagem.

## v0.30

Melhorias de design (itens 1 a 8 da crítica):

- Plantão: painel Agora logo abaixo do cartão do plantão; aviso de backup em uma linha.
- Rotas e Check-list: categoria escolhida numa caixa que abre e fecha; barra de foto mais fina.
- Limpar fica no cabeçalho das Rodadas, longe do botão Foto.
- Um só estilo de selecionado (verde cheio) nos filtros.
- Títulos das telas com a mesma altura.
- Nomes todos em maiúsculas aparecem em letra normal; textos longos sem negrito.
- Resumo do Lançar com seletor menor.
- Relatórios: cada bloco abre e fecha, com "Incluir no relatório" dentro.

## v0.29

- **Acessibilidade** (revisão com axe-core em todas as telas, claro e escuro, a 360 px): zero problemas depois das correções.
  - Contraste: verde e texto cinza mais escuros no modo claro; tons laranja e amarelo do modo claro ajustados para passar de 4,5:1.
  - Leitor de tela: filtros anunciados como grupo com o botão selecionado; campo de quantidade, caixinhas das tarefas e seletor de fotos com nome.
  - Toque: nomes dos itens e caixinhas um pouco maiores.

## v0.37

Correção pedida no uso: com as animações ligadas, a tela inteira piscava a cada toque (marcar item, + e − do Lançar).

- A animação de entrada agora roda só quando você troca de tela, não quando a mesma tela se atualiza.
- A caixa Editar anima só no momento em que você abre, e não de novo a cada toque dentro dela.
- Teste novo de uso confere que marcar e tocar em + não repetem a animação.

## v0.38

Velocidade, medida com o Lighthouse num celular simulado (processador 4 vezes mais lento, como um celular intermediário):

- Na primeira abertura, o app montava as listas iniciais comparando os mesmos nomes milhares de vezes. Agora ele guarda cada nome já normalizado e reaproveita.
- Tempo de travamento na abertura (TBT): de cerca de 314 ms para cerca de 23 ms. Nota de desempenho: de 92 para 100 (média de 3 medições).
- As listas criadas são idênticas às de antes (conferido comparando o resultado das duas versões).
- Marcar, tocar em + e trocar de tela já respondiam em menos de 20 ms e não mudaram.

## v0.39

Auditoria de uso (ux-ui-audit) medida em 360 x 780, modo claro e escuro, nas 12 telas:

- Marcar item em Rotas, Check-list e Tarefas: a área de toque era só a caixinha de 28 x 28 px. Agora é 44 x 44 px (o mínimo recomendado para dedo), sem mudar o visual.
- Textos de 9,3 px a 11,2 px no Plantão e na barra de baixo ("faltam", cabeçalho do Resumo da operação, nomes dos quadradinhos, nomes da barra) subiram para 11,5 a 12 px.
- Caixinhas de categoria nas caixas Editar: 35 px de altura passaram para 44 px.
- "Novidades desta versão" tinha 16 px de altura para tocar; agora tem 40 px.
- "Pular para o conteúdo" (só aparece com teclado) tinha contraste 1,93:1 no modo escuro; agora usa as cores do texto e do fundo.

## v0.40

Missão principal, pedida no grupo ROTA: um bloco no Plantão, logo abaixo do Agora, com o que precisa sair em todo turno.

- Itens padrão: Dupla checagem estoque seco, Quadros de validade, Dupla checagem câmaras e Check-list bebidas. Contador "2 de 4" no topo.
- Marcar vale só para o plantão aberto: um plantão novo começa zerado.
- "Abrir ›" leva direto para a lista do item (Dupla checagem na lista certa, Check-list em Bebidas).
- Marca sozinho quando a lista ligada termina: Check-list bebidas com todos os itens marcados no plantão; Dupla checagem com todos os itens marcados como conferidos. Aparece "Lista concluída".
- "Quadros de validade" não tem lista ligada e é marcado à mão.
- "Editar missão": renomear, adicionar e remover (com Desfazer).
- Quem já usa o app recebe os 4 itens padrão uma vez; o backup passa a levar a missão.

## v0.41

- **Quadro de missão principal retirado** do Plantão, a pedido. Quem usou a v0.40 não perde nada: os itens continuam guardados e o backup ainda os leva.

Falhas que aconteciam sem aviso (cada uma reproduzida num teste que falhava antes):

- **Compartilhar fotos**: se uma foto tinha sumido do armazenamento do celular, ela era pulada sem aviso e mesmo assim ficava marcada como enviada (✓). Agora só as que foram de verdade ganham ✓, e o aviso diz quantas não foram encontradas. O mesmo aviso aparece em Baixar.
- **Compartilhar relatório**: se o compartilhar falhava (sem ser cancelamento), nada acontecia. Agora o texto é copiado e o aviso manda colar no WhatsApp.
- **Foto sem espaço**: quando o celular não tinha espaço para a foto, ela era guardada junto com os dados do app; isso enchia o armazenamento e os próximos salvamentos (checks, lotes) podiam falhar. Agora o app avisa "Celular sem espaço para fotos" e não guarda a foto, mantendo o resto salvando normalmente.

## v0.42

- **↕ Ordenar em Tarefas**, igual Rotas e Check-list: setas ↑↓ para mudar a ordem das categorias e das tarefas da categoria aberta. Toque em Pronto para voltar à lista.

## v0.43

Revisão de vibração e animações:

- **Por que não vibrava**: o pulso de 40 ms era curto demais para o motor de muitos celulares, e o Chrome no Android não vibra com o celular no modo silencioso. Agora o toque ao marcar tem 60 ms e o + e − do Lançar dão um toque leve de 30 ms.
- **Lembretes**: o app tentava vibrar sozinho na hora do lembrete, o que o Chrome bloqueia quando ninguém tocou na tela. Agora a vibração vai junto com o aviso do Android.
- **Configurações**: novo liga/desliga **Vibração** e botão **Testar vibração**, que diz o que conferir se não sentir nada.
- **Troca de tela** com animações ligadas: de cerca de 0,5 s para 0,33 s no total.

## v0.44

Comparação com apps de checklist (itens 1 e 4 escolhidos):

- **Lista completa**: quando todos os itens de uma rota, check-list ou categoria de tarefas são marcados, aparece "✓ Tudo feito em …" com os botões Foto e Compartilhar. Some se desmarcar algum.
- **↕ Ordenar** agora fica na mesma linha da barra de progresso em Rotas, Check-list e Tarefas, sem gastar uma linha só para ele. Tarefas também mostra o nome da categoria na barra.

## v0.45

- **Ordenar arrastando**, no jeito do Spotify: no ↕ Ordenar de Rotas, Check-list e Tarefas, cada linha tem uma alça ≡ à direita. Segure e arraste: a linha sobe acima das outras, as vizinhas abrem espaço e o celular dá um toque leve a cada troca de posição. Perto do topo ou do fim da tela, a lista rola sozinha. As setas ↑↓ saíram; no teclado, as setas continuam movendo pela alça.

## v0.46

Itens marcados no plano "de PWA a app de verdade":

- **Hora em cada check**: rotas e check-lists mostram "✓ 14:32" no item marcado, e tarefas mostram a hora em que foram feitas.
- **Tarefas com horário e rodadas**: na edição da tarefa, o campo **Horários** aceita "10:00, 15:00". Cada horário vira uma linha ("1ª rodada · 10:00"), a linha atrasada fica marcada e o painel Agora conta as atrasadas. Lembrete opcional "Tarefas com horário" em Configurações.
- **Atalhos no ícone**: segurar o ícone mostra Foto (abre a câmera), Rotas e Lançar.
- **Receber fotos da galeria**: o app instalado aparece no Compartilhar do Android; escolha onde guardar (Geral, uma rota, uma tarefa ou um produto).
- **Envios de fotos**: em Fotos, a caixa "Envios de fotos" lista os últimos envios com **Reenviar** e **Baixar**.
- **Dados protegidos**: Dados e backup diz se o Chrome aprovou guardar os dados de vez. O aviso de backup agora salva com 1 toque.
- **Registro de erros**: erros do app ficam guardados no celular (os 20 últimos) e vão junto no Relatar problema.
- **Correções**: pico que passa da meia-noite não aparece mais como encerrado; Desfazer não apaga o que você mudou depois; itens de uma categoria excluída voltam em "Sem categoria".
- **Página de apresentação**: sobre.html, aberta por Configurações › Sobre o app.

## v0.47

Correções pedidas pelos prints de 18/12:

- **Plantão**: os quadradinhos do Agora (Rota hora, Check-list, Tarefas, Lotes) ficam embaixo do Resumo, perto do polegar.
- **Mais**: três grupos (Turno, Registros, App), em linhas mais baixas, e tudo cabe sem rolar.
- **Configurações**: um cartão por assunto: Atualizações (status numa linha só), Aparência, Toque e fotos (o Testar vibração fica logo abaixo da Vibração), Notificações e lembretes, Aplicativo, Ajuda e sobre.
- **Notificações e lembretes**: o aviso do pico agora vem 15 minutos antes. O grupo "De hora em hora" tem Rota da hora e Relatório da hora, cada um com o seu minuto.
- **Dados e backup**: selos no topo (Backup em dia ou atrasado, Dados protegidos ou não). Em seguida vêm "Guardar uma cópia" e "Trazer de volta", os números deste celular com o espaço usado, as Permissões (Câmera e Notificações: mostra o status e deixa ativar; para desativar, ensina o caminho no Chrome) e **Apagar dados deste celular**, que pede para escrever APAGAR e oferece o backup antes.
- **Rotas**: "Limpar" virou **Salvar rodada**. Quando a lista fica completa, sobe um painel embaixo com Foto, Compartilhar e Salvar.
- **Tarefas**: mesmo seletor de categoria de Rotas ("Mostrando … · Trocar"). Os horários são escolhidos no relógio do celular e aparecem como etiquetas que dá para tirar.
- **Plantão › Editar**: o pico é escolhido pela hora de início (relógio), sem a lista enorme.
- **Envios de fotos**: mandar de novo o mesmo lote soma na mesma linha ("enviado 2x").
- **WhatsApp**: nova opção "Legenda em mensagem separada" (Configurações › Toque e fotos). Ela manda primeiro a legenda e depois as fotos. O app não escolhe em qual foto o WhatsApp põe a legenda; essa opção é o jeito de garantir a ordem.
- **Atalhos do ícone** com desenho próprio (câmera, check, +) e aviso "App instalado" para abrir pelo ícone. A instrução de instalar não aparece mais por cima do botão.

## v0.49

Correções pedidas pelos prints de 18/12 (terceira rodada):

- **Plantão › Editar › Pico**: grade de 01 a 00 (24 horas, sem o botão "Sem pico"). Para apagar o pico, toque de novo na hora marcada.
- **Agora**: caixa com a fila dos picos do dia. O próximo vem primeiro ("Próximo"), o que está acontecendo fica verde ("Agora"), depois os outros em ordem. Áreas com o mesmo pico ficam na mesma linha. Os que já passaram ficam no fim, apagados, com ✓.
- **Lançar**: o Resumo por produto mostra uma linha por tipo ("Breaks · 6 produtos · 9 un.") e abre ao tocar. Cada lote salvo também fica numa linha (tipo, hora e quantos itens) e abre ao tocar.
- **Dados e backup**: "Mandar para Drive ou WhatsApp" falhava sempre porque o Chrome do Android não compartilha arquivo .json. Agora o backup vai como .txt (o conteúdo é o mesmo). Se o celular recusar mesmo assim, o app salva na pasta Downloads e o selo mostra "Cópia só no celular". "Restaurar backup" aceita .json e .txt.
- **Relatar problema ou ideia**: volta para o WhatsApp. A lista do GitHub pedia conta no GitHub.
- **Tour rápido**: aparece só na primeira vez neste celular. Depois de "Apagar dados deste celular" ele não volta; para ver de novo, use Configurações › Ver tour rápido.
- **Permissões**: o site não consegue desligar uma permissão (só o Chrome). Os passos de "Como conferir" ficaram com 2 linhas. Som: "Para sons de páginas".

## v0.48

Correções pedidas pelos prints de 18/12 (segunda rodada):

- **Plantão › Editar › Pico**: grade só com horas cheias (começando às 06h). Tocar em 12 mostra "12 - 13", o mesmo formato do relatório de tempos. Tem "Sem pico" para limpar.
- **Agora**: o app não diz mais "encerrados". Depois do último pico, mostra "Último pico · 12 - 13 · Cozinha". O plantão só termina quando você abre outro.
- **Mais**: Relatórios foi para Turno. "Relatar problema ou ideia" fica só em Mais › App.
- **Configurações**: Aparência, Toque e fotos, Notificações e lembretes e Permissões abrem e fecham (começam fechadas). Atualizações numa linha com selo. Permissões saíram de Dados e backup e ganharam Downloads automáticos e Som (o Chrome não deixa o site ler essas duas, então o app ensina onde conferir). "Sobre o app" foi para Mais › App, com ícone de informação, e o texto novo (gerente de área, sem "Como instalar").
- **Aplicativo**: no Chrome, com o app já instalado, aparece "Já instalado neste celular" no lugar do botão Instalar.
- **Dados e backup**: botões dizem para onde vai a cópia: **Mandar para Drive ou WhatsApp** (fora do celular) ou **Salvar no celular** (pasta Downloads). O selo mostra "Cópia só no celular" quando a cópia não saiu do aparelho.
- **Relatar problema**: abre a lista de relatos do app no GitHub com o texto pronto; você toca em Create. A lista é pública.
- **Ordenar**: uma lista por vez, com a chave "Itens de …" ou "Categorias", em linhas mais baixas.
- **Lançar**: mesmo menu "Mostrando · Trocar" das Rotas e produtos com metade da altura.
- **Tarefas**: o botão "+ Horário" abre o relógio e o horário entra ao tocar em Definir.
- **Envios de fotos**: a caixa fica sempre em Mais › Fotos, mesmo antes do primeiro envio.
- **WhatsApp**: a opção "Legenda em mensagem separada" saiu. A legenda volta a ir junto com o primeiro lote de fotos.

## v0.50

- **Permissões**: Câmera, Notificações, Download e Som no mesmo molde (nome em cima, estado embaixo). Só Câmera e Notificações têm selo, porque só delas o app lê o estado; Download e Som dizem "Ver no Chrome".
- **Dupla checagem**: menu "Mostrando · Trocar" igual ao de Rotas e Tarefas. O destaque diz "Destaca o que vence em até 30 dias".
- **Relatórios**: o mês não fica mais em 1 a 13. Com os campos vazios, vai do dia 1 até o dia do plantão; os campos "Do dia" e "Até o dia" ficam no mesmo grid dos tempos. Campos de tempo abrem o teclado numérico.
- **Aparência** mais compacta (opções numa linha, cores só com a bolinha).
- **Notificações e lembretes**: a chave nunca cobre o texto; "Avisar no minuto" fica logo abaixo da sua chave. Testar vibração e Testar aviso ficam à direita.
- **Backup pelo Compartilhar**: no WhatsApp, segure o arquivo do backup › Compartilhar › Plano de Chão. O app mostra de quando é o backup e só junta depois de tocar em Restaurar. Não apaga nada.
- **Sobre o app**: página nova no estilo landing page, com um só botão "Abrir o app".

## v0.51

- **Menos negrito**: títulos, botões, números e a categoria escolhida continuam fortes; nomes de itens, rótulos e opções não escolhidas ficam mais leves, para o olho achar primeiro o que importa.
- **Pico**: saiu o texto "Toque de novo na hora marcada para apagar".
- **Relatório do mês**: vai até o dia anterior ao plantão (24 h fechadas). As caixas já vêm com 1 e esse dia.
- **Informações**: novo nome de Indicadores comerciais; "Salvar G.P. e G.A." numa linha só.
- **Plantão**: saiu o atalho do Check-list no Agora (o Check-list está só em teste e continua em Mais).
- **Tarefas**: ao compartilhar, a mensagem leva o nome da última tarefa marcada (e a rodada, quando tem mais de uma).

## Licença

Código sob a [PolyForm Noncommercial 1.0.0](LICENSE): pode ver, usar e modificar de graça para fins não comerciais. Uso comercial só com permissão do autor. Os textos tirados de material da rede (validades, check-list) não fazem parte dessa licença. A pasta `tinyasr/` também não: é um programa à parte, sob a [GPL-3.0](tinyasr/LICENSE).
