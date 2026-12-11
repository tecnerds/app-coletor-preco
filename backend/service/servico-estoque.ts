import { resolverData } from './datas.js';
import { paraCentavos } from './dinheiro.js';
import { ErroNaoEncontrado, ErroValidacao } from './erros.js';
import { resolverPaginacao } from './paginacao.js';
import type {
  RepositorioLojaPorta,
  RepositorioMovimentoPorta,
  RepositorioProdutoPorta,
} from './portas/repositorios.js';
import { paraMilesimos, paraMilesimosComSinal, paraMilesimosNaoNegativo } from './quantidade.js';
import { textoObrigatorio, textoOpcional } from './texto.js';
import type { ItemExtrato, MovimentoEstoque, SaldoProduto, SituacaoSaldo } from './tipos.js';

export class ServicoEstoque {
  constructor(
    private readonly repositorioMovimento: RepositorioMovimentoPorta,
    private readonly repositorioProduto: RepositorioProdutoPorta,
    private readonly repositorioLoja: RepositorioLojaPorta,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  registrarEntrada(
    lojaId: number,
    dados: { produtoId: number; quantidade: string | number; custoUnitario?: string; documento?: string | null; data?: string },
    usuarioId: number,
  ): MovimentoEstoque {
    this.exigirLojaPropria(lojaId);
    const quantidadeMilesimos = paraMilesimos(dados.quantidade);
    const custoUnitarioCentavos = dados.custoUnitario === undefined ? null : paraCentavos(dados.custoUnitario);
    const data = resolverData(dados.data, this.agora(), 'do movimento');
    this.exigirProduto(dados.produtoId);

    return this.repositorioMovimento.inserir({
      lojaId,
      produtoId: dados.produtoId,
      tipo: 'entrada',
      quantidadeMilesimos,
      quantidadeContadaMilesimos: null,
      custoUnitarioCentavos,
      documento: textoOpcional(dados.documento),
      data,
      importacaoId: null,
      registradoPor: usuarioId,
    });
  }

  /** Grava a diferença entre o contado e o saldo atual; diferença zero também é gravada (registra a contagem). */
  registrarInventario(
    lojaId: number,
    dados: { produtoId: number; quantidadeContada: string | number },
    usuarioId: number,
  ): MovimentoEstoque {
    this.exigirLojaPropria(lojaId);
    const contada = paraMilesimosNaoNegativo(dados.quantidadeContada);
    this.exigirProduto(dados.produtoId);

    const saldoAtual = this.repositorioMovimento.saldo(lojaId, dados.produtoId);
    return this.repositorioMovimento.inserir({
      lojaId,
      produtoId: dados.produtoId,
      tipo: 'inventario',
      quantidadeMilesimos: contada - saldoAtual,
      quantidadeContadaMilesimos: contada,
      custoUnitarioCentavos: null,
      documento: null,
      data: this.agora().toISOString(),
      importacaoId: null,
      registradoPor: usuarioId,
    });
  }

  registrarAjuste(
    lojaId: number,
    dados: { produtoId: number; quantidade: string | number; motivo: string },
    usuarioId: number,
  ): MovimentoEstoque {
    this.exigirLojaPropria(lojaId);
    const motivo = textoObrigatorio(dados.motivo, 'Motivo');
    const quantidadeMilesimos = paraMilesimosComSinal(dados.quantidade);
    this.exigirProduto(dados.produtoId);

    return this.repositorioMovimento.inserir({
      lojaId,
      produtoId: dados.produtoId,
      tipo: 'ajuste',
      quantidadeMilesimos,
      quantidadeContadaMilesimos: null,
      custoUnitarioCentavos: null,
      documento: motivo,
      data: this.agora().toISOString(),
      importacaoId: null,
      registradoPor: usuarioId,
    });
  }

  listarSaldos(
    lojaId: number,
    filtro: { busca?: string; situacao?: SituacaoSaldo; limite?: number; deslocamento?: number },
  ): SaldoProduto[] {
    this.exigirLojaPropria(lojaId);
    return this.repositorioMovimento.saldos(lojaId, {
      busca: filtro.busca,
      situacao: filtro.situacao,
      ...resolverPaginacao(filtro),
    });
  }

  saldoDoProduto(lojaId: number, produtoId: number): SaldoProduto {
    this.exigirLojaPropria(lojaId);
    const saldo = this.repositorioMovimento.saldoDoProduto(lojaId, produtoId);
    if (!saldo) throw new ErroNaoEncontrado('Produto não encontrado');
    return saldo;
  }

  extrato(lojaId: number, produtoId: number, filtro: { limite?: number; deslocamento?: number }): ItemExtrato[] {
    this.exigirLojaPropria(lojaId);
    this.exigirProduto(produtoId);
    return this.repositorioMovimento.extrato(lojaId, produtoId, resolverPaginacao(filtro));
  }

  private exigirLojaPropria(lojaId: number): void {
    const loja = this.repositorioLoja.buscarPorId(lojaId);
    if (!loja) throw new ErroNaoEncontrado('Loja não encontrada');
    if (!loja.propria) throw new ErroValidacao('Estoque só existe para loja própria');
  }

  private exigirProduto(produtoId: number): void {
    if (!this.repositorioProduto.buscarPorId(produtoId)) throw new ErroNaoEncontrado('Produto não encontrado');
  }
}
