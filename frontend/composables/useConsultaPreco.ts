import * as precos from '~/servicos/precos'
import * as produtos from '~/servicos/produtos'
import type { PrecoNaLoja, Produto, UltimoPreco } from '~/types/api'
import type { ClienteApi } from '~/utils/cliente-api'
import { compararPrecos } from '~/utils/comparacao-precos'
import { eanValido } from '~/utils/ean'
import { traduzirErroApi } from '~/utils/erros'

const ATRASO_BUSCA_MS = 300

export type EtapaConsulta = 'lista' | 'abrindo' | 'produto' | 'nao_encontrado'

/**
 * Consulta de preço na loja atual, para o repositor responder ao cliente:
 * lista por nome, código da loja ou EAN (já com o preço da loja) → produto com o preço da loja em destaque
 * e o das outras lojas. O preço registrado na tela (useRegistrarPreco) entra aqui por registrarPrecoDaLoja.
 */
export function useConsultaPreco() {
  const { loja } = useLojaAtual()
  const etapa = ref<EtapaConsulta>('lista')
  const resultados = ref<PrecoNaLoja[]>([])
  const buscando = ref(false)
  const erroBusca = ref('')
  const produto = ref<Produto | null>(null)
  const codigoLoja = ref<string | null>(null)
  const precosProduto = ref<UltimoPreco[]>([])
  const carregandoPrecos = ref(false)
  const codigoNaoEncontrado = ref('')
  const mensagemErro = ref('')
  let temporizador: ReturnType<typeof setTimeout> | undefined
  // Só a resposta da última busca ou consulta vale (digitação rápida, leitor USB bipando em sequência).
  let ultimaBusca = 0
  let ultimaConsulta = 0

  const precoDaLoja = computed(() => precosProduto.value.find((p) => p.lojaId === loja.value?.id) ?? null)
  const outrasLojas = computed(() => precosProduto.value.filter((p) => p.lojaId !== loja.value?.id))
  /** O preço desta loja comparado com o das outras; null quando não há o que comparar. */
  const comparacao = computed(() => compararPrecos(precosProduto.value, loja.value?.id ?? null))

  async function executarBusca(api: ClienteApi, lojaId: number, texto: string, numero: number) {
    try {
      const encontrados = await precos.pesquisarPrecosDaLoja(api, lojaId, texto)
      if (numero === ultimaBusca) resultados.value = encontrados
    } catch (e) {
      if (numero === ultimaBusca) erroBusca.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === ultimaBusca) buscando.value = false
    }
  }

  /** Busca com espera de 300 ms; só a última digitação chega à API. Digitar algo volta para a lista. */
  function pesquisar(texto: string) {
    clearTimeout(temporizador)
    const numero = ++ultimaBusca
    erroBusca.value = ''
    const termo = texto.trim()
    if (!termo || !loja.value) {
      resultados.value = []
      buscando.value = false
      return
    }
    voltar()
    buscando.value = true
    // O $api é capturado agora porque o timer roda fora do contexto do Nuxt.
    const api = useNuxtApp().$api
    const lojaId = loja.value.id
    temporizador = setTimeout(() => void executarBusca(api, lojaId, termo, numero), ATRASO_BUSCA_MS)
  }

  function iniciarConsulta() {
    mensagemErro.value = ''
    codigoNaoEncontrado.value = ''
    produto.value = null
    codigoLoja.value = null
    precosProduto.value = []
    carregandoPrecos.value = false
    return ++ultimaConsulta
  }

  /** Código de barras escaneado ou digitado (Enter): abre o produto direto. */
  async function consultarCodigo(texto: string) {
    const numero = iniciarConsulta()
    const codigo = texto.trim()
    if (!eanValido(codigo)) {
      etapa.value = 'lista'
      mensagemErro.value = 'Código de barras inválido'
      return
    }
    etapa.value = 'abrindo'
    try {
      const consulta = await produtos.consultarPrecoPorEan(useNuxtApp().$api, codigo)
      if (numero !== ultimaConsulta) return
      produto.value = consulta.produto
      precosProduto.value = consulta.precos
      etapa.value = 'produto'
    } catch (e) {
      if (numero !== ultimaConsulta) return
      const traduzido = traduzirErroApi(e)
      if (traduzido.status === 404) {
        codigoNaoEncontrado.value = codigo
        etapa.value = 'nao_encontrado'
      } else {
        mensagemErro.value = traduzido.mensagem
        etapa.value = 'lista'
      }
    }
  }

  /** Item tocado na lista: mostra na hora o preço da loja e depois carrega o das outras lojas. */
  async function abrir(item: PrecoNaLoja) {
    const numero = iniciarConsulta()
    produto.value = item.produto
    codigoLoja.value = item.codigo
    if (item.preco !== null && item.coletadoEm !== null && loja.value) {
      precosProduto.value = [
        {
          lojaId: loja.value.id,
          lojaNome: loja.value.nome,
          lojaRede: loja.value.rede,
          preco: item.preco,
          emPromocao: item.emPromocao,
          coletadoEm: item.coletadoEm,
        },
      ]
    }
    etapa.value = 'produto'
    carregandoPrecos.value = true
    try {
      const todos = await produtos.listarUltimosPrecos(useNuxtApp().$api, item.produto.id)
      if (numero === ultimaConsulta) precosProduto.value = todos
    } catch (e) {
      if (numero === ultimaConsulta) mensagemErro.value = traduzirErroApi(e).mensagem
    } finally {
      if (numero === ultimaConsulta) carregandoPrecos.value = false
    }
  }

  /** Abre o produto pelo id (vindo de Minhas coletas): o produto e o preço em cada loja. */
  async function abrirPorId(id: number) {
    const numero = iniciarConsulta()
    etapa.value = 'abrindo'
    const api = useNuxtApp().$api
    try {
      const [encontrado, todos] = await Promise.all([produtos.obterProduto(api, id), produtos.listarUltimosPrecos(api, id)])
      if (numero !== ultimaConsulta) return
      produto.value = encontrado
      precosProduto.value = todos
      etapa.value = 'produto'
    } catch (e) {
      if (numero !== ultimaConsulta) return
      const traduzido = traduzirErroApi(e)
      mensagemErro.value = traduzido.status === 404 ? 'Produto não encontrado' : traduzido.mensagem
      etapa.value = 'lista'
    }
  }

  /** Produto que o repositor acabou de cadastrar (ou que outro repositor cadastrou antes dele). */
  function abrirCadastrado(cadastrado: Produto) {
    return abrir({ produto: cadastrado, codigo: null, preco: null, emPromocao: false, coletadoEm: null, imagem: null })
  }

  /** O preço que o repositor acabou de registrar nesta loja aparece no produto aberto e na lista. */
  function registrarPrecoDaLoja(novo: UltimoPreco) {
    precosProduto.value = [...precosProduto.value.filter((p) => p.lojaId !== novo.lojaId), novo]
    acertarItemDaLista()
  }

  /** Busca de novo os preços do produto aberto (depois de desfazer um preço, o anterior volta). */
  async function recarregarPrecos() {
    const id = produto.value?.id
    if (id === undefined) return
    const numero = ultimaConsulta
    try {
      const todos = await produtos.listarUltimosPrecos(useNuxtApp().$api, id)
      if (numero !== ultimaConsulta) return
      precosProduto.value = todos
      acertarItemDaLista()
    } catch (e) {
      if (numero === ultimaConsulta) mensagemErro.value = traduzirErroApi(e).mensagem
    }
  }

  /** O item da lista mostra o mesmo preço do produto aberto. */
  function acertarItemDaLista() {
    const id = produto.value?.id
    const daLoja = precoDaLoja.value
    resultados.value = resultados.value.map((item) =>
      item.produto.id === id
        ? {
            ...item,
            preco: daLoja?.preco ?? null,
            emPromocao: daLoja?.emPromocao ?? false,
            coletadoEm: daLoja?.coletadoEm ?? null,
          }
        : item,
    )
  }

  /** Volta para a lista, mantendo a busca, e descarta consultas pendentes. */
  function voltar() {
    iniciarConsulta()
    etapa.value = 'lista'
  }

  return {
    etapa,
    resultados,
    buscando,
    erroBusca,
    produto,
    codigoLoja,
    precoDaLoja,
    outrasLojas,
    comparacao,
    carregandoPrecos,
    codigoNaoEncontrado,
    mensagemErro,
    pesquisar,
    consultarCodigo,
    abrir,
    abrirPorId,
    abrirCadastrado,
    registrarPrecoDaLoja,
    recarregarPrecos,
    voltar,
  }
}
