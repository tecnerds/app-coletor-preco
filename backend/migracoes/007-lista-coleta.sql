-- Lista de coleta: o que conferir na visita a uma loja. Ela é calculada das vendas; aqui ficam só
-- os ajustes do administrador e o que não foi achado em cada loja.

-- Vale para todas as lojas. incluir: soma à lista; tirar: dá lugar ao próximo mais vendido.
CREATE TABLE lista_coleta_ajustes (
  produto_id INTEGER PRIMARY KEY REFERENCES produtos(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('incluir', 'tirar')),
  ajustado_por INTEGER NOT NULL REFERENCES usuarios(id),
  ajustado_em TEXT NOT NULL
);

-- Produto procurado e não achado na loja: sai dos pendentes por alguns dias. Só a última marcação interessa.
CREATE TABLE produtos_nao_encontrados (
  loja_id INTEGER NOT NULL REFERENCES lojas(id),
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  marcado_por INTEGER NOT NULL REFERENCES usuarios(id),
  marcado_em TEXT NOT NULL,
  PRIMARY KEY (loja_id, produto_id)
);
