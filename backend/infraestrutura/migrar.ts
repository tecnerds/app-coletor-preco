import { existsSync, mkdirSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { aplicarMigracoes, bancoVazio, lerVersao, migracoesPendentes } from './migracoes.js';

export interface ResultadoMigracao {
  versaoAntes: number;
  versaoDepois: number;
  /** Caminho da cópia feita antes de migrar; null se não havia dados a proteger ou nada a migrar. */
  backup: string | null;
}

/** Aplica as migrações pendentes num banco em arquivo, fazendo backup antes (em <pasta do banco>/backups/). */
export function migrarBanco(caminho: string, { agora = () => new Date() } = {}): ResultadoMigracao {
  mkdirSync(dirname(caminho), { recursive: true });
  const existia = existsSync(caminho);
  const banco = new DatabaseSync(caminho);
  try {
    banco.exec('PRAGMA foreign_keys = ON;');
    const versaoAntes = lerVersao(banco);
    if (migracoesPendentes(banco).length === 0) return { versaoAntes, versaoDepois: versaoAntes, backup: null };

    let backup: string | null = null;
    if (existia && !bancoVazio(banco)) {
      const pastaBackups = join(dirname(caminho), 'backups');
      mkdirSync(pastaBackups, { recursive: true });
      backup = join(pastaBackups, `${basename(caminho, extname(caminho))}-v${versaoAntes}-${carimbo(agora())}.db`);
      // VACUUM INTO gera uma cópia consistente mesmo com a API usando o banco.
      banco.prepare('VACUUM INTO ?').run(backup);
    }

    aplicarMigracoes(banco);
    return { versaoAntes, versaoDepois: lerVersao(banco), backup };
  } finally {
    banco.close();
  }
}

/** 2026-12-01T19:30:05.123Z → 2026-12-01T19-30-05Z (seguro para nome de arquivo). */
function carimbo(data: Date): string {
  return `${data.toISOString().slice(0, 19).replace(/:/g, '-')}Z`;
}
