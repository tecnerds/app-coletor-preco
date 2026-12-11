import * as servico from '~/servicos/coletas'
import type { ColetaDetalhada, FiltroColetas } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'

const TAMANHO_PAGINA = 20

/** Lista paginada das coletas, da mais recente para a mais antiga, com filtro opcional por loja. */
export function useHistorico() {
  const itens = ref<ColetaDetalhada[]>([])
  const temMais = ref(false)
  const carregando = ref(false)
  const erro = ref('')
  const lojaId = ref<number | null>(null)
  let ultimaRequisicao = 0

  async function buscarPagina(deslocamento: number) {
    const numero = ++ultimaRequisicao
    const filtro: FiltroColetas = { limite: TAMANHO_PAGINA, deslocamento }
    if (lojaId.value !== null) filtro.lojaId = lojaId.value
    erro.value = ''
    carregando.value = true
    try {
      const pagina = await servico.listarColetas(useNuxtApp().$api, filtro)
      if (numero !== ultimaRequisicao) return
      itens.value = deslocamento === 0 ? pagina : [...itens.value, ...pagina]
      temMais.value = pagina.length === TAMANHO_PAGINA
    } catch (e) {
      if (numero !== ultimaRequisicao) return
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === ultimaRequisicao) carregando.value = false
    }
  }

  /** Recomeça da primeira página. */
  function carregar() {
    temMais.value = false
    return buscarPagina(0)
  }

  async function carregarMais() {
    if (!temMais.value || carregando.value) return
    await buscarPagina(itens.value.length)
  }

  function filtrarPorLoja(id: number | null) {
    lojaId.value = id
    return carregar()
  }

  return { itens, temMais, carregando, erro, carregar, carregarMais, filtrarPorLoja }
}
