import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/produtos'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))

const leite = { id: 7, ean: '7891000100103', ncm: null, nome: 'Leite', marca: 'X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const preco = { lojaId: 1, lojaNome: 'A', lojaRede: null, preco: '5.00', emPromocao: false, coletadoEm: '2026-12-01T10:00:00.000Z' }

describe('useDetalheProduto', () => {
  beforeEach(() => {
    vi.mocked(servico.obterProduto).mockReset().mockResolvedValue(leite)
    vi.mocked(servico.listarUltimosPrecos).mockReset().mockResolvedValue([preco])
  })

  it('carregar busca o produto e os últimos preços', async () => {
    const d = useDetalheProduto()
    const promessa = d.carregar(7)
    expect(d.carregando.value).toBe(true)
    await promessa
    expect(d.carregando.value).toBe(false)
    expect(d.produto.value).toEqual(leite)
    expect(d.precos.value).toEqual([preco])
    expect(servico.obterProduto).toHaveBeenCalledWith(expect.anything(), 7)
    expect(servico.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), 7)
  })

  it('404 marca naoEncontrado, sem mensagem de erro', async () => {
    vi.mocked(servico.obterProduto).mockRejectedValue({ status: 404, data: { erro: 'x' } })
    const d = useDetalheProduto()
    await d.carregar(99)
    expect(d.naoEncontrado.value).toBe(true)
    expect(d.erro.value).toBe('')
    expect(d.produto.value).toBeNull()
  })

  it('outro erro preenche a mensagem', async () => {
    vi.mocked(servico.listarUltimosPrecos).mockRejectedValue(new TypeError('Failed to fetch'))
    const d = useDetalheProduto()
    await d.carregar(7)
    expect(d.erro.value).toContain('Sem conexão com o servidor')
    expect(d.naoEncontrado.value).toBe(false)
  })

  it('id inválido (NaN) vira naoEncontrado sem chamar a API', async () => {
    const d = useDetalheProduto()
    await d.carregar(Number.NaN)
    expect(d.naoEncontrado.value).toBe(true)
    expect(servico.obterProduto).not.toHaveBeenCalled()
  })
})
