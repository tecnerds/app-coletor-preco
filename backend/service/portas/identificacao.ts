import type { LeituraEmbalagem, ParCategoria } from '../tipos.js';
import type { ArquivoImagem } from './imagens.js';

export interface ContextoLeitura {
  /** Pares categoria/subcategoria do ERP: a IA só escolhe entre eles. */
  categorias: ParCategoria[];
  /** Nome do produto escolhido pelo repositor, para a IA conferir a foto; null quando ainda não se sabe. */
  produtoEsperado: string | null;
}

/** Lê a foto da frente da embalagem (IA com visão). Falha com ErroIndisponivel quando o serviço não responde. */
export interface LeitorEmbalagemPorta {
  ler(foto: ArquivoImagem, contexto: ContextoLeitura): Promise<LeituraEmbalagem>;
}

/** Remove o fundo da foto e devolve um PNG com transparência. Falha com ErroIndisponivel quando o serviço não responde. */
export interface RecortadorFundoPorta {
  recortar(foto: ArquivoImagem): Promise<Uint8Array>;
}

/** Monta a foto de e-commerce a partir do PNG recortado: JPEG quadrado com fundo branco. */
export interface CompositorEcommercePorta {
  compor(png: Uint8Array): Promise<Uint8Array>;
}
