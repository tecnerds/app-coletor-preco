import { createHash } from 'node:crypto';
import { eanConfereComErp } from './erp.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from './erros.js';
import {
  chavesDoRelatorio,
  conferirRelatorio,
  decomporChave,
  diaLocal,
  divergenciaCaixa,
  formatarCnpj,
  limitesDoDia,
  numerosFaltando,
  precoPagoCentavos,
  validarChaveAcesso,
} from './nfce.js';
import type {
  ArquivoIgnorado,
  ArquivoXml,
  AvisoArquivo,
  CaixaDoProduto,
  CancelamentoNfce,
  ConferenciaRelatorio,
  DivergenciaEan,
  EanRecuperado,
  FiltroNfce,
  ItemNfce,
  NfceDetalhada,
  NfceLida,
  PreviaNfce,
  ResultadoImportacaoNfce,
  ResumoNfce,
} from './nfce.js';
import { resolverPaginacao } from './paginacao.js';
import type { LeitorNfcePorta, LeitorRelatorioXmlPorta } from './portas/nfce.js';
import type {
  RepositorioAlteracaoProdutoPorta,
  RepositorioCodigoProdutoLojaPorta,
  RepositorioColetaPorta,
  RepositorioImportacaoPorta,
  RepositorioLojaPorta,
  RepositorioMovimentoPorta,
  RepositorioNfcePorta,
  RepositorioProdutoPorta,
} from './portas/repositorios.js';
import type { CadastroProduto, CampoAlterado, Loja, NovoMovimento } from './tipos.js';
import type { ExecutorTransacao } from './transacao.js';

export interface DependenciasServicoNfce {
  leitor: LeitorNfcePorta;
  /** Lê a planilha do Gerenciador de XML, para a conferência. */
  leitorRelatorio: LeitorRelatorioXmlPorta;
  repositorioLoja: RepositorioLojaPorta;
  repositorioProduto: RepositorioProdutoPorta;
  repositorioCodigo: RepositorioCodigoProdutoLojaPorta;
  repositorioNfce: RepositorioNfcePorta;
  repositorioMovimento: RepositorioMovimentoPorta;
  repositorioColeta: RepositorioColetaPorta;
  repositorioAlteracao: RepositorioAlteracaoProdutoPorta;
  repositorioImportacao: RepositorioImportacaoPorta;
  transacao: ExecutorTransacao;
  agora?: () => Date;
}

/** Produto de um item: um do cadastro ou um que a importação vai criar (identificado pelo código que o criou). */
type ProdutoDoItem = { tipo: 'existente'; id: number } | { tipo: 'novo'; codigo: string };

interface ProdutoNovo {
  codigo: string;
  ean: string | null;
  nome: string;
  unidade: string | null;
  ncm: string | null;
}

interface NotaNova {
  arquivo: string;
  nota: NfceLida;
  /** Cancelamento que veio no mesmo lote: a nota entra cancelada, sem estoque nem preço. */
  cancelamento: CancelamentoNfce | null;
  /** Produto de cada item, na ordem dos itens. */
  produtos: ProdutoDoItem[];
}

interface EanParaGravar extends EanRecuperado {
  /** Nota de onde o EAN veio. */
  chave: string;
}

interface NcmParaGravar {
  produtoId: number;
  ncm: string;
  chave: string;
}

interface Analise {
  lojaId: number;
  cnpj: string | null;
  cnpjNovo: boolean;
  novas: NotaNova[];
  jaImportadas: number;
  /** Cancelamentos de notas importadas antes. */
  cancelamentos: CancelamentoNfce[];
  produtosNovos: ProdutoNovo[];
  /** Códigos da loja que passam a apontar para um produto. */
  vinculosNovos: Map<string, ProdutoDoItem>;
  eans: EanParaGravar[];
  ncms: NcmParaGravar[];
  divergencias: DivergenciaEan[];
  numerosFaltando: { serie: number; de: number; ate: number }[];
  ignorados: ArquivoIgnorado[];
  avisos: AvisoArquivo[];
}

/** "Vendidos em 7 dias" no caixa do produto. */
const JANELA_DOS_VENDIDOS_MS = 7 * 86_400_000;

const NADA_IMPORTADO: ResultadoImportacaoNfce = {
  importacaoId: null,
  notas: 0,
  canceladas: 0,
  cancelamentos: 0,
  produtosCriados: 0,
  movimentos: 0,
  coletas: 0,
  eansRecuperados: 0,
  ncmsPreenchidos: 0,
};

