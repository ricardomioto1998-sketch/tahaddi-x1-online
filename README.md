# TAHADDI Online 🎮

![TAHADDI](public/tahaddi-logo.png)

FPS tático 5v5 estilo CS para jogar com amigos pelo navegador, com **sala por código**.
Este pacote tem o jogo + o servidor juntos: é só hospedar e mandar o link para os amigos.

## Como funciona para jogar

1. Uma pessoa abre o link do jogo, coloca o nome e clica em **CRIAR SALA**.
2. Aparece um **código de 6 letras** (e um botão para copiar o link já com o código).
3. Os amigos abrem o link, colocam o nome, digitam o código e clicam em **ENTRAR NA SALA**.
4. No lobby, cada um escolhe time e personagem. O dono da sala escolhe o modo, o mapa e clica em **COMEÇAR A PARTIDA**.

### Modos de sala

- **Só amigos** — sala privada, **sem nenhum bot**. Joga só quem entrou (2x2, 3x3, do tamanho que for). Precisa de pelo menos 1 jogador em cada time.
- **Multiplayer com bots** — os bots completam os times até 5v5. Quando um amigo entra, ele ocupa o lugar de um bot.

### O jogo

- Mapas **AL-HAJAR** (vila de pedra), **Dubai** (marina e prédios de vidro) e **Qatar** (corniche), maiores (128×128 m), cada um com construções e texturas próprias
- **Casas e lojas que dá para entrar** (interior mobiliado, luz acesa) e **túneis cobertos** que atravessa por dentro
- Escolha de personagem em **carrossel** com setinhas laterais, bonequinho de **corpo inteiro** em destaque
- **Setinha azul** acima dos aliados e **seta vermelha** acima dos inimigos, com nome e barra de vida
- Armas com recuo, dispersão, queda de projétil, texturas de metal e detalhes (trilho, mira de três pontos, bipé)
- Mirar com o botão direito mostra a mira (ADS com zoom; luneta na sniper)
- **Mira configurável** nas configurações: ponto, bolinha ou cruz; branca, azul, vermelha ou verde (salva a preferência)
- Mais sons: tiros por arma, recarga, passos, impacto, cápsula, ricochete, granadas, hitmarker e rodada
- **Microfone da equipe:** segure a tecla **K** para falar só com o seu time (pede permissão do microfone; mudo por padrão)
- 10 personagens: Insurgentes (Desert, Shadow, Nomad, Viper, Scorpion) x Militares (Falcon, Valkyrie, Ghost, Rhino, Sniper)
- Compra de **15 segundos** com **$800** no início e economia por rodada (vitória, derrota e eliminação pagam)
- Mercado na tecla **B**, em abas: Pistolas | SMG/Fuzis | Snipers | Equipamentos
- Colete e capacete com durabilidade (quebram), **headshot mata com 1 tiro**
- Granadas HE, flash e fumaça; spawns trocam de lado a cada rodada; **primeiro a 6 rodadas** vence
- PC: tela cheia com o mouse preso dentro do jogo (Esc pausa). Celular: controles na tela (analógico, atirar, mirar)
- Trilha árabe no menu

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
As salas ficam na memória: se o servidor reiniciar, as salas abertas somem e é só criar outra.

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
- **Quantos amigos cabem?** Até 10 jogadores por sala (5 contra 5).
- **O código da sala expira?** A sala existe enquanto tiver alguém dentro. Esvaziou, ela some.
- **Posso jogar sozinho?** Sim: botão **MODO CASUAL** na tela principal (o **MODO ONLINE** abre o painel de salas, com X para fechar e voltar), ou crie uma sala no modo com bots e comece sozinho.
## Identidade e armas

- Nome do jogo: **TAHADDI** (sem X1), com a logo do escudo dourado em `public/tahaddi-logo.png` e favicon em `public/favicon.png`.
- Todo mundo começa **só com a faca**. Compre pistola/armas no mercado se quiser.
- Slots por número: **1 faca · 2 pistola · 3 SMG/escopeta · 4 fuzil · 5 sniper**. Scroll do mouse e Q também alternam.
- Faca: clique de perto, dano alto, som/animação de corte e correr mais rápido com ela na mão.
- Pistolas diferentes: Glock automática, USP precisa, P250 equilibrada e Desert Eagle forte/lenta. Cada arma tem som próprio.

