-- NFC-e da loja própria, importada do XML que o emissor guarda (Alterdata): notas, itens e pagamentos.
-- Cada item vira venda no estoque, preço do caixa e, quando o produto não tem, o EAN e o NCM.

-- CNPJ da loja (14 dígitos): confere o emitente das notas importadas e identifica a loja.
ALTER TABLE lojas ADD COLUMN cnpj TEXT CHECK (cnpj IS NULL OR (length(cnpj) = 14 AND cnpj NOT GLOB '*[^0-9]*'));
CREATE UNIQUE INDEX idx_lojas_cnpj ON lojas (cnpj) WHERE cnpj IS NOT NULL;

-- De onde veio o preço: coleta na gôndola (manual), importação de vendas ou NFC-e (preço do caixa).
ALTER TABLE coletas_preco ADD COLUMN origem TEXT NOT NULL DEFAULT 'manual'
  CHECK (origem IN ('manual', 'importacao', 'nfce'));
-- As coletas gravadas pela importação de vendas têm a data da última venda do produto naquela importação.
UPDATE coletas_preco SET origem = 'importacao'
 WHERE EXISTS (
   SELECT 1 FROM movimentos_estoque m
    WHERE m.importacao_id IS NOT NULL AND m.tipo = 'venda'
      AND m.loja_id = coletas_preco.loja_id
      AND m.produto_id = coletas_preco.produto_id
      AND m.data = coletas_preco.coletado_em
 );

CREATE TABLE nfce (
  chave TEXT PRIMARY KEY CHECK (length(chave) = 44),
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  numero INTEGER NOT NULL,
  serie INTEGER NOT NULL,
  emitida_em TEXT NOT NULL,                                  -- dhEmi em UTC
  tipo_emissao INTEGER NOT NULL,                             -- 1 normal, 9 contingência offline
  situacao TEXT NOT NULL DEFAULT 'autorizada' CHECK (situacao IN ('autorizada', 'cancelada')),
  protocolo TEXT NOT NULL,
  autorizada_em TEXT,
  cancelada_em TEXT,
  valor_produtos_centavos INTEGER NOT NULL,
  desconto_centavos INTEGER NOT NULL DEFAULT 0,
  valor_total_centavos INTEGER NOT NULL,
  tributos_centavos INTEGER,                                 -- vTotTrib (Lei 12.741/2012)
  troco_centavos INTEGER NOT NULL DEFAULT 0,
  consumidor_identificado INTEGER NOT NULL DEFAULT 0 CHECK (consumidor_identificado IN (0, 1)),
  xml_compactado BLOB NOT NULL,                              -- XML original sem o consumidor, em deflate
  importacao_id INTEGER NOT NULL REFERENCES importacoes(id),
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_nfce_loja_emissao ON nfce (loja_id, emitida_em);

CREATE TABLE itens_nfce (
  chave TEXT NOT NULL REFERENCES nfce(chave),
  numero_item INTEGER NOT NULL,
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  codigo TEXT NOT NULL,                                      -- cProd (PLU com 6 dígitos)
  ean TEXT,
  descricao TEXT NOT NULL,
  ncm TEXT,
  cfop TEXT,
  unidade TEXT,
  quantidade_milesimos INTEGER NOT NULL CHECK (quantidade_milesimos > 0),
  preco_unitario_centavos INTEGER NOT NULL,
  valor_bruto_centavos INTEGER NOT NULL,
  desconto_centavos INTEGER NOT NULL DEFAULT 0,
  outros_centavos INTEGER NOT NULL DEFAULT 0,
  valor_liquido_centavos INTEGER NOT NULL,                   -- bruto − desconto + outros
  PRIMARY KEY (chave, numero_item)
);
CREATE INDEX idx_itens_nfce_produto ON itens_nfce (produto_id);

CREATE TABLE pagamentos_nfce (
  chave TEXT NOT NULL REFERENCES nfce(chave),
  ordem INTEGER NOT NULL,
  forma TEXT NOT NULL,                                       -- tPag: 01 dinheiro, 03 crédito, 04 débito, 17 PIX...
  valor_centavos INTEGER NOT NULL,
  PRIMARY KEY (chave, ordem)
);

-- Histórico do cadastro: passa a aceitar o NCM e a origem NFC-e, com a nota de onde o valor veio.
-- O SQLite não altera CHECK; a tabela é recriada, como a 002 fez com produtos.
CREATE TABLE alteracoes_produto_nova (
  id INTEGER PRIMARY KEY,
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  campo TEXT NOT NULL CHECK (campo IN ('ean', 'marca', 'categoria', 'subcategoria', 'imagem', 'ncm')),
  valor_anterior TEXT,
  valor_novo TEXT,
  origem TEXT NOT NULL CHECK (origem IN ('leitor', 'ia', 'repositor', 'nfce')),
  identificacao_id INTEGER REFERENCES identificacoes(id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  imagem_anterior TEXT,
  criado_em TEXT NOT NULL,
  desfeita_em TEXT,
  nfce_chave TEXT REFERENCES nfce(chave)
);
INSERT INTO alteracoes_produto_nova
  (id, produto_id, campo, valor_anterior, valor_novo, origem, identificacao_id, usuario_id, imagem_anterior, criado_em, desfeita_em)
  SELECT id, produto_id, campo, valor_anterior, valor_novo, origem, identificacao_id, usuario_id, imagem_anterior, criado_em, desfeita_em
    FROM alteracoes_produto;
DROP TABLE alteracoes_produto;
ALTER TABLE alteracoes_produto_nova RENAME TO alteracoes_produto;
CREATE INDEX idx_alteracoes_produto_identificacao ON alteracoes_produto (identificacao_id);
