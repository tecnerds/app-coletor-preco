import * as servico from '~/servicos/produtos'

/** Produto e últimos preços por loja (tela de detalhe). A busca de preço fica no useConsultaPreco. */
export function useProdutos() {
  function obter(id: number) {
    return servico.obterProduto(useNuxtApp().$api, id)
  }

  function ultimosPrecos(id: number) {
    return servico.listarUltimosPrecos(useNuxtApp().$api, id)
  }

  return { obter, ultimosPrecos }
}
