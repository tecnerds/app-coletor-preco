-- Estoque por loja própria e importação de vendas.
-- produtos: ean opcional + ncm (o SQLite exige recriar a tabela para tirar o NOT NULL).
CREATE TABLE produtos_novo (
  id INTEGER PRIMARY KEY, ean TEXT UNIQUE, nome TEXT NOT NULL, marca TEXT, unidade TEXT, ncm TEXT,
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO produtos_novo (id, ean, nome, marca, unidade, criado_em)
  SELECT id, ean, nome, marca, unidade, criado_em FROM produtos;
DROP TABLE produtos;
ALTER TABLE produtos_novo RENAME TO produtos;

ALTER TABLE lojas ADD COLUMN propria INTEGER NOT NULL DEFAULT 0 CHECK (propria IN (0, 1));

CREATE TABLE codigos_produto_loja (
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  codigo TEXT NOT NULL,
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  PRIMARY KEY (loja_id, codigo)
);

CREATE TABLE importacoes (
  id INTEGER PRIMARY KEY,
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  hash TEXT NOT NULL,
  origem TEXT,
  periodo_inicio TEXT, periodo_fim TEXT,
  total_produtos INTEGER NOT NULL, total_vendas INTEGER NOT NULL,
  importado_por INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (loja_id, hash)
);

CREATE TABLE movimentos_estoque (
  id INTEGER PRIMARY KEY,
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('entrada', 'venda', 'inventario', 'ajuste')),
  quantidade_milesimos INTEGER NOT NULL,                 -- + entra, - sai
  quantidade_contada_milesimos INTEGER,                  -- só no inventário
  custo_unitario_centavos INTEGER CHECK (custo_unitario_centavos > 0),
  documento TEXT,                                        -- nº da nota, observação
  data TEXT NOT NULL,                                    -- quando aconteceu (ISO UTC)
  importacao_id INTEGER REFERENCES importacoes(id),
  registrado_por INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (tipo = 'inventario' OR quantidade_milesimos <> 0)
);
CREATE INDEX idx_movimentos_loja_produto_data ON movimentos_estoque (loja_id, produto_id, data);
