import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { abrirBanco } from '../../infraestrutura/banco.js';
import { aplicarMigracoes } from '../../infraestrutura/migracoes.js';

const schemaV1 = readFileSync(new URL('../fixtures/schema-v1.sql', import.meta.url), 'utf8');

/** Cria um banco no formato antigo (só a primeira migração, user_version 1) com um usuário. */
function criarBancoVersao1(caminho: string): void {
  const banco = new DatabaseSync(caminho);
  banco.exec(schemaV1);
  banco.exec('PRAGMA user_version = 1;');
  banco.prepare("INSERT INTO usuarios (nome, email, hash_senha, criado_em) VALUES ('Ana', 'ana@x.com', 'h', 'agora')").run();
  banco.close();
}

const MIGRACOES = [
  '001-inicial.sql',
  '002-estoque.sql',
  '003-imagens.sql',
  '004-cadastro-ia.sql',
  '005-nfce.sql',
  '006-admin-e-exclusao.sql',
];

/** Banco numa versão antiga, montado com as migrações da época numa pasta à parte. */
function criarBancoNaVersao(versao: number, pasta: string): DatabaseSync {
  const pastaMigracoes = join(pasta, `migracoes-ate-${versao}`);
  mkdirSync(pastaMigracoes);
  for (const arquivo of MIGRACOES.slice(0, versao)) {
    copyFileSync(new URL(`../../migracoes/${arquivo}`, import.meta.url), join(pastaMigracoes, arquivo));
  }
  const banco = new DatabaseSync(join(pasta, `v${versao}.db`));
  banco.exec('PRAGMA foreign_keys = ON;');
  aplicarMigracoes(banco, pastaMigracoes);
  return banco;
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
      'itens_nfce',
      'lista_coleta_ajustes',
      'lojas',
      'movimentos_estoque',
      'nfce',
      'pagamentos_nfce',
      'produtos',
      'produtos_nao_encontrados',
      'usuarios',
    ]);
    expect(banco.prepare('PRAGMA user_version').get()).toEqual({ user_version: 7 });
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

    expect(banco.prepare('PRAGMA user_version').get()).toEqual({ user_version: 7 });
    expect(banco.prepare('SELECT email FROM usuarios').all()).toEqual([{ email: 'ana@x.com' }]);
    banco.close();
  });

  it('guarda a NFC-e com itens e pagamentos, o CNPJ da loja e a origem de cada preço', () => {
    const banco = abrirBanco(':memory:');
    const colunas = (tabela: string) =>
      banco
        .prepare('SELECT name FROM pragma_table_info(?)')
        .all(tabela)
        .map((linha) => linha.name);

    expect(colunas('lojas')).toContain('cnpj');
    expect(colunas('coletas_preco')).toContain('origem');
    expect(colunas('nfce')).toEqual(
      expect.arrayContaining(['chave', 'loja_id', 'numero', 'serie', 'emitida_em', 'situacao', 'xml_compactado']),
    );
    expect(colunas('itens_nfce')).toEqual(
      expect.arrayContaining(['chave', 'numero_item', 'produto_id', 'codigo', 'ean', 'quantidade_milesimos', 'valor_liquido_centavos']),
    );
    expect(colunas('pagamentos_nfce')).toEqual(expect.arrayContaining(['chave', 'forma', 'valor_centavos']));
    expect(colunas('alteracoes_produto')).toContain('nfce_chave');

    // O CNPJ identifica a loja: dois iguais não podem existir, mas várias lojas podem ficar sem CNPJ.
    banco.prepare("INSERT INTO lojas (nome, cnpj) VALUES ('A', '11222333000181'), ('B', NULL), ('C', NULL)").run();
    expect(() => banco.prepare("INSERT INTO lojas (nome, cnpj) VALUES ('D', '11222333000181')").run()).toThrow();
    expect(() => banco.prepare("INSERT INTO lojas (nome, cnpj) VALUES ('E', '11.222.333/0001-81')").run()).toThrow();
  });

  it('a migração da NFC-e preserva o histórico de alterações e marca as coletas que vieram da importação de vendas', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const banco = criarBancoNaVersao(4, pastaTemporaria);
    banco.exec(`
      INSERT INTO usuarios (id, nome, email, hash_senha) VALUES (1, 'Ana', 'ana@x.com', 'h');
      INSERT INTO lojas (id, nome, propria) VALUES (1, 'Loja', 1);
      INSERT INTO produtos (id, ean, nome) VALUES (1, NULL, 'CAFE'), (2, NULL, 'ACUCAR');
      INSERT INTO importacoes (id, loja_id, hash, total_produtos, total_vendas, importado_por) VALUES (1, 1, 'h1', 1, 1, 1);
      INSERT INTO movimentos_estoque (loja_id, produto_id, tipo, quantidade_milesimos, data, importacao_id, registrado_por)
        VALUES (1, 1, 'venda', -1000, '2026-09-19T10:08:29.000Z', 1, 1);
      INSERT INTO coletas_preco (produto_id, loja_id, preco_centavos, coletado_em, coletado_por) VALUES
        (1, 1, 1449, '2026-09-19T10:08:29.000Z', 1),
        (2, 1, 599, '2026-12-01T12:00:00.000Z', 1);
      INSERT INTO alteracoes_produto (produto_id, campo, valor_novo, origem, usuario_id, criado_em)
        VALUES (1, 'marca', 'PILAO', 'ia', 1, '2026-12-11T10:00:00.000Z');
    `);

    aplicarMigracoes(banco);

    expect(banco.prepare('PRAGMA user_version').get()).toEqual({ user_version: 7 });
    expect(banco.prepare('SELECT produto_id, origem FROM coletas_preco ORDER BY produto_id').all()).toEqual([
      { produto_id: 1, origem: 'importacao' },
      { produto_id: 2, origem: 'manual' },
    ]);
    expect(banco.prepare('SELECT produto_id, campo, valor_novo, origem FROM alteracoes_produto').all()).toEqual([
      { produto_id: 1, campo: 'marca', valor_novo: 'PILAO', origem: 'ia' },
    ]);
    // Agora o histórico aceita o NCM e o EAN que vieram da NFC-e; a lista continua fechada.
    banco
      .prepare(
        "INSERT INTO alteracoes_produto (produto_id, campo, valor_novo, origem, usuario_id, criado_em) VALUES (2, 'ncm', '17019900', 'nfce', 1, 'agora')",
      )
      .run();
    expect(() =>
      banco
        .prepare(
          "INSERT INTO alteracoes_produto (produto_id, campo, valor_novo, origem, usuario_id, criado_em) VALUES (2, 'ean', 'x', 'planilha', 1, 'agora')",
        )
        .run(),
    ).toThrow();
    banco.close();
  });

  it('a migração do administrador: a conta mais antiga vira admin, e coletas e contas são preservadas', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const banco = criarBancoNaVersao(5, pastaTemporaria);
    banco.exec(`
      INSERT INTO usuarios (id, nome, email, hash_senha) VALUES (3, 'Bia', 'bia@x.com', 'h'), (2, 'Ana', 'ana@x.com', 'h');
      INSERT INTO lojas (id, nome) VALUES (1, 'Loja');
      INSERT INTO produtos (id, nome) VALUES (1, 'CAFE');
      INSERT INTO coletas_preco (produto_id, loja_id, preco_centavos, coletado_em, coletado_por) VALUES (1, 1, 1449, 'agora', 3);
    `);

    aplicarMigracoes(banco);

    expect(banco.prepare('SELECT id, nome, perfil, ativo FROM usuarios ORDER BY id').all()).toEqual([
      { id: 2, nome: 'Ana', perfil: 'admin', ativo: 1 },
      { id: 3, nome: 'Bia', perfil: 'repositor', ativo: 1 },
    ]);
    expect(banco.prepare('SELECT preco_centavos, excluida_em, excluida_por FROM coletas_preco').all()).toEqual([
      { preco_centavos: 1449, excluida_em: null, excluida_por: null },
    ]);
    expect(() => banco.prepare("UPDATE usuarios SET perfil = 'rei'").run()).toThrow();
    banco.close();
  });

  it('a migração da lista de coleta: um ajuste por produto, um "não encontrado" por produto e loja', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const banco = criarBancoNaVersao(6, pastaTemporaria);
    banco.exec(`
      INSERT INTO usuarios (id, nome, email, hash_senha) VALUES (1, 'Ana', 'ana@x.com', 'h');
      INSERT INTO lojas (id, nome) VALUES (1, 'A'), (2, 'B');
      INSERT INTO produtos (id, nome) VALUES (1, 'CAFE');
      INSERT INTO coletas_preco (produto_id, loja_id, preco_centavos, coletado_em, coletado_por) VALUES (1, 1, 1449, 'agora', 1);
    `);

    aplicarMigracoes(banco);

    expect(banco.prepare('SELECT preco_centavos FROM coletas_preco').all()).toEqual([{ preco_centavos: 1449 }]);
    const ajustar = banco.prepare(
      'INSERT INTO lista_coleta_ajustes (produto_id, tipo, ajustado_por, ajustado_em) VALUES (?, ?, 1, ?)',
    );
    expect(() => ajustar.run(1, 'esconder', 'agora')).toThrow();
    ajustar.run(1, 'tirar', 'agora');
    expect(() => ajustar.run(1, 'incluir', 'agora')).toThrow();

    const marcar = banco.prepare(
      'INSERT INTO produtos_nao_encontrados (loja_id, produto_id, marcado_por, marcado_em) VALUES (?, 1, 1, ?)',
    );
    marcar.run(1, 'agora');
    marcar.run(2, 'agora');
    expect(() => marcar.run(1, 'agora')).toThrow();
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

  it.skipIf(process.getuid?.() === 0)('explica o erro quando a pasta do banco não pode ser escrita', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const pastaSemPermissao = join(pastaTemporaria, 'dados');
    mkdirSync(pastaSemPermissao);
    chmodSync(pastaSemPermissao, 0o555);
    const caminho = join(pastaSemPermissao, 'coletor.db');

    try {
      let erro: Error | undefined;
      try {
        abrirBanco(caminho);
      } catch (e) {
        erro = e as Error;
      }
      expect(erro?.message).toMatch(/Não foi possível abrir o banco/);
      expect(erro?.message).toContain(caminho);
      expect(erro?.message).toMatch(/chown/);
      expect(erro?.cause).toBeInstanceOf(Error);
    } finally {
      chmodSync(pastaSemPermissao, 0o755);
    }
  });

  it.skipIf(process.getuid?.() === 0)('explica o erro quando não é possível criar a pasta do banco', () => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'coletor-'));
    const pastaSemPermissao = join(pastaTemporaria, 'dados');
    mkdirSync(pastaSemPermissao);
    chmodSync(pastaSemPermissao, 0o555);
    const caminho = join(pastaSemPermissao, 'subpasta', 'coletor.db');

    try {
      expect(() => abrirBanco(caminho)).toThrow(/Não foi possível abrir o banco/);
    } finally {
      chmodSync(pastaSemPermissao, 0o755);
    }
  });
});
