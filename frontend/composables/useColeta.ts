import * as coletas from '~/servicos/coletas'
import * as produtos from '~/servicos/produtos'
import type { Produto } from '~/types/api'
import { eanValido } from '~/utils/ean'
import { traduzirErroApi } from '~/utils/erros'
import { normalizarPreco } from '~/utils/preco'

export type EtapaColeta = 'inicial' | 'buscando' | 'produto_encontrado' | 'produto_novo' | 'salvando'

export interface DadosProduto {
  nome: string
  marca: string | null
  unidade: string | null
}

export interface DadosPreco {
  preco: string
  emPromocao: boolean
}

/** Máquina de estados da coleta: inicial → buscando → produto_encontrado | produto_novo → salvando → inicial. */
export function useColeta() {
  const { loja } = useLojaAtual()
  const etapa = ref<EtapaColeta>('inicial')
  const ean = ref('')
  const produto = ref<Produto | null>(null)
  const erros = ref<Record<string, string>>({})
  const mensagemErro = ref('')

  const carregando = computed(() => etapa.value === 'buscando' || etapa.value === 'salvando')

  function limparErros() {
    erros.value = {}
    mensagemErro.value = ''
  }

  /** Erros de campo vão para `erros`; os demais viram a mensagem geral. */
  function registrarErro(e: unknown) {
    const traduzido = traduzirErroApi(e)
    if (Object.keys(traduzido.campos).length > 0) erros.value = traduzido.campos
    else mensagemErro.value = traduzido.mensagem
  }

  async function buscarPorEan(texto: string) {
    limparErros()
    const codigo = texto.trim()
    if (!eanValido(codigo)) {
      erros.value = { ean: 'Código de barras inválido' }
      return
    }
    ean.value = codigo
    etapa.value = 'buscando'
    try {
      produto.value = await produtos.buscarProdutoPorEan(useNuxtApp().$api, codigo)
      etapa.value = 'produto_encontrado'
    } catch (e) {
      if (traduzirErroApi(e).status === 404) {
        produto.value = null
        etapa.value = 'produto_novo'
      } else {
        registrarErro(e)
        etapa.value = 'inicial'
      }
    }
  }

  async function cadastrarProduto(dados: DadosProduto) {
    limparErros()
    etapa.value = 'salvando'
    const api = useNuxtApp().$api
    try {
      produto.value = await produtos.criarProduto(api, { ean: ean.value, ...dados })
      etapa.value = 'produto_encontrado'
    } catch (e) {
      if (traduzirErroApi(e).status === 409) {
        // Outro coletor cadastrou antes: usa o produto que já existe.
        try {
          produto.value = await produtos.buscarProdutoPorEan(api, ean.value)
          etapa.value = 'produto_encontrado'
        } catch (e2) {
          registrarErro(e2)
          etapa.value = 'produto_novo'
        }
        return
      }
      registrarErro(e)
      etapa.value = 'produto_novo'
    }
  }

  async function salvarPreco({ preco, emPromocao }: DadosPreco): Promise<boolean> {
    limparErros()
    const normalizado = normalizarPreco(preco)
    if (normalizado === null) {
      erros.value = { preco: 'Preço inválido' }
      return false
    }
    if (!produto.value || !loja.value) {
      mensagemErro.value = 'Escolha a loja antes de salvar o preço'
      return false
    }
    etapa.value = 'salvando'
    try {
      await coletas.criarColeta(useNuxtApp().$api, {
        produtoId: produto.value.id,
        lojaId: loja.value.id,
        preco: normalizado,
        emPromocao,
      })
      reiniciar()
      return true
    } catch (e) {
      registrarErro(e)
      etapa.value = 'produto_encontrado'
      return false
    }
  }

  /** Volta ao início e limpa o produto, mas mantém a loja atual. */
  function reiniciar() {
    etapa.value = 'inicial'
    ean.value = ''
    produto.value = null
    limparErros()
  }

  return { etapa, ean, produto, erros, mensagemErro, carregando, buscarPorEan, cadastrarProduto, salvarPreco, reiniciar }
}
