import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/coletas'
import * as lojas from '~/servicos/lojas'
import type { ColetaDetalhada } from '~/types/api'

vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn(), excluirColeta: vi.fn() }))
vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

const coleta = (id: number): ColetaDetalhada => ({
  id,
  produtoId: 1,
  lojaId: 3,
  preco: '5.00',
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  coletadoPor: 1,
  origem: 'manual',
  criadoEm: '2026-12-01T10:00:00.000Z',
  produtoNome: 'Leite',
  lojaNome: 'Mercado',
  coletadoPorNome: 'Ana',
  podeExcluir: true,
})
// Só os preços da gôndola, e só os da própria pessoa.
const MINHAS = { origem: 'manual', minhas: true }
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
    expect(servico.listarColetas).toHaveBeenCalledWith(expect.anything(), { ...MINHAS, limite: 20, deslocamento: 0 })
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
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { ...MINHAS, limite: 20, deslocamento: 20 })
    expect(h.itens.value.map((c) => c.id)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1))
    expect(h.temMais.value).toBe(true)
  })

  it('carregar reinicia a lista', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce(pagina(100, 2))
    const h = useHistorico()
    await h.carregar()
    await h.carregar()
    expect(h.itens.value.map((c) => c.id)).toEqual([100, 101])
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { ...MINHAS, limite: 20, deslocamento: 0 })
  })

  it('filtrarPorLoja reinicia com lojaId e null remove o filtro', async () => {
    const h = useHistorico()
    await h.filtrarPorLoja(3)
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { lojaId: 3, ...MINHAS, limite: 20, deslocamento: 0 })
    await h.filtrarPorLoja(null)
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { ...MINHAS, limite: 20, deslocamento: 0 })
  })

  it('carregarMais mantém o filtro de loja', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce([])
    const h = useHistorico()
    await h.filtrarPorLoja(3)
    await h.carregarMais()
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { lojaId: 3, ...MINHAS, limite: 20, deslocamento: 20 })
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

  it('verEquipe(true) traz as coletas de todos, mantendo a loja; false volta às próprias', async () => {
    const h = useHistorico()
    await h.filtrarPorLoja(3)
    await h.verEquipe(true)
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { origem: 'manual', lojaId: 3, limite: 20, deslocamento: 0 })
    await h.verEquipe(false)
    expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { ...MINHAS, lojaId: 3, limite: 20, deslocamento: 0 })
  })

  describe('excluir', () => {
    it('tira a coleta da lista, e a próxima página considera a que saiu', async () => {
      vi.mocked(servico.excluirColeta).mockReset().mockResolvedValue(undefined)
      vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20))
      const h = useHistorico()
      await h.carregar()

      const promessa = h.excluir(2)
      expect(h.ocupado.value).toBe(true)
      expect(await promessa).toBe(true)

      expect(servico.excluirColeta).toHaveBeenCalledWith(expect.anything(), 2)
      expect(h.itens.value.map((c) => c.id)).not.toContain(2)
      expect(h.ocupado.value).toBe(false)
      await h.carregarMais()
      expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { ...MINHAS, limite: 20, deslocamento: 19 })
    })

    it('falha mantém a coleta e mostra o motivo', async () => {
      vi.mocked(servico.excluirColeta).mockReset().mockRejectedValue({ status: 403, data: { erro: 'Sem permissão' } })
      vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 2))
      const h = useHistorico()
      await h.carregar()
      expect(await h.excluir(2)).toBe(false)
      expect(h.erroAcao.value).toBe('Sem permissão')
      expect(h.itens.value).toHaveLength(2)
    })
  })

  describe('irParaLoja', () => {
    const superbom = { id: 9, nome: 'SuperBom', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '' }

    beforeEach(() => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado', rede: null })
      vi.mocked(lojas.obterLoja).mockReset().mockResolvedValue(superbom)
    })

    it('na mesma loja não busca nada', async () => {
      expect(await useHistorico().irParaLoja(3)).toBe(true)
      expect(lojas.obterLoja).not.toHaveBeenCalled()
    })

    it('em outra, troca a loja atual com os dados completos dela', async () => {
      expect(await useHistorico().irParaLoja(9)).toBe(true)
      expect(useLojaAtual().loja.value).toEqual({ id: 9, nome: 'SuperBom', rede: null, propria: true })
    })

    it('se falhar, a loja atual não muda', async () => {
      vi.mocked(lojas.obterLoja).mockRejectedValue(new TypeError('x'))
      const h = useHistorico()
      expect(await h.irParaLoja(9)).toBe(false)
      expect(h.erroAcao.value).toContain('Sem conexão com o servidor')
      expect(useLojaAtual().loja.value?.id).toBe(3)
    })
  })
})
