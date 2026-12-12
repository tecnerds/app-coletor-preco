/** Um XML de NFC-e lido da pasta escolhida. */
export interface ArquivoNfce {
  nome: string
  conteudo: string
}

export interface LoteNfce {
  arquivos: ArquivoNfce[]
}

export interface ProdutoNfceRecuperado {
  produtoId: number
  codigo: string
  nome: string
  ean: string
}

export interface DivergenciaNfce extends ProdutoNfceRecuperado {
  motivo: string
}

/** Resposta de POST /lojas/:id/nfce/previa (dinheiro como texto decimal). */
export interface PreviaNfce {
  cnpjEmitente: string | null
  cnpjNovoNaLoja: boolean
  notas: { novas: number; canceladas: number; jaImportadas: number; cancelamentosDeImportadas: number }
  periodo: { inicio: string; fim: string } | null
  valorTotal: string
  itens: number
  produtos: { existentes: number; novos: number }
  eansRecuperados: ProdutoNfceRecuperado[]
  ncmsPreenchidos: number
  divergencias: DivergenciaNfce[]
  numerosFaltando: { serie: number; de: number; ate: number }[]
  ignorados: { arquivo: string; motivo: string }[]
  avisos: { arquivo: string; mensagem: string }[]
}

/** Resposta de POST /lojas/:id/nfce (importacaoId é null quando nada era novo). */
export interface ResultadoNfce {
  importacaoId: number | null
  notas: number
  canceladas: number
  cancelamentos: number
  produtosCriados: number
  movimentos: number
  coletas: number
  eansRecuperados: number
  ncmsPreenchidos: number
}

export interface NotaFaltando {
  linha: number
  chave: string
  numero: number | null
  serie: number | null
  dia: string | null
  valorTotal: string | null
  /** O Gerenciador já gravou o XML na pasta de extração: basta importar aquela pasta de novo. */
  extraido: boolean
}

/** Resposta de POST /lojas/:id/nfce/conferencia (dinheiro como texto decimal). */
export interface ConferenciaNfce {
  periodo: { inicio: string; fim: string } | null
  naLista: number
  importadas: number
  faltando: NotaFaltando[]
  chavesInvalidas: { linha: number; numero: number | null; serie: number | null; chave: string | null }[]
  valoresDiferentes: { linha: number; chave: string; numero: number | null; serie: number | null; naLista: string | null; importado: string }[]
  valorNaLista: string
  valorImportadoNaLista: string
  valorImportado: string
  somaConfere: boolean
  foraDaLista: number
}
