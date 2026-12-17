import * as servico from '~/servicos/lista-coleta'
import * as produtos from '~/servicos/produtos'
import type { AjusteLista, Produto, TipoAjusteLista } from '~/types/api'
import type { ClienteApi } from '~/utils/cliente-api'
import { traduzirErroApi } from '~/utils/erros'

const ATRASO_BUSCA_MS = 300

/** O que o administrador inclui e tira da lista de coleta, em todas as lojas. */
export function useAjustesLista() {
  const ajustes = ref<AjusteLista[]>([])
  const resultados = ref<Produto[]>([])
  const ocupado = ref(false)
  const erro = ref('')
  let temporizador: ReturnType<typeof setTimeout> | undefined
  let ultimaBusca = 0

  async function executar(acao: (api: ClienteApi) => Promise<void>): Promise<boolean> {
    const api = useNuxtApp().$api
    erro.value = ''
    ocupado.value = true
    try {
      await acao(api)
      return true
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
      return false
    } finally {
      ocupado.value = false
    }
  }

  const carregar = () =>
    executar(async (api) => {
      ajustes.value = await servico.listarAjustes(api)
    })

  /** Grava e busca os ajustes de novo; false se falhou (o motivo fica em erro). */
  const ajustar = (produtoId: number, tipo: TipoAjusteLista) =>
    executar(async (api) => {
      await servico.ajustarLista(api, produtoId, tipo)
      ajustes.value = await servico.listarAjustes(api)
    })

  /** O produto volta a entrar ou não na lista só pelas vendas. */
  const remover = (produtoId: number) =>
    executar(async (api) => {
      await servico.removerAjuste(api, produtoId)
      ajustes.value = await servico.listarAjustes(api)
    })

  /** Produtos para incluir, com espera de 300 ms; busca vazia não lista nada. */
  function pesquisar(texto: string) {
    clearTimeout(temporizador)
    const numero = ++ultimaBusca
    const termo = texto.trim()
    if (!termo) {
      resultados.value = []
      return
    }
    // O $api é capturado agora porque o timer roda fora do contexto do Nuxt.
    const api = useNuxtApp().$api
    temporizador = setTimeout(async () => {
      try {
        const encontrados = await produtos.buscarProdutos(api, termo)
        if (numero === ultimaBusca) resultados.value = encontrados
      } catch (e) {
        if (numero === ultimaBusca) erro.value = traduzirErroApi(e).mensagem
      }
    }, ATRASO_BUSCA_MS)
  }

  function limparErro() {
    erro.value = ''
  }

  return { ajustes, resultados, ocupado, erro, carregar, ajustar, remover, pesquisar, limparErro }
}
