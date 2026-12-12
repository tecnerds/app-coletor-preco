import type { UltimoPreco } from '~/types/api'

export interface PrecoComparado {
  preco: UltimoPreco
  /** É a loja aberta no app. */
  atual: boolean
  /** Tem o menor preço (pode haver empate). */
  menor: boolean
  /** Lugar na faixa de preço: 0 no menor, 1 no maior; 0,5 quando todas custam o mesmo. */
  posicao: number
  /** Este preço menos o desta loja, no formato da API ('-1.00': mais barato que aqui); null nesta loja ou sem preço nela. */
  diferenca: string | null
}

/** Esta loja em relação às outras. */
export type ResumoComparacao =
  | { situacao: 'menor'; lojas: number; empate: boolean }
  | { situacao: 'acima'; diferenca: string; lojaMenor: string }
  | { situacao: 'sem_preco'; menorPreco: string; lojaMenor: string }

export interface ComparacaoPrecos {
  /** Do menor para o maior preço; empates em ordem alfabética, para a lista não pular. */
  itens: PrecoComparado[]
  menor: string
  maior: string
  resumo: ResumoComparacao
}

// Em centavos inteiros: 12.49 - 11.99 em ponto flutuante não dá 0.50 exato.
const emCentavos = (preco: string) => Math.round(Number(preco) * 100)
const emReais = (centavos: number) => (centavos / 100).toFixed(2)

/** Compara o último preço do produto em cada loja; null com menos de dois preços. */
export function compararPrecos(precos: UltimoPreco[], lojaAtualId: number | null): ComparacaoPrecos | null {
  if (precos.length < 2) return null
  const ordenados = [...precos].sort(
    (a, b) => emCentavos(a.preco) - emCentavos(b.preco) || a.lojaNome.localeCompare(b.lojaNome, 'pt-BR'),
  )
  const menor = emCentavos(ordenados[0]!.preco)
  const maior = emCentavos(ordenados[ordenados.length - 1]!.preco)
  const daLoja = ordenados.find((preco) => preco.lojaId === lojaAtualId)
  const aqui = daLoja ? emCentavos(daLoja.preco) : null

  const itens = ordenados.map((preco): PrecoComparado => {
    const valor = emCentavos(preco.preco)
    const atual = preco.lojaId === lojaAtualId
    return {
      preco,
      atual,
      menor: valor === menor,
      posicao: maior === menor ? 0.5 : Math.round(((valor - menor) / (maior - menor)) * 10_000) / 10_000,
      diferenca: aqui === null || atual ? null : emReais(valor - aqui),
    }
  })

  const lojaMenor = ordenados[0]!.lojaNome
  let resumo: ResumoComparacao
  if (aqui === null) resumo = { situacao: 'sem_preco', menorPreco: emReais(menor), lojaMenor }
  else if (aqui === menor) {
    resumo = { situacao: 'menor', lojas: precos.length, empate: itens.filter((item) => item.menor).length > 1 }
  } else resumo = { situacao: 'acima', diferenca: emReais(aqui - menor), lojaMenor }

  return { itens, menor: emReais(menor), maior: emReais(maior), resumo }
}
