import { PAGINA_INICIAL } from './navegacao'

/** Aceita só caminhos internos (começam com '/', não com '//' nem '/\'); senão usa o padrão. */
export function destinoSeguro(valor: unknown, padrao = PAGINA_INICIAL): string {
  if (typeof valor !== 'string') return padrao
  if (!valor.startsWith('/') || valor.startsWith('//') || valor.startsWith('/\\')) return padrao
  return valor
}
