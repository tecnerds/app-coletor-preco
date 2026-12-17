import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { nomeContemTermo, nomePorExtenso } from '../service/abreviacoes.js';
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
  // A busca por nome ignora acentos (o lower() do SQLite não trata) e entende as abreviações do ERP.
  banco.function('nome_contem_termo', { deterministic: true }, (nome, termo) =>
    nomeContemTermo(String(nome), String(termo)) ? 1 : 0,
  );
  banco.function('nome_por_extenso', { deterministic: true }, (nome) => nomePorExtenso(String(nome)));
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
