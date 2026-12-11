import * as servico from '~/servicos/lojas'
import type { Loja, NovaLoja } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'

export function useLojas() {
  const lojas = ref<Loja[]>([])
  const carregando = ref(false)
  const erro = ref('')

  async function carregar() {
    carregando.value = true
    erro.value = ''
    try {
      lojas.value = await servico.listarLojas(useNuxtApp().$api)
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      carregando.value = false
    }
  }

  async function criar(dados: NovaLoja): Promise<Loja> {
    const loja = await servico.criarLoja(useNuxtApp().$api, dados)
    lojas.value = [...lojas.value, loja]
    return loja
  }

  return { lojas, carregando, erro, carregar, criar }
}
