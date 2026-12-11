import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as produtos from '~/servicos/produtos'
import type { ConsultaPreco } from '~/types/api'

vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
  consultarPrecoPorEan: vi.fn(),
}))

const EAN = '7891000100103'
const OUTRO_EAN = '7891000315507'
const leite = { id: 7, ean: EAN, ncm: null, nome: 'Leite', marca: 'X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const arroz = { ...leite, id: 8, ean: OUTRO_EAN, nome: 'Arroz' }
const preco = { lojaId: 1, lojaNome: 'A', lojaRede: null, preco: '5.00', emPromocao: false, coletadoEm: '2026-12-01T10:00:00.000Z' }
const consultaLeite: ConsultaPreco = { produto: leite, precos: [preco] }
const erroHttp = (status: number) => ({ status, data: { erro: 'x' } })

describe('useConsultaPreco', () => {
  beforeEach(() => {
    vi.mocked(produtos.consultarPrecoPorEan).mockReset().mockResolvedValue(consultaLeite)
  })

  it('começa na etapa inicial, sem produto, preços nem erros', () => {
    const c = useConsultaPreco()
    expect(c.etapa.value).toBe('inicial')
    expect(c.produto.value).toBeNull()
    expect(c.precos.value).toEqual([])
    expect(c.erroEan.value).toBe('')
    expect(c.mensagemErro.value).toBe('')
  })

  it('EAN inválido grava o erro do campo e não chama a API', async () => {
    const c = useConsultaPreco()
    await c.consultar('123')
    expect(c.erroEan.value).toBe('Código de barras inválido')
    expect(c.etapa.value).toBe('inicial')
    expect(produtos.consultarPrecoPorEan).not.toHaveBeenCalled()
  })

  it('aplica trim e passa por buscando', async () => {
    const c = useConsultaPreco()
    const promessa = c.consultar(` ${EAN} `)
    expect(c.etapa.value).toBe('buscando')
    await promessa
    expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
    expect(c.ean.value).toBe(EAN)
  })

  it('200 vai para encontrado com o produto e os preços', async () => {
    const c = useConsultaPreco()
    await c.consultar(EAN)
    expect(c.etapa.value).toBe('encontrado')
    expect(c.produto.value).toEqual(leite)
    expect(c.precos.value).toEqual([preco])
  })

  it('404 vai para nao_cadastrado e guarda o EAN', async () => {
    vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(erroHttp(404))
    const c = useConsultaPreco()
    await c.consultar(EAN)
    expect(c.etapa.value).toBe('nao_cadastrado')
    expect(c.produto.value).toBeNull()
    expect(c.ean.value).toBe(EAN)
    expect(c.mensagemErro.value).toBe('')
  })

  it('outro erro grava a mensagem e volta a inicial', async () => {
    vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(new TypeError('Failed to fetch'))
    const c = useConsultaPreco()
    await c.consultar(EAN)
    expect(c.etapa.value).toBe('inicial')
    expect(c.mensagemErro.value).toContain('Sem conexão com o servidor')
  })

  it('um código inválido depois de uma consulta apaga o resultado anterior', async () => {
    const c = useConsultaPreco()
    await c.consultar(EAN)
    await c.consultar('123')
    expect(c.etapa.value).toBe('inicial')
    expect(c.produto.value).toBeNull()
    expect(c.precos.value).toEqual([])
  })

  it('uma nova consulta limpa os erros anteriores', async () => {
    const c = useConsultaPreco()
    await c.consultar('123')
    vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await c.consultar(EAN)
    await c.consultar(EAN)
    expect(c.erroEan.value).toBe('')
    expect(c.mensagemErro.value).toBe('')
  })

  it('bipando dois códigos seguidos, só a resposta do último vale', async () => {
    let responderPrimeiro: (valor: ConsultaPreco) => void = () => {}
    vi.mocked(produtos.consultarPrecoPorEan)
      .mockImplementationOnce(() => new Promise((resolver) => (responderPrimeiro = resolver)))
      .mockResolvedValueOnce({ produto: arroz, precos: [] })
    const c = useConsultaPreco()

    const primeira = c.consultar(EAN)
    await c.consultar(OUTRO_EAN)
    responderPrimeiro(consultaLeite)
    await primeira

    expect(c.produto.value).toEqual(arroz)
    expect(c.ean.value).toBe(OUTRO_EAN)
    expect(c.etapa.value).toBe('encontrado')
  })

  it('reiniciar volta ao início', async () => {
    const c = useConsultaPreco()
    await c.consultar(EAN)
    c.reiniciar()
    expect(c.etapa.value).toBe('inicial')
    expect(c.ean.value).toBe('')
    expect(c.produto.value).toBeNull()
    expect(c.precos.value).toEqual([])
  })

  it('reiniciar durante a consulta descarta a resposta que chegar depois', async () => {
    let responder: (valor: ConsultaPreco) => void = () => {}
    vi.mocked(produtos.consultarPrecoPorEan).mockImplementationOnce(() => new Promise((resolver) => (responder = resolver)))
    const c = useConsultaPreco()

    const consulta = c.consultar(EAN)
    c.reiniciar()
    responder(consultaLeite)
    await consulta

    expect(c.etapa.value).toBe('inicial')
    expect(c.produto.value).toBeNull()
  })
})
