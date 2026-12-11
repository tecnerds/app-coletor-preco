-- Cadastro no padrão do ERP, completado pela câmera e pela IA, com foto pronta para e-commerce.

-- Dados do cadastro do ERP que a importação de vendas não trazia. codigo_barras_erp guarda o código
-- como o ERP gravou (muitas vezes em notação científica, 7,89608E+12) para conferir o EAN lido.
ALTER TABLE produtos ADD COLUMN categoria TEXT;
ALTER TABLE produtos ADD COLUMN subcategoria TEXT;
ALTER TABLE produtos ADD COLUMN codigo_barras_erp TEXT;

-- Foto recortada e centralizada em fundo branco (1200x1200), pronta para e-commerce. A foto
-- original fica numa pasta que não é servida; aqui fica só o nome do arquivo.
ALTER TABLE imagens_produto ADD COLUMN ecommerce INTEGER NOT NULL DEFAULT 0 CHECK (ecommerce IN (0, 1));
ALTER TABLE imagens_produto ADD COLUMN arquivo_original TEXT;

-- Cada foto da frente de um produto tirada pelo app: o que a IA leu, o produto achado e, depois
-- da dupla confirmação do repositor (foto e código de barras), o que foi gravado.
CREATE TABLE identificacoes (
  id INTEGER PRIMARY KEY,
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  foto_arquivo TEXT NOT NULL UNIQUE,
  ia_chamada INTEGER NOT NULL DEFAULT 0 CHECK (ia_chamada IN (0, 1)),  -- conta no limite diário
  leitura TEXT,                                                           -- JSON do que a IA leu
  situacao TEXT NOT NULL DEFAULT 'aberta' CHECK (situacao IN ('aberta', 'confirmada', 'desfeita')),
  produto_id INTEGER REFERENCES produtos(id),
  imagem_ecommerce TEXT,
  ean_confirmado TEXT,
  criado_em TEXT NOT NULL,
  confirmado_em TEXT
);
CREATE INDEX idx_identificacoes_criado_em ON identificacoes (criado_em);

-- Histórico de cada campo preenchido no cadastro, para auditar e desfazer.
CREATE TABLE alteracoes_produto (
  id INTEGER PRIMARY KEY,
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  campo TEXT NOT NULL CHECK (campo IN ('ean', 'marca', 'categoria', 'subcategoria', 'imagem')),
  valor_anterior TEXT,
  valor_novo TEXT,
  origem TEXT NOT NULL CHECK (origem IN ('leitor', 'ia', 'repositor')),
  identificacao_id INTEGER REFERENCES identificacoes(id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  imagem_anterior TEXT,                                   -- JSON da foto trocada (campo imagem), para desfazer
  criado_em TEXT NOT NULL,
  desfeita_em TEXT
);
CREATE INDEX idx_alteracoes_produto_identificacao ON alteracoes_produto (identificacao_id);
