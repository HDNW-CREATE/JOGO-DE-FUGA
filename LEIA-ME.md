# Fuga na Serra: como abrir, jogar e mudar

Jogo de perseguição em uma rodovia brasileira. Você escolhe se quer **fugir** ou **ser a polícia**, sozinho contra robôs ou online com amigos. Funciona no computador e no celular, direto no navegador.

Este guia foi feito para quem **não programa**. Siga na ordem.

---

## 1. Abrir o jogo no computador

**Passo 1. Instale o Node.js** (é grátis e só precisa fazer uma vez).

1. Entre em <https://nodejs.org>.
2. Baixe a versão com a palavra **LTS** (22 ou mais nova).
3. Abra o arquivo baixado e clique em *Avançar* até o fim.

**Passo 2. Extraia o ZIP.**

Clique com o botão direito em `fuga-na-serra.zip` e escolha *Extrair tudo*. Não abra o jogo de dentro do ZIP.

**Passo 3. Abra.**

- **Windows:** dê dois cliques em `iniciar-windows.bat`. Se aparecer *"O Windows protegeu o computador"*, clique em *Mais informações* e depois em *Executar assim mesmo*. Se o Windows perguntar sobre o firewall, marque **Redes privadas** e clique em *Permitir*.
- **Mac:** abra o aplicativo **Terminal**, digite `sh ` (com um espaço no fim), arraste o arquivo `iniciar-mac-linux.sh` para dentro da janela e aperte Enter.
- **Linux:** no terminal, dentro da pasta do jogo, rode `sh iniciar-mac-linux.sh`.

O navegador abre sozinho em `http://localhost:3000`. **Deixe a janela preta aberta enquanto joga.** Para desligar, feche essa janela.

> O jogo já vem montado: para jogar, não precisa de internet nem baixar mais nada além do Node.js.

Use Chrome, Edge, Firefox ou Safari atualizados.

---

## 2. Jogar no celular pelo mesmo Wi-Fi

1. Abra o jogo no computador (parte 1).
2. Na janela preta aparece uma linha parecida com esta:

   ```
   No celular (Wi-Fi):  http://192.168.0.12:3000
   ```

3. Com o celular **no mesmo Wi-Fi**, digite esse endereço no navegador do celular.
4. Vire o celular de lado.

Para jogar com outra pessoa da casa: em **Jogar online**, crie uma sala privada e mostre o QR Code. Quem apontar a câmera do celular entra direto na sala.

No **iPhone**, para jogar em tela cheia: botão *Compartilhar* e depois *Adicionar à Tela de Início*.
Dirigir **inclinando** o celular precisa de endereço `https`. No Wi-Fi de casa (`http`), use o volante na tela ou os lados da tela.

---

## 3. Jogar contra um amigo em outra cidade

Para isso o jogo precisa ficar em um **servidor na internet**. A hospedagem precisa ter as três coisas:

- servidor **Node.js ligado o tempo todo** (não pode "dormir" nem ser do tipo *serverless*);
- suporte a **WebSocket**;
- endereço **https**.

Procure por "hospedagem Node.js com WebSocket", "hospedagem de container Docker" ou "VPS". Preços e planos mudam: confira as três coisas antes de contratar.

**Jeito A: hospedagem que aceita Docker (mais simples).** Coloque os arquivos do jogo em um repositório do GitHub e ligue a hospedagem a ele. O `Dockerfile` já faz tudo. Se a hospedagem perguntar a porta, responda **3000**.

**Jeito B: hospedagem Node.js sem Docker.** Preencha assim:

| Campo | O que colocar |
|---|---|
| Comando de montagem | `npm ci --include=dev && npm run montar` |
| Comando de início | `node --disable-warning=ExperimentalWarning apps/servidor/dist/servidor.mjs` |
| Versão do Node | 22.13 ou mais nova |

**Jeito C: seu próprio servidor (VPS).** Com o Docker instalado, rode dentro da pasta do jogo `docker compose up -d --build`. Depois coloque um endereço `https` na frente (por exemplo, com o Caddy).

