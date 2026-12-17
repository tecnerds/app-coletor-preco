import type { ClienteApi } from '~/utils/cliente-api'
import type { AlteracaoUsuario, NovoUsuario, Usuario } from '~/types/api'

export function listarUsuarios(api: ClienteApi) {
  return api<Usuario[]>('/usuarios')
}

export function criarUsuario(api: ClienteApi, dados: NovoUsuario) {
  return api<Usuario>('/usuarios', { method: 'POST', body: dados })
}

export function atualizarUsuario(api: ClienteApi, id: number, dados: AlteracaoUsuario) {
  return api<Usuario>(`/usuarios/${id}`, { method: 'PATCH', body: dados })
}