/**
 * Importa as NFC-e que a loja própria emitiu (o XML que o emissor guarda): cada item vira venda no
 * estoque, o último preço de cada dia vira o preço do caixa, e o EAN e o NCM que faltam no cadastro
 * vêm da nota. A chave de acesso identifica cada nota: importar o mesmo lote de novo não muda nada.
 */
export class ServicoNfce {
  private readonly agora: () => Date;

  constructor(private readonly d: DependenciasServicoNfce) {
    this.agora = d.agora ?? (() => new Date());
  }

  /** Simula a importação do lote: não grava nada. */
  previa(lojaId: number, arquivos: readonly ArquivoXml[]): PreviaNfce {
    const analise = this.analisar(lojaId, arquivos);
    const autorizadas = analise.novas.filter((nova) => nova.cancelamento === null);
    const existentes = new Set(
      analise.novas.flatMap((nova) =>
        nova.produtos.flatMap((produto) => (produto.tipo === 'existente' ? [produto.id] : [])),
      ),
    );

    return {
      cnpjEmitente: analise.cnpj,
      cnpjNovoNaLoja: analise.cnpjNovo,
      notas: {
        novas: autorizadas.length,
        canceladas: analise.novas.length - autorizadas.length,
        jaImportadas: analise.jaImportadas,
        cancelamentosDeImportadas: analise.cancelamentos.length,
      },
      periodo: periodoDe(analise.novas),
      valorTotalCentavos: soma(autorizadas.map(({ nota }) => nota.valorTotalCentavos)),
      itens: soma(autorizadas.map(({ nota }) => nota.itens.length)),
      produtos: { existentes: existentes.size, novos: analise.produtosNovos.length },
      eansRecuperados: analise.eans.map(({ produtoId, codigo, nome, ean }) => ({ produtoId, codigo, nome, ean })),
      ncmsPreenchidos: analise.ncms.length,
      divergencias: analise.divergencias,
      numerosFaltando: analise.numerosFaltando,
      ignorados: analise.ignorados,
      avisos: analise.avisos,
    };
  }

  /** Grava o lote numa transação: ou entra tudo, ou nada. */
  importar(lojaId: number, arquivos: readonly ArquivoXml[], usuarioId: number): ResultadoImportacaoNfce {
    const analise = this.analisar(lojaId, arquivos);
    if (analise.novas.length === 0 && analise.cancelamentos.length === 0) return { ...NADA_IMPORTADO };
    return this.d.transacao.executar(() => this.gravar(analise, usuarioId));
  }

  /** Notas importadas na loja, da mais nova para a mais antiga, opcionalmente entre dois dias. */
  listar(lojaId: number, filtro: FiltroNfce): ResumoNfce[] {
    this.exigirLojaPropria(lojaId);
    return this.d.repositorioNfce.listar(lojaId, {
      de: filtro.inicio ? limitesDoDia(filtro.inicio).inicio : null,
      ate: filtro.fim ? limitesDoDia(filtro.fim).fim : null,
      ...resolverPaginacao(filtro),
    });
  }

  buscar(lojaId: number, chave: string): NfceDetalhada {
    this.exigirLojaPropria(lojaId);
    const nota = this.d.repositorioNfce.detalhar(validarChaveAcesso(chave));
    if (!nota || nota.lojaId !== lojaId) throw new ErroNaoEncontrado('Nota não encontrada nesta loja');
    return nota;
  }

  /** Última venda no caixa, quanto saiu nos últimos 7 dias e a comparação com a última coleta manual da gôndola. */
  caixa(lojaId: number, produtoId: number): CaixaDoProduto {
    this.exigirLojaPropria(lojaId, 'Caixa só existe para loja própria');
    const produto = this.d.repositorioProduto.buscarPorId(produtoId);
    if (!produto) throw new ErroNaoEncontrado('Produto não encontrado');

    const venda = this.d.repositorioNfce.ultimaVenda(lojaId, produtoId);
    const ultimaVenda = venda
      ? { precoCentavos: precoPagoCentavos(venda), vendidoEm: venda.emitidaEm, emPromocao: venda.descontoCentavos > 0 }
      : null;
    const coleta = this.d.repositorioColeta.ultimaDaOrigem(produtoId, lojaId, 'manual');
    const gondola = coleta
      ? { precoCentavos: coleta.precoCentavos, coletadoEm: coleta.coletadoEm, emPromocao: coleta.emPromocao }
      : null;
    const desde = new Date(this.agora().getTime() - JANELA_DOS_VENDIDOS_MS).toISOString();
    return {
      ultimaVenda,
      vendidos7DiasMilesimos: this.d.repositorioNfce.quantidadeVendida(lojaId, produtoId, desde),
      unidade: produto.unidade,
      gondola,
      divergencia: divergenciaCaixa(ultimaVenda?.precoCentavos ?? null, gondola?.precoCentavos ?? null),
    };
  }

