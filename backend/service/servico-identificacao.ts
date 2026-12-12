import { eanOuNulo, validarEan } from './ean.js';
import { categoriaDoErp, eanConfereComErp, normalizarPadraoErp } from './erp.js';
import {
  type ErroAplicacao,
  ErroConflito,
  ErroIndisponivel,
  ErroNaoEncontrado,
  ErroValidacao,
} from './erros.js';
import { detectarTipoImagem, novoNomeArquivoImagem, tipoPeloNome } from './imagem.js';
import type { CompositorEcommercePorta, LeitorEmbalagemPorta, RecortadorFundoPorta } from './portas/identificacao.js';
import type { ArmazenamentoImagensPorta, ArquivoImagem } from './portas/imagens.js';
import type {
  RepositorioAlteracaoProdutoPorta,
  RepositorioColetaPorta,
  RepositorioIdentificacaoPorta,
  RepositorioImagemProdutoPorta,
  RepositorioLojaPorta,
  RepositorioProdutoPorta,
} from './portas/repositorios.js';
import { termosDeBusca } from './texto.js';
import type {
  AlteracaoPlanejada,
  AlteracaoProduto,
  CadastroProduto,
  CamposCadastro,
  ChecagensEan,
  Identificacao,
  ImagemProduto,
  LeituraEmbalagem,
  ParCategoria,
  PendenciaCadastro,
  Ponto,
  PrecoNaLoja,
  PreviaCadastro,
  ResultadoIdentificacao,
  SituacaoCadastro,
} from './tipos.js';
import type { ExecutorTransacao } from './transacao.js';

export const TAMANHO_MAXIMO_FOTO = 4 * 1024 * 1024;
const MAXIMO_CANDIDATOS = 5;
const MAXIMO_TERMOS_BUSCA = 5;
const DIA_MS = 24 * 60 * 60 * 1000;

/** O que o repositor pode recusar na revisão: as sugestões da IA e a foto de e-commerce. */
export const CAMPOS_RECUSAVEIS = ['marca', 'categoria', 'subcategoria', 'imagem'] as const;
export type CampoRecusavel = (typeof CAMPOS_RECUSAVEIS)[number];

const PROCURE_DE_OUTRO_JEITO = 'Procure pelo código de barras ou pelo nome.';
const AVISO_IA_DESLIGADA = `Identificação pela IA desligada. ${PROCURE_DE_OUTRO_JEITO}`;
const AVISO_LIMITE_IA = `Limite diário de identificações pela IA atingido. ${PROCURE_DE_OUTRO_JEITO}`;
const AVISO_IA_INDISPONIVEL = `IA indisponível no momento. ${PROCURE_DE_OUTRO_JEITO}`;
const AVISO_NAO_E_PRODUTO = 'A IA não reconheceu um produto na foto. Fotografe a frente da embalagem.';

export interface DependenciasIdentificacao {
  repositorioLoja: RepositorioLojaPorta;
  repositorioProduto: RepositorioProdutoPorta;
  repositorioColeta: RepositorioColetaPorta;
  repositorioImagem: RepositorioImagemProdutoPorta;
  repositorioIdentificacao: RepositorioIdentificacaoPorta;
  repositorioAlteracao: RepositorioAlteracaoProdutoPorta;
  transacao: ExecutorTransacao;
  /** Null quando a IA não está configurada. */
  leitor: LeitorEmbalagemPorta | null;
  compositor: CompositorEcommercePorta;
  /** Recorte de fundo (Photoroom); null sem PHOTOROOM_API_KEY. Quando falha, vale o contorno da IA. */
  recortador: RecortadorFundoPorta | null;
  /** Fotos originais: pasta que não é servida. */
  fotos: ArmazenamentoImagensPorta;
  /** Pasta pública (/imagens), onde fica a foto e-commerce. */
  imagens: ArmazenamentoImagensPorta;
  /** Chamadas à IA a cada 24 horas; 0 desliga. */
  limiteDiarioIa: number;
  agora?: () => Date;
}

