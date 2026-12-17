// Tipos de negócio compartilhados entre service e repository.
// Datas são strings ISO-8601 em UTC; preços são centavos inteiros.

/** admin: cuida das contas e exclui coletas de qualquer pessoa; repositor: só as próprias. */
export type PerfilUsuario = 'admin' | 'repositor';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  hashSenha: string;
  perfil: PerfilUsuario;
  /** Conta desativada não entra e perde o acesso na hora. */
  ativo: boolean;
  criadoEm: string;
}
export type NovoUsuario = Omit<Usuario, 'id' | 'criadoEm' | 'ativo'>;
/** Quem fez a requisição. */
export type UsuarioAutenticado = Pick<Usuario, 'id' | 'perfil'>;

export interface Loja {
  id: number;
  nome: string;
  rede: string | null;
  cidade: string | null;
  endereco: string | null;
  /** Loja própria: só ela tem estoque e importação de vendas. */
  propria: boolean;
  /** CNPJ (14 dígitos), gravado na primeira importação de NFC-e da loja. */
  cnpj: string | null;
  criadoEm: string;
}
export type NovaLoja = Omit<Loja, 'id' | 'criadoEm' | 'propria' | 'cnpj'> & { propria?: boolean };

export interface Produto {
  id: number;
  /** Null para produtos criados pela importação que só têm código interno da loja. */
  ean: string | null;
  nome: string;
  marca: string | null;
  unidade: string | null;
  ncm: string | null;
  criadoEm: string;
}
export type NovoProduto = Omit<Produto, 'id' | 'criadoEm' | 'ncm'> & { ncm?: string | null };

/** Produto com os dados do cadastro no padrão do ERP. */
export interface CadastroProduto extends Produto {
  categoria: string | null;
  subcategoria: string | null;
  /** Código de barras como o ERP gravou, que pode estar em notação científica (`7,89608E+12`). */
  codigoBarrasErp: string | null;
}

/** Campos do cadastro que podem ser preenchidos depois de criado o produto. */
export type CampoCadastro = 'ean' | 'marca' | 'categoria' | 'subcategoria' | 'codigoBarrasErp' | 'ncm';
export type CamposCadastro = Partial<Pick<CadastroProduto, CampoCadastro>>;

/** Par categoria/subcategoria das listas do ERP. */
export interface ParCategoria {
  categoria: string;
  subcategoria: string;
}

/** Quanto do cadastro foi (ou seria, na prévia) completado com os dados do ERP. */
export interface ResultadoCompletarErp {
  linhas: number;
  /** Linhas cujo código não está ligado a nenhum produto da loja. */
  naoEncontrados: number;
  preenchidos: { categoria: number; subcategoria: number; codigoBarrasErp: number };
}

/** De onde veio o preço: coleta na gôndola, importação de vendas ou NFC-e (o preço do caixa). */
export type OrigemColeta = 'manual' | 'importacao' | 'nfce';

export interface ColetaPreco {
  id: number;
  produtoId: number;
  lojaId: number;
  precoCentavos: number;
  emPromocao: boolean;
  coletadoEm: string;
  coletadoPor: number;
  origem: OrigemColeta;
  criadoEm: string;
}
export type NovaColetaPreco = Omit<ColetaPreco, 'id' | 'criadoEm'>;

/** Coleta com os nomes do produto, da loja e de quem coletou, usada nas listagens. */
export interface ColetaDetalhada extends ColetaPreco {
  produtoNome: string;
  lojaNome: string;
  coletadoPorNome: string;
}
/** Coleta listada para alguém, com o que essa pessoa pode fazer com ela. */
export type ColetaListada = ColetaDetalhada & { podeExcluir: boolean };

export interface FiltroColetas {
  produtoId?: number;
  lojaId?: number;
  coletadoPor?: number;
  origem?: OrigemColeta;
  limite: number;
  deslocamento: number;
}

export interface UltimoPrecoPorLoja {
  lojaId: number;
  lojaNome: string;
  lojaRede: string | null;
  precoCentavos: number;
  emPromocao: boolean;
  coletadoEm: string;
}

/** Produto achado na consulta de preço de uma loja, com o último preço coletado nela (null se não houver). */
export interface PrecoNaLoja {
  produto: Produto;
  /** Código interno do produto nesta loja. */
  codigo: string | null;
  precoCentavos: number | null;
  emPromocao: boolean;
  coletadoEm: string | null;
  /** Nome do arquivo da foto do produto, quando houver. */
  imagem: string | null;
}

/** Consulta de preço pelo código de barras: o produto e o último preço em cada loja. */
export interface ConsultaPreco {
  produto: Produto;
  precos: UltimoPrecoPorLoja[];
}

export type UsuarioPublico = Omit<Usuario, 'hashSenha'>;

// Foto do produto.

export type TipoImagem = 'image/jpeg' | 'image/png' | 'image/webp';
export type OrigemImagem = 'openfoodfacts' | 'foto';

