# TAHADDI Online 🎮

![TAHADDI](public/tahaddi-logo.png)

FPS tático estilo CS para jogar com amigos pelo navegador, com **salas abertas públicas**
e **sala por código**, nos tamanhos **X1 (1x1), 4x4, 5x5 e 6x6**.
Este pacote tem o jogo + o servidor juntos: é só hospedar e mandar o link para os amigos.

## Como funciona para jogar

1. Abra o link do jogo, coloque o nome e clique em **MODO ONLINE**.
2. **Salas abertas:** a lista mostra as salas públicas do servidor (**Sala 1, Sala 2, Sala 3…**
   e as criadas pelos jogadores), com jogadores dentro/máximo, tamanho, modo, mapa, fase e
   vagas — atualizada em tempo real. É só clicar em **ENTRAR** numa delas.
3. **Criar sala:** escolha modo, mapa, **tamanho** (X1, 4x4, 5x5 ou 6x6) e **visibilidade** —
   **aberta** (aparece na lista para qualquer um entrar) ou **privada** (só quem tiver o
   **código de 6 letras**). Há um botão para copiar o link já com o código.
4. No lobby, cada um escolhe time e personagem. O dono da sala pode trocar modo, mapa,
   tamanho e dificuldade (se couber os jogadores já dentro) e clica em **COMEÇAR A PARTIDA**.

### Salas públicas persistentes

O servidor já nasce com **6 salas abertas fixas** (Sala 1 a Sala 6, variando mapa, tamanho e
modo, a maioria com bots). Elas **não somem quando esvaziam** e **resetam após a partida**
(placar zerado, de volta ao lobby e às configurações originais quando vazias).
O primeiro jogador a entrar numa sala vazia vira o dono dela.

### Modos e tamanhos de sala

- **Tamanhos:** **X1 (1x1)**, **4x4**, **5x5** e **6x6** — a capacidade é por time
  (total de 2, 8, 10 ou 12 jogadores). Se o time escolhido estiver cheio ao entrar,
  você cai para o outro time; sala cheia é recusada com aviso.
- **Só amigos** — **sem nenhum bot**. Joga só quem entrou, até o tamanho da sala.
  Precisa de pelo menos 1 jogador em cada time para começar.
- **Multiplayer com bots** — os bots completam cada time **até o tamanho da sala**
  (no X1 é 1 bot contra você; no 6x6 são até 11 bots). Quando um amigo entra,
  ele ocupa o lugar de um bot.

### O jogo

