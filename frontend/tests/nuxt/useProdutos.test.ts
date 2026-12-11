import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/produtos'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))

const leite = { id: 1, ean: '7891000100103', ncm: null, nome: 'Leite', marca: 'X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }

describe('useProdutos', () => {
  beforeEach(() => {
    vi.mocked(servico.obterProduto).mockReset().mockResolvedValue(leite)
    vi.mocked(servico.listarUltimosPrecos).mockReset().mockResolvedValue([])
  })

  it('devolve só obter e ultimosPrecos (a busca de preço fica no useConsultaPreco)', () => {
    expect(Object.keys(useProdutos()).sort()).toEqual(['obter', 'ultimosPrecos'])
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
})
