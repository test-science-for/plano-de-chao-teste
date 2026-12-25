# Servidor do Plano de Chão

Faz o lembrete tocar na hora certa mesmo com o Plano de Chão fechado. Roda na Cloudflare, no plano grátis. O app continua no GitHub Pages e funciona sem ele.

## O que ele guarda

Por celular, e só de quem tem algum lembrete ligado no app:

- o endereço do aviso, que o próprio navegador cria (não diz quem é a pessoa);
- os horários dos próximos avisos e o tipo de cada um (rota, relatório, pico, tarefa, validade).

Não recebe nome, foto, item de rota, número do plantão nem texto digitado. Depois do último aviso, apaga tudo daquele celular.

## Como funciona

1. O app manda a lista de horários (`POST /avisos`). A lista nova sempre troca a antiga.
2. Na hora, o servidor manda o aviso pelo serviço do Google (Android) ou da Apple (iPhone).
3. O celular troca o texto geral pelo completo, que nunca saiu dele.

`POST /apagar` tira o celular do servidor. `GET /chave` devolve a chave pública. `GET /` só diz que está funcionando.

A chave secreta é criada pelo próprio servidor na primeira vez e não sai de lá. **Não há segredo neste repositório, e nenhum deve ser colocado aqui.**

## Números de uso (`painel.js`)

O envio já vem ligado, por escolha do dono, e se desliga em Configurações. Uma vez por dia o celular manda um número sorteado por ele mesmo, a versão, o sistema (Android, iPhone ou outro), se o app está instalado, até 5 erros novos e quantas vezes cada tela abriu desde o último envio. Não guarda o endereço de internet. O dono vê só os totais. Quem desliga sai da conta na hora, e o que tem mais de 90 dias (erros, 30) some sozinho.

As telas são somadas por dia, sem dizer de qual celular vieram. Só entram os nomes de `TELAS_APP`, que é igual à lista do app. Tela nova no app entra também ali (o `npm test` confere).

`GET /painel` exige a senha do dono, criada por ele na Cloudflare como segredo `SENHA_DONO` (10 letras ou mais). Trocar a senha tira o acesso de todos os celulares.

## Relatos (`painel.js`)

`POST /relato` recebe o que a pessoa escreveu em Relatar problema ou ideia, com a tela, a versão, o modelo do celular e até 5 erros. Não recebe nome nem número, e o endereço de internet não é guardado. Até 10 por dia de cada lugar e 200 no total. Ficam os 500 mais novos, por no máximo 180 dias. O dono lê em `GET /painel` e apaga em `POST /relato/apagar`.

## Aviso de erro e relato novos (`painel.js`)

`POST /vigia` liga e desliga o aviso no celular do dono. Ligar exige a senha; desligar, não. Erro que ainda não tinha aparecido e relato novo entram numa fila, e um minuto depois sai um aviso só com o que juntou. O mesmo erro em outra linha do código não é novo. Das 23h às 8h espera a manhã, e são no máximo 10 avisos por dia. Trocar a senha desliga todos. Quem entrega é o `tocar.js`, o mesmo dos lembretes.

## Voz (`voz.js`)

`POST /voz` recebe um pedaço de fala (WAV de 16 kHz, até 16 segundos) e devolve `{ texto }`. Usa o Whisper da própria Cloudflare (ligação `AI`). O som só existe durante o pedido: não é guardado nem vai para registro. Até 1500 falas por dia, e no máximo 400 de cada celular, para um só não gastar a cota de todos; a cota grátis da IA dá perto de 200 minutos de fala por dia. Passou, responde 429 até as 21h de Brasília, sem cobrança.

## Ligar dois celulares (`ligar.js`)

Só de quem ligou, na tela Desenvolvedor. O código de 6 números vale 5 minutos e para um celular só. A chave que abre os dados nasce em um celular e vai para o outro também embaralhada: o servidor guarda linhas que não consegue ler, só a última versão de cada uma. Ele vê quantas linhas são, o tamanho e a hora, nunca o conteúdo. Desligar apaga tudo na hora, e um par parado some em 90 dias.

## Cópia dos dados (`copia.js`)

