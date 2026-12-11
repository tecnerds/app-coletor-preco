import type { TipoImagem } from '../tipos.js';

export interface ArquivoImagem {
  conteudo: Uint8Array;
  tipo: TipoImagem;
}

/** Resultado da busca no catálogo externo. "indisponivel" é falha passageira (limite, servidor, rede). */
export type ResultadoCatalogo =
  | { situacao: 'encontrada'; arquivo: ArquivoImagem }
  | { situacao: 'nao_encontrada' }
  | { situacao: 'indisponivel' };

/** Catálogo externo de produtos que tem foto pelo EAN (Open Food Facts). */
export interface CatalogoImagensPorta {
  buscarImagem(ean: string): Promise<ResultadoCatalogo>;
}

/** Onde os arquivos das fotos ficam guardados. */
export interface ArmazenamentoImagensPorta {
  gravar(nome: string, conteudo: Uint8Array): void;
  ler(nome: string): Uint8Array | undefined;
}
