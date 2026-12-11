import type { ClienteApi } from '~/utils/cliente-api'
import type { DadosCadastro, Usuario } from '~/types/api'

export function entrar(api: ClienteApi, credenciais: { email: string; senha: string }) {
  return api<{ tokenAcesso: string }>('/auth/login', { method: 'POST', body: credenciais })
}

export function cadastrar(api: ClienteApi, dados: DadosCadastro) {
  return api<Usuario>('/auth/cadastro', { method: 'POST', body: dados })
}

export function obterPerfil(api: ClienteApi) {
  return api<Usuario>('/auth/perfil')
}
