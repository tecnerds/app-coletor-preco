import { createHash } from 'node:crypto';
import { resolverData } from './datas.js';
import { paraCentavos } from './dinheiro.js';
import { validarEan } from './ean.js';
import { ErroAplicacao, ErroConflito, ErroNaoEncontrado, ErroValidacao } from './erros.js';
import type {
  RepositorioCodigoProdutoLojaPorta,
  RepositorioColetaPorta,
  RepositorioImportacaoPorta,
  RepositorioLojaPorta,
  RepositorioMovimentoPorta,
  RepositorioProdutoPorta,
} from './portas/repositorios.js';
import { paraMilesimos } from './quantidade.js';
import { textoOpcional } from './texto.js';
import type {
  ArquivoImportacao,
  CamposCadastro,
  ConflitoImportacao,
  DadosProdutoErp,
  Importacao,
  PreviaImportacao,
  ResultadoCompletarErp,
  ResultadoImportacao,
} from './tipos.js';
import type { ExecutorTransacao } from './transacao.js';

interface ProdutoPlanejado {
  codigo: string;
  ean: string | null;
  nome: string;
  unidade: string | null;
  ncm: string | null;
}

interface VendaPlanejada {
  codigoProduto: string;
  documento: string;
  data: string;
  quantidadeMilesimos: number;
  precoCentavos: number;
}

interface Analise {
  produtos: ProdutoPlanejado[];
  vendas: VendaPlanejada[];
  conflitos: ConflitoImportacao[];
  novos: number;
}

