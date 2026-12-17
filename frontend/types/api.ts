// Tipos espelhando exatamente as respostas da API (preços sempre string, datas ISO-8601).

/** admin: cuida das contas e exclui coletas de qualquer pessoa; repositor: só as próprias. */
export type PerfilUsuario = 'admin' | 'repositor'

export interface Usuario {
  id: number
  nome: string
  email: string
  perfil: PerfilUsuario
  ativo: boolean
  criadoEm: string
}

/** Conta criada pelo administrador. */
export interface NovoUsuario {
  nome: string
  email: string
  senha: string
  perfil: PerfilUsuario
}

export type AlteracaoUsuario = Partial<Pick<Usuario, 'perfil' | 'ativo'>>

export interface Loja {
  id: number
  nome: string
  rede: string | null
  cidade: string | null
  endereco: string | null
  propria: boolean
  criadoEm: string
}

export interface NovaLoja {
  nome: string
  rede?: string | null
  cidade?: string | null
  endereco?: string | null
  propria?: boolean
}

export interface Produto {
  id: number
  ean: string | null
  ncm: string | null
  nome: string
  marca: string | null
  unidade: string | null
  criadoEm: string
}

export interface NovoProduto {
  ean: string
  nome: string
  marca?: string | null
  unidade?: string | null
}

export interface Coleta {
  id: number
  produtoId: number
  lojaId: number
  preco: string
  emPromocao: boolean
  coletadoEm: string
  coletadoPor: number
  /** manual: coletado na gôndola; os outros vêm do caixa. */
  origem: 'manual' | 'importacao' | 'nfce'
  criadoEm: string
}

export interface ColetaDetalhada extends Coleta {
  produtoNome: string
  lojaNome: string
  coletadoPorNome: string
  /** A API diz se quem está logado pode excluir esta coleta. */
  podeExcluir: boolean
}

export interface NovaColeta {
  produtoId: number
  lojaId: number
  preco: string
  emPromocao?: boolean
  coletadoEm?: string
  /** Preço fora do normal já conferido por quem coletou. */
  confirmado?: boolean
}

export interface UltimoPreco {
  lojaId: number
  lojaNome: string
  lojaRede: string | null
  preco: string
  emPromocao: boolean
  coletadoEm: string
}

/** Item de GET /lojas/:id/precos: produto achado e o último preço nesta loja (null se não houver). */
export interface PrecoNaLoja {
  produto: Produto
  /** Código interno do produto nesta loja (o da etiqueta). */
  codigo: string | null
  preco: string | null
  emPromocao: boolean
  coletadoEm: string | null
  /** Endereço da foto do produto (GET /imagens/...), quando houver. */
  imagem: string | null
}

/** Situação do produto na loja: em dia vale 7 dias, assim como "não achei nesta loja". */
export type SituacaoColeta = 'pendente' | 'nao_encontrado' | 'em_dia'

/** Item da lista de coleta, com o último preço nesta loja. */
export interface ItemListaColeta extends PrecoNaLoja {
  /** De onde veio o preço: só o da gôndola (manual) deixa o item em dia. */
  origem: Coleta['origem'] | null
  situacao: SituacaoColeta
}

export interface ResumoListaColeta {
  total: number
  emDia: number
  naoEncontrados: number
  pendentes: number
}

/** Resposta de GET /lojas/:id/lista-coleta: pendentes primeiro, do mais vendido ao menos vendido. */
export interface ListaColeta {
  itens: ItemListaColeta[]
  resumo: ResumoListaColeta
}

export type TipoAjusteLista = 'incluir' | 'tirar'

/** Ajuste do administrador na lista, que vale para todas as lojas. */
export interface AjusteLista {
  produtoId: number
  produtoNome: string
  tipo: TipoAjusteLista
  ajustadoPor: string
  ajustadoEm: string
}

/** Foto do produto: baixada do Open Food Facts ou tirada pelo app. */
export interface ImagemProduto {
  /** Endereço na API, sem o prefixo /api (use enderecoImagem). */
  url: string
  origem: 'openfoodfacts' | 'foto'
}

/** Resposta de GET /produtos/ean/:ean/precos: preços do mais barato ao mais caro. */
export interface ConsultaPreco {
  produto: Produto
  precos: UltimoPreco[]
}

export interface FiltroColetas {
  produtoId?: number
  lojaId?: number
  minhas?: boolean
  origem?: Coleta['origem']
  limite?: number
  deslocamento?: number
}

export interface RespostaErroApi {
  erro: string
  detalhes?: { campo: string; mensagem: string }[]
}

export interface DadosCadastro {
  nome: string
  email: string
  senha: string
}

// Identificação do produto pela foto e cadastro completado pela IA.

/** Produto com os dados do cadastro no padrão do ERP. */
export interface CadastroProduto extends Produto {
  categoria: string | null
  subcategoria: string | null
  /** Código de barras como o ERP gravou (às vezes em notação científica, 7,89608E+12). */
  codigoBarrasErp: string | null
}

/** O que a IA leu na foto da frente da embalagem, no padrão do ERP. */
export interface LeituraEmbalagem {
  ehProduto: boolean
  nome: string | null
  marca: string | null
  tamanho: string | null
  codigoBarrasImpresso: string | null
  codigoEtiqueta: string | null
  categoria: string | null
  subcategoria: string | null
  termosBusca: string[]
  confianca: 'alta' | 'media' | 'baixa'
  mesmoProduto: boolean | null
}

/** Resposta de POST /lojas/:id/identificacoes. */
export interface Identificacao {
  id: number
  /** encontrado: um produto certo; candidatos: o repositor escolhe. */
  resultado: 'encontrado' | 'candidatos' | 'nao_encontrado'
  por: 'ean' | 'codigo' | 'nome' | 'escolhido' | null
  produtos: PrecoNaLoja[]
  leitura: LeituraEmbalagem | null
  aviso: string | null
}

/** Checagens do código de barras lido, antes de confirmar. */
export interface ChecagensEan {
  digitoVerificador: boolean
  erp: 'confere' | 'nao_confere' | 'sem_referencia'
  outroProduto: { id: number; nome: string } | null
  cadastrado: 'vazio' | 'igual' | 'diferente'
  impresso: 'confere' | 'nao_confere' | 'nao_lido'
}

export type CampoCadastro = 'ean' | 'marca' | 'categoria' | 'subcategoria' | 'imagem'
/** O que o repositor pode desmarcar ao salvar: as sugestões da IA e a foto de e-commerce. */
export type CampoRecusavel = 'marca' | 'categoria' | 'subcategoria' | 'imagem'

export interface AlteracaoCadastro {
  campo: CampoCadastro
  valorAnterior: string | null
  /** No campo imagem, o endereço da foto (GET /imagens/...). */
  valorNovo: string | null
  origem: 'leitor' | 'ia' | 'repositor'
}

/** Resposta de POST /identificacoes/:id/previa. */
export interface PreviaCadastro {
  produto: CadastroProduto
  checagens: ChecagensEan
  alteracoes: AlteracaoCadastro[]
  /** Por que não dá para salvar; null quando dá. */
  bloqueio: string | null
}

/** Resposta de GET /produtos/:id/cadastro. */
export interface SituacaoCadastro {
  produto: CadastroProduto
  imagemEcommerce: string | null
  pendencias: CampoCadastro[]
}
