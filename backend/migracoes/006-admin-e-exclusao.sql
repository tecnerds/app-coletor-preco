-- Perfil de administrador, contas que podem ser desativadas e exclusão de coletas erradas.

-- admin: cria e desativa contas e exclui coletas de qualquer pessoa; repositor: só as próprias.
ALTER TABLE usuarios ADD COLUMN perfil TEXT NOT NULL DEFAULT 'repositor' CHECK (perfil IN ('admin', 'repositor'));
ALTER TABLE usuarios ADD COLUMN ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1));
-- Nos bancos que já existem, a conta mais antiga é a de quem instalou o app.
UPDATE usuarios SET perfil = 'admin' WHERE id = (SELECT min(id) FROM usuarios);

-- A coleta errada não é apagada: fica marcada com quem excluiu e quando, e sai das consultas.
ALTER TABLE coletas_preco ADD COLUMN excluida_em TEXT;
ALTER TABLE coletas_preco ADD COLUMN excluida_por INTEGER REFERENCES usuarios(id);
