import * as identificacoes from '~/servicos/identificacoes'
import type { Identificacao } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'
import { LADO_FOTO_IDENTIFICACAO, reduzirFoto } from '~/utils/imagem'

/**
 * "Fotografar produto" na consulta de preço: a foto da frente vai para a API, que pede à IA para ler a
 * embalagem e procura no cadastro (EAN impresso, código da etiqueta, nome).
 */
export function useIdentificacao() {
  const { loja } = useLojaAtual()
  const identificando = ref(false)
  const identificacao = ref<Identificacao | null>(null)
  const erro = ref('')
  // Só a resposta da última foto vale.
  let ultima = 0

  /** Quando a foto não achou um produto certo: a busca mais específica que a IA sugeriu, ou o nome lido. */
  const buscaSugerida = computed(() => {
    const leitura = identificacao.value?.leitura
    return leitura?.termosBusca[0] ?? leitura?.nome ?? ''
  })

  async function fotografar(arquivo: File, produtoId?: number): Promise<Identificacao | null> {
    if (!loja.value) return null
    const lojaId = loja.value.id
    const numero = ++ultima
    // O $api é capturado antes do primeiro await, ainda no contexto do Nuxt.
    const api = useNuxtApp().$api
    erro.value = ''
    identificacao.value = null
    identificando.value = true
    try {
      let foto: Blob
      try {
        foto = await reduzirFoto(arquivo, LADO_FOTO_IDENTIFICACAO)
      } catch {
        if (numero === ultima) erro.value = 'Não foi possível ler a foto'
        return null
      }
      const resultado = await identificacoes.identificarPorFoto(api, lojaId, foto, produtoId)
      if (numero !== ultima) return null
      identificacao.value = resultado
      return resultado
    } catch (e) {
      if (numero === ultima) erro.value = traduzirErroApi(e).mensagem
      return null
    } finally {
      if (numero === ultima) identificando.value = false
    }
  }

  /** Esquece a identificação e descarta a resposta pendente. */
  function limpar() {
    ultima++
    identificacao.value = null
    erro.value = ''
    identificando.value = false
  }

  return { identificando, identificacao, erro, buscaSugerida, fotografar, limpar }
}
