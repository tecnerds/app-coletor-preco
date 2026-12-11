import { readdirSync, readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

// A pasta migracoes/ fica na raiz do backend; o build a copia para dist/migracoes/, então o caminho vale nos dois.
const PASTA_PADRAO = new URL('../migracoes/', import.meta.url);
const PADRAO_ARQUIVO = /^(\d+)-.+\.sql$/;

export interface Migracao {
  versao: number;
  arquivo: string;
  sql: string;
}

/** Aplica, em ordem, as migrações NNN-*.sql com número maior que o PRAGMA user_version. */
export function aplicarMigracoes(banco: DatabaseSync, pasta: URL | string = PASTA_PADRAO): void {
  const pendentes = migracoesPendentes(banco, pasta);
  if (pendentes.length === 0) return;

  // Recriar tabela exige FKs desligadas, e o pragma é ignorado dentro de transação.
  banco.exec('PRAGMA foreign_keys = OFF;');
  try {
    for (const migracao of pendentes) aplicar(banco, migracao);
  } finally {
    banco.exec('PRAGMA foreign_keys = ON;');
  }
}

function aplicar(banco: DatabaseSync, migracao: Migracao): void {
  banco.exec('BEGIN;');
  try {
    banco.exec(migracao.sql);
    if (banco.prepare('PRAGMA foreign_key_check').all().length > 0) {
      throw new Error(`Migração ${migracao.arquivo} deixou violações de chave estrangeira`);
    }
    // user_version não aceita parâmetro; a versão vem do nome do arquivo e já é um inteiro.
    banco.exec(`PRAGMA user_version = ${migracao.versao};`);
    banco.exec('COMMIT;');
  } catch (erro) {
    banco.exec('ROLLBACK;');
    throw erro;
  }
}

export function migracoesPendentes(banco: DatabaseSync, pasta: URL | string = PASTA_PADRAO): Migracao[] {
  const versaoAtual = lerVersao(banco);
  return lerMigracoes(pasta).filter((migracao) => migracao.versao > versaoAtual);
}

export function lerVersao(banco: DatabaseSync): number {
  return (banco.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

/** Banco recém-criado: nenhuma tabela, índice ou view. */
export function bancoVazio(banco: DatabaseSync): boolean {
  return (banco.prepare('SELECT count(*) AS n FROM sqlite_master').get() as { n: number }).n === 0;
}

function lerMigracoes(pasta: URL | string): Migracao[] {
  const base = typeof pasta === 'string' ? pathToFileURL(pasta.endsWith('/') ? pasta : `${pasta}/`) : pasta;
  return readdirSync(base)
    .flatMap((arquivo) => {
      const partes = PADRAO_ARQUIVO.exec(arquivo);
      if (!partes?.[1]) return [];
      return [{ versao: Number(partes[1]), arquivo, sql: readFileSync(new URL(arquivo, base), 'utf8') }];
    })
    .sort((a, b) => a.versao - b.versao);
}
