import type { Comando, Evento, Fim, Mundo, MsgResultado, Veiculo } from "@fuga/regras";
import type { Visual } from "../render/carros.ts";

/** O que a tela precisa saber de uma corrida, seja no aparelho ou pela internet. */
export interface Partida {
  readonly mundo: Mundo;
  readonly online: boolean;
  readonly treino: boolean;
  /** veículo de quem está jogando */
  eu: Veiculo;
  /** quanto do próximo passo já passou, para o movimento ficar liso */
  alfa: number;
  /** segundos até a largada (0 = valendo) */
  contagem: number;
  /** 1 = normal; menor durante o item Reflexo no solo */
  ritmo: number;
  pausada: boolean;
  /** melhor caminho mostrado pelo item Reflexo no online; -99 = desligado */
  guiaX: number;
  /** correção da rede ainda não absorvida (sempre 0 no solo) */
  desvioS: number;
  desvioX: number;
  nomes: Map<number, string>;
  /** avança o jogo; os acontecimentos novos ficam em `eventos` até o próximo quadro */
  atualizar(dt: number, c: Comando): void;
  readonly eventos: Evento[];
  resultado: MsgResultado | null;
  fim: Fim | null;
  visualDe(id: number): Visual | null;
  sair(): void;
}
