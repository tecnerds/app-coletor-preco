import { detectarTipoImagem, TAMANHO_MAXIMO_IMAGEM } from '../service/imagem.js';
import type { CatalogoImagensPorta, ResultadoCatalogo } from '../service/portas/imagens.js';

const URL_PRODUTO = 'https://world.openfoodfacts.org/api/v2/product/';
// Só baixa do servidor de imagens do próprio Open Food Facts: o endereço vem da resposta, não de nós.
const ORIGEM_IMAGENS = 'https://images.openfoodfacts.org/';
// O Open Food Facts pede que cada aplicação se identifique.
const AGENTE = 'ColetorPreco/1.0';
const TEMPO_LIMITE_MS = 5000;

const NAO_ENCONTRADA: ResultadoCatalogo = { situacao: 'nao_encontrada' };
const INDISPONIVEL: ResultadoCatalogo = { situacao: 'indisponivel' };

/** Foto da frente do produto no Open Food Facts (base aberta; fotos sob licença CC BY-SA). */
export class CatalogoOpenFoodFacts implements CatalogoImagensPorta {
  constructor(
    private readonly buscar: typeof fetch = fetch,
    private readonly tempoLimiteMs = TEMPO_LIMITE_MS,
  ) {}

  async buscarImagem(ean: string): Promise<ResultadoCatalogo> {
    try {
      const produto = await this.requisitar(`${URL_PRODUTO}${encodeURIComponent(ean)}?fields=image_front_url`);
      if (produto.status === 404) return NAO_ENCONTRADA;
      if (!produto.ok) return INDISPONIVEL;

      const dados = (await produto.json()) as { product?: { image_front_url?: unknown } };
      const endereco = dados.product?.image_front_url;
      if (typeof endereco !== 'string' || !endereco.startsWith(ORIGEM_IMAGENS)) return NAO_ENCONTRADA;

      const foto = await this.requisitar(endereco);
      if (foto.status === 404) return NAO_ENCONTRADA;
      if (!foto.ok) return INDISPONIVEL;

      const conteudo = new Uint8Array(await foto.arrayBuffer());
      const tipo = detectarTipoImagem(conteudo);
      if (!tipo || conteudo.length > TAMANHO_MAXIMO_IMAGEM) return NAO_ENCONTRADA;
      return { situacao: 'encontrada', arquivo: { conteudo, tipo } };
    } catch {
      // Falha de rede ou tempo esgotado: tenta de novo mais tarde.
      return INDISPONIVEL;
    }
  }

  private requisitar(url: string): Promise<Response> {
    return this.buscar(url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(this.tempoLimiteMs) });
  }
}
