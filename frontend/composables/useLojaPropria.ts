import * as servicoLojas from '~/servicos/lojas'
import { traduzirErroApi } from '~/utils/erros'

/** Marca a loja atual como própria (a que tem estoque). Usado no Perfil. */
export function useLojaPropria() {
  const { loja, definir } = useLojaAtual()
  const marcando = ref(false)
  const erro = ref('')

  async function marcar() {
    if (!loja.value) return
    erro.value = ''
    marcando.value = true
    try {
      definir(await servicoLojas.atualizarLoja(useNuxtApp().$api, loja.value.id, { propria: true }))
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      marcando.value = false
    }
  }

  return { marcando, erro, marcar }
}
