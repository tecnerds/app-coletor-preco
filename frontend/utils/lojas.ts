import type { Loja } from '~/types/api'

/** Filtra localmente por nome, rede ou cidade, sem diferenciar maiúsculas. */
export function filtrarLojas(lojas: Loja[], texto: string): Loja[] {
  const busca = texto.trim().toLowerCase()
  if (!busca) return lojas
  return lojas.filter((loja) =>
    [loja.nome, loja.rede, loja.cidade].some((campo) => campo?.toLowerCase().includes(busca)),
  )
}
