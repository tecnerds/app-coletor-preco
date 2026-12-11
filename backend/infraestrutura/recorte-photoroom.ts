import { ErroIndisponivel, ErroValidacao } from '../service/erros.js';
import { detectarTipoImagem } from '../service/imagem.js';
import type { RecortadorFundoPorta } from '../service/portas/identificacao.js';
import type { ArquivoImagem } from '../service/portas/imagens.js';

// Remove Background API, plano Basic (https://docs.photoroom.com/remove-background-api-basic-plan).
// Chave com prefixo sandbox_ usa o modo de testes, grátis e com marca d'água.
const ENDERECO = 'https://sdk.photoroom.com/v1/segment';
const EXTENSAO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

/** Recorta o fundo pelo Photoroom e devolve o PNG transparente, já cortado na borda do produto. */
export class RecortadorPhotoroom implements RecortadorFundoPorta {
  constructor(
    private readonly chave: string,
    private readonly buscar: typeof fetch = fetch,
    private readonly tempoLimiteMs = 30_000,
  ) {}

  async recortar(foto: ArquivoImagem): Promise<Uint8Array> {
    const corpo = new FormData();
    corpo.append('image_file', new Blob([new Uint8Array(foto.conteudo)], { type: foto.tipo }), `foto.${EXTENSAO[foto.tipo]}`);
    corpo.append('format', 'png');
    corpo.append('crop', 'true');

    let resposta: Response;
    try {
      resposta = await this.buscar(ENDERECO, {
        method: 'POST',
        headers: { 'x-api-key': this.chave },
        body: corpo,
        signal: AbortSignal.timeout(this.tempoLimiteMs),
      });
    } catch {
      throw new ErroIndisponivel('Serviço de recorte de fundo indisponível no momento');
    }

    if (resposta.status === 400) {
      throw new ErroValidacao('O serviço não conseguiu recortar o produto desta foto. Fotografe de novo.');
    }
    if (resposta.status === 402) throw new ErroIndisponivel('Os créditos do serviço de recorte de fundo acabaram');
    if (resposta.status === 401 || resposta.status === 403) {
      throw new ErroIndisponivel('O serviço de recorte recusou a chave (PHOTOROOM_API_KEY)');
    }
    if (!resposta.ok) throw new ErroIndisponivel('Serviço de recorte de fundo indisponível no momento');

    const png = new Uint8Array(await resposta.arrayBuffer());
    if (detectarTipoImagem(png) !== 'image/png') {
      throw new ErroIndisponivel('Serviço de recorte de fundo indisponível no momento');
    }
    return png;
  }
}
