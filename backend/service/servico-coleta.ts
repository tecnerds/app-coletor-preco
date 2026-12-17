import { resolverData } from './datas.js';
import { paraCentavos } from './dinheiro.js';
import { validarEan } from './ean.js';
import { ErroNaoEncontrado, ErroPrecoSuspeito } from './erros.js';
import type {
  RepositorioColetaPorta,
  RepositorioLojaPorta,
  RepositorioProdutoPorta,
} from './portas/repositorios.js';
import { resolverPaginacao } from './paginacao.js';
import { conferirPreco } from './preco-suspeito.js';
import { termosDeBusca } from './texto.js';
import type { ColetaDetalhada, ColetaPreco, ConsultaPreco, PrecoNaLoja, UltimoPrecoPorLoja } from './tipos.js';

export class ServicoColeta {
  constructor(
    private readonly repositorioColeta: RepositorioColetaPorta,
    private readonly repositorioProduto: RepositorioProdutoPorta,
    private readonly repositorioLoja: RepositorioLojaPorta,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  /** Preço fora do normal (conferirPreco) só é gravado com `confirmado`. */
  registrar(
    dados: {
      produtoId: number;
      lojaId: number;
      preco: string;
      emPromocao?: boolean;
      coletadoEm?: string;
      confirmado?: boolean;
    },
    usuarioId: number,
  ): ColetaPreco {
    const precoCentavos = paraCentavos(dados.preco);
    if (!this.repositorioProduto.buscarPorId(dados.produtoId)) throw new ErroNaoEncontrado('Produto não encontrado');
    if (!this.repositorioLoja.buscarPorId(dados.lojaId)) throw new ErroNaoEncontrado('Loja não encontrada');
    const coletadoEm = resolverData(dados.coletadoEm, this.agora(), 'da coleta');
    if (!dados.confirmado) {
      const conferencia = conferirPreco(precoCentavos, dados.lojaId, this.repositorioColeta.ultimosPorLoja(dados.produtoId));
      if (conferencia.suspeito) throw new ErroPrecoSuspeito(conferencia.referencia);
    }

    return this.repositorioColeta.inserir({
      produtoId: dados.produtoId,
      lojaId: dados.lojaId,
      precoCentavos,
      emPromocao: dados.emPromocao ?? false,
      coletadoEm,
      coletadoPor: usuarioId,
      origem: 'manual',
    });
  }

  listar(filtro: { produtoId?: number; lojaId?: number; limite?: number; deslocamento?: number }): ColetaDetalhada[] {
    return this.repositorioColeta.listar({ ...filtro, ...resolverPaginacao(filtro) });
  }

  ultimosPrecosPorLoja(produtoId: number): UltimoPrecoPorLoja[] {
    if (!this.repositorioProduto.buscarPorId(produtoId)) throw new ErroNaoEncontrado('Produto não encontrado');
    return this.repositorioColeta.ultimosPorLoja(produtoId);
  }

  /** Consulta ao bipar o código de barras: produto e último preço em cada loja, do mais barato ao mais caro. */
  consultarPorEan(ean: string): ConsultaPreco {
    const produto = this.repositorioProduto.buscarPorEan(validarEan(ean));
    if (!produto) throw new ErroNaoEncontrado('Produto não encontrado');
    return { produto, precos: this.repositorioColeta.ultimosPorLoja(produto.id) };
  }

  /**
   * Consulta de preço na loja: acha por nome (todas as palavras, sem acento), código da loja ou EAN,
   * com o último preço coletado nela. Busca vazia não lista nada.
   */
  pesquisarPrecosDaLoja(lojaId: number, busca = ''): PrecoNaLoja[] {
    if (!this.repositorioLoja.buscarPorId(lojaId)) throw new ErroNaoEncontrado('Loja não encontrada');
    const termos = termosDeBusca(busca);
    if (termos.length === 0) return [];
    const texto = busca.trim();
    return this.repositorioColeta.pesquisarPrecosDaLoja(lojaId, termos, /^\d+$/.test(texto) ? texto : null);
  }
}