type Achado = Pick<ResultadoIdentificacao, 'resultado' | 'por' | 'produtos'>;
const NAO_ENCONTRADO: Achado = { resultado: 'nao_encontrado', por: null, produtos: [] };

/**
 * Identifica o produto pela foto da frente da embalagem (a IA lê; a busca é no cadastro) e completa
 * o cadastro depois da dupla confirmação do repositor: a foto ("é este produto") e o código de barras
 * lido pelo leitor, conferido com o ERP. Só preenche campos vazios, e tudo pode ser desfeito.
 */
export class ServicoIdentificacao {
  private chamadasIaEmAndamento = 0;
  // Pedidos simultâneos da mesma foto esperam a mesma montagem, em vez de gerar a imagem duas vezes.
  private readonly imagensEmPreparo = new Map<number, Promise<string>>();
  private readonly agora: () => Date;

  constructor(private readonly d: DependenciasIdentificacao) {
    this.agora = d.agora ?? (() => new Date());
  }

  async identificar(
    lojaId: number,
    usuarioId: number,
    foto: Uint8Array,
    produtoId?: number,
  ): Promise<ResultadoIdentificacao> {
    if (!this.d.repositorioLoja.buscarPorId(lojaId)) throw new ErroNaoEncontrado('Loja não encontrada');
    const tipo = detectarTipoImagem(foto);
    if (!tipo) throw new ErroValidacao('Envie uma foto em JPEG, PNG ou WebP');
    if (foto.length > TAMANHO_MAXIMO_FOTO) throw new ErroValidacao('A foto passa de 4 MB');
    const esperado = produtoId === undefined ? null : this.buscarCadastro(produtoId);

    const fotoArquivo = novoNomeArquivoImagem(tipo);
    this.d.fotos.gravar(fotoArquivo, foto);
    const ia = await this.lerComIa({ conteudo: foto, tipo }, esperado?.nome ?? null);

    const achado: Achado = esperado
      ? {
          resultado: 'encontrado',
          por: 'escolhido',
          produtos: this.d.repositorioColeta.precosExatosNaLoja(lojaId, { codigo: null, produtoId: esperado.id }),
        }
      : this.procurar(lojaId, ia.leitura);
    const identificacao = this.d.repositorioIdentificacao.inserir({
      lojaId,
      usuarioId,
      fotoArquivo,
      iaChamada: ia.chamada,
      leitura: ia.leitura,
      produtoId: achado.resultado === 'encontrado' ? (achado.produtos[0]?.produto.id ?? null) : null,
      criadoEm: this.agora().toISOString(),
    });
    return { identificacao, ...achado, aviso: ia.aviso ?? avisoDaLeitura(ia.leitura, esperado) };
  }

  /**
   * Monta a foto de e-commerce, uma vez só por identificação: pelo recorte de fundo (Photoroom) e, se ele
   * faltar ou falhar, pelo contorno que a IA marcou (sem contorno, a foto inteira).
   */
  async prepararImagem(id: number): Promise<string> {
    const identificacao = this.buscarAberta(id);
    if (identificacao.imagemEcommerce) return identificacao.imagemEcommerce;
    const emPreparo = this.imagensEmPreparo.get(id);
    if (emPreparo) return emPreparo;

    const preparo = this.gerarImagem(identificacao).finally(() => this.imagensEmPreparo.delete(id));
    this.imagensEmPreparo.set(id, preparo);
    return preparo;
  }

  /** O que a confirmação faria: as checagens do código de barras e os campos que seriam preenchidos. */
  previa(id: number, pedido: { produtoId: number; ean: string }): PreviaCadastro {
    return this.planejar(this.buscarAberta(id), pedido).previa;
  }

