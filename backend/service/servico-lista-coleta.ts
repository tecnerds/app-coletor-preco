import { ErroNaoEncontrado } from './erros.js';
import {
  escolherProdutos,
  inicioDaJanela,
  montarLista,
  type AjusteListaDetalhado,
  type ListaColeta,
  type TipoAjusteLista,
} from './lista-coleta.js';
import { exigirAdmin } from './permissao.js';
import type { RepositorioListaColetaPorta, RepositorioLojaPorta, RepositorioProdutoPorta } from './portas/repositorios.js';
import type { UsuarioAutenticado } from './tipos.js';

/** O que conferir na visita a uma loja (regras em lista-coleta.ts). */
export class ServicoListaColeta {
  constructor(
    private readonly repositorioLista: RepositorioListaColetaPorta,
    private readonly repositorioLoja: RepositorioLojaPorta,
    private readonly repositorioProduto: RepositorioProdutoPorta,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  listar(lojaId: number): ListaColeta {
    this.exigirLoja(lojaId);
    const ultimaVenda = this.repositorioLista.ultimaVendaEm();
    const vendas = ultimaVenda === null ? [] : this.repositorioLista.vendasDesde(inicioDaJanela(ultimaVenda));
    const produtos = escolherProdutos(vendas, this.repositorioLista.listarAjustes());
    return montarLista(this.repositorioLista.produtosNaLoja(lojaId, produtos), this.agora());
  }

  /** Procurou e não achou: o produto sai dos pendentes desta loja por alguns dias. */
  marcarNaoEncontrado(lojaId: number, produtoId: number, solicitante: UsuarioAutenticado): void {
    this.exigirLoja(lojaId);
    this.exigirProduto(produtoId);
    this.repositorioLista.marcarNaoEncontrado(lojaId, produtoId, solicitante.id, this.agora().toISOString());
  }

  desmarcarNaoEncontrado(lojaId: number, produtoId: number): void {
    this.repositorioLista.desmarcarNaoEncontrado(lojaId, produtoId);
  }

  listarAjustes(solicitante: UsuarioAutenticado): AjusteListaDetalhado[] {
    exigirAdmin(solicitante);
    return this.repositorioLista.listarAjustes();
  }

  /** Cada produto tem um ajuste só: o novo substitui o anterior. */
  ajustar(produtoId: number, tipo: TipoAjusteLista, solicitante: UsuarioAutenticado): void {
    exigirAdmin(solicitante);
    this.exigirProduto(produtoId);
    this.repositorioLista.ajustar({ produtoId, tipo }, solicitante.id, this.agora().toISOString());
  }

  /** O produto volta a entrar ou não na lista só pelas vendas. */
  removerAjuste(produtoId: number, solicitante: UsuarioAutenticado): void {
    exigirAdmin(solicitante);
    this.repositorioLista.removerAjuste(produtoId);
  }

  private exigirLoja(id: number): void {
    if (!this.repositorioLoja.buscarPorId(id)) throw new ErroNaoEncontrado('Loja não encontrada');
  }

  private exigirProduto(id: number): void {
    if (!this.repositorioProduto.buscarPorId(id)) throw new ErroNaoEncontrado('Produto não encontrado');
  }
}