Pronto: mande o endereço para o seu amigo. Um cria a sala, o outro entra com o código ou com o link.

**Ranking:** fica em `dados/fuga.db`. Para não perder quando o servidor reiniciar, use um *disco persistente* na pasta `/jogo/dados`.

### E uma hospedagem só de arquivos (estática)?

Também funciona, mas **só para jogar sozinho**: não tem online nem ranking. Envie tudo que está dentro de `apps/cliente/dist`. O jogo percebe sozinho que não há servidor e avisa na tela.

---

## 4. Como se joga

**Fugitivo:** percorra 14 km até a divisa. Você perde se o carro quebrar, se o **cerco** chegar a 100% (viaturas coladas em você) ou se ficar quase parado perto da polícia.
**Polícia:** impeça a fuga batendo, cercando e usando suas quatro funções.

| | Computador | Controle | Celular |
|---|---|---|---|
| Virar | `A` `D` ou setas | alavanca esquerda | volante na tela, lados da tela ou inclinação |
| Acelerar e frear | `W` `S` ou setas | gatilhos | acelera sozinho; botão Freio |
| Nitro (fugitivo) | `Shift` | A | botão grande |
| Itens ou funções | `1` `2` `3` `4` | X, Y, RB, LB | botões da direita |
| Freio de mão | `Espaço` | B | Freio com o volante todo virado |
| Olhar para trás | `C` | apertar a alavanca direita | botão Atrás |
| Sirene, holofote, rádio | `Q` `F` `T` | direcional | botões da esquerda |
| Pausa | `Esc` | Start | botão de pausa |

Todas as teclas podem ser trocadas em **Configurações**. No celular dá para mover e aumentar cada botão, e há modo canhoto. Comece pelo **Treino**: ele ensina tudo em poucos minutos.

---

## 5. Mudar o nome, as cores, a câmera e o equilíbrio

Abra os arquivos com o Bloco de Notas (Windows) ou o TextEdit (Mac), mude só os valores e salve. No TextEdit, antes escolha *Formatar, Converter em Texto Simples*. Guarde uma cópia do arquivo antes de mexer.

### Nome, cores do carro e câmera: `configuracao.json`

```json
"nome": "Fuga na Serra",
"CAMERA_DISTANCIA": { "pc": 6.25, "celular": 5.6 },
"CAMERA_ALTURA": { "pc": 3.2, "celular": 2.9 },
"laranja": "#f26a10"
```

- `CAMERA_DISTANCIA`: maior número, câmera mais longe do carro.
- `CAMERA_ALTURA`: maior número, câmera mais alta.
- As cores usam o código `#rrggbb`. Procure "seletor de cores" no Google para achar o seu.

**Basta recarregar a página.** Não precisa montar de novo. Cuidado para não apagar vírgulas e aspas.

### Dificuldade, velocidades, danos, tempos: `pacotes/regras/src/balance.ts`

Todos os números do jogo estão nesse arquivo, com a explicação ao lado. Exemplos:

| Quero que... | Procure por | O que fazer |
|---|---|---|
| a corrida seja mais curta | `comprimento: 14000` | diminuir (em metros) |
| o fugitivo corra mais | `vMax: 62` | aumentar (em m/s) |
| o robô fácil erre mais | `robos`, linha `facil`, `erro` | aumentar |
| a polícia use mais poderes | `energia`, `porSegundo` | aumentar |

Depois de salvar, **feche e abra o jogo de novo** por `iniciar-windows.bat` (ou `.sh`). Ele percebe a mudança e monta sozinho. Na primeira vez precisa de internet, por um ou dois minutos.

### Textos: `apps/cliente/src/textos/pt-BR.json`

Funciona igual: mude, salve, feche e abra o jogo.

### Cor da interface: `apps/cliente/src/estilo/base.css`

As cores das placas ficam nas primeiras linhas (`--verde`, `--amarelo`...).

### Efeitos visuais ao vivo