  /** Confere a planilha do Gerenciador de XML (Excel 97) com as notas já importadas na loja. */
  conferir(lojaId: number, planilha: Uint8Array): ConferenciaRelatorio {
    const loja = this.exigirLojaPropria(lojaId);
    const linhas = this.d.leitorRelatorio.ler(planilha);
    const chaves = chavesDoRelatorio(linhas);
    if (loja.cnpj !== null) {
      const cnpjLoja = loja.cnpj;
      const outros = [...new Set(chaves.map((chave) => decomporChave(chave).cnpj))].filter((cnpj) => cnpj !== cnpjLoja);
      if (outros.length > 0) {
        const deQuem = outros.length === 1 ? 'do CNPJ' : 'dos CNPJs';
        throw new ErroValidacao(
          `A planilha tem notas ${deQuem} ${outros.map(formatarCnpj).join(', ')}, mas a loja é do CNPJ ${formatarCnpj(cnpjLoja)}`,
        );
      }
    }

    const importadas = new Map(
      this.d.repositorioNfce.valoresDasNotas(lojaId, chaves).map(({ chave, valorTotalCentavos }) => [chave, valorTotalCentavos]),
    );
    const conferencia = conferirRelatorio(linhas, importadas);
    const { periodo } = conferencia;
    const foraDaLista = periodo
      ? this.d.repositorioNfce.contarForaDaLista(
          lojaId,
          { de: limitesDoDia(periodo.inicio).inicio, ate: limitesDoDia(periodo.fim).fim },
          chaves,
        )
      : 0;
    return { ...conferencia, foraDaLista };
  }

  private analisar(lojaId: number, arquivos: readonly ArquivoXml[]): Analise {
    const loja = this.exigirLojaPropria(lojaId);
    const ignorados: ArquivoIgnorado[] = [];
    const lidas: { arquivo: string; nota: NfceLida }[] = [];
    const cancelamentosLidos = new Map<string, { arquivo: string; cancelamento: CancelamentoNfce }>();

    const chavesLidas = new Set<string>();
    for (const arquivo of arquivos) {
      const leitura = this.d.leitor.ler(arquivo);
      if (leitura.tipo === 'ignorado') {
        ignorados.push({ arquivo: arquivo.nome, motivo: leitura.motivo });
      } else if (leitura.tipo === 'cancelamento') {
        const { chave } = leitura.cancelamento;
        if (cancelamentosLidos.has(chave)) ignorados.push({ arquivo: arquivo.nome, motivo: 'Cancelamento repetido no lote' });
        else cancelamentosLidos.set(chave, { arquivo: arquivo.nome, cancelamento: leitura.cancelamento });
      } else if (chavesLidas.has(leitura.nota.chave)) {
        ignorados.push({ arquivo: arquivo.nome, motivo: 'Nota repetida no lote' });
      } else {
        chavesLidas.add(leitura.nota.chave);
        lidas.push({ arquivo: arquivo.nome, nota: leitura.nota });
      }
    }

    const { cnpj, novo: cnpjNovo } = this.cnpjDoLote(loja, lidas);
    const daLoja: typeof lidas = [];
    for (const lida of lidas) {
      if (lida.nota.cnpjEmitente === cnpj) {
        daLoja.push(lida);
      } else {
        ignorados.push({
          arquivo: lida.arquivo,
          motivo: `Nota de outro CNPJ (${formatarCnpj(lida.nota.cnpjEmitente)}): não é desta loja`,
        });
      }
    }

    let jaImportadas = 0;
    const plano = new PlanoCadastro(lojaId, this.d.repositorioProduto, this.d.repositorioCodigo);
    const novas: NotaNova[] = [];
    for (const lida of daLoja) {
      if (this.d.repositorioNfce.buscar(lida.nota.chave)) {
        jaImportadas++;
        continue;
      }
      novas.push({
        ...lida,
        cancelamento: cancelamentosLidos.get(lida.nota.chave)?.cancelamento ?? null,
        produtos: lida.nota.itens.map((item) => plano.produtoDoItem(item, lida.nota.chave)),
      });
    }

    const chavesNovas = new Set(novas.map(({ nota }) => nota.chave));
    const cancelamentos: CancelamentoNfce[] = [];
    for (const [chave, { arquivo, cancelamento }] of cancelamentosLidos) {
      if (chavesNovas.has(chave)) continue;
      const gravada = this.d.repositorioNfce.buscar(chave);
      if (!gravada || gravada.lojaId !== lojaId) {
        ignorados.push({ arquivo, motivo: 'Cancelamento de uma nota que não foi importada nesta loja' });
      } else if (gravada.situacao === 'autorizada') {
        cancelamentos.push(cancelamento);
      }
    }

    return {
      lojaId,
      cnpj,
      cnpjNovo,
      novas,
      jaImportadas,
      cancelamentos,
      produtosNovos: [...plano.produtosNovos.values()],
      vinculosNovos: plano.vinculosNovos,
      eans: plano.eans,
      ncms: [...plano.ncms].map(([produtoId, { ncm, chave }]) => ({ produtoId, ncm, chave })),
      divergencias: [...plano.divergencias.values()],
      numerosFaltando: numerosFaltando(daLoja.map(({ nota }) => nota)),
      ignorados,
      avisos: novas.flatMap(({ arquivo, nota }) => nota.avisos.map((mensagem) => ({ arquivo, mensagem }))),
    };
  }