export class ServicoImportacao {
  constructor(
    private readonly repositorioLoja: RepositorioLojaPorta,
    private readonly repositorioProduto: RepositorioProdutoPorta,
    private readonly repositorioCodigo: RepositorioCodigoProdutoLojaPorta,
    private readonly repositorioImportacao: RepositorioImportacaoPorta,
    private readonly repositorioMovimento: RepositorioMovimentoPorta,
    private readonly repositorioColeta: RepositorioColetaPorta,
    private readonly transacao: ExecutorTransacao,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  /** Simula a importação: não grava nada e lista o que entraria e os conflitos que a bloqueiam. */
  previa(lojaId: number, arquivo: ArquivoImportacao): PreviaImportacao {
    this.exigirLojaPropria(lojaId);
    const analise = this.analisar(lojaId, arquivo);

    return {
      jaImportado: this.repositorioImportacao.buscarPorHash(lojaId, calcularHash(arquivo)) !== undefined,
      totais: {
        produtos: analise.produtos.length,
        produtosNovos: analise.novos,
        produtosExistentes: analise.produtos.length - analise.novos,
        semEan: analise.produtos.filter((produto) => produto.ean === null).length,
        vendas: arquivo.vendas.length,
      },
      periodo: arquivo.periodo ?? null,
      avisos: arquivo.avisos ?? [],
      conflitos: analise.conflitos,
    };
  }

  /** Grava o arquivo inteiro numa transação: ou entra tudo, ou nada. */
  importar(lojaId: number, arquivo: ArquivoImportacao, usuarioId: number): ResultadoImportacao {
    this.exigirLojaPropria(lojaId);
    const hash = calcularHash(arquivo);
    if (this.repositorioImportacao.buscarPorHash(lojaId, hash)) {
      throw new ErroConflito('Este arquivo já foi importado nesta loja');
    }

    const analise = this.analisar(lojaId, arquivo);
    if (analise.conflitos.length > 0) {
      const primeiro = analise.conflitos[0]!;
      throw new ErroValidacao(
        `Importação bloqueada por ${analise.conflitos.length} conflito(s). Primeiro: código ${primeiro.codigoProduto}: ${primeiro.mensagem}`,
      );
    }

    return this.transacao.executar(() => this.gravar(lojaId, arquivo, analise, hash, usuarioId));
  }

  /**
   * Completa os produtos já importados com os dados do cadastro do ERP (categoria, subcategoria e
   * o código de barras como o ERP gravou). Só preenche o que está vazio. Com `gravar` falso é só
   * uma prévia: conta o que seria preenchido e não grava nada.
   */
  completarComErp(lojaId: number, dados: DadosProdutoErp[], gravar: boolean): ResultadoCompletarErp {
    this.exigirLojaPropria(lojaId);
    const resultado: ResultadoCompletarErp = {
      linhas: dados.length,
      naoEncontrados: 0,
      preenchidos: { categoria: 0, subcategoria: 0, codigoBarrasErp: 0 },
    };

    const planejados: [number, CamposCadastro][] = [];
    for (const linha of dados) {
      const produtoId = this.repositorioCodigo.buscar(lojaId, linha.codigo);
      const cadastro = produtoId === undefined ? undefined : this.repositorioProduto.buscarCadastro(produtoId);
      if (!cadastro) {
        resultado.naoEncontrados++;
        continue;
      }
      const campos: CamposCadastro = {};
      for (const campo of ['categoria', 'subcategoria', 'codigoBarrasErp'] as const) {
        const valor = textoOpcional(linha[campo]);
        if (valor === null || cadastro[campo] !== null) continue;
        campos[campo] = valor;
        resultado.preenchidos[campo]++;
      }
      if (Object.keys(campos).length > 0) planejados.push([cadastro.id, campos]);
    }

    if (gravar) {
      this.transacao.executar(() => {
        for (const [produtoId, campos] of planejados) this.repositorioProduto.atualizarCadastro(produtoId, campos);
      });
    }
    return resultado;
  }

  listar(lojaId: number): Importacao[] {
    this.exigirLojaPropria(lojaId);
    return this.repositorioImportacao.listar(lojaId);
  }

  private gravar(
    lojaId: number,
    arquivo: ArquivoImportacao,
    analise: Analise,
    hash: string,
    usuarioId: number,
  ): ResultadoImportacao {
    let produtosCriados = 0;
    const produtoIdPorCodigo = new Map<string, number>();
    for (const planejado of analise.produtos) {
      let produtoId = this.buscarExistente(lojaId, planejado);
      if (produtoId === undefined) {
        produtoId = this.repositorioProduto.inserir({
          ean: planejado.ean,
          nome: planejado.nome,
          marca: null,
          unidade: planejado.unidade,
          ncm: planejado.ncm,
        }).id;
        produtosCriados++;
      }
      this.repositorioCodigo.vincular(lojaId, planejado.codigo, produtoId);
      produtoIdPorCodigo.set(planejado.codigo, produtoId);
    }

    const importacao = this.repositorioImportacao.inserir({
      lojaId,
      hash,
      origem: arquivo.origem ?? null,
      periodoInicio: arquivo.periodo?.inicio ?? null,
      periodoFim: arquivo.periodo?.fim ?? null,
      totalProdutos: analise.produtos.length,
      totalVendas: analise.vendas.length,
      importadoPor: usuarioId,
    });

    // Último preço de cada produto pela data da venda (em empate, vale a mais tarde no arquivo).
    const ultimaVenda = new Map<number, VendaPlanejada>();
    for (const venda of analise.vendas) {
      const produtoId = produtoIdPorCodigo.get(venda.codigoProduto)!;
      this.repositorioMovimento.inserir({
        lojaId,
        produtoId,
        tipo: 'venda',
        quantidadeMilesimos: -venda.quantidadeMilesimos,
        quantidadeContadaMilesimos: null,
        custoUnitarioCentavos: null,
        documento: venda.documento,
        data: venda.data,
        importacaoId: importacao.id,
        registradoPor: usuarioId,
      });
      const anterior = ultimaVenda.get(produtoId);
      if (!anterior || venda.data >= anterior.data) ultimaVenda.set(produtoId, venda);
    }

    for (const [produtoId, venda] of ultimaVenda) {
      this.repositorioColeta.inserir({
        produtoId,
        lojaId,
        precoCentavos: venda.precoCentavos,
        emPromocao: false,
        coletadoEm: venda.data,
        coletadoPor: usuarioId,
        origem: 'importacao',
      });
    }

    return {
      importacaoId: importacao.id,
      produtosCriados,
      produtosExistentes: analise.produtos.length - produtosCriados,
      movimentos: analise.vendas.length,
      coletas: ultimaVenda.size,
    };
  }

  /** Produto com EAN é procurado pelo EAN; sem EAN, pelo código da loja. */
  private buscarExistente(lojaId: number, produto: ProdutoPlanejado): number | undefined {
    if (produto.ean !== null) return this.repositorioProduto.buscarPorEan(produto.ean)?.id;
    return this.repositorioCodigo.buscar(lojaId, produto.codigo);
  }

  private analisar(lojaId: number, arquivo: ArquivoImportacao): Analise {
    const conflitos: ConflitoImportacao[] = [];
    const jaRegistrados = new Set<string>();
    const conflitar = (codigoProduto: string, mensagem: string) => {
      const chave = `${codigoProduto}\u0000${mensagem}`;
      if (jaRegistrados.has(chave)) return;
      jaRegistrados.add(chave);
      conflitos.push({ codigoProduto, mensagem });
    };

    const produtos = new Map<string, ProdutoPlanejado>();
    const comProblema = new Set<string>();
    for (const bruto of arquivo.produtos) {
      const codigo = bruto.codigo.trim();
      const normalizado = this.normalizarProduto(codigo, bruto, conflitar);

      const anterior = produtos.get(codigo);
      if (anterior) {
        if (!normalizado || !mesmosDados(anterior, normalizado)) {
          conflitar(codigo, 'Código repetido na lista de produtos com dados diferentes');
        }
      } else if (normalizado) {
        produtos.set(codigo, normalizado);
      } else {
        comProblema.add(codigo);
      }
    }

    let novos = 0;
    const eansNovos = new Set<string>();
    for (const produto of produtos.values()) {
      const vinculadoId = this.repositorioCodigo.buscar(lojaId, produto.codigo);
      const existenteId = this.buscarExistente(lojaId, produto);
      if (produto.ean !== null && vinculadoId !== undefined && vinculadoId !== existenteId) {
        conflitar(produto.codigo, `Código já está ligado a outro produto desta loja (id ${vinculadoId})`);
      }
      // Dois códigos com o mesmo EAN novo viram um produto só.
      if (existenteId === undefined && !(produto.ean !== null && eansNovos.has(produto.ean))) {
        novos++;
        if (produto.ean !== null) eansNovos.add(produto.ean);
      }
    }

    const vendas: VendaPlanejada[] = [];
    for (const venda of arquivo.vendas) {
      const codigo = venda.codigoProduto.trim();
      if (!produtos.has(codigo)) {
        if (!comProblema.has(codigo)) conflitar(codigo, 'Venda com código que não está na lista de produtos do arquivo');
        continue;
      }
      try {
        vendas.push({
          codigoProduto: codigo,
          documento: String(venda.numeroNota),
          data: resolverData(venda.data, this.agora(), 'da venda'),
          quantidadeMilesimos: paraMilesimos(venda.quantidade),
          precoCentavos: paraCentavos(venda.precoUnitario),
        });
      } catch (erro) {
        if (!(erro instanceof ErroAplicacao)) throw erro;
        conflitar(codigo, `Venda da nota ${venda.numeroNota}: ${erro.message}`);
      }
    }

    return { produtos: [...produtos.values()], vendas, conflitos, novos };
  }

  private normalizarProduto(
    codigo: string,
    bruto: ArquivoImportacao['produtos'][number],
    conflitar: (codigoProduto: string, mensagem: string) => void,
  ): ProdutoPlanejado | undefined {
    let valido = true;
    const nome = bruto.nome.trim();
    if (!nome) {
      conflitar(codigo, 'Nome do produto é obrigatório');
      valido = false;
    }

    let ean: string | null = null;
    if (bruto.ean?.trim()) {
      try {
        ean = validarEan(bruto.ean);
      } catch (erro) {
        if (!(erro instanceof ErroValidacao)) throw erro;
        conflitar(codigo, `EAN inválido (${bruto.ean}): ${erro.message}`);
        valido = false;
      }
    }

    if (!valido) return undefined;
    return { codigo, ean, nome, unidade: textoOpcional(bruto.unidade), ncm: textoOpcional(bruto.ncm) };
  }

  private exigirLojaPropria(lojaId: number): void {
    const loja = this.repositorioLoja.buscarPorId(lojaId);
    if (!loja) throw new ErroNaoEncontrado('Loja não encontrada');
    if (!loja.propria) throw new ErroValidacao('Importação só existe para loja própria');
  }
}

function mesmosDados(a: ProdutoPlanejado, b: ProdutoPlanejado): boolean {
  return a.ean === b.ean && a.nome === b.nome && a.unidade === b.unidade && a.ncm === b.ncm;
}

function calcularHash(arquivo: ArquivoImportacao): string {
  return createHash('sha256').update(JSON.stringify(arquivo)).digest('hex');
}