Abra `http://localhost:3000/?debug=1`. Aparece um painel com um controle para cada técnica visual. A tecla `P` esconde o painel.

---

## 6. Os cinco problemas mais prováveis

**1. "node não é reconhecido" ou "Falta instalar o Node.js".**
Instale pelo site <https://nodejs.org> (versão LTS), **reinicie o computador** e tente de novo.

**2. O celular não abre o endereço.**
Confira se os dois estão no mesmo Wi-Fi (redes de *convidados* costumam bloquear). Digite `http://`, não `https://`. No Windows, procure "Permitir um aplicativo pelo Firewall" e marque **Node.js** em *Privada*. Se aparecerem vários endereços, teste cada um.

**3. O jogo está lento.**
Em *Configurações, Imagem*, em *Qualidade da imagem*, escolha **Leve**. Feche outras abas, tire o celular do modo de economia de energia. No computador, ligue a *aceleração de hardware* nas configurações do navegador.

**4. Não sai som.**
Os navegadores só liberam o som depois do primeiro toque ou clique. No iPhone, confira a chave lateral de silencioso. Veja também *Configurações, Som*.

**5. A tela fica em "Carregando" ou diz que não achou os gráficos.**
Atualize o navegador e recarregue com `Ctrl + F5` (no Mac, `Cmd + Shift + R`). Não abra o `index.html` com dois cliques: use sempre o arquivo `iniciar`. Se nada resolver, apague as pastas `node_modules`, `apps/cliente/dist` e `apps/servidor/dist` e abra de novo com internet: o jogo se monta do zero.

---

## 7. Para quem programa

```
npm ci                      instala as bibliotecas
npm run desenvolver         servidor + página que recarrega sozinha (porta 5173)
npm run tipos               verificação de tipos
npm run testar              regras, 1.000 pistas e servidor de verdade
npm run testar:equilibrio   200 partidas de robôs em cada nível
npm run testar:navegador    telas, toques, online e rede ruim (npx playwright install chromium)
npm run montar              gera apps/*/dist
npm run zip                 cria fuga-na-serra.zip
```

| Pasta | O que tem |
|---|---|
| `pacotes/regras` | física, pista, itens, polícia e robôs. O mesmo código roda no servidor e no navegador |
| `apps/cliente` | página, desenho (WebGL 2), telas, som e controles |
| `apps/servidor` | salas online (Colyseus), ranking (SQLite) e entrega da página |
| `ferramentas` | montagem, ZIP e os scripts que criaram as imagens |
| `testes` | todos os testes |
| `arte-original` | as três imagens enviadas no pedido |

Variáveis do servidor: `PORT` (porta), `BANCO` (arquivo do ranking), `NAO_ABRIR=1` (não abre o navegador).

### Decisões tomadas

- **Traseiras dos carros: caminho 3.** O Blender serviu só para *fotografar* os carros em vários ângulos. O jogo usa apenas as imagens prontas: não há modelo 3D nem biblioteca 3D rodando.
- As imagens originais aparecem no menu, na garagem, na escolha de lado, no carregamento e no resultado. Emblemas e letras foram retirados.
- Todo o trânsito vai no mesmo sentido do jogador: na contramão, os carros chegariam rápido demais para dar tempo de desviar.
- O som é todo criado por código, na hora. Por isso não há arquivos de áudio.
- A polícia robô ataca e recua, e dá alguns segundos de vantagem na largada. Contra três viaturas coladas o tempo todo, ninguém passava do segundo quilômetro.
- Sozinho, nos níveis Fácil e Normal, quem foge recebe menos dano (`aprendizado`, em `balance.ts`). No online, ninguém tem desconto.
- Atalhos de terra fazem o carro avançar 16% a mais, mas têm mais obstáculos.
- O duelo tem duas corridas, com troca de lado. Vence quem somar mais pontos.
- Botões de armadilha da polícia, no celular: segure para ver a mira, solte para usar, arraste para fora para cancelar.
- O ranking só recebe partidas terminadas no servidor. Não há cadastro: só apelido.
