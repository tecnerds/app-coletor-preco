-- Foto do produto: cópia baixada do Open Food Facts ou foto tirada pelo app.
-- O arquivo fica na pasta de imagens (PASTA_IMAGENS); aqui fica só o nome.
CREATE TABLE imagens_produto (
  produto_id INTEGER PRIMARY KEY REFERENCES produtos(id),
  arquivo TEXT NOT NULL UNIQUE,
  origem TEXT NOT NULL CHECK (origem IN ('openfoodfacts', 'foto')),
  enviado_por INTEGER REFERENCES usuarios(id),          -- só na foto tirada pelo app
  criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Última tentativa de buscar a foto no catálogo externo: evita repetir a busca e limita quantas são feitas por dia.
CREATE TABLE buscas_imagem (
  produto_id INTEGER PRIMARY KEY REFERENCES produtos(id),
  resultado TEXT NOT NULL CHECK (resultado IN ('encontrada', 'nao_encontrada', 'indisponivel')),
  buscado_em TEXT NOT NULL
);
CREATE INDEX idx_buscas_imagem_data ON buscas_imagem (buscado_em);