  /** CNPJ das notas a importar: o da loja ou, na primeira importação, o único CNPJ das notas do lote. */
  private cnpjDoLote(loja: Loja, lidas: readonly { nota: NfceLida }[]): { cnpj: string | null; novo: boolean } {
    if (loja.cnpj !== null) return { cnpj: loja.cnpj, novo: false };

    const cnpjs = [...new Set(lidas.map(({ nota }) => nota.cnpjEmitente))];
    if (cnpjs.length > 1) {
      throw new ErroValidacao(
        `O lote tem notas de mais de um CNPJ (${cnpjs.map(formatarCnpj).join(', ')}): importe as notas de cada loja separadamente`,
      );
    }
    const [cnpj] = cnpjs;
    if (cnpj === undefined) return { cnpj: null, novo: false };
    const dona = this.d.repositorioLoja.buscarPorCnpj(cnpj);
    if (dona) throw new ErroConflito(`As notas são do CNPJ ${formatarCnpj(cnpj)}, que já é da loja ${dona.nome}`);
    return { cnpj, novo: true };
  }

  private gravar(analise: Analise, usuarioId: number): ResultadoImportacaoNfce {
    const { lojaId } = analise;
    if (analise.cnpjNovo && analise.cnpj !== null) this.d.repositorioLoja.definirCnpj(lojaId, analise.cnpj);

    const idDoNovo = new Map<string, number>();
    for (const novo of analise.produtosNovos) {
      const { id } = this.d.repositorioProduto.inserir({
        ean: novo.ean,
        nome: novo.nome,
        marca: null,
        unidade: novo.unidade,
        ncm: novo.ncm,
      });
      idDoNovo.set(novo.codigo, id);
    }
    const idDe = (produto: ProdutoDoItem): number =>
      produto.tipo === 'existente' ? produto.id : idDoNovo.get(produto.codigo)!;
    for (const [codigo, produto] of analise.vinculosNovos) this.d.repositorioCodigo.vincular(lojaId, codigo, idDe(produto));

    const autorizadas = analise.novas.filter((nova) => nova.cancelamento === null);
    const periodo = periodoDe(analise.novas);
    const importacao = this.d.repositorioImportacao.inserir({
      lojaId,
      hash: hashDoLote(analise),
      origem: descreverLote(analise.novas.length, periodo, analise.cancelamentos.length),
      periodoInicio: periodo?.inicio ?? null,
      periodoFim: periodo?.fim ?? null,
      totalProdutos: new Set(analise.novas.flatMap(({ produtos }) => produtos.map(idDe))).size,
      totalVendas: soma(autorizadas.map(({ nota }) => nota.itens.length)),
      importadoPor: usuarioId,
    });

    let movimentos = 0;
    const movimentar = (
      movimento: Pick<NovoMovimento, 'produtoId' | 'tipo' | 'quantidadeMilesimos' | 'documento' | 'data'>,
    ) => {
      this.d.repositorioMovimento.inserir({
        ...movimento,
        lojaId,
        quantidadeContadaMilesimos: null,
        custoUnitarioCentavos: null,
        importacaoId: importacao.id,
        registradoPor: usuarioId,
      });
      movimentos++;
    };

    for (const { nota, cancelamento, produtos } of analise.novas) {
      const itens = nota.itens.map((item, indice) => ({ ...item, produtoId: idDe(produtos[indice]!) }));
      this.d.repositorioNfce.inserir({
        chave: nota.chave,
        lojaId,
        numero: nota.numero,
        serie: nota.serie,
        emitidaEm: nota.emitidaEm,
        tipoEmissao: nota.tipoEmissao,
        situacao: cancelamento ? 'cancelada' : 'autorizada',
        protocolo: nota.protocolo,
        autorizadaEm: nota.autorizadaEm,
        canceladaEm: cancelamento?.canceladaEm ?? null,
        valorProdutosCentavos: nota.valorProdutosCentavos,
        descontoCentavos: nota.descontoCentavos,
        valorTotalCentavos: nota.valorTotalCentavos,
        tributosCentavos: nota.tributosCentavos,
        trocoCentavos: nota.trocoCentavos,
        pagamentos: nota.pagamentos,
        consumidorIdentificado: nota.consumidorIdentificado,
        xml: nota.xmlSemConsumidor,
        importacaoId: importacao.id,
        itens,
      });
      if (cancelamento) continue;
      for (const item of itens) {
        movimentar({
          produtoId: item.produtoId,
          tipo: 'venda',
          quantidadeMilesimos: -item.quantidadeMilesimos,
          documento: nota.chave,
          data: nota.emitidaEm,
        });
      }
    }

    for (const { chave, canceladaEm } of analise.cancelamentos) {
      this.d.repositorioNfce.marcarCancelada(chave, canceladaEm);
      for (const item of this.d.repositorioNfce.itensVendidos(chave)) {
        movimentar({
          produtoId: item.produtoId,
          tipo: 'ajuste',
          quantidadeMilesimos: item.quantidadeMilesimos,
          documento: `Cancelamento ${chave}`,
          data: canceladaEm,
        });
      }
    }

    const agora = this.agora().toISOString();
    for (const { produtoId, ean, chave } of analise.eans) {
      this.d.repositorioProduto.atualizarCadastro(produtoId, { ean });
      this.registrarAlteracao(produtoId, 'ean', ean, chave, usuarioId, agora);
    }
    for (const { produtoId, ncm, chave } of analise.ncms) {
      this.d.repositorioProduto.atualizarCadastro(produtoId, { ncm });
      this.registrarAlteracao(produtoId, 'ncm', ncm, chave, usuarioId, agora);
    }

    return {
      importacaoId: importacao.id,
      notas: autorizadas.length,
      canceladas: analise.novas.length - autorizadas.length,
      cancelamentos: analise.cancelamentos.length,
      produtosCriados: analise.produtosNovos.length,
      movimentos,
      coletas: this.gravarPrecos(lojaId, autorizadas, idDe, usuarioId),
      eansRecuperados: analise.eans.length,
      ncmsPreenchidos: analise.ncms.length,
    };
  }

