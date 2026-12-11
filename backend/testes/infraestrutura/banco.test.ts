import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { abrirBanco } from '../../infraestrutura/banco.js';

const schemaV1 = readFileSync(new URL('../fixtures/schema-v1.sql', import.meta.url), 'utf8');

/** Cria um banco no formato antigo (só a primeira migração, user_version 1) com um usuário. */
function criarBancoVersao1(caminho: string): void {
  const banco = new DatabaseSync(caminho);
  banco.exec(schemaV1);
  banco.exec('PRAGMA user_version = 1;');
  banco.prepare("INSERT INTO usuarios (nome, email, hash_senha, criado_em) VALUES ('Ana', 'ana@x.com', 'h', 'agora')").run();
  banco.close();
}

describe('abrirBanco', () => {
  let pastaTemporaria: string | undefined;

  afterEach(() => {
    if (pastaTemporaria) rmSync(pastaTemporaria, { recursive: true, force: true });
    pastaTemporaria = undefined;
  });

  it('cria as tabelas definidas nas migrações', () => {
    const banco = abrirBanco(':memory:');

    const tabelas = banco
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((linha) => linha.name);

    expect(tabelas).toEqual([
      'alteracoes_produto',
      'buscas_imagem',
      'codigos_produto_loja',
      'coletas_preco',
      'identificacoes',
      'imagens_produto',
      'importacoes',
      'lojas',
      'movimentos_estoque',
      'produtos',
      'usuarios',
    ]);
    expect(banco.prepare('PRAGMA user_version').get()).toEqual({ user_version: 4 });
  });

  it('guarda no produto os dados do cadastro do ERP e marca a foto pronta para e-commerce', () => {
    const banco = abrirBanco(':memory:');
    const colunas = (tabela: string) =>
      banco
        .prepare('SELECT name FROM pragma_table_info(?)')
        .all(tabela)
        .map((linha) => linha.name);

    expect(colunas('produtos')).toEqual(
      expect.arrayContaining(['marca', 'categoria', 'subcategoria', 'codigo_barras_erp']),
    );
    expect(colunas('imagens_produto')).toEqual(expect.arrayContaining(['ecommerce', 'arquivo_original']));
  });

  it('aplica as migrações pendentes de um banco existente, preservando os dados', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const caminho = join(pastaTemporaria, 'antigo.db');
    criarBancoVersao1(caminho);

    const banco = abrirBanco(caminho);

    expect(banco.prepare('PRAGMA user_version').get()).toEqual({ user_version: 4 });
    expect(banco.prepare('SELECT email FROM usuarios').all()).toEqual([{ email: 'ana@x.com' }]);
    banco.close();
  });

  it('ativa a verificação de chaves estrangeiras', () => {
    const banco = abrirBanco(':memory:');

    expect(banco.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
  });

  it('cria a pasta do arquivo de banco se ela não existir', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const caminho = join(pastaTemporaria, 'subpasta', 'teste.db');

    expect(() => abrirBanco(caminho).close()).not.toThrow();
  });
});
