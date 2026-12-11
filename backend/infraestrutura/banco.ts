import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { aplicarMigracoes } from './migracoes.js';

export type Banco = DatabaseSync;

/** Abre o banco (em memória ou arquivo) e aplica as migrações pendentes. */
export function abrirBanco(caminho: string): Banco {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });

  const banco = new DatabaseSync(caminho);
  banco.exec('PRAGMA foreign_keys = ON;');
  aplicarMigracoes(banco);
  return banco;
}
