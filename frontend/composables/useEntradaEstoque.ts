import * as movimentos from '~/servicos/movimentos'
import type { NovaEntrada } from '~/types/estoque'
import { normalizarPreco } from '~/utils/preco'
import { normalizarQuantidade } from '~/utils/quantidade'

export interface DadosEntrada {
  quantidade: string
  custo: string
  documento: string
}

/** Entrada de estoque: escolhe o produto (EAN ou nome), mostra o saldo e registra a entrada. */
export function useEntradaEstoque() {
  const selecao = useSelecaoProdutoEstoque()
  const { loja, etapa, produto, erros, mensagemErro, limparErros, registrarErro, reiniciar } = selecao

  async function salvarEntrada({ quantidade, custo, documento }: DadosEntrada): Promise<boolean> {
    limparErros()
    const normalizada = normalizarQuantidade(quantidade)
    if (normalizada === null) erros.value = { quantidade: 'Quantidade inválida' }
    const custoTexto = custo.trim()
    const custoUnitario = custoTexto ? normalizarPreco(custoTexto) : undefined
    if (custoUnitario === null) erros.value = { ...erros.value, custoUnitario: 'Custo inválido' }
    if (normalizada === null || custoUnitario === null) return false
    if (!produto.value || !loja.value) {
      mensagemErro.value = 'Escolha a loja antes de salvar a entrada'
      return false
    }
    const dados: NovaEntrada = { produtoId: produto.value.id, quantidade: normalizada }
    if (custoUnitario) dados.custoUnitario = custoUnitario
    if (documento.trim()) dados.documento = documento.trim()
    etapa.value = 'salvando'
    try {
      await movimentos.registrarEntrada(useNuxtApp().$api, loja.value.id, dados)
      reiniciar()
      return true
    } catch (e) {
      registrarErro(e)
      etapa.value = 'produto_encontrado'
      return false
    }
  }

  return { ...selecao, salvarEntrada }
}
