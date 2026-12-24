# Servidor do Plano de Chão

Faz o lembrete tocar na hora certa mesmo com o Plano de Chão fechado. Roda na Cloudflare, no plano grátis. O app continua no GitHub Pages e funciona sem ele.

## O que ele guarda

Por celular, e só de quem ligar a opção no app:

- o endereço do aviso, que o próprio navegador cria (não diz quem é a pessoa);
- os horários dos próximos avisos e o tipo de cada um (rota, relatório, pico, tarefa).

Não recebe nome, foto, item de rota, número do plantão nem texto digitado. Depois do último aviso, apaga tudo daquele celular.

## Como funciona

1. O app manda a lista de horários (`POST /avisos`). A lista nova sempre troca a antiga.
2. Na hora, o servidor manda o aviso pelo serviço do Google (Android) ou da Apple (iPhone).
3. O celular troca o texto geral pelo completo, que nunca saiu dele.

`POST /apagar` tira o celular do servidor. `GET /chave` devolve a chave pública. `GET /` só diz que está funcionando.

A chave secreta é criada pelo próprio servidor na primeira vez e não sai de lá. **Não há segredo neste repositório, e nenhum deve ser colocado aqui.**

## Números de uso (`painel.js`)

Só de quem aceitou no app. Uma vez por dia o celular manda um número sorteado por ele mesmo, a versão, o sistema (Android, iPhone ou outro), se o app está instalado e até 5 erros novos. Não guarda o endereço de internet. O dono vê só os totais. Quem desliga sai da conta na hora, e o que tem mais de 90 dias (erros, 30) some sozinho.

`GET /painel` exige a senha do dono, criada por ele na Cloudflare como segredo `SENHA_DONO` (10 letras ou mais). Trocar a senha tira o acesso de todos os celulares.

## Voz (`voz.js`)

`POST /voz` recebe um pedaço de fala (WAV de 16 kHz, até 16 segundos) e devolve `{ texto }`. Usa o Whisper da própria Cloudflare (ligação `AI`). O som só existe durante o pedido: não é guardado nem vai para registro. Até 1500 falas por dia; a cota grátis da IA dá perto de 200 minutos de fala por dia. Passou, responde 429 até as 21h de Brasília, sem cobrança.

## Ligar dois celulares (`ligar.js`)

Só de quem ligou, na tela Desenvolvedor. O código de 6 números vale 5 minutos e para um celular só. A chave que abre os dados nasce em um celular e vai para o outro também embaralhada: o servidor guarda linhas que não consegue ler, só a última versão de cada uma. Ele vê quantas linhas são, o tamanho e a hora, nunca o conteúdo. Desligar apaga tudo na hora, e um par parado some em 90 dias.

## Datas do quadro (`quadro.js`, em teste)

`POST /quadro?n=4`, só para o dono. Recebe uma foto montada no celular com as datas recortadas (o app manda 4 por vez), sem nome de produto nem assinatura, e devolve as datas lidas. A foto vai para a inteligência artificial da própria Cloudflare (Workers AI, `gemma-4-26b-a4b-it`) e não é guardada. Até 400 folhas por dia, uns 2 mil dos 10 mil neurons grátis. Passou do grátis, para de ler, sem cobrança.

## Relatório por hora (`relatorio.js`, em teste)

`POST /relatorio?tipo=vendas&periodo=noite`, só para o dono. `tipo` é `vendas` ou `cozinha`; `periodo` é `dia` ou `noite`. Recebe a foto do relatório impresso, recortada no papel pelo celular, e devolve só as horas do plantão e os números de cada linha. Usa a mesma inteligência artificial do quadro (`ia.js`) e a foto não é guardada. Quem confere as contas do papel é o app. Até 150 fotos por dia, uns 2 mil dos 10 mil neurons grátis.

## Rota nova

Uma linha em `ROTAS`, no `index.js`. O endereço é público: o que gasta cota usa `gasta(env, nome, limite)` e, se for só do dono, `ehDono(req, env)`, os dois em `porta.js`. Rota que recebe arquivo põe o tamanho máximo em `GRANDES`.

## Limites

- Só aceita pedidos vindos do endereço do app (`APP`, em `wrangler.jsonc`), e só chama os serviços de aviso do Google, Apple, Mozilla e Microsoft.
- Até 100 avisos por celular, nas próximas 24 horas.
- Plano grátis: 100 mil pedidos por dia. Se passar, os avisos com o app fechado param até as 21h de Brasília e não há cobrança.

## Publicar

A Cloudflare lê o `wrangler.jsonc` na raiz e publica sozinha a cada mudança no `main`. O nome lá dentro precisa ser igual ao nome do projeto na Cloudflare: `plano-de-chao-teste`.

Teste: `node servidor/teste.mjs` (também roda no `npm test`).
