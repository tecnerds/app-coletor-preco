import type { SaldoProduto } from '~/types/estoque'
import { formatarQuantidade } from '~/utils/quantidade'

type Saldo = Pick<SaldoProduto, 'saldo' | 'unidade' | 'ultimoInventarioEm'>

/**
 * Vendido pelo caixa sem nunca ter sido contado. O número negativo só diz quanto já saiu, e não
 * que falta mercadoria: o saldo passa a valer a partir da primeira contagem.
 */
export function naoInventariado(saldo: Pick<Saldo, 'saldo' | 'ultimoInventarioEm'>): boolean {
  return Number(saldo.saldo) < 0 && saldo.ultimoInventarioEm === null
}

/** '-4 un', '0,112 kg' ou 'Não inventariado'. */
export function formatarSaldo(saldo: Saldo): string {
  return naoInventariado(saldo) ? 'Não inventariado' : formatarQuantidade(saldo.saldo, saldo.unidade)
}

/** Cor do saldo: vermelho só quando falta mercadoria de verdade, num item já contado. */
export function corDoSaldo(saldo: Pick<Saldo, 'saldo' | 'ultimoInventarioEm'>): string {
  if (naoInventariado(saldo)) return 'text-medium-emphasis'
  return Number(saldo.saldo) < 0 ? 'text-error' : ''
}
