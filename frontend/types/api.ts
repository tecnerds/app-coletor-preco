// Tipos espelhando exatamente as respostas da API (preços sempre string, datas ISO-8601).

export interface Usuario {
  id: number
  nome: string
  email: string
  criadoEm: string
}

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
  criadoEm: string
}

export interface ColetaDetalhada extends Coleta {
  produtoNome: string
  lojaNome: string
}

export interface NovaColeta {
  produtoId: number
  lojaId: number
  preco: string
  emPromocao?: boolean
  coletadoEm?: string
}

export interface UltimoPreco {
  lojaId: number
  lojaNome: string
  lojaRede: string | null
  preco: string
  emPromocao: boolean
  coletadoEm: string
}

/** Resposta de GET /produtos/ean/:ean/precos: preços do mais barato ao mais caro. */
export interface ConsultaPreco {
  produto: Produto
  precos: UltimoPreco[]
}

export interface FiltroColetas {
  produtoId?: number
  lojaId?: number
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
