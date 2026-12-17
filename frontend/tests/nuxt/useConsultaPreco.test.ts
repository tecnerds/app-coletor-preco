import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as precos from '~/servicos/precos'
import * as produtos from '~/servicos/produtos'
import type { ConsultaPreco, PrecoNaLoja, UltimoPreco } from '~/types/api'

vi.mock('~/servicos/precos', () => ({ pesquisarPrecosDaLoja: vi.fn() }))
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
  consultarPrecoPorEan: vi.fn(),
}))

const LOJA = { id: 3, nome: 'Supermercado Vanusa', rede: null }
const EAN = '7891000100103'
const OUTRO_EAN = '7891000315507'
const leite = { id: 7, ean: EAN, ncm: null, nome: 'LEITE INTEGRAL 1L', marca: null, unidade: 'UN', criadoEm: '2026-01-01T00:00:00.000Z' }
const arroz = { ...leite, id: 8, ean: OUTRO_EAN, nome: 'ARROZ 5KG' }
const preco = (lojaId: number, lojaNome: string, valor: string): UltimoPreco => ({
  lojaId,
  lojaNome,
  lojaRede: null,
  preco: valor,
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
})
// A API devolve do mais barato ao mais caro.
const precosLeite = [preco(5, 'Atacadão', '4.49'), preco(LOJA.id, LOJA.nome, '4.99'), preco(9, 'Carrefour', '5.29')]
const consultaLeite: ConsultaPreco = { produto: leite, precos: precosLeite }
const itemLeite: PrecoNaLoja = {
  produto: leite,
  codigo: '000123',
  preco: '4.99',
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  imagem: null,
}
const erroHttp = (status: number) => ({ status, data: { erro: 'x' } })

