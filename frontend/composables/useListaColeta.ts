import * as servico from '~/servicos/lista-coleta'
import type { ItemListaColeta, ResumoListaColeta, SituacaoColeta } from '~/types/api'
import type { ClienteApi } from '~/utils/cliente-api'
import { traduzirErroApi } from '~/utils/erros'

/**
 * O que falta coletar na loja atual. Depois de cada mudança a lista é buscada de novo: a situação é
 * decidida pela API, e outra pessoa pode estar coletando na mesma loja.
 */
export function useListaColeta() {
  const { loja } = useLojaAtual()
  const itens = ref<ItemListaColeta[]>([])
  const resumo = ref<ResumoListaColeta>({ total: 0, emDia: 0, naoEncontrados: 0, pendentes: 0 })
  const filtro = ref<SituacaoColeta>('pendente')
  const visiveis = computed(() => itens.value.filter((item) => item.situacao === filtro.value))
  const carregando = ref(false)
  /** A lista já chegou uma vez: daí em diante, vazia quer dizer vazia mesmo. */
  const carregada = ref(false)
  const erro = ref('')
  const ocupado = ref(false)
  const erroAcao = ref('')
  let ultimoPedido = 0

  async function buscar(api: ClienteApi) {
    if (!loja.value) return
    const numero = ++ultimoPedido
    carregando.value = true
    try {
      const lista = await servico.obterListaColeta(api, loja.value.id)
      if (numero !== ultimoPedido) return
      itens.value = lista.itens
      resumo.value = lista.resumo
      carregada.value = true
      erro.value = ''
    } catch (e) {
      if (numero === ultimoPedido) erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === ultimoPedido) carregando.value = false
    }
  }

  const carregar = () => buscar(useNuxtApp().$api)

  /** Grava e atualiza a lista; false se falhou (o motivo fica em erroAcao). */
  async function gravar(acao: (api: ClienteApi, lojaId: number) => Promise<void>): Promise<boolean> {
    if (!loja.value) return false
    const api = useNuxtApp().$api
    erroAcao.value = ''
    ocupado.value = true
    try {
      await acao(api, loja.value.id)
    } catch (e) {
      erroAcao.value = traduzirErroApi(e).mensagem
      return false
    } finally {
      ocupado.value = false
    }
    await buscar(api)
    return true
  }

  /** Procurou na loja e não achou: o produto sai dos pendentes por alguns dias. */
  const marcarNaoEncontrado = (produtoId: number) =>
    gravar((api, lojaId) => servico.marcarNaoEncontrado(api, lojaId, produtoId))
  const desmarcarNaoEncontrado = (produtoId: number) =>
    gravar((api, lojaId) => servico.desmarcarNaoEncontrado(api, lojaId, produtoId))

  function limparErroAcao() {
    erroAcao.value = ''
  }

  return {
    itens,
    resumo,
    filtro,
    visiveis,
    carregando,
    carregada,
    erro,
    ocupado,
    erroAcao,
    carregar,
    marcarNaoEncontrado,
    desmarcarNaoEncontrado,
    limparErroAcao,
  }
}
