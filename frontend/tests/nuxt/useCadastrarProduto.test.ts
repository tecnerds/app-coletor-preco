import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as produtos from '~/servicos/produtos'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
  consultarPrecoPorEan: vi.fn(),
}))

const EAN = '7891000100103'
const produto = { id: 7, ean: EAN, ncm: null, nome: 'Leite', marca: 'Marca', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const erroHttp = (status: number, data: unknown = { erro: 'x' }) => ({ status, data })

describe('useCadastrarProduto', () => {
  beforeEach(() => {
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(produtos.criarProduto).mockReset().mockResolvedValue(produto)
  })

  it('abrir guarda o código de barras não cadastrado e limpa os erros', () => {
    const c = useCadastrarProduto()
    c.erros.value = { nome: 'x' }
    c.abrir(EAN)
    expect(c.aberto.value).toBe(true)
    expect(c.ean.value).toBe(EAN)
    expect(c.erros.value).toEqual({})
    c.fechar()
    expect(c.aberto.value).toBe(false)
  })

  it('cria o produto com o código de barras e fecha', async () => {
    const c = useCadastrarProduto()
    c.abrir(EAN)

    expect(await c.salvar({ nome: 'Leite', marca: 'Marca', unidade: 'L' })).toEqual(produto)

    expect(produtos.criarProduto).toHaveBeenCalledWith(expect.anything(), { ean: EAN, nome: 'Leite', marca: 'Marca', unidade: 'L' })
    expect(c.aberto.value).toBe(false)
  })

  it('409: outro repositor cadastrou antes, então usa o produto que já existe', async () => {
    vi.mocked(produtos.criarProduto).mockRejectedValue(erroHttp(409))
    const c = useCadastrarProduto()
    c.abrir(EAN)

    expect(await c.salvar({ nome: 'Leite', marca: null, unidade: null })).toEqual(produto)
    expect(produtos.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
  })

  it('422 preenche os erros por campo e continua aberto', async () => {
    vi.mocked(produtos.criarProduto).mockRejectedValue(
      erroHttp(422, { erro: 'Dados inválidos', detalhes: [{ campo: 'nome', mensagem: 'Nome obrigatório' }] }),
    )
    const c = useCadastrarProduto()
    c.abrir(EAN)

    expect(await c.salvar({ nome: '', marca: null, unidade: null })).toBeNull()
    expect(c.erros.value).toEqual({ nome: 'Nome obrigatório' })
    expect(c.aberto.value).toBe(true)
  })

  it('erro sem campos vira a mensagem', async () => {
    vi.mocked(produtos.criarProduto).mockRejectedValue(new TypeError('Failed to fetch'))
    const c = useCadastrarProduto()
    c.abrir(EAN)

    expect(await c.salvar({ nome: 'x', marca: null, unidade: null })).toBeNull()
    expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
    expect(c.salvando.value).toBe(false)
  })
})
