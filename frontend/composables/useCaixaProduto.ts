import * as servico from '~/servicos/caixa'
import type { CaixaProduto } from '~/types/caixa'

/** O que o caixa vendeu do produto na loja própria. Falha ou loja comum: fica null (a linha não aparece). */
export function useCaixaProduto(produtoId: Ref<number | undefined>) {
  const { loja, ehPropria } = useLojaAtual()
  const caixa = ref<CaixaProduto | null>(null)
  let busca = 0

  async function buscar(limpar: boolean) {
    const minha = ++busca
    if (limpar) caixa.value = null
    const produto = produtoId.value
    const lojaId = loja.value?.id
    if (produto === undefined || lojaId === undefined || !ehPropria.value) {
      caixa.value = null
      return
    }
    try {
      const resposta = await servico.obterCaixaProduto(useNuxtApp().$api, lojaId, produto)
      if (minha === busca) caixa.value = resposta
    } catch {
      // Sem a linha "No caixa", o cartão segue normal (e um valor velho não fica na tela).
      if (minha === busca) caixa.value = null
    }
  }

  watch([produtoId, () => loja.value?.id, ehPropria], () => buscar(true), { immediate: true })

  /** Busca de novo o mesmo produto, por exemplo depois de registrar um preço (a gôndola mudou). */
  const recarregar = () => buscar(false)

  return { caixa, recarregar }
}
