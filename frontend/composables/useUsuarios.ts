import * as servico from '~/servicos/usuarios'
import type { AlteracaoUsuario, NovoUsuario, Usuario } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'

/** As contas da equipe, para o administrador criar, desativar e mudar o perfil. */
export function useUsuarios() {
  const usuarios = ref<Usuario[]>([])
  const carregando = ref(false)
  const salvando = ref(false)
  /** Erro ao carregar a lista. */
  const erro = ref('')
  /** Erros da última criação ou mudança. */
  const erros = ref<Record<string, string>>({})
  const mensagemErro = ref('')

  function limparErros() {
    erros.value = {}
    mensagemErro.value = ''
  }

  async function carregar() {
    carregando.value = true
    erro.value = ''
    try {
      usuarios.value = await servico.listarUsuarios(useNuxtApp().$api)
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      carregando.value = false
    }
  }

  /** Grava e devolve a conta como ficou; null se falhou (o motivo fica nos erros). */
  async function gravar(requisicao: () => Promise<Usuario>): Promise<Usuario | null> {
    limparErros()
    salvando.value = true
    try {
      const gravado = await requisicao()
      usuarios.value = [...usuarios.value.filter((u) => u.id !== gravado.id), gravado].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR'),
      )
      return gravado
    } catch (e) {
      const { status, mensagem, campos } = traduzirErroApi(e)
      if (status === 409) erros.value = { email: mensagem }
      else if (Object.keys(campos).length > 0) erros.value = campos
      else mensagemErro.value = mensagem
      return null
    } finally {
      salvando.value = false
    }
  }

  const criar = (dados: NovoUsuario) => {
    const api = useNuxtApp().$api
    return gravar(() => servico.criarUsuario(api, dados))
  }

  const alterar = (id: number, dados: AlteracaoUsuario) => {
    const api = useNuxtApp().$api
    return gravar(() => servico.atualizarUsuario(api, id, dados))
  }

  return { usuarios, carregando, salvando, erro, erros, mensagemErro, carregar, criar, alterar, limparErros }
}
