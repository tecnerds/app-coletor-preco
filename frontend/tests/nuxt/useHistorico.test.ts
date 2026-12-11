import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/coletas'
import type { ColetaDetalhada } from '~/types/api'

vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn() }))

const coleta = (id: number): ColetaDetalhada => ({
  id,
  produtoId: 1,
  lojaId: 3,
  preco: '5.00',
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  coletadoPor: 1,
  criadoEm: '2026-12-01T10:00:00.000Z',
  produtoNome: 'Leite',
  lojaNome: 'Mercado',
})
const pagina = (inicio: number, quantidade: number) => Array.from({ length: quantidade }, (_, i) => coleta(inicio + i))

describe('useHistorico', () => {
  beforeEach(() => {
    vi.mocked(servico.listarColetas).mockReset().mockResolvedValue([])
  })

  it('carregar busca a primeira página (limite 20, deslocamento 0)', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValue(pagina(1, 3))
    const h = useHistorico()
    const promessa = h.carregar()
    expect(h.carregando.value).toBe(true)
    await promessa
    expect(h.carregando.value).toBe(false)
    expect(servico.listarColetas).toHaveBeenCalledWith(expect.anything(), { limite: 20, deslocamento: 0 })
    expect(h.itens.value).toHaveLength(3)
  })

  it('temMais só quando veio uma página cheia', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20))
    const h = useHistorico()
    await h.carregar()
    expect(h.temMais.value).toBe(true)
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(21, 5))
    await h.carregarMais()
    expect(h.temMais.value).toBe(false)
  })

  it('carregarMais usa o deslocamento incremental e acrescenta os itens', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce(pagina(21, 20))
    const h = useHistorico()
    await h.carregar()
    await h.carregarMais()
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { limite: 20, deslocamento: 20 })
    expect(h.itens.value.map((c) => c.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1))
    expect(h.temMais.value).toBe(true)
  })

  it('carregar reinicia a lista', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce(pagina(100, 2))
    const h = useHistorico()
    await h.carregar()
    await h.carregar()
    expect(h.itens.value.map((c) => c.id)).toEqual([100, 101])
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { limite: 20, deslocamento: 0 })
  })

  it('filtrarPorLoja reinicia com lojaId e null remove o filtro', async () => {
    const h = useHistorico()
    await h.filtrarPorLoja(3)
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { lojaId: 3, limite: 20, deslocamento: 0 })
    await h.filtrarPorLoja(null)
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { limite: 20, deslocamento: 0 })
  })

  it('carregarMais mantém o filtro de loja', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce([])
    const h = useHistorico()
    await h.filtrarPorLoja(3)
    await h.carregarMais()
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { lojaId: 3, limite: 20, deslocamento: 20 })
  })

  it('falha preenche o erro traduzido e mantém os itens já carregados', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockRejectedValueOnce(new TypeError('x'))
    const h = useHistorico()
    await h.carregar()
    await h.carregarMais()
    expect(h.erro.value).toContain('Sem conexão com o servidor')
    expect(h.itens.value).toHaveLength(20)
    expect(h.carregando.value).toBe(false)
  })

  it('carregarMais sem mais páginas não chama a API', async () => {
    const h = useHistorico()
    await h.carregar()
    vi.mocked(servico.listarColetas).mockClear()
    await h.carregarMais()
    expect(servico.listarColetas).not.toHaveBeenCalled()
  })

  it('ignora a resposta antiga de um filtro substituído', async () => {
    let resolverAntiga!: (c: ColetaDetalhada[]) => void
    vi.mocked(servico.listarColetas)
      .mockImplementationOnce(() => new Promise((r) => (resolverAntiga = r)))
      .mockResolvedValueOnce(pagina(50, 1))
    const h = useHistorico()
    const antiga = h.filtrarPorLoja(1)
    await h.filtrarPorLoja(2)
    resolverAntiga(pagina(1, 3))
    await antiga
    expect(h.itens.value.map((c) => c.id)).toEqual([50])
  })
})
