import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as estoque from '~/servicos/estoque'
import * as lojas from '~/servicos/lojas'
import type { SaldoProduto } from '~/types/estoque'

vi.mock('~/servicos/estoque', () => ({ listarSaldos: vi.fn(), obterExtrato: vi.fn() }))
vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

const saldo = (id: number): SaldoProduto => ({
  produtoId: id,
  nome: `Produto ${id}`,
  ean: null,
  unidade: 'UN',
  codigoLoja: String(id),
  saldo: '1.000',
  ultimoMovimentoEm: null,
  ultimoInventarioEm: null,
})
const pagina = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => saldo(inicio + i))

describe('useEstoque', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: true })
    vi.mocked(estoque.listarSaldos).mockReset().mockResolvedValue([])
    vi.mocked(lojas.atualizarLoja).mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('carregar busca a primeira página da loja atual (limite 30, deslocamento 0)', async () => {
    vi.mocked(estoque.listarSaldos).mockResolvedValue(pagina(1, 3))
    const e = useEstoque()
    const promessa = e.carregar()
    expect(e.carregando.value).toBe(true)
    await promessa
    expect(e.carregando.value).toBe(false)
    expect(estoque.listarSaldos).toHaveBeenCalledWith(expect.anything(), 3, { limite: 30, deslocamento: 0 })
    expect(e.itens.value).toHaveLength(3)
    expect(e.temMais.value).toBe(false)
  })

  it('carregar mais acrescenta a próxima página, só enquanto vier página cheia', async () => {
    vi.mocked(estoque.listarSaldos).mockResolvedValueOnce(pagina(1, 30)).mockResolvedValueOnce(pagina(31, 2))
    const e = useEstoque()
    await e.carregar()
    expect(e.temMais.value).toBe(true)
    await e.carregarMais()
    expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, { limite: 30, deslocamento: 30 })
    expect(e.itens.value).toHaveLength(32)
    expect(e.temMais.value).toBe(false)
  })

  it('a busca espera 300 ms e recomeça da primeira página', async () => {
    const e = useEstoque()
    await e.carregar()
    vi.mocked(estoque.listarSaldos).mockClear()
    e.buscar('le')
    e.buscar('leite')
    await vi.advanceTimersByTimeAsync(299)
    expect(estoque.listarSaldos).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(estoque.listarSaldos).toHaveBeenCalledTimes(1)
    expect(estoque.listarSaldos).toHaveBeenCalledWith(expect.anything(), 3, { busca: 'leite', limite: 30, deslocamento: 0 })
  })

  it('filtrar por situação busca na hora e null volta a todos', async () => {
    const e = useEstoque()
    await e.filtrarPorSituacao('negativo')
    expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, { situacao: 'negativo', limite: 30, deslocamento: 0 })
    await e.filtrarPorSituacao(null)
    expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, { limite: 30, deslocamento: 0 })
  })

  it('o filtro de situação e a busca valem juntos ao carregar mais', async () => {
    vi.mocked(estoque.listarSaldos).mockResolvedValue(pagina(1, 30))
    const e = useEstoque()
    e.buscar('a')
    await vi.advanceTimersByTimeAsync(300)
    await e.filtrarPorSituacao('zerado')
    await e.carregarMais()
    expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, {
      busca: 'a',
      situacao: 'zerado',
      limite: 30,
      deslocamento: 30,
    })
  })

  it('ignora a resposta de uma requisição antiga', async () => {
    let resolverAntiga!: (v: SaldoProduto[]) => void
    vi.mocked(estoque.listarSaldos)
      .mockReturnValueOnce(new Promise((r) => (resolverAntiga = r)))
      .mockResolvedValueOnce(pagina(10, 1))
    const e = useEstoque()
    const antiga = e.carregar()
    await e.filtrarPorSituacao('negativo')
    resolverAntiga(pagina(1, 5))
    await antiga
    expect(e.itens.value.map((i) => i.produtoId)).toEqual([10])
  })

  it('mostra o erro traduzido', async () => {
    vi.mocked(estoque.listarSaldos).mockRejectedValue(new TypeError('x'))
    const e = useEstoque()
    await e.carregar()
    expect(e.erro.value).toContain('Sem conexão com o servidor')
  })

  it('sem loja atual não chama a API', async () => {
    useLojaAtual().limpar()
    await useEstoque().carregar()
    expect(estoque.listarSaldos).not.toHaveBeenCalled()
  })

  describe('marcarLojaComoPropria', () => {
    beforeEach(() => useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: false }))

    it('faz PATCH e atualiza a loja atual', async () => {
      vi.mocked(lojas.atualizarLoja).mockResolvedValue({
        id: 3, nome: 'Minha Loja', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '',
      })
      const e = useEstoque()
      await e.marcarLojaComoPropria()
      expect(lojas.atualizarLoja).toHaveBeenCalledWith(expect.anything(), 3, { propria: true })
      expect(useLojaAtual().ehPropria.value).toBe(true)
      expect(e.erro.value).toBe('')
    })

    it('em caso de erro mantém a loja e mostra a mensagem', async () => {
      vi.mocked(lojas.atualizarLoja).mockRejectedValue(new TypeError('x'))
      const e = useEstoque()
      await e.marcarLojaComoPropria()
      expect(useLojaAtual().ehPropria.value).toBe(false)
      expect(e.erro.value).toContain('Sem conexão com o servidor')
    })
  })
})