- Mapas **AL-HAJAR** (vila de pedra), **Dubai** (marina e prédios de vidro) e **Qatar** (corniche), maiores (128×128 m), cada um com construções e texturas próprias
- **Casas e lojas que dá para entrar** (interior mobiliado, luz acesa) e **túneis cobertos** que atravessa por dentro
- Escolha de personagem com **todos os 12 lado a lado** na tela (sem setas/carrossel), bonequinhos de **corpo inteiro** mais realistas — é só clicar
- **Setinha azul** acima dos aliados e **seta vermelha** acima dos inimigos, com nome e barra de vida
- Armas com recuo, dispersão, queda de projétil, texturas de metal e detalhes (trilho, mira de três pontos, bipé)
- Mirar com o botão direito mostra a mira (ADS com zoom; luneta na sniper)
- **Mira configurável** nas configurações: ponto, bolinha ou cruz; branca, azul, vermelha ou verde (salva a preferência)
- Mais sons: tiros por arma, recarga, passos, impacto, cápsula, ricochete, granadas, hitmarker e rodada
- **Microfone da equipe:** segure a tecla **K** para falar só com o seu time (pede permissão do microfone; mudo por padrão)
- **Voz do respawn:** quando o tempo de compra acaba e a rodada libera, uma voz fala **"Vamos lá!"** (uma vez por rodada)
- **Loot de armas:** quem morre **dropa a arma no chão** com a munição que tinha; chegue perto (aparece a letra **E** sobre a arma) e aperte **E** para pegar — troca pela sua do mesmo tipo, que dropa no lugar. Tecla **X** dropa a arma atual (a faca não dropa). No celular aparece o botão **PEGAR**. Drops somem no fim da rodada e, no online, o servidor valida cada drop/pickup para ninguém duplicar arma
- 12 personagens, todos lado a lado na tela para clicar (sem setas): Terroristas (Hamed, Mohamed, Riad, Tariq, Khalid, Omar) x Militares (Falcon, Valkyrie, Ghost, Rhino, Sniper, Atlas) — no 5x5 os dois extras ficam de fora; no 6x6 entram todos
- Compra de **15 segundos** com **$800** no início e economia por rodada (vitória, derrota e eliminação pagam)
- A **loja abre sozinha** no início de cada rodada, já na aba **Pistolas** (slot 2) em destaque — todo mundo começa só com a faca (slot 1) e $800, então compre a pistola antes de sair. Tecla **B** fecha/reabre; abas: Pistolas | SMG/Escopetas | Fuzis | Snipers | Equipamentos
- Colete e capacete com durabilidade (quebram), **headshot mata com 1 tiro**
- Granadas HE, flash e fumaça: **G traz a granada para a mão** (G de novo troca o tipo), segurar o clique carrega a força e soltar lança, com mira de trajetória (arco + marcador de onde cai + distância); botão direito guarda. Mobile: botão GRANADA equipa e ATIRAR segurar/soltar lança; spawns trocam de lado a cada rodada; **primeiro a 6 rodadas** vence
- PC: tela cheia com o mouse preso dentro do jogo (Esc pausa). Celular: controles na tela (analógico, atirar, mirar)
- Trilha árabe limpa no menu (oud em escala hijaz + darbuka maqsum, 96 BPM, vocal curto só em parte do loop)
- Online mais estável: se a conexão cair, o jogo **reconecta sozinho** e volta para a mesma sala/partida; se o dono sair no meio, outro jogador assume os bots na hora; sair na fase de compra não trava a rodada
- **Rodada de 3 minutos** (⏱ RODADA no HUD, relógio do servidor): se ninguém vencer a rodada nesse tempo, **o mapa explode** (flash, fogo, fumaça, ondas de choque e tremida), ninguém pontua e a **próxima rodada** começa — vale para todas as rodadas, não é mais cronômetro de partida
- **Modo bomba (solo e online, estilo CS):** um Terrorista nasce com a bomba e planta no **site A ou B** segurando **F** (ou o botão na tela); plantada, são **60s** até explodir e os Militares defusam segurando **F** perto dela. Bots também plantam, defusam, escoltam e defendem os sites; se o portador morre, a bomba passa para outro Terrorista vivo. Sites marcados no mapa e no minimapa
- **Espectador:** morreu, você tela um parceiro vivo e troca de câmera com **Q/E**, setas, clique ou botões ◀ ▶
- **Progressão online:** patente (Bronze → Prata → Ouro → Platina → Diamante → Lenda), estatísticas (K/D, headshots, partidas, vitórias) e **skins de arma por cor** desbloqueáveis jogando — salvo no navegador/aparelho (localStorage)
- **Sensação de tiro online:** padrão de recuo próprio por arma, hitmarker + som + número de dano também em alvo remoto, corpo caindo ao morrer; bots com granada, recuo com pouca vida, rádio de equipe audível para o time todo e dificuldade selecionável (Fácil/Normal/Difícil/Insano)
- **Visual online:** AL-HAJAR em pôr-do-sol (sol baixo, sombras longas 2048), poeira do deserto e minimapa com sites A/B, bomba e aliados
- **Bots que não ficam presos** em lugares físicos: detecção de falta de progresso escalonada (contorna/pula/recalcula o caminho → volta pela trilha de onde veio → sai para o ponto livre mais próximo), waypoint inalcançável é pulado, sondas laterais (whiskers) para não raspar quina, lado de desvio estável sem oscilar e separação maior para não empilhar um no outro
- **Jogabilidade mais fluida:** coyote time + buffer de pulo (pular da beirinha e apertar um tiquinho antes de pousar funciona), fila de troca de arma (apertar outra tecla no meio da troca não se perde), ADS um pouco mais rápido e **indicador direcional de dano** (arco vermelho aponta de onde veio o tiro)

> Dica: no PC, clique em **PRONTO** depois de comprar — o mouse some e fica preso na câmera. A rodada começa para todo mundo junto quando todos estiverem prontos ou quando os 15 segundos acabarem.

---

## Opção 1 — Hospedar de graça no Render (recomendado, sem programar)

O Render tem plano gratuito que roda este servidor. O link fica algo como
`https://tahaddi-x1-online.onrender.com` e qualquer amigo abre e joga.

