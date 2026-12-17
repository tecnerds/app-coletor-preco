const COM_VIRGULA = /^(\d{1,3}(\.\d{3})+|\d+),(\d{1,2})$/
const COM_PONTO = /^\d+\.\d{1,2}$/
const INTEIRO = /^\d+$/

/** Converte o texto digitado para o formato da API ('12.90') ou devolve null se inválido. */
export function normalizarPreco(texto: string): string | null {
  const limpo = texto.trim()
  let inteiros: string
  let decimais = ''
  if (limpo.includes(',')) {
    const partes = COM_VIRGULA.exec(limpo)
    if (!partes) return null
    inteiros = partes[1]!.replace(/\./g, '')
    decimais = partes[3]!
  } else if (limpo.includes('.')) {
    if (!COM_PONTO.test(limpo)) return null
    ;[inteiros = '', decimais = ''] = limpo.split('.')
  } else if (INTEIRO.test(limpo)) {
    inteiros = limpo
  } else {
    return null
  }
  const valor = `${Number(inteiros)}.${decimais.padEnd(2, '0')}`
  return Number(valor) > 0 ? valor : null
}

// 8 dígitos (R$ 999.999,99) passam de qualquer preço de supermercado.
const MAXIMO_DIGITOS = 8
const formatadorDecimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 })

/**
 * Campo de preço que preenche pelos centavos: '1500' → '15,00'. Só os dígitos contam, então esquecer a
 * vírgula não multiplica o preço por cem. Sem nenhum valor devolve '', para o campo poder ficar vazio.
 */
export function mascararCentavos(texto: string): string {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAXIMO_DIGITOS)
  return digitos ? formatadorDecimal.format(Number(digitos) / 100) : ''
}

const formatadorReal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** '5.89' → 'R$ 5,89'. */
export function formatarPreco(preco: string): string {
  return formatadorReal.format(Number(preco))
}

export interface PartesPreco {
  moeda: string
  inteiros: string
  centavos: string
}

/** '1234.5' → { moeda: 'R$', inteiros: '1.234', centavos: '50' }: o preço da etiqueta de gôndola, em partes. */
export function partesDoPreco(preco: string): PartesPreco {
  const partes = formatadorReal.formatToParts(Number(preco))
  const juntar = (...tipos: Intl.NumberFormatPartTypes[]) =>
    partes
      .filter((parte) => tipos.includes(parte.type))
      .map((parte) => parte.value)
      .join('')
  return { moeda: juntar('currency'), inteiros: juntar('integer', 'group'), centavos: juntar('fraction') }
}
