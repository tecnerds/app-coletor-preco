/** Valida GTIN-8/12/13/14 pelo dígito verificador GS1. */
export function eanValido(ean: string): boolean {
  if (!/^\d+$/.test(ean) || ![8, 12, 13, 14].includes(ean.length)) return false
  const digitos = ean.split('').map(Number)
  const verificador = digitos.pop()!
  let soma = 0
  // Da direita para a esquerda, pesos 3, 1, 3, 1...
  for (let i = digitos.length - 1, posicao = 0; i >= 0; i--, posicao++) {
    soma += digitos[i]! * (posicao % 2 === 0 ? 3 : 1)
  }
  return (10 - (soma % 10)) % 10 === verificador
}
