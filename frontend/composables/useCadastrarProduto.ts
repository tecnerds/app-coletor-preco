import * as produtos from '~/servicos/produtos'
import type { Produto } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'

export interface DadosProduto {
  nome: string
  marca: string | null
  unidade: string | null
}

/** Cadastrar o produto de um código de barras que não está no cadastro, direto da tela Preço. */
export function useCadastrarProduto() {
  const aberto = ref(false)
  const ean = ref('')
  const salvando = ref(false)
  const erros = ref<Record<string, string>>({})
  const mensagemErro = ref('')

  function registrarErro(e: unknown) {
    const traduzido = traduzirErroApi(e)
    if (Object.keys(traduzido.campos).length > 0) erros.value = traduzido.campos
    else mensagemErro.value = traduzido.mensagem
  }

  function abrir(codigo: string) {
    ean.value = codigo
    erros.value = {}
    mensagemErro.value = ''
    aberto.value = true
  }

  function fechar() {
    aberto.value = false
  }

  /** Devolve o produto cadastrado; null se não deu (o motivo fica nos erros). */
  async function salvar(dados: DadosProduto): Promise<Produto | null> {
    erros.value = {}
    mensagemErro.value = ''
    salvando.value = true
    const api = useNuxtApp().$api
    try {
      const criado = await produtos.criarProduto(api, { ean: ean.value, ...dados })
      aberto.value = false
      return criado
    } catch (e) {
      if (traduzirErroApi(e).status !== 409) {
        registrarErro(e)
        return null
      }
      // Outro repositor cadastrou antes: usa o produto que já existe.
      try {
        const existente = await produtos.buscarProdutoPorEan(api, ean.value)
        aberto.value = false
        return existente
      } catch (e2) {
        registrarErro(e2)
        return null
      }
    } finally {
      salvando.value = false
    }
  }

  return { aberto, ean, salvando, erros, mensagemErro, abrir, fechar, salvar }
}
