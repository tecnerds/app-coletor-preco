import * as movimentos from '~/servicos/movimentos'
import { formatarQuantidade, normalizarQuantidade } from '~/utils/quantidade'
import { naoInventariado } from '~/utils/saldo'

export type { EtapaEstoque as EtapaInventario } from '~/composables/useSelecaoProdutoEstoque'

/** '4.000' → 4000; '-0.100' → -100 (milésimos inteiros, sem float). */
function paraMilesimos(quantidade: string): number {
  return Number(quantidade.replace('.', ''))
}

/** Inventário: inicial → buscando → produto_encontrado → salvando → inicial. */
export function useInventario() {
  const selecao = useSelecaoProdutoEstoque()
  const { loja, etapa, produto, saldo, erros, mensagemErro, limparErros, registrarErro, reiniciar } = selecao

  /** Diferença entre o contado e o saldo do sistema ('+2 un'), ou null se o texto for inválido. */
  function diferenca(texto: string): string | null {
    const contado = normalizarQuantidade(texto, { permitirZero: true })
    // Na primeira contagem não há saldo com que comparar.
    if (contado === null || !saldo.value || naoInventariado(saldo.value)) return null
    const delta = paraMilesimos(contado) - paraMilesimos(saldo.value.saldo)
    const absoluto = Math.abs(delta)
    const quantidade = `${Math.trunc(absoluto / 1000)}.${String(absoluto % 1000).padStart(3, '0')}`
    const sinal = delta > 0 ? '+' : delta < 0 ? '-' : ''
    return sinal + formatarQuantidade(quantidade, saldo.value.unidade)
  }

  async function salvarContagem(texto: string): Promise<boolean> {
    limparErros()
    const contada = normalizarQuantidade(texto, { permitirZero: true })
    if (contada === null) {
      erros.value = { quantidade: 'Quantidade inválida' }
      return false
    }
    if (!produto.value || !loja.value) {
      mensagemErro.value = 'Escolha a loja antes de salvar a contagem'
      return false
    }
    etapa.value = 'salvando'
    try {
      await movimentos.registrarInventario(useNuxtApp().$api, loja.value.id, {
        produtoId: produto.value.id,
        quantidadeContada: contada,
      })
      reiniciar()
      return true
    } catch (e) {
      registrarErro(e)
      etapa.value = 'produto_encontrado'
      return false
    }
  }

  return { ...selecao, diferenca, salvarContagem }
}
