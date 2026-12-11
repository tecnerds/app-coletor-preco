import type { Produto, UltimoPreco } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'

/** Estado da tela de detalhe: produto e último preço em cada loja (o mais barato vem primeiro). */
export function useDetalheProduto() {
  const { obter, ultimosPrecos } = useProdutos()
  const produto = ref<Produto | null>(null)
  const precos = ref<UltimoPreco[]>([])
  const carregando = ref(false)
  const naoEncontrado = ref(false)
  const erro = ref('')

  async function carregar(id: number) {
    erro.value = ''
    naoEncontrado.value = false
    if (!Number.isInteger(id)) {
      naoEncontrado.value = true
      return
    }
    carregando.value = true
    try {
      ;[produto.value, precos.value] = await Promise.all([obter(id), ultimosPrecos(id)])
    } catch (e) {
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 404) naoEncontrado.value = true
      else erro.value = traduzido.mensagem
    } finally {
      carregando.value = false
    }
  }

  return { produto, precos, carregando, naoEncontrado, erro, carregar }
}
