import { formatarCentavos } from '../service/dinheiro.js';
import type { ListaColeta } from '../service/lista-coleta.js';
import type { CaixaDoProduto, ConferenciaRelatorio, NfceDetalhada, PreviaNfce, ResumoNfce } from '../service/nfce.js';
import { formatarMilesimos } from '../service/quantidade.js';
import type {
  AlteracaoPlanejada,
  ColetaListada,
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
    origem: coleta.origem,
    criadoEm: coleta.criadoEm,
  };
}

export function formatarColetaListada(coleta: ColetaListada) {
  return {
    ...formatarColeta(coleta),
    produtoNome: coleta.produtoNome,
    lojaNome: coleta.lojaNome,
    coletadoPorNome: coleta.coletadoPorNome,
    podeExcluir: coleta.podeExcluir,
  };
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

export function formatarListaColeta(lista: ListaColeta) {
  return {
    itens: lista.itens.map((item) => ({ ...formatarPrecoNaLoja(item), origem: item.origem, situacao: item.situacao })),
    resumo: lista.resumo,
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

export function formatarPreviaNfce(previa: PreviaNfce) {
  const { valorTotalCentavos, ...resto } = previa;
  return { ...resto, valorTotal: formatarCentavos(valorTotalCentavos) };
}

export function formatarResumoNfce(nota: ResumoNfce) {
  return {
    chave: nota.chave,
    numero: nota.numero,
    serie: nota.serie,
    emitidaEm: nota.emitidaEm,
    tipoEmissao: nota.tipoEmissao,
    situacao: nota.situacao,
    valorTotal: formatarCentavos(nota.valorTotalCentavos),
    itens: nota.itens,
    consumidorIdentificado: nota.consumidorIdentificado,
  };
}

export function formatarNfce(nota: NfceDetalhada) {
  return {
    chave: nota.chave,
    numero: nota.numero,
    serie: nota.serie,
    emitidaEm: nota.emitidaEm,
    tipoEmissao: nota.tipoEmissao,
    situacao: nota.situacao,
    protocolo: nota.protocolo,
    autorizadaEm: nota.autorizadaEm,
    canceladaEm: nota.canceladaEm,
    valorProdutos: formatarCentavos(nota.valorProdutosCentavos),
    desconto: formatarCentavos(nota.descontoCentavos),
    valorTotal: formatarCentavos(nota.valorTotalCentavos),
    tributos: nota.tributosCentavos === null ? null : formatarCentavos(nota.tributosCentavos),
    troco: formatarCentavos(nota.trocoCentavos),
    consumidorIdentificado: nota.consumidorIdentificado,
    itens: nota.itens.map((item) => ({
      numero: item.numero,
      produtoId: item.produtoId,
      codigo: item.codigo,
      ean: item.ean,
      descricao: item.descricao,
      ncm: item.ncm,
      cfop: item.cfop,
      unidade: item.unidade,
      quantidade: formatarMilesimos(item.quantidadeMilesimos),
      precoUnitario: formatarCentavos(item.precoUnitarioCentavos),
      valorBruto: formatarCentavos(item.valorBrutoCentavos),
      desconto: formatarCentavos(item.descontoCentavos),
      outros: formatarCentavos(item.outrosCentavos),
      valorLiquido: formatarCentavos(item.valorLiquidoCentavos),
    })),
    pagamentos: nota.pagamentos.map((pagamento) => ({
      forma: pagamento.forma,
      valor: formatarCentavos(pagamento.valorCentavos),
    })),
  };
}

export function formatarCaixa(caixa: CaixaDoProduto) {
  const { ultimaVenda, gondola } = caixa;
  return {
    ultimaVenda: ultimaVenda && {
      preco: formatarCentavos(ultimaVenda.precoCentavos),
      vendidoEm: ultimaVenda.vendidoEm,
      emPromocao: ultimaVenda.emPromocao,
    },
    vendidos7Dias: formatarMilesimos(caixa.vendidos7DiasMilesimos),
    unidade: caixa.unidade,
    gondola: gondola && {
      preco: formatarCentavos(gondola.precoCentavos),
      coletadoEm: gondola.coletadoEm,
      emPromocao: gondola.emPromocao,
    },
    divergencia: caixa.divergencia,
  };
}

function formatarCentavosOuNulo(centavos: number | null): string | null {
  return centavos === null ? null : formatarCentavos(centavos);
}

export function formatarConferencia(conferencia: ConferenciaRelatorio) {
  return {
    periodo: conferencia.periodo,
    naLista: conferencia.naLista,
    importadas: conferencia.importadas,
    faltando: conferencia.faltando.map((nota) => ({
      linha: nota.linha,
      chave: nota.chave,
      numero: nota.numero,
      serie: nota.serie,
      dia: nota.dia,
      valorTotal: formatarCentavosOuNulo(nota.valorTotalCentavos),
      extraido: nota.extraido,
    })),
    chavesInvalidas: conferencia.chavesInvalidas,
    valoresDiferentes: conferencia.valoresDiferentes.map((nota) => ({
      linha: nota.linha,
      chave: nota.chave,
      numero: nota.numero,
      serie: nota.serie,
      naLista: formatarCentavosOuNulo(nota.naListaCentavos),
      importado: formatarCentavos(nota.importadoCentavos),
    })),
    valorNaLista: formatarCentavos(conferencia.valorNaListaCentavos),
    valorImportadoNaLista: formatarCentavos(conferencia.valorImportadoNaListaCentavos),
    valorImportado: formatarCentavos(conferencia.valorImportadoCentavos),
    somaConfere: conferencia.somaConfere,
    foraDaLista: conferencia.foraDaLista,
  };
}
