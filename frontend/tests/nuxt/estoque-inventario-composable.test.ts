import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as produtos from '~/servicos/produtos'
import * as movimentos from '~/servicos/movimentos'
import * as estoque from '~/servicos/estoque'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))
vi.mock('~/servicos/estoque', () => ({ obterSaldo: vi.fn() }))
vi.mock('~/servicos/movimentos', () => ({
  registrarEntrada: vi.fn(),
  registrarInventario: vi.fn(),
  registrarAjuste: vi.fn(),
}))

const EAN = '7891000100103'
const produto = { id: 7, ean: EAN, nome: 'Leite', marca: null, ncm: null, unidade: 'UN', criadoEm: '2026-01-01T00:00:00.000Z' }
const saldo = {
  produtoId: 7, nome: 'Leite', ean: EAN, unidade: 'UN', codigoLoja: null,
  saldo: '4.000', ultimoMovimentoEm: null, ultimoInventarioEm: null,
}
const erroHttp = (status: number, data: unknown = { erro: 'x' }) => ({ status, data })

describe('useInventario', () => {
  beforeEach(() => {
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(produtos.buscarProdutos).mockReset().mockResolvedValue([produto])
    vi.mocked(estoque.obterSaldo).mockReset().mockResolvedValue(saldo)
    vi.mocked(movimentos.registrarInventario).mockReset().mockResolvedValue({} as never)
    useLojaAtual().definir({ id: 3, nome: 'Mercado A', rede: null })
  })

  it('começa na etapa inicial', () => {
    const i = useInventario()
    expect(i.etapa.value).toBe('inicial')
    expect(i.produto.value).toBeNull()
    expect(i.saldo.value).toBeNull()
  })

  describe('buscarPorEan', () => {
    it('EAN inválido grava erro e não chama a API', async () => {
      const i = useInventario()
      await i.buscarPorEan('123')
      expect(i.erros.value.ean).toBe('Código de barras inválido')
      expect(produtos.buscarProdutoPorEan).not.toHaveBeenCalled()
    })

    it('busca o produto e o saldo da loja atual', async () => {
      const i = useInventario()
      const promessa = i.buscarPorEan(` ${EAN} `)
      expect(i.etapa.value).toBe('buscando')
      await promessa
      expect(estoque.obterSaldo).toHaveBeenCalledWith(expect.anything(), 3, 7)
      expect(i.etapa.value).toBe('produto_encontrado')
      expect(i.produto.value).toEqual(produto)
      expect(i.saldo.value).toEqual(saldo)
    })

    it('404 do produto vira "Produto não cadastrado" e não cria produto', async () => {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValue(erroHttp(404))
      const i = useInventario()
      await i.buscarPorEan(EAN)
      expect(i.mensagemErro.value).toBe('Produto não cadastrado')
      expect(i.etapa.value).toBe('inicial')
      expect(produtos.criarProduto).not.toHaveBeenCalled()
    })

    it('422 de loja não própria vira mensagem geral e marca lojaNaoPropria', async () => {
      vi.mocked(estoque.obterSaldo).mockRejectedValue(erroHttp(422, { erro: 'Estoque só existe para loja própria' }))
      const i = useInventario()
      await i.buscarPorEan(EAN)
      expect(i.mensagemErro.value).toBe('Estoque só existe para loja própria')
      expect(i.lojaNaoPropria.value).toBe(true)
      expect(i.etapa.value).toBe('inicial')
    })
  })

  describe('buscarPorNome e selecionarProduto', () => {
    it('lista os resultados e ignora termo vazio', async () => {
      const i = useInventario()
      await i.buscarPorNome('  ')
      expect(produtos.buscarProdutos).not.toHaveBeenCalled()
      await i.buscarPorNome('leite')
      expect(produtos.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'leite')
      expect(i.resultados.value).toEqual([produto])
    })

    it('selecionarProduto carrega o saldo e limpa a lista', async () => {
      const i = useInventario()
      await i.buscarPorNome('leite')
      await i.selecionarProduto(produto)
      expect(i.etapa.value).toBe('produto_encontrado')
      expect(i.saldo.value).toEqual(saldo)
      expect(i.resultados.value).toEqual([])
    })
  })

  describe('salvarContagem', () => {
    async function comProduto() {
      const i = useInventario()
      await i.buscarPorEan(EAN)
      return i
    }

    it('quantidade inválida grava erro e não chama a API', async () => {
      const i = await comProduto()
      expect(await i.salvarContagem('abc')).toBe(false)
      expect(i.erros.value.quantidade).toBe('Quantidade inválida')
      expect(movimentos.registrarInventario).not.toHaveBeenCalled()
    })

    it('aceita zero, registra e reinicia', async () => {
      const i = await comProduto()
      const promessa = i.salvarContagem('0')
      expect(i.etapa.value).toBe('salvando')
      expect(await promessa).toBe(true)
      expect(movimentos.registrarInventario).toHaveBeenCalledWith(expect.anything(), 3, { produtoId: 7, quantidadeContada: '0.000' })
      expect(i.etapa.value).toBe('inicial')
      expect(i.produto.value).toBeNull()
    })

    it('erro de campo da API vai para erros e volta a produto_encontrado', async () => {
      vi.mocked(movimentos.registrarInventario).mockRejectedValue(
        erroHttp(400, { erro: 'x', detalhes: [{ campo: 'quantidadeContada', mensagem: 'Valor inválido' }] }),
      )
      const i = await comProduto()
      expect(await i.salvarContagem('2')).toBe(false)
      expect(i.erros.value.quantidadeContada).toBe('Valor inválido')
      expect(i.etapa.value).toBe('produto_encontrado')
    })

    it('erro geral vira mensagemErro', async () => {
      vi.mocked(movimentos.registrarInventario).mockRejectedValue(erroHttp(500))
      const i = await comProduto()
      await i.salvarContagem('2')
      expect(i.mensagemErro.value).toBe('Erro no servidor. Tente de novo.')
    })
  })

  describe('diferenca', () => {
    it('calcula em milésimos, com sinal e unidade', async () => {
      const i = useInventario()
      await i.buscarPorEan(EAN)
      expect(i.diferenca('6')).toBe('+2 un')
      expect(i.diferenca('1,5')).toBe('-2,5 un')
      expect(i.diferenca('4')).toBe('0 un')
      expect(i.diferenca('x')).toBeNull()
    })

    it('não perde precisão com decimais', async () => {
      vi.mocked(estoque.obterSaldo).mockResolvedValue({ ...saldo, unidade: 'KG', saldo: '0.100' })
      const i = useInventario()
      await i.buscarPorEan(EAN)
      expect(i.diferenca('0,3')).toBe('+0,2 kg')
    })
  })

  it('reiniciar limpa tudo', async () => {
    const i = useInventario()
    await i.buscarPorEan(EAN)
    i.reiniciar()
    expect(i.etapa.value).toBe('inicial')
    expect(i.produto.value).toBeNull()
    expect(i.saldo.value).toBeNull()
  })
})