  /** Grava o cadastro completado, só nos campos vazios, com o histórico de cada campo. */
  confirmar(
    id: number,
    usuarioId: number,
    pedido: { produtoId: number; ean: string; recusados?: CampoRecusavel[] },
  ): { produto: CadastroProduto; alteracoes: AlteracaoProduto[] } {
    const identificacao = this.buscarAberta(id);
    const { previa, erro } = this.planejar(identificacao, pedido);
    if (erro) throw erro;

    const recusados = new Set<string>(pedido.recusados ?? []);
    // O EAN vem do leitor e é a confirmação do repositor: não se recusa.
    const aplicar = previa.alteracoes.filter((alteracao) => alteracao.campo === 'ean' || !recusados.has(alteracao.campo));
    const { produtoId } = pedido;
    const agora = this.agora().toISOString();

    return this.d.transacao.executar(() => {
      const campos: CamposCadastro = {};
      const gravadas: AlteracaoProduto[] = [];
      for (const alteracao of aplicar) {
        let imagemAnterior: ImagemProduto | null = null;
        if (alteracao.campo === 'imagem') {
          imagemAnterior = this.d.repositorioImagem.buscar(produtoId) ?? null;
          this.d.repositorioImagem.substituir({
            produtoId,
            arquivo: alteracao.valorNovo!,
            origem: 'foto',
            enviadoPor: usuarioId,
            ecommerce: true,
            arquivoOriginal: identificacao.fotoArquivo,
            criadoEm: agora,
          });
        } else {
          campos[alteracao.campo] = alteracao.valorNovo;
        }
        gravadas.push(
          this.d.repositorioAlteracao.inserir({
            ...alteracao,
            produtoId,
            identificacaoId: id,
            usuarioId,
            imagemAnterior,
            criadoEm: agora,
          }),
        );
      }
      this.d.repositorioProduto.atualizarCadastro(produtoId, campos);
      this.d.repositorioIdentificacao.confirmar(id, {
        produtoId,
        eanConfirmado: pedido.ean.trim(),
        confirmadoEm: agora,
      });
      return { produto: this.buscarCadastro(produtoId), alteracoes: gravadas };
    });
  }

  /** Volta o que a confirmação gravou, mas só nos campos que ainda estão com o valor gravado por ela. */
  desfazer(id: number): { produto: CadastroProduto; desfeitas: number } {
    const identificacao = this.buscarIdentificacao(id);
    if (identificacao.situacao !== 'confirmada' || identificacao.produtoId === null) {
      throw new ErroConflito(
        identificacao.situacao === 'desfeita'
          ? 'Esta identificação já foi desfeita'
          : 'Esta identificação ainda não foi confirmada',
      );
    }
    const produtoId = identificacao.produtoId;
    const agora = this.agora().toISOString();

    return this.d.transacao.executar(() => {
      const cadastro = this.buscarCadastro(produtoId);
      const imagemAtual = this.d.repositorioImagem.buscar(produtoId);
      const campos: CamposCadastro = {};
      let desfeitas = 0;
      for (const alteracao of this.d.repositorioAlteracao.listarDaIdentificacao(id)) {
        if (alteracao.desfeitaEm) continue;
        if (alteracao.campo === 'imagem') {
          if (imagemAtual?.arquivo !== alteracao.valorNovo) continue;
          if (alteracao.imagemAnterior) this.d.repositorioImagem.substituir(alteracao.imagemAnterior);
          else this.d.repositorioImagem.remover(produtoId);
        } else {
          if (cadastro[alteracao.campo] !== alteracao.valorNovo) continue;
          campos[alteracao.campo] = alteracao.valorAnterior;
        }
        this.d.repositorioAlteracao.marcarDesfeita(alteracao.id, agora);
        desfeitas++;
      }
      this.d.repositorioProduto.atualizarCadastro(produtoId, campos);
      this.d.repositorioIdentificacao.marcarDesfeita(id);
      return { produto: this.buscarCadastro(produtoId), desfeitas };
    });
  }

