// Quantidades trafegam na API como texto decimal com ponto e 3 casas ('0.112', '-4.000').

const COM_MILHAR = /^\d{1,3}(\.\d{3})+,\d{1,3}$/
const DECIMAL = /^\d+([.,]\d{1,3})?$/

/** Converte o texto digitado para o formato da API ('0,112' → '0.112') ou devolve null se inválido. */
export function normalizarQuantidade(texto: string, { permitirZero = false } = {}): string | null {
  const limpo = texto.trim()
  let numero: string
  if (COM_MILHAR.test(limpo)) numero = limpo.replace(/\./g, '').replace(',', '.')
  else if (DECIMAL.test(limpo)) numero = limpo.replace(',', '.')
  else return null

  const [inteiros = '0', decimais = ''] = numero.split('.')
  const milesimos = Number(inteiros) * 1000 + Number(decimais.padEnd(3, '0'))
  if (milesimos < 0 || (milesimos === 0 && !permitirZero)) return null
  return `${Number(inteiros)}.${decimais.padEnd(3, '0')}`
}

const formatador = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

/** '0.112' + 'KG' → '0,112 kg'; '-4.000' + 'UN' → '-4 un'. */
export function formatarQuantidade(quantidade: string, unidade: string | null): string {
  const texto = formatador.format(Number(quantidade))
  return unidade ? `${texto} ${unidade.toLowerCase()}` : texto
}

/** 1011 → '1.011'. */
export function formatarInteiro(valor: number): string {
  return new Intl.NumberFormat('pt-BR').format(valor)
}