  /**
   * O último preço pago (precoPagoCentavos) de cada produto em cada dia (no fuso da loja) vira uma coleta 'nfce'. Não
   * grava quando o preço é o mesmo da coleta anterior do produto na loja, de qualquer origem.
   */
  private gravarPrecos(
    lojaId: number,
    autorizadas: readonly NotaNova[],
    idDe: (produto: ProdutoDoItem) => number,
    usuarioId: number,
  ): number {
    const ultimoDoDia = new Map<string, { produtoId: number; vendidoEm: string; precoCentavos: number; emPromocao: boolean }>();
    for (const { nota, produtos } of autorizadas) {
      const dia = diaLocal(nota.emitidaEm);
      nota.itens.forEach((item, indice) => {
        const produtoId = idDe(produtos[indice]!);
        const chave = `${produtoId}|${dia}`;
        const anterior = ultimoDoDia.get(chave);
        if (anterior && anterior.vendidoEm > nota.emitidaEm) return;
        ultimoDoDia.set(chave, {
          produtoId,
          vendidoEm: nota.emitidaEm,
          precoCentavos: precoPagoCentavos(item),
          emPromocao: item.descontoCentavos > 0,
        });
      });
    }

    let coletas = 0;
    const emOrdem = [...ultimoDoDia.values()].sort(
      (a, b) => a.produtoId - b.produtoId || a.vendidoEm.localeCompare(b.vendidoEm),
    );
    for (const preco of emOrdem) {
      const anterior = this.d.repositorioColeta.anterior(preco.produtoId, lojaId, preco.vendidoEm);
      if (anterior?.precoCentavos === preco.precoCentavos) continue;
      this.d.repositorioColeta.inserir({
        produtoId: preco.produtoId,
        lojaId,
        precoCentavos: preco.precoCentavos,
        emPromocao: preco.emPromocao,
        coletadoEm: preco.vendidoEm,
        coletadoPor: usuarioId,
        origem: 'nfce',
      });
      coletas++;
    }
    return coletas;
  }

