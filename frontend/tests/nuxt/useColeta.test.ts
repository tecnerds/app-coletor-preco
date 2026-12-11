import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as produtos from '~/servicos/produtos'
import * as coletas from '~/servicos/coletas'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))
vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn() }))

const EAN = '7891000100103'
const produto = { id: 7, ean: EAN, ncm: null, nome: 'Leite', marca: 'Marca', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const erroHttp = (status: number, data: unknown = { erro: 'x' }) => ({ status, data })

describe('useColeta', () => {
  beforeEach(() => {
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(produtos.criarProduto).mockReset().mockResolvedValue(produto)
    vi.mocked(coletas.criarColeta).mockReset().mockResolvedValue({} as never)
    useLojaAtual().definir({ id: 3, nome: 'Mercado A', rede: null })
  })

  it('começa na etapa inicial, sem produto nem erros', () => {
    const c = useColeta()
    expect(c.etapa.value).toBe('inicial')
    expect(c.produto.value).toBeNull()
    expect(c.erros.value).toEqual({})
    expect(c.mensagemErro.value).toBe('')
  })

  describe('buscarPorEan', () => {
    it('EAN inválido grava o erro e não chama a API', async () => {
      const c = useColeta()
      await c.buscarPorEan('123')
      expect(c.erros.value.ean).toBe('Código de barras inválido')
      expect(c.etapa.value).toBe('inicial')
      expect(produtos.buscarProdutoPorEan).not.toHaveBeenCalled()
    })

    it('aplica trim e passa por buscando', async () => {
      const c = useColeta()
      const promessa = c.buscarPorEan(` ${EAN} `)
      expect(c.etapa.value).toBe('buscando')
      await promessa
      expect(produtos.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(c.ean.value).toBe(EAN)
    })

    it('200 vai para produto_encontrado', async () => {
      const c = useColeta()
      await c.buscarPorEan(EAN)
      expect(c.etapa.value).toBe('produto_encontrado')
      expect(c.produto.value).toEqual(produto)
    })

    it('404 vai para produto_novo', async () => {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValue(erroHttp(404))
      const c = useColeta()
      await c.buscarPorEan(EAN)
      expect(c.etapa.value).toBe('produto_novo')
      expect(c.produto.value).toBeNull()
      expect(c.ean.value).toBe(EAN)
    })

    it('outro erro grava a mensagem e volta a inicial', async () => {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValue(new TypeError('Failed to fetch'))
      const c = useColeta()
      await c.buscarPorEan(EAN)
      expect(c.etapa.value).toBe('inicial')
      expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
    })

    it('uma nova busca limpa os erros anteriores', async () => {
      const c = useColeta()
      await c.buscarPorEan('123')
      await c.buscarPorEan(EAN)
      expect(c.erros.value).toEqual({})
    })
  })

  describe('cadastrarProduto', () => {
    async function emProdutoNovo() {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValueOnce(erroHttp(404))
      const c = useColeta()
      await c.buscarPorEan(EAN)
      return c
    }

    it('cria com o EAN e vai para produto_encontrado', async () => {
      const c = await emProdutoNovo()
      await c.cadastrarProduto({ nome: 'Leite', marca: 'Marca', unidade: 'L' })
      expect(produtos.criarProduto).toHaveBeenCalledWith(expect.anything(), {
        ean: EAN,
        nome: 'Leite',
        marca: 'Marca',
        unidade: 'L',
      })
      expect(c.etapa.value).toBe('produto_encontrado')
      expect(c.produto.value).toEqual(produto)
    })

    it('409 busca de novo pelo EAN e segue para produto_encontrado', async () => {
      const c = await emProdutoNovo()
      vi.mocked(produtos.criarProduto).mockRejectedValue(erroHttp(409))
      await c.cadastrarProduto({ nome: 'Leite', marca: null, unidade: null })
      expect(produtos.buscarProdutoPorEan).toHaveBeenCalledTimes(2)
      expect(c.etapa.value).toBe('produto_encontrado')
      expect(c.produto.value).toEqual(produto)
    })

    it('422 preenche os erros por campo e permanece em produto_novo', async () => {
      const c = await emProdutoNovo()
      vi.mocked(produtos.criarProduto).mockRejectedValue(
        erroHttp(422, { erro: 'Dados inválidos', detalhes: [{ campo: 'nome', mensagem: 'Nome obrigatório' }] }),
      )
      await c.cadastrarProduto({ nome: '', marca: null, unidade: null })
      expect(c.erros.value).toEqual({ nome: 'Nome obrigatório' })
      expect(c.etapa.value).toBe('produto_novo')
    })

    it('erro sem campos grava a mensagem e permanece em produto_novo', async () => {
      const c = await emProdutoNovo()
      vi.mocked(produtos.criarProduto).mockRejectedValue(new TypeError('Failed to fetch'))
      await c.cadastrarProduto({ nome: 'x', marca: null, unidade: null })
      expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
      expect(c.etapa.value).toBe('produto_novo')
    })
  })

  describe('salvarPreco', () => {
    async function emProdutoEncontrado() {
      const c = useColeta()
      await c.buscarPorEan(EAN)
      return c
    }

    it('preço inválido grava o erro e não chama a API', async () => {
      const c = await emProdutoEncontrado()
      expect(await c.salvarPreco({ preco: 'abc', emPromocao: false })).toBe(false)
      expect(c.erros.value.preco).toBe('Preço inválido')
      expect(coletas.criarColeta).not.toHaveBeenCalled()
      expect(c.etapa.value).toBe('produto_encontrado')
    })

    it('envia a coleta normalizada, sem coletadoEm, passando por salvando', async () => {
      const c = await emProdutoEncontrado()
      const promessa = c.salvarPreco({ preco: '12,9', emPromocao: true })
      expect(c.etapa.value).toBe('salvando')
      expect(await promessa).toBe(true)
      expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), {
        produtoId: 7,
        lojaId: 3,
        preco: '12.90',
        emPromocao: true,
      })
    })

    it('sucesso reinicia mas mantém a loja', async () => {
      const c = await emProdutoEncontrado()
      await c.salvarPreco({ preco: '5', emPromocao: false })
      expect(c.etapa.value).toBe('inicial')
      expect(c.produto.value).toBeNull()
      expect(c.ean.value).toBe('')
      expect(useLojaAtual().loja.value?.id).toBe(3)
    })

    it('erro devolve false, grava a mensagem e volta a produto_encontrado', async () => {
      const c = await emProdutoEncontrado()
      vi.mocked(coletas.criarColeta).mockRejectedValue(new TypeError('Failed to fetch'))
      expect(await c.salvarPreco({ preco: '5', emPromocao: false })).toBe(false)
      expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
      expect(c.etapa.value).toBe('produto_encontrado')
      expect(c.produto.value).toEqual(produto)
    })

    it('422 com campos preenche os erros por campo', async () => {
      const c = await emProdutoEncontrado()
      vi.mocked(coletas.criarColeta).mockRejectedValue(
        erroHttp(422, { erro: 'Dados inválidos', detalhes: [{ campo: 'preco', mensagem: 'Preço inválido' }] }),
      )
      expect(await c.salvarPreco({ preco: '5', emPromocao: false })).toBe(false)
      expect(c.erros.value).toEqual({ preco: 'Preço inválido' })
    })

    it('sem loja atual devolve false com mensagem e não chama a API', async () => {
      const c = await emProdutoEncontrado()
      useLojaAtual().limpar()
      expect(await c.salvarPreco({ preco: '5', emPromocao: false })).toBe(false)
      expect(c.mensagemErro.value).toBe('Escolha a loja antes de salvar o preço')
      expect(coletas.criarColeta).not.toHaveBeenCalled()
    })
  })

  it('reiniciar volta a inicial, limpa tudo e mantém a loja', async () => {
    const c = useColeta()
    await c.buscarPorEan(EAN)
    c.reiniciar()
    expect(c.etapa.value).toBe('inicial')
    expect(c.produto.value).toBeNull()
    expect(c.ean.value).toBe('')
    expect(c.erros.value).toEqual({})
    expect(c.mensagemErro.value).toBe('')
    expect(useLojaAtual().loja.value?.id).toBe(3)
  })
})
