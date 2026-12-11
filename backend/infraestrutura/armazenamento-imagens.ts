import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ArmazenamentoImagensPorta } from '../service/portas/imagens.js';

/** Guarda as fotos numa pasta do disco (por padrão dados/imagens, junto do banco). */
export class ArmazenamentoImagensDisco implements ArmazenamentoImagensPorta {
  constructor(private readonly pasta: string) {}

  gravar(nome: string, conteudo: Uint8Array): void {
    if (!ehNomeSimples(nome)) throw new Error(`Nome de arquivo de imagem inválido: ${nome}`);
    mkdirSync(this.pasta, { recursive: true });
    // wx: nunca sobrescreve um arquivo existente.
    writeFileSync(join(this.pasta, nome), conteudo, { flag: 'wx' });
  }

  ler(nome: string): Uint8Array | undefined {
    if (!ehNomeSimples(nome)) return undefined;
    try {
      return new Uint8Array(readFileSync(join(this.pasta, nome)));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw erro;
    }
  }
}

// Sem pasta no nome: impede ler ou gravar fora da pasta de imagens.
function ehNomeSimples(nome: string): boolean {
  return nome.length > 0 && basename(nome) === nome && nome !== '.' && nome !== '..';
}
