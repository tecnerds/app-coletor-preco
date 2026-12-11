import type { ClienteApi } from '~/utils/cliente-api'
import type { Movimento, NovaEntrada, NovoAjuste, NovoInventario } from '~/types/estoque'

export function registrarEntrada(api: ClienteApi, lojaId: number, dados: NovaEntrada) {
  return api<Movimento>(`/lojas/${lojaId}/estoque/entradas`, { method: 'POST', body: dados })
}

export function registrarInventario(api: ClienteApi, lojaId: number, dados: NovoInventario) {
  return api<Movimento>(`/lojas/${lojaId}/estoque/inventario`, { method: 'POST', body: dados })
}

export function registrarAjuste(api: ClienteApi, lojaId: number, dados: NovoAjuste) {
  return api<Movimento>(`/lojas/${lojaId}/estoque/ajustes`, { method: 'POST', body: dados })
}
