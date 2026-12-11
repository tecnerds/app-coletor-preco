import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/produtos'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))

const leite = { id: 1, ean: '7891000100103', ncm: null, nome: 'Leite', marca: 'X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const arroz = { ...leite, id: 2, nome: 'Arroz' }

describe('useProdutos', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(servico.buscarProdutos).mockReset().mockResolvedValue([leite])
    vi.mocked(servico.obterProduto).mockReset().mockResolvedValue(leite)
    vi.mocked(servico.listarUltimosPrecos).mockReset().mockResolvedValue([])
  })
  afterEach(() => vi.useRealTimers())

  it('buscar espera 300 ms antes de chamar a API e mostra carregando', async () => {
    const { buscar, carregando } = useProdutos()
    buscar('lei')
    expect(carregando.value).toBe(true)
    await vi.advanceTimersByTimeAsync(299)
    expect(servico.buscarProdutos).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(servico.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'lei')
  })

  it('digitações seguidas viram uma só chamada, com o último texto', async () => {
    const { buscar, resultados, carregando } = useProdutos()
    buscar('l')
    await vi.advanceTimersByTimeAsync(200)
    buscar('le')
    await vi.advanceTimersByTimeAsync(200)
    buscar('lei')
    await vi.advanceTimersByTimeAsync(300)
    expect(servico.buscarProdutos).toHaveBeenCalledTimes(1)
    expect(servico.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'lei')
    expect(resultados.value).toEqual([leite])
    expect(carregando.value).toBe(false)
  })

  it('ignora a resposta de uma busca antiga que chega depois da nova', async () => {
    let resolverAntiga!: (p: typeof leite[]) => void
    vi.mocked(servico.buscarProdutos)
      .mockImplementationOnce(() => new Promise((r) => (resolverAntiga = r)))
      .mockResolvedValueOnce([arroz])
    const { buscar, resultados } = useProdutos()
    buscar('a')
    await vi.advanceTimersByTimeAsync(300)
    buscar('ar')
    await vi.advanceTimersByTimeAsync(300)
    resolverAntiga([leite])
    await vi.advanceTimersByTimeAsync(0)
    expect(resultados.value).toEqual([arroz])
  })

  it('texto com espaços nas pontas é aparado', async () => {
    const { buscar } = useProdutos()
    buscar('  leite ')
    await vi.advanceTimersByTimeAsync(300)
    expect(servico.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'leite')
  })

  it('falha na busca preenche o erro traduzido e limpa o carregando', async () => {
    vi.mocked(servico.buscarProdutos).mockRejectedValue(new TypeError('Failed to fetch'))
    const { buscar, erro, carregando } = useProdutos()
    buscar('x')
    await vi.advanceTimersByTimeAsync(300)
    expect(erro.value).toContain('Sem conexão com o servidor')
    expect(carregando.value).toBe(false)
  })

  it('uma nova busca limpa o erro anterior', async () => {
    vi.mocked(servico.buscarProdutos).mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce([leite])
    const { buscar, erro } = useProdutos()
    buscar('a')
    await vi.advanceTimersByTimeAsync(300)
    buscar('b')
    await vi.advanceTimersByTimeAsync(300)
    expect(erro.value).toBe('')
  })

  it('obter e ultimosPrecos chamam o serviço e propagam os erros', async () => {
    const { obter, ultimosPrecos } = useProdutos()
    expect(await obter(1)).toEqual(leite)
    expect(servico.obterProduto).toHaveBeenCalledWith(expect.anything(), 1)
    expect(await ultimosPrecos(1)).toEqual([])
    expect(servico.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), 1)
    const falha = { status: 404, data: { erro: 'x' } }
    vi.mocked(servico.obterProduto).mockRejectedValue(falha)
    await expect(obter(9)).rejects.toBe(falha)
  })

  describe('buscarPorCodigo', () => {
    it('EAN inválido grava o erro e não chama a API', async () => {
      const { buscarPorCodigo, erroCodigo } = useProdutos()
      expect(await buscarPorCodigo('123')).toBeNull()
      expect(erroCodigo.value).toBe('Código de barras inválido')
      expect(servico.buscarProdutoPorEan).not.toHaveBeenCalled()
    })

    it('encontrou: devolve o produto', async () => {
      vi.mocked(servico.buscarProdutoPorEan).mockResolvedValue(leite)
      const { buscarPorCodigo, eanNaoCadastrado } = useProdutos()
      expect(await buscarPorCodigo(' 7891000100103 ')).toEqual(leite)
      expect(servico.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), '7891000100103')
      expect(eanNaoCadastrado.value).toBe('')
    })

    it('404: devolve null e guarda o EAN não cadastrado', async () => {
      vi.mocked(servico.buscarProdutoPorEan).mockRejectedValue({ status: 404, data: { erro: 'x' } })
      const { buscarPorCodigo, eanNaoCadastrado, erroCodigo } = useProdutos()
      expect(await buscarPorCodigo('7891000100103')).toBeNull()
      expect(eanNaoCadastrado.value).toBe('7891000100103')
      expect(erroCodigo.value).toBe('')
    })

    it('outro erro grava a mensagem e uma nova busca limpa os estados', async () => {
      vi.mocked(servico.buscarProdutoPorEan).mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce(leite)
      const { buscarPorCodigo, erroCodigo } = useProdutos()
      await buscarPorCodigo('7891000100103')
      expect(erroCodigo.value).toContain('Sem conexão com o servidor')
      await buscarPorCodigo('7891000100103')
      expect(erroCodigo.value).toBe('')
    })
  })
})
