import * as servicoEstoque from '~/servicos/estoque'
import * as servicoLojas from '~/servicos/lojas'
import type { FiltroSaldos, SaldoProduto, SituacaoSaldo } from '~/types/estoque'
import { traduzirErroApi } from '~/utils/erros'

const TAMANHO_PAGINA = 30
const ATRASO_BUSCA_MS = 300

export type FiltroSituacao = Exclude<SituacaoSaldo, 'positivo'> | null

/** Saldos da loja atual, com busca (debounce), filtro de situação e paginação "carregar mais". */
export function useEstoque() {
  const { loja, definir } = useLojaAtual()
  const itens = ref<SaldoProduto[]>([])
  const temMais = ref(false)
  const carregando = ref(false)
  const marcando = ref(false)
  const erro = ref('')
  const texto = ref('')
  const situacao = ref<FiltroSituacao>(null)
  let ultimaRequisicao = 0
  let temporizador: ReturnType<typeof setTimeout> | undefined

  async function buscarPagina(deslocamento: number) {
    if (!loja.value) return
    const numero = ++ultimaRequisicao
    const filtro: FiltroSaldos = { limite: TAMANHO_PAGINA, deslocamento }
    if (texto.value) filtro.busca = texto.value
    if (situacao.value) filtro.situacao = situacao.value
    erro.value = ''
    carregando.value = true
    try {
      const pagina = await servicoEstoque.listarSaldos(useNuxtApp().$api, loja.value.id, filtro)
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

  /** Guarda o texto e só consulta a API 300 ms depois da última digitação. */
  function buscar(novoTexto: string) {
    texto.value = novoTexto
    clearTimeout(temporizador)
    temporizador = setTimeout(() => void carregar(), ATRASO_BUSCA_MS)
  }

  function filtrarPorSituacao(nova: FiltroSituacao) {
    situacao.value = nova
    return carregar()
  }

  async function marcarLojaComoPropria() {
    if (!loja.value) return
    erro.value = ''
    marcando.value = true
    try {
      definir(await servicoLojas.atualizarLoja(useNuxtApp().$api, loja.value.id, { propria: true }))
    } catch (e) {
      erro.value = traduzirErroApi(e).mensagem
    } finally {
      marcando.value = false
    }
  }

  onScopeDispose(() => clearTimeout(temporizador))

  return {
    itens, temMais, carregando, marcando, erro, texto, situacao,
    carregar, carregarMais, buscar, filtrarPorSituacao, marcarLojaComoPropria,
  }
}
