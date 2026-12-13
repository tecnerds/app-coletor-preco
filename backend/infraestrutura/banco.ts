import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { normalizarParaBusca } from '../service/texto.js';
import { aplicarMigracoes } from './migracoes.js';

export type Banco = DatabaseSync;

/** Abre o banco (em memória ou arquivo) e aplica as migrações pendentes. */
export function abrirBanco(caminho: string): Banco {
  let banco: Banco;
  try {
    if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });
    banco = new DatabaseSync(caminho);
  } catch (erro) {
    throw new Error(mensagemFalhaAoAbrir(caminho, erro), { cause: erro });
  }
  banco.exec('PRAGMA foreign_keys = ON;');
  // O lower() do SQLite não trata acentos: a busca compara com a mesma normalização do serviço.
  banco.function('normalizar_busca', { deterministic: true }, (texto) =>
    typeof texto === 'string' ? normalizarParaBusca(texto) : texto,
  );
  aplicarMigracoes(banco);
  return banco;
}

/** Mensagem que diz onde o banco deveria estar, quem tentou abrir e o que fazer quando é permissão. */
function mensagemFalhaAoAbrir(caminho: string, erro: unknown): string {
  const uid = process.getuid?.() ?? 'desconhecido';
  const motivo = erro instanceof Error ? erro.message : String(erro);
  return (
    `Não foi possível abrir o banco em ${resolve(caminho)} ` +
    `(usuário do processo: uid ${uid}; motivo: ${motivo}). ` +
    'Confira se a pasta existe e se esse usuário pode escrever nela. ' +
    'Se a pasta for montada no Docker, ela precisa pertencer ao usuário do contêiner ' +
    '(uid 1000 na imagem): sudo chown -R 1000:1000 <pasta>.'
  );
}