export interface ImagemProduto {
  produtoId: number;
  /** Nome do arquivo na pasta de imagens. */
  arquivo: string;
  origem: OrigemImagem;
  /** Só na foto tirada pelo app. */
  enviadoPor: number | null;
  /** Foto recortada em fundo branco, pronta para e-commerce. */
  ecommerce: boolean;
  /** Foto original (privada) de onde saiu a foto e-commerce. */
  arquivoOriginal: string | null;
  criadoEm: string;
}
export type NovaImagemProduto = Omit<ImagemProduto, 'criadoEm'>;

export type ResultadoBuscaImagem = 'encontrada' | 'nao_encontrada' | 'indisponivel';

/** Última busca da foto no catálogo externo. */
export interface TentativaImagem {
  produtoId: number;
  resultado: ResultadoBuscaImagem;
  buscadoEm: string;
}

// Estoque. Quantidades em milésimos inteiros (0.112 kg = 112); custos em centavos.

export type TipoMovimento = 'entrada' | 'venda' | 'inventario' | 'ajuste';

export interface MovimentoEstoque {
  id: number;
  lojaId: number;
  produtoId: number;
  tipo: TipoMovimento;
  /** Positivo entra, negativo sai. */
  quantidadeMilesimos: number;
  /** Só no inventário: o que foi contado. */
  quantidadeContadaMilesimos: number | null;
  custoUnitarioCentavos: number | null;
  documento: string | null;
  data: string;
  importacaoId: number | null;
  registradoPor: number;
  criadoEm: string;
}
export type NovoMovimento = Omit<MovimentoEstoque, 'id' | 'criadoEm'>;

/** nao_inventariado: saldo negativo de um item que nunca foi contado; negativo: só itens já contados. */
export type SituacaoSaldo = 'negativo' | 'zerado' | 'positivo' | 'nao_inventariado';

export interface FiltroSaldos {
  busca?: string;
  situacao?: SituacaoSaldo;
  limite: number;
  deslocamento: number;
}

export interface SaldoProduto {
  produtoId: number;
  nome: string;
  ean: string | null;
  unidade: string | null;
  /** Código do produto na loja, quando houver. */
  codigoLoja: string | null;
  saldoMilesimos: number;
  /** Null quando o produto ainda não teve movimento na loja. */
  ultimoMovimentoEm: string | null;
  ultimoInventarioEm: string | null;
}

export interface FiltroExtrato {
  limite: number;
  deslocamento: number;
}

export interface ItemExtrato extends MovimentoEstoque {
  saldoAcumuladoMilesimos: number;
}

export interface Importacao {
  id: number;
  lojaId: number;
  hash: string;
  origem: string | null;
  periodoInicio: string | null;
  periodoFim: string | null;
  totalProdutos: number;
  totalVendas: number;
  importadoPor: number;
  criadoEm: string;
}
export type NovaImportacao = Omit<Importacao, 'id' | 'criadoEm'>;

// Arquivo de importação de vendas (JSON gerado a partir do sistema da loja).

/** Dados do cadastro do ERP que completam um produto já importado (ligado pelo código da loja). */
export interface DadosProdutoErp {
  codigo: string;
  categoria: string | null;
  subcategoria: string | null;
  /** Código de barras como o ERP gravou, que pode estar em notação científica (`7,89608E+12`). */
  codigoBarrasErp: string | null;
}

export interface ProdutoImportado {
  /** Código interno da loja. */
  codigo: string;
  ean: string | null;
  nome: string;
  unidade?: string | null;
  ncm?: string | null;
}

export interface VendaImportada {
  codigoProduto: string;
  numeroNota: string | number;
  data: string;
  quantidade: number | string;
  precoUnitario: string;
  valorTotal: string;
}

export interface AvisoImportacao {
  linha?: number;
  codigoProduto?: string;
  mensagem: string;
}

export interface ArquivoImportacao {
  produtos: ProdutoImportado[];
  vendas: VendaImportada[];
  avisos?: AvisoImportacao[];
  origem?: string | null;
  periodo?: { inicio: string; fim: string } | null;
  totais?: Record<string, number>;
  geradoEm?: string;
}

export interface ConflitoImportacao {
  codigoProduto: string;
  mensagem: string;
}

export interface PreviaImportacao {
  jaImportado: boolean;
  totais: {
    produtos: number;
    produtosNovos: number;
    produtosExistentes: number;
    semEan: number;
    vendas: number;
  };
  periodo: { inicio: string; fim: string } | null;
  avisos: AvisoImportacao[];
  conflitos: ConflitoImportacao[];
}

export interface ResultadoImportacao {
  importacaoId: number;
  produtosCriados: number;
  produtosExistentes: number;
  movimentos: number;
  coletas: number;
}

// Identificação do produto pela foto e cadastro completado pela IA.

/** Resultado da comparação do EAN lido com o código de barras que o ERP tem do produto. */
export type ConferenciaErp = 'confere' | 'nao_confere' | 'sem_referencia';

