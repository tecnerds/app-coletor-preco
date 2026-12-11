import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/lojas'

vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn() }))

const lojaA = { id: 1, nome: 'Mercado A', rede: 'Rede A', cidade: 'SP', endereco: null, propria: false, criadoEm: '2026-01-01T00:00:00.000Z' }
const lojaB = { id: 2, nome: 'Mercado B', rede: null, cidade: null, endereco: null, propria: false, criadoEm: '2026-01-02T00:00:00.000Z' }

describe('useLojas', () => {
  beforeEach(() => {
    vi.mocked(servico.listarLojas).mockReset().mockResolvedValue([lojaA, lojaB])
    vi.mocked(servico.criarLoja).mockReset().mockResolvedValue(lojaA)
  })

  it('carregar preenche as lojas', async () => {
    const { lojas, carregando, carregar } = useLojas()
    const promessa = carregar()
    expect(carregando.value).toBe(true)
    await promessa
    expect(carregando.value).toBe(false)
    expect(lojas.value).toEqual([lojaA, lojaB])
  })

  it('carregar com falha preenche o erro traduzido', async () => {
    vi.mocked(servico.listarLojas).mockRejectedValue(new TypeError('Failed to fetch'))
    const { lojas, erro, carregar } = useLojas()
    await carregar()
    expect(lojas.value).toEqual([])
    expect(erro.value).toContain('Sem conexão com o servidor')
  })

  it('criar chama o serviço, devolve a loja e a inclui na lista', async () => {
    const { lojas, criar } = useLojas()
    const criada = await criar({ nome: 'Mercado A', rede: 'Rede A' })
    expect(servico.criarLoja).toHaveBeenCalledWith(expect.anything(), { nome: 'Mercado A', rede: 'Rede A' })
    expect(criada).toEqual(lojaA)
    expect(lojas.value).toContainEqual(lojaA)
  })

  it('criar propaga o erro para quem chamou', async () => {
    const falha = { status: 422, data: { erro: 'x' } }
    vi.mocked(servico.criarLoja).mockRejectedValue(falha)
    await expect(useLojas().criar({ nome: '' })).rejects.toBe(falha)
  })
})
