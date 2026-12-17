import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as servico from '~/servicos/lista-coleta'
import type { ItemListaColeta, ListaColeta } from '~/types/api'

vi.mock('~/servicos/lista-coleta', () => ({
  obterListaColeta: vi.fn(),
  marcarNaoEncontrado: vi.fn(),
  desmarcarNaoEncontrado: vi.fn(),
}))

const item = (id: number, situacao: ItemListaColeta['situacao']): ItemListaColeta => ({
  produto: { id, ean: null, ncm: null, nome: `Produto ${id}`, marca: null, unidade: 'UN', criadoEm: '' },
  codigo: null,
  preco: null,
  emPromocao: false,
  coletadoEm: null,
  imagem: null,
  origem: null,
  situacao,
})
const lista: ListaColeta = {
  itens: [item(1, 'pendente'), item(2, 'pendente'), item(3, 'nao_encontrado'), item(4, 'em_dia')],
  resumo: { total: 4, emDia: 1, naoEncontrados: 1, pendentes: 2 },
}
const ids = (itens: ItemListaColeta[]) => itens.map((i) => i.produto.id)

describe('useListaColeta', () => {
  beforeEach(() => {
    useLojaAtual().definir({ id: 3, nome: 'SuperBom', rede: null })
    vi.mocked(servico.obterListaColeta).mockReset().mockResolvedValue(lista)
    vi.mocked(servico.marcarNaoEncontrado).mockReset().mockResolvedValue(undefined)
    vi.mocked(servico.desmarcarNaoEncontrado).mockReset().mockResolvedValue(undefined)
  })

  it('carrega a lista da loja atual e começa pelos pendentes; o filtro mostra os outros', async () => {
    const l = useListaColeta()
    expect(l.carregada.value).toBe(false)
    await l.carregar()
    expect(servico.obterListaColeta).toHaveBeenCalledWith(expect.anything(), 3)
    expect(l.carregada.value).toBe(true)
    expect(l.resumo.value).toEqual(lista.resumo)
    expect(ids(l.visiveis.value)).toEqual([1, 2])
    l.filtro.value = 'em_dia'
    expect(ids(l.visiveis.value)).toEqual([4])
    l.filtro.value = 'nao_encontrado'
    expect(ids(l.visiveis.value)).toEqual([3])
  })

  it('se falhar, diz o motivo e mantém o que já estava na tela', async () => {
    const l = useListaColeta()
    await l.carregar()
    vi.mocked(servico.obterListaColeta).mockRejectedValueOnce(new Error('rede'))
    await l.carregar()
    expect(l.erro.value).toContain('Sem conexão')
    expect(l.itens.value).toHaveLength(4)
    await l.carregar()
    expect(l.erro.value).toBe('')
  })

  it('só vale a resposta do último pedido', async () => {
    let responder!: (l: ListaColeta) => void
    vi.mocked(servico.obterListaColeta).mockReturnValueOnce(new Promise((r) => (responder = r)))
    const l = useListaColeta()
    const antigo = l.carregar()
    await l.carregar()
    responder({ itens: [], resumo: { total: 0, emDia: 0, naoEncontrados: 0, pendentes: 0 } })
    await antigo
    expect(l.itens.value).toHaveLength(4)
    expect(l.carregando.value).toBe(false)
  })

  it('marcar e desfazer "não achei" gravam e buscam a lista de novo', async () => {
    const l = useListaColeta()
    expect(await l.marcarNaoEncontrado(1)).toBe(true)
    expect(servico.marcarNaoEncontrado).toHaveBeenCalledWith(expect.anything(), 3, 1)
    expect(await l.desmarcarNaoEncontrado(1)).toBe(true)
    expect(servico.desmarcarNaoEncontrado).toHaveBeenCalledWith(expect.anything(), 3, 1)
    expect(servico.obterListaColeta).toHaveBeenCalledTimes(2)
  })

  it('"não achei" que falha devolve false com o motivo', async () => {
    vi.mocked(servico.marcarNaoEncontrado).mockRejectedValue({ status: 404, data: { erro: 'Produto não encontrado' } })
    const l = useListaColeta()
    expect(await l.marcarNaoEncontrado(1)).toBe(false)
    expect(l.erroAcao.value).toBe('Produto não encontrado')
    expect(l.ocupado.value).toBe(false)
    expect(servico.obterListaColeta).not.toHaveBeenCalled()
  })
})
