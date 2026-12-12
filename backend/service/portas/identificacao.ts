import type { LeituraEmbalagem, ParCategoria, Ponto } from '../tipos.js';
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

/**
 * Monta a foto de e-commerce a partir da foto do celular: o que fica fora do contorno vira branco e o
 * produto vai para o centro de um JPEG quadrado. Sem contorno, usa a foto inteira.
 */
export interface CompositorEcommercePorta {
  compor(foto: ArquivoImagem, contorno: Ponto[] | null): Promise<Uint8Array>;
}