  /** O cadastro do produto e o que ainda falta nele. */
  situacaoDoCadastro(produtoId: number): SituacaoCadastro {
    const produto = this.buscarCadastro(produtoId);
    const imagem = this.d.repositorioImagem.buscar(produtoId);
    const imagemEcommerce = imagem?.ecommerce ? imagem.arquivo : null;
    return { produto, imagemEcommerce, pendencias: pendenciasDoCadastro(produto, imagemEcommerce !== null) };
  }

  private async lerComIa(
    foto: ArquivoImagem,
    produtoEsperado: string | null,
  ): Promise<{ leitura: LeituraEmbalagem | null; chamada: boolean; aviso: string | null }> {
    const { leitor, limiteDiarioIa } = this.d;
    if (!leitor || limiteDiarioIa <= 0) return { leitura: null, chamada: false, aviso: AVISO_IA_DESLIGADA };
    const desde = new Date(this.agora().getTime() - DIA_MS).toISOString();
    // As chamadas em andamento ainda não foram registradas, mas já contam no limite.
    const feitas = this.d.repositorioIdentificacao.contarChamadasIaDesde(desde) + this.chamadasIaEmAndamento;
    if (feitas >= limiteDiarioIa) return { leitura: null, chamada: false, aviso: AVISO_LIMITE_IA };

    const categorias = this.d.repositorioProduto.listarCategorias();
    this.chamadasIaEmAndamento++;
    try {
      const lida = await leitor.ler(foto, { categorias, produtoEsperado });
      return { leitura: normalizarLeitura(lida, categorias), chamada: true, aviso: null };
    } catch (erro) {
      if (erro instanceof ErroIndisponivel) return { leitura: null, chamada: true, aviso: AVISO_IA_INDISPONIVEL };
      throw erro;
    } finally {
      this.chamadasIaEmAndamento--;
    }
  }

  /** Procura no cadastro: EAN impresso, depois o código da etiqueta, depois o nome. */
  private procurar(lojaId: number, leitura: LeituraEmbalagem | null): Achado {
    if (!leitura?.ehProduto) return NAO_ENCONTRADO;

    const codigos = [
      ['ean', leitura.codigoBarrasImpresso],
      ['codigo', leitura.codigoEtiqueta],
    ] as const;
    for (const [por, codigo] of codigos) {
      if (!codigo) continue;
      const [exato] = this.d.repositorioColeta.precosExatosNaLoja(lojaId, { codigo, produtoId: null });
      if (exato) return { resultado: 'encontrado', por, produtos: [exato] };
    }

    // Da busca mais específica à mais geral, sem repetir produto.
    const candidatos = new Map<number, PrecoNaLoja>();
    for (const busca of leitura.termosBusca) {
      const termos = termosDeBusca(busca);
      if (termos.length === 0) continue;
      for (const item of this.d.repositorioColeta.pesquisarPrecosDaLoja(lojaId, termos, null)) {
        if (candidatos.size >= MAXIMO_CANDIDATOS) break;
        if (!candidatos.has(item.produto.id)) candidatos.set(item.produto.id, item);
      }
    }
    return candidatos.size > 0 ? { resultado: 'candidatos', por: 'nome', produtos: [...candidatos.values()] } : NAO_ENCONTRADO;
  }

  private async gerarImagem(identificacao: Identificacao): Promise<string> {
    const tipo = tipoPeloNome(identificacao.fotoArquivo);
    const conteudo = tipo ? this.d.fotos.ler(identificacao.fotoArquivo) : undefined;
    if (!tipo || !conteudo) throw new ErroNaoEncontrado('Foto da identificação não encontrada');

    const ecommerce = await this.montarEcommerce({ conteudo, tipo }, identificacao.leitura?.contorno ?? null);
    const arquivo = novoNomeArquivoImagem('image/jpeg');
    this.d.imagens.gravar(arquivo, ecommerce);
    this.d.repositorioIdentificacao.gravarImagemEcommerce(identificacao.id, arquivo);
    return arquivo;
  }

