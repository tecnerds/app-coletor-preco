import { ErroNaoEncontrado } from './erros.js';
import { novoNomeArquivoImagem, tipoPeloNome } from './imagem.js';
import type { ArmazenamentoImagensPorta, ArquivoImagem, CatalogoImagensPorta } from './portas/imagens.js';
import type { RepositorioImagemProdutoPorta, RepositorioProdutoPorta } from './portas/repositorios.js';
import type { ImagemProduto, OrigemImagem, Produto, ResultadoBuscaImagem } from './tipos.js';

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;

/** Quanto esperar para buscar de novo no catálogo, conforme o resultado da última busca. */
const ESPERA_NOVA_BUSCA_MS: Record<ResultadoBuscaImagem, number> = {
  encontrada: 0, // com a foto guardada a busca nem acontece
  nao_encontrada: 30 * DIA_MS,
  indisponivel: HORA_MS,
};

/**
 * Foto do produto. Busca aos poucos no catálogo externo (Open Food Facts), na hora em que o produto é consultado,
 * respeitando um limite de buscas a cada 24 horas. A foto própria, pronta para e-commerce, vem da identificação.
 */
export class ServicoImagemProduto {
  // Pedidos simultâneos do mesmo produto esperam a mesma busca, em vez de consultar o catálogo de novo.
  private readonly buscasEmAndamento = new Map<number, Promise<ImagemProduto | null>>();

  constructor(
    private readonly repositorioProduto: RepositorioProdutoPorta,
    private readonly repositorioImagem: RepositorioImagemProdutoPorta,
    private readonly catalogo: CatalogoImagensPorta,
    private readonly armazenamento: ArmazenamentoImagensPorta,
    private readonly limiteDiario: number,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  /** Foto guardada do produto; se não houver, tenta o catálogo quando as regras permitem. Null quando segue sem foto. */
  async obter(produtoId: number): Promise<ImagemProduto | null> {
    const produto = this.buscarProduto(produtoId);
    const guardada = this.repositorioImagem.buscar(produtoId);
    if (guardada) return guardada;

    const emAndamento = this.buscasEmAndamento.get(produtoId);
    if (emAndamento) return emAndamento;
    if (!produto.ean || !this.podeBuscar(produtoId)) return null;

    const busca = this.buscarNoCatalogo(produtoId, produto.ean).finally(() => this.buscasEmAndamento.delete(produtoId));
    this.buscasEmAndamento.set(produtoId, busca);
    return busca;
  }

  /** Arquivo pelo nome; nome fora do formato gerado conta como inexistente. */
  lerArquivo(nome: string): ArquivoImagem {
    const tipo = tipoPeloNome(nome);
    const conteudo = tipo ? this.armazenamento.ler(nome) : undefined;
    if (!tipo || !conteudo) throw new ErroNaoEncontrado('Imagem não encontrada');
    return { conteudo, tipo };
  }

  private podeBuscar(produtoId: number): boolean {
    if (this.limiteDiario <= 0) return false;
    const agora = this.agora().getTime();
    const ultima = this.repositorioImagem.buscarTentativa(produtoId);
    if (ultima && agora - Date.parse(ultima.buscadoEm) < ESPERA_NOVA_BUSCA_MS[ultima.resultado]) return false;
    // As buscas em andamento ainda não foram registradas, mas já contam no limite.
    const feitas = this.repositorioImagem.contarTentativasDesde(new Date(agora - DIA_MS).toISOString());
    return feitas + this.buscasEmAndamento.size < this.limiteDiario;
  }

  private async buscarNoCatalogo(produtoId: number, ean: string): Promise<ImagemProduto | null> {
    const resultado = await this.catalogo.buscarImagem(ean);
    this.repositorioImagem.registrarTentativa({
      produtoId,
      resultado: resultado.situacao,
      buscadoEm: this.agora().toISOString(),
    });
    // Enquanto o catálogo respondia, a identificação pode ter gravado a foto e-commerce.
    const guardada = this.repositorioImagem.buscar(produtoId);
    if (guardada) return guardada;
    return resultado.situacao === 'encontrada' ? this.guardar(produtoId, resultado.arquivo, 'openfoodfacts', null) : null;
  }

  private guardar(produtoId: number, arquivo: ArquivoImagem, origem: OrigemImagem, enviadoPor: number | null) {
    const nome = novoNomeArquivoImagem(arquivo.tipo);
    this.armazenamento.gravar(nome, arquivo.conteudo);
    return this.repositorioImagem.inserir({ produtoId, arquivo: nome, origem, enviadoPor, ecommerce: false, arquivoOriginal: null });
  }

  private buscarProduto(produtoId: number): Produto {
    const produto = this.repositorioProduto.buscarPorId(produtoId);
    if (!produto) throw new ErroNaoEncontrado('Produto não encontrado');
    return produto;
  }
}
