import * as servico from '~/servicos/autenticacao'
import type { DadosCadastro, Usuario } from '~/types/api'

export function useAutenticacao() {
  const token = useTokenAcesso()
  const { limpar: limparLoja } = useLojaAtual()
  const usuario = useState<Usuario | null>('usuario', () => null)
  const estaLogado = computed(() => !!token.value)
  const ehAdmin = computed(() => usuario.value?.perfil === 'admin')

  async function carregarPerfil() {
    usuario.value = await servico.obterPerfil(useNuxtApp().$api)
  }

  async function entrar(email: string, senha: string) {
    const { tokenAcesso } = await servico.entrar(useNuxtApp().$api, { email, senha })
    token.value = tokenAcesso
    await carregarPerfil()
  }

  async function cadastrar(dados: DadosCadastro) {
    await servico.cadastrar(useNuxtApp().$api, dados)
    await entrar(dados.email, dados.senha)
  }

  async function sair() {
    token.value = null
    usuario.value = null
    limparLoja()
    await navigateTo('/login')
  }

  return { token, usuario, estaLogado, ehAdmin, entrar, cadastrar, carregarPerfil, sair }
}
