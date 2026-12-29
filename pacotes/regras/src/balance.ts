/**
 * NÚMEROS DE EQUILÍBRIO DO JOGO
 * Tudo que muda dificuldade, força, tempo e distância está aqui.
 * Unidades: metros, segundos, metros por segundo (m/s). Para km/h, multiplique por 3,6.
 * Depois de mudar, monte o jogo de novo (veja o LEIA-ME).
 */
export const B = {
  simulacao: {
    dt: 1 / 60, // passo fixo da física, em segundos
  },

  pista: {
    comprimento: 14000, // distância da largada até a divisa
    comprimentoTreino: 3200, // tamanho da pista de treino
    trecho: 5, // tamanho de cada pedaço da estrada
    faixa: 3.5, // largura de uma faixa
    acostamento: 2, // largura do acostamento de cada lado
    raioMinimo: 250, // curva mais fechada permitida
    visao: 350, // até onde a câmera enxerga
    limite: 8.6, // até onde o centro do carro pode ir para o lado (depois é a cerca)
    limiteAtalho: 15.6, // limite lateral dentro de um atalho de terra
    limiteOficina: 10.4, // limite lateral dentro da oficina relâmpago
    inicioLeve: 600, // primeiros metros com poucos obstáculos
    passagemMinima: 3.5, // largura que sempre fica livre
    tempoEntreDesvios: 1.2, // segundos entre um desvio obrigatório e o próximo
    avisoAntes: 180, // distância mínima em que o perigo já aparece
    transicao: 420, // metros para trocar a luz de um trecho para outro
  },

  carro: {
    fugitivo: {
      vMax: 62, // velocidade máxima (223 km/h)
      vMaxNitro: 76, // velocidade máxima com nitro (274 km/h)
      aceleracao: 14, // aceleração base
      lateral: 9, // velocidade máxima para o lado
      freio: 26, // força do freio
      resistencia: 100, // vida do carro
      largura: 1.98, // tamanho usado nas batidas
      comprimento: 4.6, // tamanho usado nas batidas
    },
    viatura: {
      vMax: 64, // velocidade máxima (230 km/h)
      vMaxNitro: 75, // velocidade máxima com turbo (270 km/h)
      aceleracao: 13, // aceleração base
      lateral: 8, // velocidade máxima para o lado
      freio: 26, // força do freio
      resistencia: 140, // vida da viatura
      largura: 1.94, // tamanho usado nas batidas
      comprimento: 4.9, // tamanho usado nas batidas
    },
    respostaLateral: 8, // rapidez com que o carro obedece ao volante
    derivaCurva: 0.35, // quanto a curva empurra o carro para fora
    velocidadeVolantePleno: 16, // abaixo disso o carro vira menos
    freioDeMao: 15, // força do freio de mão
    freioDeMaoLateral: 1.35, // ganho para virar com o freio de mão
    arrasto: 1.6, // quanto perde por segundo sem acelerar
    acostamentoAderencia: 0.75, // aderência na terra do acostamento
    acostamentoVMax: 0.8, // velocidade máxima na terra (20% menor)
    chuvaAderencia: 0.93, // aderência no asfalto molhado
    gravidade: 22, // queda depois de saltos
    controleNoAr: 0.15, // quanto dá para virar no ar
    invulneravel: 1.2, // tempo piscando sem receber dano depois de bater
    protecaoControle: 3, // proteção depois de um efeito que tira o controle
    raspar: 9, // perda de velocidade ao raspar na cerca
    velocidadeLargada: 24, // velocidade na largada
  },

  viatura: {
    voltaEm: 4, // segundos para voltar depois de destruída
    voltaAtras: 120, // metros atrás do fugitivo onde ela volta
    longe: 350, // a partir dessa distância ganha ajuda para voltar à ação
    ajudaLonge: 0.06, // ajuda máxima de velocidade (6%)
    quebraMatoDano: 1.5, // multiplica o dano que o quebra-mato causa
    quebraMatoDefesa: 0.5, // multiplica o dano que a viatura sofre de frente
    radarACada: 1.5, // intervalo do radar
    sireneAlcance: 95, // distância em que o trânsito abre passagem
    holofoteAlcance: 90, // distância em que o holofote marca o fugitivo
  },

  batida: {
    danoPorMs: 1.15, // dano por m/s de diferença numa batida de frente ou traseira
    danoLateralPorMs: 1.4, // dano por m/s numa batida de lado
    danoMaximo: 32, // teto de dano entre jogadores
    empurraoLateral: 5.2, // força do empurrão para o lado
    diferencaMinima: 2.5, // abaixo disso é só um encostão
    transito: { moto: 15, leve: 18, medio: 22, pesado: 30 }, // dano ao bater no trânsito
    transitoVelocidade: 0.62, // quanto da velocidade sobra depois de bater no trânsito
  },

  cerco: {
    distancia: 8, // distância para uma viatura cercar
    lateral: 4, // diferença lateral máxima
    ganho: [0, 20, 30, 36], // % por segundo com 1, 2 e 3+ viaturas
    queda: 12, // % por segundo sem ninguém perto
    largada: [5, 16], // no começo o cerco quase não enche: cresce do 5º ao 16º segundo
    lentoVelocidade: 5, // 18 km/h
    lentoTempo: 3, // segundos abaixo dessa velocidade para ser capturado
    lentoDistancia: 15, // viatura precisa estar a menos disso
    alerta1: 50, // primeira mudança de cor e som
    alerta2: 80, // segunda mudança de cor e som
  },

  nitro: {
    maximo: 100, // barra cheia
    inicial: 45, // barra na largada
    duracao: 3, // segundos de nitro com a barra cheia
    minimoParaLigar: 8, // carga mínima para acender
    empuxo: 1.75, // multiplica a aceleração
    recargaBase: 2.6, // por segundo, acima de 180 km/h
    quaseBatida: 13, // ganho ao passar raspando
    vacuo: 24, // por segundo atrás de veículo grande
    item: 55, // ganho ao pegar o item de nitro
  },

  arriscada: {
    quaseBatidaFolga: 0.6, // folga máxima para contar como quase batida
    vacuoTempo: 1, // segundos atrás do veículo antes de encher
    vacuoMin: 3, // distância mínima do vácuo
    vacuoMax: 24, // distância máxima do vácuo
  },

  itens: {
    espacos: 3, // quantos itens o fugitivo guarda
    aCada: 235, // metros entre itens na pista
    blindagem: 6, // segundos de proteção
    reparo: 35, // resistência recuperada
    fumaca: 4, // segundos de cortina
    oleo: 8, // segundos que a mancha fica na pista
    pulsoAlcance: 30, // alcance do pulso elétrico
    pulsoTempo: 2.5, // tempo que a viatura fica sem poderes
    ima: 8, // duração do ímã
    imaAlcance: 22, // alcance do ímã
    todoTerreno: 10, // duração do pneu todo-terreno
    bloqueador: 7, // tempo fora do radar
    isca: 6, // duração do carro falso no radar
    reflexoSolo: 2, // duração do reflexo no solo
    reflexoEscala: 0.6, // velocidade do jogo durante o reflexo no solo
    reflexoOnline: 5, // tempo mostrando o melhor caminho no online
    oficinaReparo: 25, // reparo da oficina relâmpago
    oficinaVMax: 25, // 90 km/h: acima disso a oficina não atende
  },

  obstaculos: {
    lama: { velocidade: 0.65, controle: 0.45, tempo: 1.2 }, // cai até 35% e o volante fica mole
    poca: { acimaDe: 44.4, controle: 0.3, tempo: 0.7 }, // aquaplana acima de 160 km/h
    oleo: { tempo: 1, deslize: 5.5 }, // desliza para o lado
    buraco: { dano: 8, velocidade: 0.88, espera: 0.6 }, // dano, perda de 12% e pausa entre buracos
    areia: { aderencia: 0.6 },
    cone: { dano: 2, velocidade: 0.985 },
    barreira: { dano: 35, velocidade: 0.12 },
    cavalete: { dano: 12, velocidade: 0.82 },
    tronco: { dano: 25, velocidade: 0.45 },
    pedra: { dano: 20, velocidade: 0.6, tempo: 2.6 }, // tempo = segundos entre o aviso e a queda
    galhos: { aderencia: 0.85 },
    quebraMolas: { acimaDe: 33.3, salto: 3.1, ganho: 0.075 }, // acima de 120 km/h o carro salta
    caixa: { dano: 10, velocidade: 0.85, aCada: 1.6 }, // carga que cai do caminhão
    fio: { tempo: 2 }, // sem nitro e sem painel
    neblina: { visao: 90 }, // alcance da visão dentro da neblina
    vento: { forca: 2.3 }, // empurrão lateral na ponte
    rampa: { subida: 9 }, // velocidade para cima na rampa
    avisoFaixa: 2, // segundos de aviso da faixa na neblina
    obrasAviso: 250, // placas de obra aparecem antes dessa distância
  },

  energia: {
    maximo: 100, // energia de operação máxima
    inicial: 40, // energia na largada
    porSegundo: 5, // recarga por segundo
    porAcerto: 8, // bônus a cada acerto
  },

  /** As 12 funções da polícia: energia gasta, recarga e efeito. */
  funcoes: {
    turbo: { energia: 25, recarga: 8, tempo: 2.5 },
    toque: { energia: 20, recarga: 7, aviso: 1, rodopio: 0.9, distancia: 7, lateral: 3.3, contato: 2.45 },
    pregos: { energia: 40, recarga: 18, adiante: 220, tempo: 5, vMax: 0.78, controle: 0.68, duracao: 14 },
    bloqueio: { energia: 55, recarga: 28, adiante: 300, dano: 30, duracao: 16, separacao: 400 },
    helicoptero: { energia: 50, recarga: 30, tempo: 10 },
    drone: { energia: 30, recarga: 16, alcance: 420 },
    pulso: { energia: 40, recarga: 20, mira: 1.2, alcance: 70, tolerancia: 2.4, corte: 3 },
    gancho: { energia: 45, recarga: 22, alcance: 10, aviso: 1, tempo: 2.5, puxao: 9, zigueZague: 2 },
    reforco: { energia: 50, recarga: 30, tempo: 15, atras: 90 },
    barreiraMovel: { energia: 35, recarga: 16, adiante: 190, passo: 62, duracao: 14 },
    semaforo: { energia: 30, recarga: 20, tempo: 5, aviso: 1 },
    blindagem: { energia: 25, recarga: 15, tempo: 5 },
  },

  transito: {
    velocidades: [27, 25.5, 24, 22.5], // velocidade em cada faixa, da esquerda para a direita
    espacamento: [120, 100, 92, 62], // metros médios entre veículos em cada um dos 4 trechos
    adiante: 460, // distância em que o veículo entra em cena
    atras: 160, // distância em que ele sai de cena
    trocaDeFaixa: 1.9, // velocidade lateral ao trocar de faixa
    setaAntes: 0.9, // segundos de seta antes de mudar
  },

  /**
   * Robôs. reacao: segundos até reagir. erro: metros de erro na direção. poder: vontade de usar itens e funções.
   * visao: segundos à frente que enxerga. nitro: chance de usar nitro na hora certa. ousadia: o quanto arrisca no trânsito.
   * ritmo: parte da velocidade máxima que o robô mantém.
   * ataque e recuo: a viatura robô ataca por alguns segundos e depois toma distância.
   * folga: segundos perto do fugitivo antes do primeiro ataque.
   */
  robos: {
    facil: { reacao: 0.45, erro: 0.42, poder: 0.35, visao: 2.8, nitro: 0.55, ousadia: 0.8, ritmo: 0.92, ataque: [2, 3.2], recuo: [5, 8], folga: 13 },
    normal: { reacao: 0.28, erro: 0.38, poder: 0.65, visao: 2.4, nitro: 0.8, ousadia: 0.85, ritmo: 1, ataque: [6, 8.5], recuo: [1.5, 2.3], folga: 6 },
    dificil: { reacao: 0.18, erro: 0.2, poder: 1, visao: 2.7, nitro: 1, ousadia: 1, ritmo: 1, ataque: [6.5, 9.5], recuo: [1.2, 2], folga: 5 },
  },

  /**
   * Corrida sozinho: parte do dano que a pessoa recebe em cada nível.
   * comeco vale nos primeiros 20 segundos; depois cresce até `dano`. No online ninguém tem desconto.
   */
  aprendizado: {
    facil: { comeco: 0.18, dano: 0.26 },
    normal: { comeco: 0.3, dano: 0.42 },
    dificil: { comeco: 1, dano: 1 },
  },

  /** Ajuste para partidas com menos viaturas: elas trabalham mais rápido. */
  porQuantidade: {
    energia: [1, 1.5, 1.2, 1], // multiplica a recarga de energia com 0, 1, 2 e 3 viaturas
  },

  pontos: {
    metro: 0.5, // por metro percorrido (fugitivo)
    perseguicao: 14, // por segundo a menos de 40 m do fugitivo (polícia)
    quaseBatida: 60, // passar raspando
    vacuo: 15, // por segundo no vácuo
    item: 40, // usar um item
    ficha: 10, // pegar uma ficha
    acerto: 180, // função policial que acertou
    dano: 6, // por ponto de dano causado ao rival
    vitoria: 4000, // vencer a partida
    tempoBonus: 12, // por segundo abaixo do tempo de referência
    tempoReferencia: 300, // segundos
    equipe: 700, // captura com funções de policiais diferentes
  },

  rede: {
    atrasoMaximo: 0.15, // compensação máxima de atraso (150 ms)
    voltarEm: 20, // segundos para voltar depois de cair
    procuraRapida: 12, // segundos procurando gente na partida rápida
    contagem: 4, // contagem regressiva
  },
};
export type Balance = typeof B;
