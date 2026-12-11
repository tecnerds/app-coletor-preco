-- Schema do coletor de preços (SQLite).
-- Aplicado na inicialização por abrirBanco(); todos os comandos são idempotentes.
-- Datas em ISO-8601 UTC (TEXT). Preços em centavos (INTEGER) para evitar erro de ponto flutuante.

CREATE TABLE IF NOT EXISTS usuarios (
  id          INTEGER PRIMARY KEY,
  nome        TEXT    NOT NULL,
  email       TEXT    NOT NULL UNIQUE,
  hash_senha  TEXT    NOT NULL,
  criado_em   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS lojas (
  id          INTEGER PRIMARY KEY,
  nome        TEXT    NOT NULL,
  rede        TEXT,
  cidade      TEXT,
  endereco    TEXT,
  criado_em   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS produtos (
  id          INTEGER PRIMARY KEY,
  ean         TEXT    NOT NULL UNIQUE,
  nome        TEXT    NOT NULL,
  marca       TEXT,
  unidade     TEXT,
  criado_em   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS coletas_preco (
  id              INTEGER PRIMARY KEY,
  produto_id      INTEGER NOT NULL REFERENCES produtos(id),
  loja_id         INTEGER NOT NULL REFERENCES lojas(id),
  preco_centavos  INTEGER NOT NULL CHECK (preco_centavos > 0),
  em_promocao     INTEGER NOT NULL DEFAULT 0 CHECK (em_promocao IN (0, 1)),
  coletado_em     TEXT    NOT NULL,
  coletado_por    INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_coletas_produto_loja_data
  ON coletas_preco (produto_id, loja_id, coletado_em DESC);
