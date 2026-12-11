import { describe, expect, it, vi } from 'vitest';
import { CatalogoOpenFoodFacts } from '../../infraestrutura/open-food-facts.js';
import { JPEG_DE_TESTE } from '../auxiliares.js';

const EAN = '7894900031515';
const URL_PRODUTO = `https://world.openfoodfacts.org/api/v2/product/${EAN}?fields=image_front_url`;
const URL_FOTO = 'https://images.openfoodfacts.org/images/products/789/490/003/1515/front_en.7.400.jpg';

type Rotas = Record<string, () => Response | Promise<Response>>;

/** fetch falso: cada URL esperada tem sua resposta; URL desconhecida é erro do teste. */
function fetchFalso(rotas: Rotas) {
  return vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
    const resposta = rotas[String(url)];
    if (!resposta) throw new Error(`URL inesperada: ${String(url)}`);
    return resposta();
  });
}

const json = (corpo: unknown, status = 200) => () =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
const binario = (conteudo: Uint8Array, status = 200) => () => new Response(new Uint8Array(conteudo), { status });

describe('CatalogoOpenFoodFacts', () => {
  it('consulta o produto pelo EAN e baixa a foto da frente', async () => {
    const buscar = fetchFalso({
      [URL_PRODUTO]: json({ status: 1, product: { image_front_url: URL_FOTO } }),
      [URL_FOTO]: binario(JPEG_DE_TESTE),
    });

    const resultado = await new CatalogoOpenFoodFacts(buscar).buscarImagem(EAN);

    expect(resultado).toEqual({ situacao: 'encontrada', arquivo: { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' } });
    expect(buscar).toHaveBeenCalledTimes(2);
    for (const [, init] of buscar.mock.calls) {
      // O Open Food Facts pede que cada aplicação se identifique; o tempo limite evita travar a consulta de preço.
      expect(new Headers(init?.headers).get('User-Agent')).toMatch(/^ColetorPreco\//);
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('produto inexistente, sem foto ou com arquivo que não é imagem é nao_encontrada', async () => {
    const casos: Rotas[] = [
      { [URL_PRODUTO]: json({ status: 0, status_verbose: 'product not found' }, 404) },
      { [URL_PRODUTO]: json({ status: 0 }) },
      { [URL_PRODUTO]: json({ status: 1, product: {} }) },
      { [URL_PRODUTO]: json({ status: 1, product: { image_front_url: URL_FOTO } }), [URL_FOTO]: binario(new Uint8Array(0), 404) },
      {
        [URL_PRODUTO]: json({ status: 1, product: { image_front_url: URL_FOTO } }),
        [URL_FOTO]: binario(new TextEncoder().encode('<html>erro</html>')),
      },
    ];

    for (const rotas of casos) {
      expect(await new CatalogoOpenFoodFacts(fetchFalso(rotas)).buscarImagem(EAN)).toEqual({ situacao: 'nao_encontrada' });
    }
  });

  it('não baixa foto de endereço fora do Open Food Facts', async () => {
    const buscar = fetchFalso({
      [URL_PRODUTO]: json({ status: 1, product: { image_front_url: 'http://192.168.0.1/admin.jpg' } }),
    });

    expect(await new CatalogoOpenFoodFacts(buscar).buscarImagem(EAN)).toEqual({ situacao: 'nao_encontrada' });
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it('limite de consultas (429), erro do servidor e falha de rede são indisponivel', async () => {
    const casos: Rotas[] = [
      { [URL_PRODUTO]: json({}, 429) },
      { [URL_PRODUTO]: json({}, 503) },
      { [URL_PRODUTO]: json({ status: 1, product: { image_front_url: URL_FOTO } }), [URL_FOTO]: binario(new Uint8Array(0), 500) },
      {
        [URL_PRODUTO]: () => {
          throw new TypeError('fetch failed');
        },
      },
    ];

    for (const rotas of casos) {
      expect(await new CatalogoOpenFoodFacts(fetchFalso(rotas)).buscarImagem(EAN)).toEqual({ situacao: 'indisponivel' });
    }
  });
});
