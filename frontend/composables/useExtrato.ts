import * as servico from '~/servicos/estoque'
import type { ItemExtrato, SaldoProduto } from '~/types/estoque'
import { traduzirErroApi } from '~/utils/erros'

const TAMANHO_PAGINA = 30

/** Extrato de movimentos de um produto na loja atual (mais recente primeiro), paginado. */
export function useExtrato() {
  const { loja } = useLojaAtual()
  const produto = ref<SaldoProduto | null>(null)
  const itens = ref<ItemExtrato[]>([])
  const temMais = ref(false)
  const carregando = ref(false)
  const naoEncontrado = ref(false)
  const erro = ref('')
  let produtoId = 0

  /** O saldo acumulado do movimento mais recente; sem movimentos, o saldo do produto. */
  const saldoAtual = computed(() => itens.value[0]?.saldoAcumulado ?? produto.value?.saldo ?? null)

  async function carregar(id: number) {
    erro.value = ''
    naoEncontrado.value = false
    if (!Number.isInteger(id) || !loja.value) {
      naoEncontrado.value = true
      return
    }
    produtoId = id
    carregando.value = true
    try {
      const api = useNuxtApp().$api
      const [saldo, pagina] = await Promise.all([
        servico.obterSaldo(api, loja.value.id, id),
        servico.obterExtrato(api, loja.value.id, id, { limite: TAMANHO_PAGINA, deslocamento: 0 }),
      ])
      produto.value = saldo
      itens.value = pagina
      temMais.value = pagina.length === TAMANHO_PAGINA
    } catch (e) {
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 404) naoEncontrado.value = true
      else erro.value = traduzido.mensagem
    } finally {
      carregando.value = false
    }
  }

  async function carregarMais() {
    if (!temMais.value || carregando.value || !loja.value) return
    erro.value = ''
    carregando.value = true
    try {
      const pagina = await servico.obterExtrato(useNuxtApp().$api, loja.value.id, produtoId, {
        limite: TAMANHO_PAGINA,
        deslocamento: itens.value.length,
      })
      itens.value = [...itens.value, ...pagina]
      temMais.value = pagina.length === TAMANHO_PAGINA
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      carregando.value = false
    }
  }

  return { produto, itens, temMais, carregando, naoEncontrado, erro, saldoAtual, carregar, carregarMais }
}