  private registrarAlteracao(
    produtoId: number,
    campo: CampoAlterado,
    valorNovo: string,
    nfceChave: string,
    usuarioId: number,
    criadoEm: string,
  ): void {
    this.d.repositorioAlteracao.inserir({
      produtoId,
      campo,
      valorAnterior: null,
      valorNovo,
      origem: 'nfce',
      identificacaoId: null,
      usuarioId,
      imagemAnterior: null,
      nfceChave,
      criadoEm,
    });
  }

  private exigirLojaPropria(lojaId: number, mensagem = 'Importação só existe para loja própria'): Loja {
    const loja = this.d.repositorioLoja.buscarPorId(lojaId);
    if (!loja) throw new ErroNaoEncontrado('Loja não encontrada');
    if (!loja.propria) throw new ErroValidacao(mensagem);
    return loja;
  }
}

/**
 * Liga cada item a um produto e decide o que a nota completa no cadastro. O produto é procurado pelo
 * código da loja (o PLU, que o item traz em cProd) e só depois pelo EAN; sem nenhum dos dois, é criado.
 * O EAN só é gravado em produto sem EAN, quando nenhum outro produto o usa e ele confere com o código
 * de barras do ERP (ou o ERP não tem código); nos outros casos vira divergência.
 */
class PlanoCadastro {
  readonly produtosNovos = new Map<string, ProdutoNovo>();
  readonly vinculosNovos = new Map<string, ProdutoDoItem>();
  readonly eans: EanParaGravar[] = [];
  readonly ncms = new Map<number, { ncm: string; chave: string }>();
  /** Uma por produto e EAN. */
  readonly divergencias = new Map<string, DivergenciaEan>();

  private readonly produtoDoCodigo = new Map<string, ProdutoDoItem>();
  /** Produto que tem (ou vai ter) cada EAN; null quando nenhum tem. */
  private readonly donoDoEan = new Map<string, ProdutoDoItem | null>();
  private readonly eanPlanejado = new Map<number, string>();
  private readonly cadastros = new Map<number, CadastroProduto>();

  constructor(
    private readonly lojaId: number,
    private readonly repositorioProduto: RepositorioProdutoPorta,
    private readonly repositorioCodigo: RepositorioCodigoProdutoLojaPorta,
  ) {}

  produtoDoItem(item: ItemNfce, chave: string): ProdutoDoItem {
    let produto = this.produtoDoCodigo.get(item.codigo);
    if (!produto) {
      produto = this.resolverCodigo(item);
      this.produtoDoCodigo.set(item.codigo, produto);
    }
    if (produto.tipo === 'existente') this.conferirCadastro(produto.id, item, chave);
    return produto;
  }

  private resolverCodigo(item: ItemNfce): ProdutoDoItem {
    const vinculado = this.repositorioCodigo.buscar(this.lojaId, item.codigo);
    if (vinculado !== undefined) return { tipo: 'existente', id: vinculado };

    const dono = item.ean === null ? null : this.dono(item.ean);
    if (dono) {
      this.vinculosNovos.set(item.codigo, dono);
      return dono;
    }

    const novo: ProdutoDoItem = { tipo: 'novo', codigo: item.codigo };
    this.produtosNovos.set(item.codigo, {
      codigo: item.codigo,
      ean: item.ean,
      nome: item.descricao,
      unidade: item.unidade,
      ncm: item.ncm,
    });
    this.vinculosNovos.set(item.codigo, novo);
    if (item.ean !== null) this.donoDoEan.set(item.ean, novo);
    return novo;
  }

