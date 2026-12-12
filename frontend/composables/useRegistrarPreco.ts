import * as coletas from '~/servicos/coletas'
import type { UltimoPreco } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'
import { normalizarPreco } from '~/utils/preco'

export interface DadosPreco {
  preco: string
  emPromocao: boolean
}

/** Registrar o preço de um produto na loja atual, direto da tela Preço (vale também para produto sem EAN). */
export function useRegistrarPreco() {
  const { loja } = useLojaAtual()
  const aberto = ref(false)
  const salvando = ref(false)
  const erros = ref<Record<string, string>>({})
  const mensagemErro = ref('')

  function limparErros() {
    erros.value = {}
    mensagemErro.value = ''
  }

  function abrir() {
    limparErros()
    aberto.value = true
  }

  function fechar() {
    aberto.value = false
  }

  /** Devolve o novo último preço da loja, para a tela atualizar; null se não salvou (o motivo fica nos erros). */
  async function salvar(produtoId: number, { preco, emPromocao }: DadosPreco): Promise<UltimoPreco | null> {
    limparErros()
    const normalizado = normalizarPreco(preco)
    if (normalizado === null) {
      erros.value = { preco: 'Preço inválido' }
      return null
    }
    const atual = loja.value
    if (!atual) {
      mensagemErro.value = 'Escolha a loja antes de salvar o preço'
      return null
    }
    salvando.value = true
    try {
      const coleta = await coletas.criarColeta(useNuxtApp().$api, {
        produtoId,
        lojaId: atual.id,
        preco: normalizado,
        emPromocao,
      })
      aberto.value = false
      return {
        lojaId: atual.id,
        lojaNome: atual.nome,
        lojaRede: atual.rede,
        preco: coleta.preco,
        emPromocao: coleta.emPromocao,
        coletadoEm: coleta.coletadoEm,
      }
    } catch (e) {
      const traduzido = traduzirErroApi(e)
      if (Object.keys(traduzido.campos).length > 0) erros.value = traduzido.campos
      else mensagemErro.value = traduzido.mensagem
      return null
    } finally {
      salvando.value = false
    }
  }

  return { aberto, salvando, erros, mensagemErro, abrir, fechar, salvar }
}
