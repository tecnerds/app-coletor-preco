import * as estoque from '~/servicos/estoque'
import * as produtos from '~/servicos/produtos'
import type { Produto } from '~/types/api'
import type { SaldoProduto } from '~/types/estoque'
import { eanValido } from '~/utils/ean'
import { traduzirErroApi } from '~/utils/erros'

export type EtapaEstoque = 'inicial' | 'buscando' | 'produto_encontrado' | 'salvando'

/** Estado e busca compartilhados por inventário e entrada: produto por EAN ou nome, mais o saldo da loja atual. */
export function useSelecaoProdutoEstoque() {
  const { loja } = useLojaAtual()
  const etapa = ref<EtapaEstoque>('inicial')
  const produto = ref<Produto | null>(null)
  const saldo = ref<SaldoProduto | null>(null)
  const resultados = ref<Produto[]>([])
  const erros = ref<Record<string, string>>({})
  const mensagemErro = ref('')
  const lojaNaoPropria = ref(false)

  const carregando = computed(() => etapa.value === 'buscando' || etapa.value === 'salvando')

  function limparErros() {
    erros.value = {}
    mensagemErro.value = ''
    lojaNaoPropria.value = false
  }

  /** Erros de campo vão para `erros`; os demais viram a mensagem geral. */
  function registrarErro(e: unknown) {
    const traduzido = traduzirErroApi(e)
    if (traduzido.status === 422 && traduzido.mensagem.includes('loja própria')) lojaNaoPropria.value = true
    if (Object.keys(traduzido.campos).length > 0) erros.value = traduzido.campos
    else mensagemErro.value = traduzido.mensagem
  }

  async function carregarSaldo(encontrado: Produto) {
    if (!loja.value) {
      mensagemErro.value = 'Escolha a loja antes de mexer no estoque'
      etapa.value = 'inicial'
      return
    }
    etapa.value = 'buscando'
    try {
      saldo.value = await estoque.obterSaldo(useNuxtApp().$api, loja.value.id, encontrado.id)
      produto.value = encontrado
      etapa.value = 'produto_encontrado'
    } catch (e) {
      registrarErro(e)
      etapa.value = 'inicial'
    }
  }

  async function buscarPorEan(texto: string) {
    limparErros()
    const codigo = texto.trim()
    if (!eanValido(codigo)) {
      erros.value = { ean: 'Código de barras inválido' }
      return
    }
    etapa.value = 'buscando'
    let encontrado: Produto
    try {
      encontrado = await produtos.buscarProdutoPorEan(useNuxtApp().$api, codigo)
    } catch (e) {
      if (traduzirErroApi(e).status === 404) mensagemErro.value = 'Produto não cadastrado'
      else registrarErro(e)
      etapa.value = 'inicial'
      return
    }
    await carregarSaldo(encontrado)
  }

  async function buscarPorNome(termo: string) {
    limparErros()
    const busca = termo.trim()
    if (!busca) {
      resultados.value = []
      return
    }
    try {
      resultados.value = await produtos.buscarProdutos(useNuxtApp().$api, busca)
    } catch (e) {
      registrarErro(e)
    }
  }

  async function selecionarProduto(escolhido: Produto) {
    limparErros()
    resultados.value = []
    await carregarSaldo(escolhido)
  }

  function reiniciar() {
    etapa.value = 'inicial'
    produto.value = null
    saldo.value = null
    resultados.value = []
    limparErros()
  }

  return {
    loja, etapa, produto, saldo, resultados, erros, mensagemErro, lojaNaoPropria, carregando,
    limparErros, registrarErro, buscarPorEan, buscarPorNome, selecionarProduto, reiniciar,
  }
}