  private conferirCadastro(produtoId: number, item: ItemNfce, chave: string): void {
    const cadastro = this.cadastro(produtoId);
    if (item.ncm !== null && cadastro.ncm === null && !this.ncms.has(produtoId)) {
      this.ncms.set(produtoId, { ncm: item.ncm, chave });
    }

    const ean = item.ean;
    if (ean === null) return;
    const atual = cadastro.ean ?? this.eanPlanejado.get(produtoId) ?? null;
    if (atual === ean) return;

    const divergir = (motivo: string) => {
      const chaveDivergencia = `${produtoId}|${ean}`;
      if (this.divergencias.has(chaveDivergencia)) return;
      this.divergencias.set(chaveDivergencia, { produtoId, codigo: item.codigo, nome: cadastro.nome, ean, motivo });
    };
    if (atual !== null) return divergir(`EAN da nota diferente do EAN do cadastro (${atual})`);
    const dono = this.dono(ean);
    if (dono) return divergir(`EAN já é do produto ${this.descrever(dono)}: provável cadastro duplicado`);
    if (eanConfereComErp(ean, cadastro.codigoBarrasErp) === 'nao_confere') {
      return divergir(`EAN não confere com o código de barras do ERP (${cadastro.codigoBarrasErp})`);
    }

    this.eanPlanejado.set(produtoId, ean);
    this.donoDoEan.set(ean, { tipo: 'existente', id: produtoId });
    this.eans.push({ produtoId, codigo: item.codigo, nome: cadastro.nome, ean, chave });
  }

  private dono(ean: string): ProdutoDoItem | null {
    if (!this.donoDoEan.has(ean)) {
      const produto = this.repositorioProduto.buscarPorEan(ean);
      this.donoDoEan.set(ean, produto ? { tipo: 'existente', id: produto.id } : null);
    }
    return this.donoDoEan.get(ean) ?? null;
  }

  private cadastro(produtoId: number): CadastroProduto {
    let cadastro = this.cadastros.get(produtoId);
    if (!cadastro) {
      cadastro = this.repositorioProduto.buscarCadastro(produtoId);
      // O código da loja e o EAN sempre apontam para um produto que existe (chave estrangeira).
      if (!cadastro) throw new Error(`Produto ${produtoId} não existe`);
      this.cadastros.set(produtoId, cadastro);
    }
    return cadastro;
  }

  private descrever(dono: ProdutoDoItem): string {
    return dono.tipo === 'existente'
      ? `${this.cadastro(dono.id).nome} (id ${dono.id})`
      : `novo do código ${dono.codigo}`;
  }
}

function periodoDe(notas: readonly { nota: NfceLida }[]): { inicio: string; fim: string } | null {
  const dias = notas.map(({ nota }) => diaLocal(nota.emitidaEm)).sort();
  const [inicio] = dias;
  return inicio === undefined ? null : { inicio, fim: dias.at(-1)! };
}

function soma(valores: readonly number[]): number {
  return valores.reduce((total, valor) => total + valor, 0);
}

/** Identifica o que o lote mudou: notas novas e cancelamentos de notas importadas antes (cada um só acontece uma vez). */
function hashDoLote(analise: Analise): string {
  const conteudo = {
    notas: analise.novas.map(({ nota }) => nota.chave).sort(),
    cancelamentos: analise.cancelamentos.map(({ chave }) => chave).sort(),
  };
  return createHash('sha256').update(JSON.stringify(conteudo)).digest('hex');
}

/** Ex.: "NFC-e (XML): 4 notas de 01/11/2026 a 02/11/2026, 1 cancelamento". */
function descreverLote(notas: number, periodo: { inicio: string; fim: string } | null, cancelamentos: number): string {
  const partes: string[] = [];
  if (notas > 0) {
    let texto = notas === 1 ? '1 nota' : `${notas} notas`;
    if (periodo) {
      texto +=
        periodo.inicio === periodo.fim
          ? ` de ${diaBrasileiro(periodo.inicio)}`
          : ` de ${diaBrasileiro(periodo.inicio)} a ${diaBrasileiro(periodo.fim)}`;
    }
    partes.push(texto);
  }
  if (cancelamentos > 0) partes.push(cancelamentos === 1 ? '1 cancelamento' : `${cancelamentos} cancelamentos`);
  return `NFC-e (XML): ${partes.join(', ')}`;
}

function diaBrasileiro(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}
