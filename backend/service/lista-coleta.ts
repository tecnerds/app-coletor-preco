import type { OrigemColeta, PrecoNaLoja } from './tipos.js';

// A lista de coleta diz o que conferir na visita a uma loja: os produtos que mais vendem nas lojas
// próprias, com os ajustes do administrador. A mesma lista serve para todas as lojas, e a situação
// de cada produto é por loja.

const TAMANHO_DA_LISTA = 100;
/** Depois disso, o preço da gôndola precisa ser conferido de novo, e o "não achei" volta a pendente. */
const DIAS_DE_VALIDADE = 7;
const DIAS_DE_VENDAS = 90;
const DIA_MS = 86_400_000;

export type TipoAjusteLista = 'incluir' | 'tirar';
export type SituacaoColeta = 'pendente' | 'nao_encontrado' | 'em_dia';

/** Quantas vezes o produto passou no caixa, e não a quantidade: assim quilo e unidade se comparam. */
export interface VendasProduto {
  produtoId: number;
  vendas: number;
}

export interface AjusteLista {
  produtoId: number;
  tipo: TipoAjusteLista;
}

/** Ajuste com quem o fez, para a tela do administrador. */
export interface AjusteListaDetalhado extends AjusteLista {
  produtoNome: string;
  ajustadoPor: string;
  ajustadoEm: string;
}

/** Produto da lista com o que se sabe dele numa loja. */
export interface ProdutoDaLista extends PrecoNaLoja {
  /** De onde veio o último preço; null sem preço. */
  origem: OrigemColeta | null;
  /** Última coleta na gôndola; o preço do caixa não conta, porque a visita confere a gôndola. */
  conferidoEm: string | null;
  naoEncontradoEm: string | null;
}

export interface ItemListaColeta extends ProdutoDaLista {
  situacao: SituacaoColeta;
}

export interface ResumoListaColeta {
  total: number;
  emDia: number;
  naoEncontrados: number;
  pendentes: number;
}

export interface ListaColeta {
  itens: ItemListaColeta[];
  resumo: ResumoListaColeta;
}

const diasAntes = (data: Date, dias: number) => new Date(data.getTime() - dias * DIA_MS).toISOString();

/** A janela acaba na última venda, e não hoje: as vendas são importadas de tempos em tempos. */
export function inicioDaJanela(ultimaVendaEm: string): string {
  return diasAntes(new Date(ultimaVendaEm), DIAS_DE_VENDAS);
}

/** Os produtos da lista, do mais vendido ao menos vendido. */
export function escolherProdutos(vendas: readonly VendasProduto[], ajustes: readonly AjusteLista[]): number[] {
  const comAjuste = (tipo: TipoAjusteLista) => ajustes.filter((a) => a.tipo === tipo).map((a) => a.produtoId);
  const tirados = new Set(comAjuste('tirar'));
  const incluidos = comAjuste('incluir');

  const maisVendidos = [...vendas]
    .sort((a, b) => b.vendas - a.vendas || a.produtoId - b.produtoId)
    .map((v) => v.produtoId)
    .filter((id) => !tirados.has(id));
  const naLista = new Set([...maisVendidos.slice(0, TAMANHO_DA_LISTA), ...incluidos]);
  // O Set tira a repetição: o incluído que tem vendas já veio na posição dele.
  return [...new Set([...maisVendidos.filter((id) => naLista.has(id)), ...incluidos])];
}

/** Entre a coleta e o "não achei", vale o mais recente. */
export function situacaoNaLoja(
  registro: { coletadoEm: string | null; naoEncontradoEm: string | null },
  agora: Date,
): SituacaoColeta {
  const limite = diasAntes(agora, DIAS_DE_VALIDADE);
  const { coletadoEm, naoEncontradoEm } = registro;
  if (naoEncontradoEm !== null && naoEncontradoEm >= limite && (coletadoEm === null || coletadoEm < naoEncontradoEm)) {
    return 'nao_encontrado';
  }
  return coletadoEm !== null && coletadoEm >= limite ? 'em_dia' : 'pendente';
}

/** A lista numa loja: pendentes primeiro, e em cada situação a ordem recebida. */
export function montarLista(produtos: readonly ProdutoDaLista[], agora: Date): ListaColeta {
  const itens = produtos.map((produto) => ({
    ...produto,
    situacao: situacaoNaLoja({ coletadoEm: produto.conferidoEm, naoEncontradoEm: produto.naoEncontradoEm }, agora),
  }));
  const da = (situacao: SituacaoColeta) => itens.filter((item) => item.situacao === situacao);
  const [pendentes, naoEncontrados, emDia] = [da('pendente'), da('nao_encontrado'), da('em_dia')];
  return {
    itens: [...pendentes, ...naoEncontrados, ...emDia],
    resumo: {
      total: itens.length,
      emDia: emDia.length,
      naoEncontrados: naoEncontrados.length,
      pendentes: pendentes.length,
    },
  };
}
