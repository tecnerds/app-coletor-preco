import * as servico from '~/servicos/produtos'
import type { Produto } from '~/types/api'
import type { ClienteApi } from '~/utils/cliente-api'
import { eanValido } from '~/utils/ean'
import { traduzirErroApi } from '~/utils/erros'

const ATRASO_BUSCA_MS = 300

export function useProdutos() {
  const resultados = ref<Produto[]>([])
  const carregando = ref(false)
  const erro = ref('')
  const erroCodigo = ref('')
  const eanNaoCadastrado = ref('')
  let temporizador: ReturnType<typeof setTimeout> | undefined
  let ultimaBusca = 0

  async function executar(api: ClienteApi, texto: string, numero: number) {
    try {
      const encontrados = await servico.buscarProdutos(api, texto)
      if (numero !== ultimaBusca) return
      resultados.value = encontrados
    } catch (e) {
      if (numero !== ultimaBusca) return
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === ultimaBusca) carregando.value = false
    }
  }

  /** Busca com debounce de 300 ms; só a última digitação chega à API. */
  function buscar(texto: string) {
    clearTimeout(temporizador)
    const numero = ++ultimaBusca
    erro.value = ''
    carregando.value = true
    // O $api é capturado agora porque o timer roda fora do contexto do Nuxt.
    const api = useNuxtApp().$api
    temporizador = setTimeout(() => void executar(api, texto.trim(), numero), ATRASO_BUSCA_MS)
  }

  /** Busca exata por EAN. Devolve o produto ou null (então veja `erroCodigo` ou `eanNaoCadastrado`). */
  async function buscarPorCodigo(texto: string): Promise<Produto | null> {
    erroCodigo.value = ''
    eanNaoCadastrado.value = ''
    const codigo = texto.trim()
    if (!eanValido(codigo)) {
      erroCodigo.value = 'Código de barras inválido'
      return null
    }
    try {
      return await servico.buscarProdutoPorEan(useNuxtApp().$api, codigo)
    } catch (e) {
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 404) eanNaoCadastrado.value = codigo
      else erroCodigo.value = traduzido.mensagem
      return null
    }
  }

  function obter(id: number) {
    return servico.obterProduto(useNuxtApp().$api, id)
  }

  function ultimosPrecos(id: number) {
    return servico.listarUltimosPrecos(useNuxtApp().$api, id)
  }

  return { resultados, carregando, erro, erroCodigo, eanNaoCadastrado, buscar, buscarPorCodigo, obter, ultimosPrecos }
}
