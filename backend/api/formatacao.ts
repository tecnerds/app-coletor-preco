import { formatarCentavos } from '../service/dinheiro.js';
import { formatarMilesimos } from '../service/quantidade.js';
import type {
  AlteracaoPlanejada,
  ColetaDetalhada,
  ColetaPreco,
  ConsultaPreco,
  ImagemProduto,
  Importacao,
  ItemExtrato,
  MovimentoEstoque,
  PrecoNaLoja,
  PreviaCadastro,
  ResultadoIdentificacao,
  SaldoProduto,
  SituacaoCadastro,
  UltimoPrecoPorLoja,
} from '../service/tipos.js';

export function formatarColeta(coleta: ColetaPreco) {
  return {
    id: coleta.id,
    produtoId: coleta.produtoId,
    lojaId: coleta.lojaId,
    preco: formatarCentavos(coleta.precoCentavos),
    emPromocao: coleta.emPromocao,
    coletadoEm: coleta.coletadoEm,
    coletadoPor: coleta.coletadoPor,
    criadoEm: coleta.criadoEm,
  };
}

export function formatarColetaDetalhada(coleta: ColetaDetalhada) {
  return { ...formatarColeta(coleta), produtoNome: coleta.produtoNome, lojaNome: coleta.lojaNome };
}

export function formatarUltimoPreco(ultimo: UltimoPrecoPorLoja) {
  return {
    lojaId: ultimo.lojaId,
    lojaNome: ultimo.lojaNome,
    lojaRede: ultimo.lojaRede,
    preco: formatarCentavos(ultimo.precoCentavos),
    emPromocao: ultimo.emPromocao,
    coletadoEm: ultimo.coletadoEm,
  };
}

export function formatarConsultaPreco(consulta: ConsultaPreco) {
  return { produto: consulta.produto, precos: consulta.precos.map(formatarUltimoPreco) };
}

export function formatarPrecoNaLoja(item: PrecoNaLoja) {
  return {
    produto: item.produto,
    codigo: item.codigo,
    preco: item.precoCentavos === null ? null : formatarCentavos(item.precoCentavos),
    emPromocao: item.emPromocao,
    coletadoEm: item.coletadoEm,
    imagem: item.imagem === null ? null : enderecoImagem(item.imagem),
  };
}

/** Endereço público do arquivo da foto (GET /imagens/:arquivo). */
export function enderecoImagem(arquivo: string): string {
  return `/imagens/${arquivo}`;
}

export function formatarIdentificacao(resultado: ResultadoIdentificacao) {
  return {
    id: resultado.identificacao.id,
    resultado: resultado.resultado,
    por: resultado.por,
    produtos: resultado.produtos.map(formatarPrecoNaLoja),
    leitura: resultado.identificacao.leitura,
    aviso: resultado.aviso,
  };
}

/** No campo imagem os valores são nomes de arquivo: viram o endereço público. */
export function formatarAlteracao(alteracao: AlteracaoPlanejada) {
  const valor = (texto: string | null) => (alteracao.campo === 'imagem' && texto !== null ? enderecoImagem(texto) : texto);
  return {
    campo: alteracao.campo,
    valorAnterior: valor(alteracao.valorAnterior),
    valorNovo: valor(alteracao.valorNovo),
    origem: alteracao.origem,
  };
}

export function formatarPreviaCadastro(previa: PreviaCadastro) {
  return { ...previa, alteracoes: previa.alteracoes.map(formatarAlteracao) };
}

export function formatarSituacaoCadastro(situacao: SituacaoCadastro) {
  return {
    ...situacao,
    imagemEcommerce: situacao.imagemEcommerce === null ? null : enderecoImagem(situacao.imagemEcommerce),
  };
}

export function formatarImagemProduto(imagem: ImagemProduto) {
  return { url: enderecoImagem(imagem.arquivo), origem: imagem.origem };
}

export function formatarMovimento(movimento: MovimentoEstoque) {
  return {
    id: movimento.id,
    lojaId: movimento.lojaId,
    produtoId: movimento.produtoId,
    tipo: movimento.tipo,
    quantidade: formatarMilesimos(movimento.quantidadeMilesimos),
    quantidadeContada:
      movimento.quantidadeContadaMilesimos === null ? null : formatarMilesimos(movimento.quantidadeContadaMilesimos),
    custoUnitario: movimento.custoUnitarioCentavos === null ? null : formatarCentavos(movimento.custoUnitarioCentavos),
    documento: movimento.documento,
    data: movimento.data,
    importacaoId: movimento.importacaoId,
    registradoPor: movimento.registradoPor,
    criadoEm: movimento.criadoEm,
  };
}

export function formatarItemExtrato(item: ItemExtrato) {
  return { ...formatarMovimento(item), saldoAcumulado: formatarMilesimos(item.saldoAcumuladoMilesimos) };
}

export function formatarSaldo(saldo: SaldoProduto) {
  return {
    produtoId: saldo.produtoId,
    nome: saldo.nome,
    ean: saldo.ean,
    unidade: saldo.unidade,
    codigoLoja: saldo.codigoLoja,
    saldo: formatarMilesimos(saldo.saldoMilesimos),
    ultimoMovimentoEm: saldo.ultimoMovimentoEm,
    ultimoInventarioEm: saldo.ultimoInventarioEm,
  };
}

// O hash do arquivo é interno e não sai na API.
export function formatarImportacao(importacao: Importacao) {
  return {
    id: importacao.id,
    origem: importacao.origem,
    periodoInicio: importacao.periodoInicio,
    periodoFim: importacao.periodoFim,
    totalProdutos: importacao.totalProdutos,
    totalVendas: importacao.totalVendas,
    importadoPor: importacao.importadoPor,
    criadoEm: importacao.criadoEm,
  };
}
