import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import * as servico from '~/servicos/lista-coleta'
import * as produtos from '~/servicos/produtos'
import type { AjusteLista, Produto } from '~/types/api'

vi.mock('~/servicos/lista-coleta', () => ({ listarAjustes: vi.fn(), ajustarLista: vi.fn(), removerAjuste: vi.fn() }))
vi.mock('~/servicos/produtos', () => ({ buscarProdutos: vi.fn() }))

const ajuste: AjusteLista = { produtoId: 7, produtoNome: 'CAFE', tipo: 'tirar', ajustadoPor: 'Ana', ajustadoEm: '2026-12-10T10:00:00.000Z' }
const produto = (id: number, nome: string): Produto => ({ id, ean: null, ncm: null, nome, marca: null, unidade: 'UN', criadoEm: '' })

describe('useAjustesLista', () => {
  beforeEach(() => {
    vi.mocked(servico.listarAjustes).mockReset().mockResolvedValue([ajuste])
    vi.mocked(servico.ajustarLista).mockReset().mockResolvedValue(undefined)
    vi.mocked(servico.removerAjuste).mockReset().mockResolvedValue(undefined)
    vi.mocked(produtos.buscarProdutos).mockReset().mockResolvedValue([produto(8, 'COCA')])
  })
  afterEach(() => vi.useRealTimers())

  it('carrega os ajustes; ajustar e remover gravam e carregam de novo', async () => {
    const a = useAjustesLista()
    await a.carregar()
    expect(a.ajustes.value).toEqual([ajuste])

    expect(await a.ajustar(8, 'incluir')).toBe(true)
    expect(servico.ajustarLista).toHaveBeenCalledWith(expect.anything(), 8, 'incluir')
    expect(await a.remover(7)).toBe(true)
    expect(servico.removerAjuste).toHaveBeenCalledWith(expect.anything(), 7)
    expect(servico.listarAjustes).toHaveBeenCalledTimes(3)
  })

  it('se falhar, devolve false com o motivo', async () => {
    vi.mocked(servico.ajustarLista).mockRejectedValue({ status: 403, data: { erro: 'Só o administrador pode fazer isso' } })
    const a = useAjustesLista()
    expect(await a.ajustar(8, 'incluir')).toBe(false)
    expect(a.erro.value).toBe('Só o administrador pode fazer isso')
    expect(a.ocupado.value).toBe(false)
  })

  it('a busca espera a digitação parar, e só a última vale', async () => {
    vi.useFakeTimers()
    const a = useAjustesLista()
    a.pesquisar('co')
    a.pesquisar('coca')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()
    expect(produtos.buscarProdutos).toHaveBeenCalledTimes(1)
    expect(produtos.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'coca')
    expect(a.resultados.value.map((p) => p.nome)).toEqual(['COCA'])

    a.pesquisar('  ')
    expect(a.resultados.value).toEqual([])
    await vi.advanceTimersByTimeAsync(300)
    expect(produtos.buscarProdutos).toHaveBeenCalledTimes(1)
  })
})
