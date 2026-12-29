-- Histórico de partidas confirmadas pelo servidor. O ranking semanal sai daqui.
CREATE TABLE IF NOT EXISTS partidas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  apelido    TEXT    NOT NULL CHECK (length(apelido) <= 28),
  lado       TEXT    NOT NULL CHECK (lado IN ('fugitivo', 'policia')),
  resultado  TEXT    NOT NULL CHECK (resultado IN ('venceu', 'perdeu')),
  pontos     INTEGER NOT NULL CHECK (pontos >= 0),
  tempo      REAL    NOT NULL,           -- segundos
  distancia  INTEGER NOT NULL,           -- metros percorridos pelo fugitivo
  modo       TEXT    NOT NULL,
  data       INTEGER NOT NULL            -- milissegundos desde 1970 (UTC)
);
CREATE INDEX IF NOT EXISTS idx_ranking ON partidas (lado, data, pontos DESC);

-- Os 50 melhores da semana de um lado, com o melhor resultado de cada apelido.
CREATE VIEW IF NOT EXISTS melhores_semana AS
SELECT apelido, lado, resultado, MAX(pontos) AS pontos, tempo, distancia, data
FROM partidas
WHERE data >= (CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400) * 1000
GROUP BY lado, apelido;