  /** Recorte de fundo primeiro; se ele estiver fora do ar, sem créditos ou não achar o produto, o contorno da IA. */
  private async montarEcommerce(foto: ArquivoImagem, contorno: Ponto[] | null): Promise<Uint8Array> {
    const { recortador, compositor } = this.d;
    if (recortador) {
      try {
        return await compositor.comporRecorte(await recortador.recortar(foto));
      } catch (erro) {
        if (!(erro instanceof ErroIndisponivel || erro instanceof ErroValidacao)) throw erro;
      }
    }
    return compositor.compor(foto, contorno);
  }

  /** Checagens do EAN lido e os campos vazios que seriam preenchidos; `erro` diz por que não dá para salvar. */
  private planejar(
    identificacao: Identificacao,
    pedido: { produtoId: number; ean: string },
  ): { previa: PreviaCadastro; erro: ErroAplicacao | null } {
    const produto = this.buscarCadastro(pedido.produtoId);
    const ean = pedido.ean.trim();
    const leitura = identificacao.leitura;

    let erroDoEan: ErroValidacao | null = null;
    try {
      validarEan(ean);
    } catch (erro) {
      if (!(erro instanceof ErroValidacao)) throw erro;
      erroDoEan = erro;
    }
    const dono = erroDoEan ? undefined : this.d.repositorioProduto.buscarPorEan(ean);
    const checagens: ChecagensEan = {
      digitoVerificador: erroDoEan === null,
      erp: eanConfereComErp(ean, produto.codigoBarrasErp),
      outroProduto: dono && dono.id !== produto.id ? { id: dono.id, nome: dono.nome } : null,
      cadastrado: produto.ean === null ? 'vazio' : produto.ean === ean ? 'igual' : 'diferente',
      impresso: !leitura?.codigoBarrasImpresso
        ? 'nao_lido'
        : leitura.codigoBarrasImpresso === ean
          ? 'confere'
          : 'nao_confere',
    };

    const erro = erroDoBloqueio(checagens, produto, erroDoEan);
    const previa: PreviaCadastro = {
      produto,
      checagens,
      alteracoes: this.alteracoesPlanejadas(identificacao, produto, ean),
      bloqueio: erro?.message ?? null,
    };
    return { previa, erro };
  }

  private alteracoesPlanejadas(
    identificacao: Identificacao,
    produto: CadastroProduto,
    ean: string,
  ): AlteracaoPlanejada[] {
    const alteracoes: AlteracaoPlanejada[] = [];
    const preencher = (campo: AlteracaoPlanejada['campo'], valorNovo: string | null, origem: AlteracaoPlanejada['origem']) => {
      if (valorNovo !== null) alteracoes.push({ campo, valorAnterior: null, valorNovo, origem });
    };

    if (produto.ean === null) preencher('ean', ean, 'leitor');

    // O que a IA leu só vale quando ela reconheceu o produto e não acha que a foto é de outro.
    const leitura = identificacao.leitura;
    if (leitura?.ehProduto && leitura.mesmoProduto !== false) {
      if (produto.marca === null) preencher('marca', leitura.marca, 'ia');
      const sugestao = categoriaDoErp(
        produto.categoria ?? leitura.categoria,
        leitura.subcategoria,
        this.d.repositorioProduto.listarCategorias(),
      );
      if (produto.categoria === null) preencher('categoria', sugestao.categoria, 'ia');
      if (produto.subcategoria === null) preencher('subcategoria', sugestao.subcategoria, 'ia');
    }

    if (identificacao.imagemEcommerce) {
      const atual = this.d.repositorioImagem.buscar(produto.id);
      if (!atual?.ecommerce) {
        alteracoes.push({
          campo: 'imagem',
          valorAnterior: atual?.arquivo ?? null,
          valorNovo: identificacao.imagemEcommerce,
          origem: 'repositor',
        });
      }
    }
    return alteracoes;
  }

