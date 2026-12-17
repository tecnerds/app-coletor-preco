import * as servico from '~/servicos/coletas'
import * as lojas from '~/servicos/lojas'
import type { ColetaDetalhada, FiltroColetas } from '~/types/api'
import { traduzirErroApi } from '~/utils/erros'

const TAMANHO_PAGINA = 20

/**
 * Minhas coletas: os preços registrados na gôndola (os do caixa ficam de fora), paginados, do mais
 * recente para o mais antigo. O administrador pode ver os de toda a equipe.
 */
export function useHistorico() {
  const { loja, definir } = useLojaAtual()
  const itens = ref<ColetaDetalhada[]>([])
  const temMais = ref(false)
  const carregando = ref(false)
  const erro = ref('')
  const lojaId = ref<number | null>(null)
  const daEquipe = ref(false)
  /** Excluindo uma coleta ou trocando de loja. */
  const ocupado = ref(false)
  const erroAcao = ref('')
  let ultimaRequisicao = 0

  async function buscarPagina(deslocamento: number) {
    const numero = ++ultimaRequisicao
    const filtro: FiltroColetas = { origem: 'manual', limite: TAMANHO_PAGINA, deslocamento }
    if (!daEquipe.value) filtro.minhas = true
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

  function verEquipe(ativo: boolean) {
    daEquipe.value = ativo
    return carregar()
  }

  /** Executa uma ação sobre a coleta aberta; false se falhou (o motivo fica em erroAcao). */
  async function executar(acao: () => Promise<void>): Promise<boolean> {
    erroAcao.value = ''
    ocupado.value = true
    try {
      await acao()
      return true
    } catch (e) {
      erroAcao.value = traduzirErroApi(e).mensagem
      return false
    } finally {
      ocupado.value = false
    }
  }

  function excluir(id: number) {
    const api = useNuxtApp().$api
    return executar(async () => {
      await servico.excluirColeta(api, id)
      itens.value = itens.value.filter((coleta) => coleta.id !== id)
    })
  }

  /** Deixa a loja da coleta como a atual, para o produto abrir com o preço dela. */
  async function irParaLoja(id: number): Promise<boolean> {
    if (loja.value?.id === id) return true
    const api = useNuxtApp().$api
    return executar(async () => definir(await lojas.obterLoja(api, id)))
  }

  function limparErroAcao() {
    erroAcao.value = ''
  }

  return {
    itens,
    temMais,
    carregando,
    erro,
    daEquipe,
    ocupado,
    erroAcao,
    carregar,
    carregarMais,
    filtrarPorLoja,
    verEquipe,
    excluir,
    irParaLoja,
    limparErroAcao,
  }
}
