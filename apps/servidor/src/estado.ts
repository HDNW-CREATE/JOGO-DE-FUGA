import { schema, t, type SchemaType } from "@colyseus/schema";

/** O que todo mundo na sala enxerga antes e depois da corrida. */
export const Jogador = schema({
  sessao: t.string(),
  apelido: t.string(),
  desejo: t.string(), // fugitivo, policia ou tanto
  lado: t.string(), // lado sorteado para a partida
  cor: t.uint8(),
  pronto: t.boolean(),
  conectado: t.boolean(),
  aparelho: t.string(),
  veiculo: t.int16(),
  total: t.uint32(), // pontos somados (duelo)
  ping: t.uint16(),
  revanche: t.boolean(),
  f0: t.uint8(), f1: t.uint8(), f2: t.uint8(), f3: t.uint8(),
}, "Jogador");
export type Jogador = SchemaType<typeof Jogador>;

export const EstadoSala = schema({
  fase: t.string(),
  modo: t.string(),
  codigo: t.string(),
  privada: t.boolean(),
  dono: t.string(),
  espera: t.uint8(), // segundos que faltam na procura
  rodada: t.uint8(),
  robos: t.uint8(), // vagas completadas por robôs
  jogadores: t.map(Jogador),
}, "EstadoSala");
export type EstadoSala = SchemaType<typeof EstadoSala>;