1. Crie uma conta gratuita em **render.com** (pode entrar com o GitHub ou com e-mail).
2. Suba esta pasta para um repositório no **github.com** (conta gratuita):
   - No GitHub, clique em **New repository**, dê o nome `tahaddi-x1-online` e crie.
   - Na página do repositório, clique em **uploading an existing file** e arraste **todos os arquivos desta pasta** (incluindo a pasta `public`). Confirme o upload.
3. No Render, clique em **New +** → **Web Service** e conecte o repositório `tahaddi-x1-online`.
4. Confira os campos (o arquivo `render.yaml` já preenche quase tudo):
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. Clique em **Create Web Service** e espere alguns minutos até aparecer **Live**.
6. Abra o link que o Render mostra, crie uma sala e mande o link + código para os amigos. Pronto! 🎉

⚠️ **Detalhe do plano gratuito:** se ninguém abrir o jogo por ~15 minutos, o servidor "dorme".
A primeira pessoa a abrir depois disso espera uns 30–60 segundos para ele acordar. Depois joga normal.
As salas ficam na memória: se o servidor reiniciar, as salas criadas pelos jogadores somem
(as 6 salas públicas fixas voltam sozinhas) e é só criar outra.

## Opção 2 — Railway ou Fly.io

- **Railway (railway.app):** New Project → Deploy from GitHub repo → escolha o repositório.
  Ele detecta o Node sozinho e usa `npm start`. Depois, em **Settings → Networking**, clique em
  **Generate Domain** para gerar o link público.
- **Fly.io (fly.io):** instale o `flyctl`, rode `fly launch` dentro desta pasta (o `fly.toml` já está pronto)
  e depois `fly deploy`. O link sai como `https://tahaddi-x1-online.fly.dev`.

## Opção 3 — Rodar no seu computador (teste local)

Precisa do **Node.js 18 ou mais novo** instalado (nodejs.org).

```bash
cd tahaddi-x1-online-pacote
npm install
npm start
```

Abra **http://localhost:3000** no navegador. Para testar com "dois jogadores",
abra o mesmo endereço em outra aba/janela (ou no celular, usando o IP do seu PC na rede Wi-Fi,
ex.: `http://192.168.0.10:3000`), crie a sala numa e entre com o código na outra.

Para rodar o teste automático de dois clientes simulados:

```bash
npm test
```

## Estrutura do pacote

```
tahaddi-x1-online-pacote/
├── server.js          ← servidor (serve o jogo + sincroniza as salas)
├── package.json
├── render.yaml        ← configuração pronta para o Render
├── fly.toml           ← configuração pronta para o Fly.io
├── Procfile           ← para Railway/Heroku
├── public/
│   ├── index.html     ← o jogo (mapas, personagens, armas, bots, mobile)
│   └── online.js      ← lobby, salas por código e sincronização
└── test/
    └── smoke-test.js  ← teste com dois clientes simulados
```

## Perguntas rápidas

- **Precisa instalar algo para jogar?** Não. Só abrir o link no navegador (PC ou celular).
- **Quantos amigos cabem?** Depende do tamanho da sala: X1 = 2, 4x4 = 8, 5x5 = 10, 6x6 = 12 jogadores.
- **O código da sala expira?** Sala criada por jogador existe enquanto tiver alguém dentro; esvaziou, ela some. As salas públicas fixas (Sala 1 a 6) nunca somem.
- **Qual a diferença entre sala aberta e privada?** A aberta aparece na lista de salas do painel online e qualquer um entra com um clique. A privada não aparece na lista: só entra quem tiver o código.
- **Posso jogar sozinho?** Sim: botão **MODO CASUAL** na tela principal (o **MODO ONLINE** abre o painel de salas, com X para fechar e voltar), entre numa sala aberta com bots ou crie uma sala com bots e comece sozinho.
## Identidade e armas

- Nome do jogo: **TAHADDI** (sem X1), com a logo do escudo dourado em `public/tahaddi-logo.png` e favicon em `public/favicon.png`.
- Todo mundo começa **só com a faca** (slot 1), mas a loja abre automaticamente na fase de compra já mostrando as pistolas (slot 2) e o resto das armas.
- Slots por número: **1 faca · 2 pistola · 3 SMG/escopeta · 4 fuzil · 5 sniper**. Scroll do mouse e Q também alternam.
- Faca: clique de perto, dano alto, som/animação de corte e correr mais rápido com ela na mão.
- Pistolas diferentes: Glock automática, USP precisa, P250 equilibrada e Desert Eagle forte/lenta. Cada arma tem som próprio.