export type ConfiancaLeitura = 'alta' | 'media' | 'baixa';

/** O que a IA leu na foto da frente da embalagem. */
/** Ponto em pixels de uma foto, com a origem no canto de cima, à esquerda. */
export interface Ponto {
  x: number;
  y: number;
}

export interface LeituraEmbalagem {
  /** Se a foto mostra mesmo um produto. */
  ehProduto: boolean;
  /** Nome no padrão do ERP: maiúsculas, sem acento, abreviado. */
  nome: string | null;
  marca: string | null;
  tamanho: string | null;
  codigoBarrasImpresso: string | null;
  /** Código interno impresso na etiqueta de gôndola, se aparecer na foto. */
  codigoEtiqueta: string | null;
  categoria: string | null;
  subcategoria: string | null;
  /** Buscas pelo nome, da mais específica à mais geral. */
  termosBusca: string[];
  confianca: ConfiancaLeitura;
  /** Se a foto é do produto esperado; null quando não havia produto esperado. */
  mesmoProduto: boolean | null;
  /** Contorno da frente da embalagem, em pixels da foto já endireitada; null quando não há. */
  contorno: Ponto[] | null;
}

export type SituacaoIdentificacao = 'aberta' | 'confirmada' | 'desfeita';

/** Uma foto da frente de um produto tirada pelo app e o que se fez com ela. */
export interface Identificacao {
  id: number;
  lojaId: number;
  usuarioId: number;
  /** Foto original, guardada numa pasta que não é servida. */
  fotoArquivo: string;
  /** Se a IA foi chamada (conta no limite diário, mesmo quando falha). */
  iaChamada: boolean;
  leitura: LeituraEmbalagem | null;
  situacao: SituacaoIdentificacao;
  produtoId: number | null;
  /** Foto pronta para e-commerce, já na pasta pública. */
  imagemEcommerce: string | null;
  eanConfirmado: string | null;
  criadoEm: string;
  confirmadoEm: string | null;
}
export type NovaIdentificacao = Pick<
  Identificacao,
  'lojaId' | 'usuarioId' | 'fotoArquivo' | 'iaChamada' | 'leitura' | 'produtoId' | 'criadoEm'
>;

export type CampoAlterado = 'ean' | 'marca' | 'categoria' | 'subcategoria' | 'imagem' | 'ncm';
/** Quem forneceu o valor: o leitor de código de barras, a IA, o repositor (a foto) ou a NFC-e da loja. */
export type OrigemAlteracao = 'leitor' | 'ia' | 'repositor' | 'nfce';

export interface AlteracaoPlanejada {
  campo: CampoAlterado;
  valorAnterior: string | null;
  valorNovo: string | null;
  origem: OrigemAlteracao;
}

export interface AlteracaoProduto extends AlteracaoPlanejada {
  id: number;
  produtoId: number;
  identificacaoId: number | null;
  usuarioId: number;
  /** Foto que havia antes (só no campo imagem), para desfazer. */
  imagemAnterior: ImagemProduto | null;
  /** Chave da NFC-e de onde veio o valor (origem nfce). */
  nfceChave: string | null;
  criadoEm: string;
  desfeitaEm: string | null;
}
export type NovaAlteracaoProduto = Omit<AlteracaoProduto, 'id' | 'desfeitaEm' | 'nfceChave'> & {
  nfceChave?: string | null;
};

export type PorOndeAchou = 'ean' | 'codigo' | 'nome' | 'escolhido';

export interface ResultadoIdentificacao {
  identificacao: Identificacao;
  /** encontrado: um produto certo; candidatos: o repositor escolhe (busca pelo nome). */
  resultado: 'encontrado' | 'candidatos' | 'nao_encontrado';
  por: PorOndeAchou | null;
  produtos: PrecoNaLoja[];
  aviso: string | null;
}

/** As checagens do código de barras lido, mostradas ao repositor antes de confirmar. */
export interface ChecagensEan {
  digitoVerificador: boolean;
  erp: ConferenciaErp;
  /** Produto que já tem este EAN, quando não é o escolhido. */
  outroProduto: { id: number; nome: string } | null;
  /** O EAN lido comparado com o que o produto já tem. */
  cadastrado: 'vazio' | 'igual' | 'diferente';
  /** O EAN lido comparado com o número impresso que a IA leu na foto. */
  impresso: 'confere' | 'nao_confere' | 'nao_lido';
}

export interface PreviaCadastro {
  produto: CadastroProduto;
  checagens: ChecagensEan;
  alteracoes: AlteracaoPlanejada[];
  /** Por que não dá para salvar; null quando dá. */
  bloqueio: string | null;
}

export type PendenciaCadastro = 'ean' | 'marca' | 'categoria' | 'subcategoria' | 'imagem';

export interface SituacaoCadastro {
  produto: CadastroProduto;
  imagemEcommerce: string | null;
  pendencias: PendenciaCadastro[];
}
