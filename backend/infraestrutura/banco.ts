import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { aplicarMigracoes, bancoVazio, lerVersao, migracoesPendentes } from './migracoes.js';

export type Banco = DatabaseSync;

export class ErroBancoDesatualizado extends Error {
  constructor(versaoAtual: number, versaoEsperada: number) {
    super(`Banco desatualizado (versão ${versaoAtual}, esperada ${versaoEsperada}): rode npm run db:migrar`);
    this.name = 'ErroBancoDesatualizado';
  }
}

/**
 * Abre o banco. Em memória (testes) ou arquivo novo, cria o schema aplicando as migrações.
 * Banco existente com migração pendente é recusado: migrar é sempre um passo explícito (npm run db:migrar).
 */
export function abrirBanco(caminho: string): Banco {
  const emMemoria = caminho === ':memory:';
  if (!emMemoria) mkdirSync(dirname(caminho), { recursive: true });

  const banco = new DatabaseSync(caminho);
  banco.exec('PRAGMA foreign_keys = ON;');

  if (emMemoria || bancoVazio(banco)) {
    aplicarMigracoes(banco);
    return banco;
  }

  const pendentes = migracoesPendentes(banco);
  if (pendentes.length > 0) {
    const versaoAtual = lerVersao(banco);
    banco.close();
    throw new ErroBancoDesatualizado(versaoAtual, pendentes.at(-1)!.versao);
  }
  return banco;
}
