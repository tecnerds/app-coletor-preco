import * as coletas from '~/servicos/coletas'
import type { LojaAtual } from '~/composables/useSessao'
import type { NovaColeta, UltimoPreco } from '~/types/api'
import { lerPrecoSuspeito, traduzirErroApi } from '~/utils/erros'
import { normalizarPreco } from '~/utils/preco'

export interface DadosPreco {
  preco: string
  emPromocao: boolean
}

/** Preço fora do normal, à espera de quem coletou conferir a etiqueta. */
export interface ConfirmacaoPreco {
  /** No formato da API ('15000.00'). */
  preco: string
  /** O último preço conhecido; null quando o produto ainda não tem nenhum. */
  referencia: UltimoPreco | null
}

/** Registrar o preço de um produto na loja atual, direto da tela Preço (vale também para produto sem EAN). */
export function useRegistrarPreco() {
  const { loja } = useLojaAtual()
  const aberto = ref(false)
  const salvando = ref(false)
  const erros = ref<Record<string, string>>({})
  const mensagemErro = ref('')
  const confirmacao = ref<ConfirmacaoPreco | null>(null)
  // A coleta à espera de confirmação, com a loja em que foi feita.
  let pendente: { coleta: NovaColeta; loja: LojaAtual } | null = null
  const desfazendo = ref(false)
  const erroDesfazer = ref('')
  // A última coleta salva, que ainda pode ser desfeita.
  let ultimaColetaId: number | null = null

  function limparErros() {
    erros.value = {}
    mensagemErro.value = ''
  }

  function abrir() {
    limparErros()
    corrigir()
    aberto.value = true
  }

  function fechar() {
    aberto.value = false
  }

  /**
   * Devolve o novo último preço da loja, para a tela atualizar; null se não salvou: o motivo fica nos
   * erros ou, se o preço parecer erro de digitação, em `confirmacao` (siga com confirmar ou corrigir).
   */
  async function salvar(produtoId: number, { preco, emPromocao }: DadosPreco): Promise<UltimoPreco | null> {
    limparErros()
    corrigir()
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
    return enviar({ produtoId, lojaId: atual.id, preco: normalizado, emPromocao }, atual)
  }

  /** Quem coletou conferiu a etiqueta: grava o preço fora do normal. */
  async function confirmar(): Promise<UltimoPreco | null> {
    if (!pendente) return null
    limparErros()
    return enviar({ ...pendente.coleta, confirmado: true }, pendente.loja)
  }

  /** Volta ao formulário sem salvar. */
  function corrigir() {
    confirmacao.value = null
    pendente = null
  }

  async function enviar(nova: NovaColeta, naLoja: LojaAtual): Promise<UltimoPreco | null> {
    salvando.value = true
    try {
      const coleta = await coletas.criarColeta(useNuxtApp().$api, nova)
      ultimaColetaId = coleta.id
      corrigir()
      aberto.value = false
      return {
        lojaId: naLoja.id,
        lojaNome: naLoja.nome,
        lojaRede: naLoja.rede,
        preco: coleta.preco,
        emPromocao: coleta.emPromocao,
        coletadoEm: coleta.coletadoEm,
      }
    } catch (e) {
      const suspeito = lerPrecoSuspeito(e)
      if (suspeito) {
        pendente = { coleta: nova, loja: naLoja }
        confirmacao.value = { preco: nova.preco, referencia: suspeito.referencia }
        return null
      }
      const traduzido = traduzirErroApi(e)
      if (Object.keys(traduzido.campos).length > 0) erros.value = traduzido.campos
      else mensagemErro.value = traduzido.mensagem
      return null
    } finally {
      salvando.value = false
    }
  }

  /** Exclui o preço que acabou de ser salvo; false se não havia o que desfazer ou se falhou (erroDesfazer). */
  async function desfazer(): Promise<boolean> {
    if (ultimaColetaId === null) return false
    erroDesfazer.value = ''
    desfazendo.value = true
    try {
      await coletas.excluirColeta(useNuxtApp().$api, ultimaColetaId)
      ultimaColetaId = null
      return true
    } catch (e) {
      erroDesfazer.value = traduzirErroApi(e).mensagem
      return false
    } finally {
      desfazendo.value = false
    }
  }

  return {
    aberto,
    salvando,
    erros,
    mensagemErro,
    confirmacao,
    desfazendo,
    erroDesfazer,
    abrir,
    fechar,
    salvar,
    confirmar,
    corrigir,
    desfazer,
  }
}
