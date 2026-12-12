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
 * Remove o fundo da foto (Photoroom) e devolve o PNG transparente, já cortado na borda do produto.
 * Falha com ErroIndisponivel quando o serviço não responde ou recusa (chave, créditos) e com
 * ErroValidacao quando não acha o produto na foto.
 */
export interface RecortadorFundoPorta {
  recortar(foto: ArquivoImagem): Promise<Uint8Array>;
}

/** Monta a foto de e-commerce: o produto no centro de um JPEG quadrado de fundo branco. */
export interface CompositorEcommercePorta {
  /** A partir da foto do celular: o que fica fora do contorno vira branco. Sem contorno, usa a foto inteira. */
  compor(foto: ArquivoImagem, contorno: Ponto[] | null): Promise<Uint8Array>;
  /** A partir do PNG transparente do recorte de fundo. Falha com ErroValidacao se o recorte estiver vazio. */
  comporRecorte(png: Uint8Array): Promise<Uint8Array>;
}