  private buscarIdentificacao(id: number): Identificacao {
    const identificacao = this.d.repositorioIdentificacao.buscar(id);
    if (!identificacao) throw new ErroNaoEncontrado('Identificação não encontrada');
    return identificacao;
  }

  private buscarAberta(id: number): Identificacao {
    const identificacao = this.buscarIdentificacao(id);
    if (identificacao.situacao !== 'aberta') {
      throw new ErroConflito(
        identificacao.situacao === 'confirmada'
          ? 'Esta identificação já foi confirmada'
          : 'Esta identificação foi desfeita',
      );
    }
    return identificacao;
  }

  private buscarCadastro(produtoId: number): CadastroProduto {
    const cadastro = this.d.repositorioProduto.buscarCadastro(produtoId);
    if (!cadastro) throw new ErroNaoEncontrado('Produto não encontrado');
    return cadastro;
  }
}

/** Ajusta o que a IA leu ao padrão do ERP e descarta o que não é válido (EAN, categoria fora da lista). */
export function normalizarLeitura(lida: LeituraEmbalagem, categorias: readonly ParCategoria[]): LeituraEmbalagem {
  const texto = (valor: string | null) => (valor?.trim() ? normalizarPadraoErp(valor) : null);
  const codigoEtiqueta = lida.codigoEtiqueta?.replace(/\D/g, '') ?? '';
  return {
    ehProduto: lida.ehProduto,
    nome: texto(lida.nome),
    marca: texto(lida.marca),
    tamanho: texto(lida.tamanho),
    codigoBarrasImpresso: eanOuNulo(lida.codigoBarrasImpresso?.replace(/\s/g, '')),
    codigoEtiqueta: /^\d{1,14}$/.test(codigoEtiqueta) ? codigoEtiqueta : null,
    ...categoriaDoErp(lida.categoria, lida.subcategoria, categorias),
    termosBusca: [...new Set(lida.termosBusca.map(normalizarPadraoErp).filter(Boolean))].slice(0, MAXIMO_TERMOS_BUSCA),
    confianca: lida.confianca,
    mesmoProduto: lida.mesmoProduto,
    // Sem produto na foto, não há o que recortar.
    contorno: lida.ehProduto ? lida.contorno : null,
  };
}

/** Campos do cadastro que ainda estão vazios, mais a foto e-commerce. */
export function pendenciasDoCadastro(produto: CadastroProduto, temImagemEcommerce: boolean): PendenciaCadastro[] {
  const pendencias: PendenciaCadastro[] = [];
  for (const campo of ['ean', 'marca', 'categoria', 'subcategoria'] as const) {
    if (produto[campo] === null) pendencias.push(campo);
  }
  if (!temImagemEcommerce) pendencias.push('imagem');
  return pendencias;
}

function avisoDaLeitura(leitura: LeituraEmbalagem | null, esperado: CadastroProduto | null): string | null {
  if (!leitura) return null;
  if (!leitura.ehProduto) return AVISO_NAO_E_PRODUTO;
  if (esperado && leitura.mesmoProduto === false) {
    return `A foto não parece ser de ${esperado.nome}. Confira antes de continuar.`;
  }
  return null;
}

/** O primeiro motivo que impede salvar, na ordem em que o repositor precisa resolver. */
function erroDoBloqueio(
  checagens: ChecagensEan,
  produto: CadastroProduto,
  erroDoEan: ErroValidacao | null,
): ErroAplicacao | null {
  if (erroDoEan) return new ErroValidacao(`Código de barras inválido: ${erroDoEan.message}`);
  if (checagens.cadastrado === 'diferente') {
    return new ErroValidacao(`O produto já tem outro código de barras (${produto.ean})`);
  }
  if (checagens.outroProduto) {
    return new ErroConflito(`Este código de barras já é do produto ${checagens.outroProduto.nome}`);
  }
  if (checagens.erp === 'nao_confere') {
    return new ErroValidacao(`O código de barras lido não confere com o do ERP (${produto.codigoBarrasErp})`);
  }
  return null;
}
