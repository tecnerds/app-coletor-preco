import * as imagens from '~/servicos/imagens'
import type { ImagemProduto } from '~/types/api'

/** Foto do produto aberto na consulta de preço. A foto própria vem do cadastro completado pela câmera. */
export function useImagemProduto() {
  const imagem = ref<ImagemProduto | null>(null)
  const carregando = ref(false)
  // Só a resposta do produto aberto por último vale (o repositor pode trocar de produto antes da resposta).
  let ultima = 0

  async function carregar(id: number) {
    const numero = ++ultima
    imagem.value = null
    carregando.value = true
    try {
      const resposta = await imagens.obterImagemProduto(useNuxtApp().$api, id)
      if (numero === ultima) imagem.value = resposta.imagem
    } catch {
      // Sem a foto a consulta segue normalmente.
    } finally {
      if (numero === ultima) carregando.value = false
    }
  }

  /** Sem produto aberto: apaga a foto e descarta respostas pendentes. */
  function limpar() {
    ultima++
    imagem.value = null
    carregando.value = false
  }

  return { imagem, carregando, carregar, limpar }
}