Só de quem ligou, em Dados e backup. O celular tranca a cópia antes de mandar (AES-GCM), com uma chave que nasce da digital da pessoa. A chave nunca chega aqui, nem o nome do celular: o servidor vê só o tamanho e a hora. Para guardar, listar, trazer e apagar é preciso o nome e a senha da cópia, que nascem da mesma digital; aqui fica só o resumo da senha.

Fica uma cópia por dia da loja (vira às 5h), dos 3 últimos dias com mudança de cada celular, de até 5 celulares da mesma pessoa. Desligar apaga na hora as daquele celular ou, se a pessoa quiser, as de todos. Dá também para apagar uma cópia só, pelo número dela (`id`): o lugar continua aberto, mesmo vazio, porque o celular ainda pode guardar nele. Cópia parada some em 180 dias. Até 1,5 MB cada uma. O plano grátis dá 5 GB para o servidor inteiro, e os avisos usam o mesmo espaço: por isso o limite do dia é em tamanho, 40 MB de cada lugar e 400 MB no total, e cópia pequena conta como 100 KB. Se o total do dia acabar, o dono recebe um aviso (`acabou`, no `painel.js`).

Medido em 25/12/2026: 11 KB num celular sem uso, uns 100 KB com 30 plantões cheios, 300 KB com 90 e 670 KB com 180. Com três dias guardados, cabem mais de 2 mil celulares com meses de uso.

Cópia nova só nasce quando o celular diz que acabou de ligar (`nova`): a que foi apagada não volta sozinha. Cópia que não existe responde 410, para o app não confundir com servidor antigo, que responde 404. Quem perde a chave da digital perde a cópia: não há como abrir por aqui. Por isso o backup em arquivo continua existindo.

## Datas do quadro (`quadro.js`, em teste)

`POST /quadro?n=4`, só para o dono. Recebe uma foto montada no celular com as datas recortadas (o app manda 4 por vez), sem nome de produto nem assinatura, e devolve as datas lidas. A foto vai para a inteligência artificial da própria Cloudflare (Workers AI, `gemma-4-26b-a4b-it`) e não é guardada. Até 400 folhas por dia, uns 2 mil dos 10 mil neurons grátis. Passou do grátis, para de ler, sem cobrança.

## Relatório por hora (`relatorio.js`, em teste)

`POST /relatorio?tipo=vendas&periodo=noite`, só para o dono. `tipo` é `vendas` ou `cozinha`; `periodo` é `dia` ou `noite`. Recebe a foto do relatório impresso, recortada no papel pelo celular, e devolve só as horas do plantão e os números de cada linha. Usa a mesma inteligência artificial do quadro (`ia.js`) e a foto não é guardada. Quem confere as contas do papel é o app. Até 150 fotos por dia, uns 2 mil dos 10 mil neurons grátis.

## Rota nova

Uma linha em `ROTAS`, no `index.js`. O endereço é público: o que gasta cota usa `gasta(env, nome, limite)` e, se for só do dono, `ehDono(req, env)`, os dois em `porta.js`. `gastaLugar` faz o mesmo com um limite menor para cada lugar, e pode somar o tamanho do pedido em vez de 1, quando o que pesa é o espaço: o endereço de internet vira um código, embaralhado com um número sorteado que muda todo dia, e o código some em 2 dias. Quem está no mesmo Wi-Fi conta como um lugar só. Rota que recebe arquivo põe o tamanho máximo em `GRANDES`.

## Limites

- Só aceita pedidos vindos do endereço do app (`APP`, em `wrangler.jsonc`), e só chama os serviços de aviso do Google, Apple, Mozilla e Microsoft.
- Até 100 avisos por celular, nas próximas 24 horas.
- Plano grátis: 100 mil pedidos por dia. Se passar, os avisos com o app fechado param até as 21h de Brasília e não há cobrança.

## Publicar

A Cloudflare lê o `wrangler.jsonc` na raiz e publica sozinha a cada mudança no `main`. O nome lá dentro precisa ser igual ao nome do projeto na Cloudflare: `plano-de-chao-teste`.

Teste: `node servidor/teste.mjs`, `teste-ligar.mjs` e `teste-copia.mjs` (rodam no `npm test`).