describe('useConsultaPreco', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useLojaAtual().definir(LOJA)
    vi.mocked(precos.pesquisarPrecosDaLoja).mockReset().mockResolvedValue([itemLeite])
    vi.mocked(produtos.consultarPrecoPorEan).mockReset().mockResolvedValue(consultaLeite)
    vi.mocked(produtos.listarUltimosPrecos).mockReset().mockResolvedValue(precosLeite)
    vi.mocked(produtos.obterProduto).mockReset().mockResolvedValue(leite)
  })
  afterEach(() => vi.useRealTimers())

  it('começa na lista, sem resultados, produto nem erros', () => {
    const c = useConsultaPreco()
    expect(c.etapa.value).toBe('lista')
    expect(c.resultados.value).toEqual([])
    expect(c.produto.value).toBeNull()
    expect(c.mensagemErro.value).toBe('')
  })

  describe('pesquisar', () => {
    it('espera 300 ms e busca na loja atual', async () => {
      const c = useConsultaPreco()
      c.pesquisar('leite')
      expect(c.buscando.value).toBe(true)
      await vi.advanceTimersByTimeAsync(299)
      expect(precos.pesquisarPrecosDaLoja).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(precos.pesquisarPrecosDaLoja).toHaveBeenCalledWith(expect.anything(), LOJA.id, 'leite')
      expect(c.resultados.value).toEqual([itemLeite])
      expect(c.buscando.value).toBe(false)
    })

    it('digitações seguidas viram uma só chamada, com o último texto', async () => {
      const c = useConsultaPreco()
      c.pesquisar('l')
      await vi.advanceTimersByTimeAsync(200)
      c.pesquisar('le')
      await vi.advanceTimersByTimeAsync(200)
      c.pesquisar('lei')
      await vi.advanceTimersByTimeAsync(300)
      expect(precos.pesquisarPrecosDaLoja).toHaveBeenCalledTimes(1)
      expect(precos.pesquisarPrecosDaLoja).toHaveBeenCalledWith(expect.anything(), LOJA.id, 'lei')
    })

    it('texto vazio limpa a lista sem chamar a API', async () => {
      const c = useConsultaPreco()
      c.pesquisar('leite')
      await vi.advanceTimersByTimeAsync(300)
      c.pesquisar('   ')
      await vi.advanceTimersByTimeAsync(300)
      expect(precos.pesquisarPrecosDaLoja).toHaveBeenCalledTimes(1)
      expect(c.resultados.value).toEqual([])
      expect(c.buscando.value).toBe(false)
    })

    it('ignora a resposta de uma busca antiga que chega depois da nova', async () => {
      let responderAntiga: (itens: PrecoNaLoja[]) => void = () => {}
      const itemArroz = { ...itemLeite, produto: arroz }
      vi.mocked(precos.pesquisarPrecosDaLoja)
        .mockImplementationOnce(() => new Promise((resolver) => (responderAntiga = resolver)))
        .mockResolvedValueOnce([itemArroz])
      const c = useConsultaPreco()
      c.pesquisar('l')
      await vi.advanceTimersByTimeAsync(300)
      c.pesquisar('a')
      await vi.advanceTimersByTimeAsync(300)
      responderAntiga([itemLeite])
      await vi.advanceTimersByTimeAsync(0)
      expect(c.resultados.value).toEqual([itemArroz])
    })

    it('erro na busca vira mensagem da lista', async () => {
      vi.mocked(precos.pesquisarPrecosDaLoja).mockRejectedValue(new TypeError('Failed to fetch'))
      const c = useConsultaPreco()
      c.pesquisar('leite')
      await vi.advanceTimersByTimeAsync(300)
      expect(c.erroBusca.value).toContain('Sem conexão com o servidor')
      expect(c.buscando.value).toBe(false)
    })

    it('digitar algo volta da tela do produto para a lista', async () => {
      const c = useConsultaPreco()
      await c.consultarCodigo(EAN)
      c.pesquisar('arroz')
      expect(c.etapa.value).toBe('lista')
    })
  })

  describe('consultarCodigo (escanear ou digitar o EAN e Enter)', () => {
    it('abre o produto com o preço desta loja separado das outras', async () => {
      const c = useConsultaPreco()
      const consulta = c.consultarCodigo(` ${EAN} `)
      expect(c.etapa.value).toBe('abrindo')
      await consulta
      expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(c.etapa.value).toBe('produto')
      expect(c.produto.value).toEqual(leite)
      expect(c.precoDaLoja.value).toEqual(precosLeite[1])
      expect(c.outrasLojas.value.map((p) => p.lojaNome)).toEqual(['Atacadão', 'Carrefour'])
      expect(c.comparacao.value?.itens.map((item) => item.preco.lojaNome)).toEqual([
        'Atacadão',
        LOJA.nome,
        'Carrefour',
      ])
      expect(c.comparacao.value?.resumo).toEqual({ situacao: 'acima', diferenca: '0.50', lojaMenor: 'Atacadão' })
    })

    it('sem coleta nesta loja, precoDaLoja fica null', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockResolvedValue({ produto: leite, precos: [precosLeite[0]!] })
      const c = useConsultaPreco()
      await c.consultarCodigo(EAN)
      expect(c.precoDaLoja.value).toBeNull()
      expect(c.outrasLojas.value).toHaveLength(1)
    })

    it('a comparação entre lojas só existe quando há mais de um preço', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockResolvedValue({ produto: leite, precos: [precosLeite[1]!] })
      const c = useConsultaPreco()
      await c.consultarCodigo(EAN)
      expect(c.comparacao.value).toBeNull()
    })

    it('código inválido avisa e não chama a API', async () => {
      const c = useConsultaPreco()
      await c.consultarCodigo('123')
      expect(c.mensagemErro.value).toBe('Código de barras inválido')
      expect(c.etapa.value).toBe('lista')
      expect(produtos.consultarPrecoPorEan).not.toHaveBeenCalled()
    })

    it('404 vai para nao_encontrado e guarda o código', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(erroHttp(404))
      const c = useConsultaPreco()
      await c.consultarCodigo(EAN)
      expect(c.etapa.value).toBe('nao_encontrado')
      expect(c.codigoNaoEncontrado.value).toBe(EAN)
      expect(c.produto.value).toBeNull()
    })

    it('outro erro grava a mensagem e volta para a lista', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(new TypeError('Failed to fetch'))
      const c = useConsultaPreco()
      await c.consultarCodigo(EAN)
      expect(c.etapa.value).toBe('lista')
      expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
    })

    it('bipando dois códigos seguidos, só a resposta do último vale', async () => {
      let responderPrimeiro: (valor: ConsultaPreco) => void = () => {}
      vi.mocked(produtos.consultarPrecoPorEan)
        .mockImplementationOnce(() => new Promise((resolver) => (responderPrimeiro = resolver)))
        .mockResolvedValueOnce({ produto: arroz, precos: [] })
      const c = useConsultaPreco()
      const primeira = c.consultarCodigo(EAN)
      await c.consultarCodigo(OUTRO_EAN)
      responderPrimeiro(consultaLeite)
      await primeira
      expect(c.produto.value).toEqual(arroz)
    })
  })

  describe('abrir (tocar num item da lista)', () => {
    it('mostra na hora o produto, o código e o preço da lista, e depois carrega as outras lojas', async () => {
      let responder: (valor: UltimoPreco[]) => void = () => {}
      vi.mocked(produtos.listarUltimosPrecos).mockImplementationOnce(() => new Promise((resolver) => (responder = resolver)))
      const c = useConsultaPreco()

      const abrindo = c.abrir(itemLeite)
      expect(c.etapa.value).toBe('produto')
      expect(c.produto.value).toEqual(leite)
      expect(c.codigoLoja.value).toBe('000123')
      expect(c.precoDaLoja.value).toMatchObject({ lojaId: LOJA.id, preco: '4.99' })
      expect(c.carregandoPrecos.value).toBe(true)

      responder(precosLeite)
      await abrindo
      expect(produtos.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), leite.id)
      expect(c.outrasLojas.value.map((p) => p.lojaNome)).toEqual(['Atacadão', 'Carrefour'])
      expect(c.carregandoPrecos.value).toBe(false)
    })

    it('item sem preço abre sem preço da loja', async () => {
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])
      const c = useConsultaPreco()
      await c.abrir({ ...itemLeite, preco: null, coletadoEm: null })
      expect(c.precoDaLoja.value).toBeNull()
    })

    it('erro ao carregar as outras lojas mantém o produto e mostra a mensagem', async () => {
      vi.mocked(produtos.listarUltimosPrecos).mockRejectedValue(new TypeError('Failed to fetch'))
      const c = useConsultaPreco()
      await c.abrir(itemLeite)
      expect(c.etapa.value).toBe('produto')
      expect(c.precoDaLoja.value).toMatchObject({ preco: '4.99' })
      expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
    })
  })

  it('voltar retorna à lista mantendo os resultados e descarta respostas pendentes', async () => {
    const c = useConsultaPreco()
    c.pesquisar('leite')
    await vi.advanceTimersByTimeAsync(300)
    let responder: (valor: ConsultaPreco) => void = () => {}
    vi.mocked(produtos.consultarPrecoPorEan).mockImplementationOnce(() => new Promise((resolver) => (responder = resolver)))

    const consulta = c.consultarCodigo(EAN)
    c.voltar()
    responder(consultaLeite)
    await consulta

    expect(c.etapa.value).toBe('lista')
    expect(c.produto.value).toBeNull()
    expect(c.resultados.value).toEqual([itemLeite])
  })

  describe('abrirPorId (vindo de Minhas coletas)', () => {
    it('carrega o produto e os preços nas lojas', async () => {
      const c = useConsultaPreco()
      const abrindo = c.abrirPorId(7)
      expect(c.etapa.value).toBe('abrindo')
      await abrindo

      expect(produtos.obterProduto).toHaveBeenCalledWith(expect.anything(), 7)
      expect(produtos.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), 7)
      expect(c.etapa.value).toBe('produto')
      expect(c.produto.value).toEqual(leite)
      expect(c.precoDaLoja.value).toMatchObject({ lojaId: LOJA.id, preco: '4.99' })
    })

    it('404 avisa que o produto não existe e volta para a lista', async () => {
      vi.mocked(produtos.obterProduto).mockRejectedValue(erroHttp(404))
      const c = useConsultaPreco()
      await c.abrirPorId(99)
      expect(c.etapa.value).toBe('lista')
      expect(c.mensagemErro.value).toBe('Produto não encontrado')
    })

    it('outro erro mostra a mensagem', async () => {
      vi.mocked(produtos.listarUltimosPrecos).mockRejectedValue(new TypeError('Failed to fetch'))
      const c = useConsultaPreco()
      await c.abrirPorId(7)
      expect(c.etapa.value).toBe('lista')
      expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
    })
  })

  it('abrirCadastrado mostra na hora o produto cadastrado e carrega os preços (se outro repositor cadastrou antes, pode haver)', async () => {
    vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])
    const c = useConsultaPreco()
    const abrindo = c.abrirCadastrado(leite)
    expect(c.etapa.value).toBe('produto')
    expect(c.produto.value).toEqual(leite)
    expect(c.codigoLoja.value).toBeNull()
    await abrindo
    expect(produtos.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), leite.id)
    expect(c.precoDaLoja.value).toBeNull()
  })

  describe('registrarPrecoDaLoja (depois de Registrar preço)', () => {
    const novo: UltimoPreco = { ...preco(LOJA.id, LOJA.nome, '3.99'), emPromocao: true, coletadoEm: '2026-12-11T15:00:00.000Z' }

    it('troca o preço desta loja no produto aberto e refaz a comparação', async () => {
      const c = useConsultaPreco()
      await c.consultarCodigo(EAN)

      c.registrarPrecoDaLoja(novo)

      expect(c.precoDaLoja.value).toEqual(novo)
      expect(c.outrasLojas.value.map((p) => p.lojaNome)).toEqual(['Atacadão', 'Carrefour'])
      expect(c.comparacao.value?.resumo).toEqual({ situacao: 'menor', lojas: 3, empate: false })
    })

    it('produto sem preço nesta loja passa a ter', async () => {
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])
      const c = useConsultaPreco()
      await c.abrirCadastrado(leite)
      c.registrarPrecoDaLoja(novo)
      expect(c.precoDaLoja.value).toEqual(novo)
    })

    it('o item da lista também mostra o preço novo ao voltar', async () => {
      const c = useConsultaPreco()
      c.pesquisar('leite')
      await vi.advanceTimersByTimeAsync(300)
      await c.abrir(itemLeite)

      c.registrarPrecoDaLoja(novo)
      c.voltar()

      expect(c.resultados.value[0]).toMatchObject({ preco: '3.99', emPromocao: true, coletadoEm: '2026-12-11T15:00:00.000Z' })
    })
  })

  describe('recarregarPrecos (depois de desfazer um preço)', () => {
    it('busca de novo os preços do produto aberto e acerta o item da lista', async () => {
      const c = useConsultaPreco()
      c.pesquisar('leite')
      await vi.advanceTimersByTimeAsync(300)
      await c.abrir(itemLeite)
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([preco(LOJA.id, LOJA.nome, '4.10')])

      await c.recarregarPrecos()

      expect(c.precoDaLoja.value?.preco).toBe('4.10')
      expect(c.resultados.value[0]).toMatchObject({ preco: '4.10' })
    })

    it('era o único preço: volta a ficar sem preço, no produto e na lista', async () => {
      const c = useConsultaPreco()
      c.pesquisar('leite')
      await vi.advanceTimersByTimeAsync(300)
      await c.abrir(itemLeite)
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])

      await c.recarregarPrecos()

      expect(c.precoDaLoja.value).toBeNull()
      expect(c.resultados.value[0]).toMatchObject({ preco: null, emPromocao: false, coletadoEm: null })
    })

    it('resposta que chega depois de fechar o produto é descartada', async () => {
      const c = useConsultaPreco()
      await c.abrir(itemLeite)
      let resolver!: (p: UltimoPreco[]) => void
      vi.mocked(produtos.listarUltimosPrecos).mockImplementationOnce(() => new Promise((r) => (resolver = r)))
      const promessa = c.recarregarPrecos()
      c.voltar()
      resolver([preco(LOJA.id, LOJA.nome, '4.10')])
      await promessa
      expect(c.precoDaLoja.value).toBeNull()
    })
  })
})
