import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type Ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import * as servico from '~/servicos/caixa'
import type { CaixaProduto } from '~/types/caixa'

vi.mock('~/servicos/caixa', () => ({ obterCaixaProduto: vi.fn() }))

const caixa: CaixaProduto = {
  ultimaVenda: { preco: '29.90', vendidoEm: '2026-11-03T18:42:00.000Z', emPromocao: false },
  vendidos7Dias: '32.000', unidade: 'UN',
  gondola: { preco: '29.90', coletadoEm: '2026-11-02T13:00:00.000Z', emPromocao: false },
  divergencia: null,
}

// Cada teste roda num escopo próprio, para os watchers de um teste não reagirem às lojas do seguinte.
let escopo = effectScope()
const usar = (produto: Ref<number | undefined>) => escopo.run(() => useCaixaProduto(produto))!

describe('useCaixaProduto', () => {
  afterEach(() => escopo.stop())
  beforeEach(() => {
    vi.mocked(servico.obterCaixaProduto).mockReset().mockResolvedValue(caixa)
    escopo = effectScope()
    useLojaAtual().definir({ id: 3, nome: 'Própria', rede: null, propria: true })
  })

  it('busca o caixa do produto na loja própria', async () => {
    const { caixa: c } = usar(ref(7))
    await flushPromises()
    expect(servico.obterCaixaProduto).toHaveBeenCalledWith(expect.anything(), 3, 7)
    expect(c.value).toEqual(caixa)
  })

  it('não chama a API em loja que não é a própria', async () => {
    useLojaAtual().definir({ id: 4, nome: 'Outra', rede: null })
    const { caixa: c } = usar(ref(7))
    await flushPromises()
    expect(servico.obterCaixaProduto).not.toHaveBeenCalled()
    expect(c.value).toBeNull()
  })

  it('não chama a API sem produto', async () => {
    usar(ref(undefined))
    await flushPromises()
    expect(servico.obterCaixaProduto).not.toHaveBeenCalled()
  })

  it('erro da API deixa o caixa nulo, sem lançar', async () => {
    vi.mocked(servico.obterCaixaProduto).mockRejectedValue({ status: 422, data: { erro: 'Caixa só existe para loja própria' } })
    const { caixa: c } = usar(ref(7))
    await flushPromises()
    expect(c.value).toBeNull()
  })

  it('busca de novo quando o produto muda, descartando o anterior', async () => {
    const produto = ref<number | undefined>(7)
    const outro = { ...caixa, vendidos7Dias: '1.000' }
    vi.mocked(servico.obterCaixaProduto).mockImplementation(async (_api, _l, id) => (id === 7 ? caixa : outro))
    const { caixa: c } = usar(produto)
    await flushPromises()
    produto.value = 8
    await flushPromises()
    expect(servico.obterCaixaProduto).toHaveBeenLastCalledWith(expect.anything(), 3, 8)
    expect(c.value).toEqual(outro)
  })

  it('busca de novo quando a loja muda; erro depois de sucesso limpa o valor', async () => {
    const { caixa: c } = usar(ref(7))
    await flushPromises()
    vi.mocked(servico.obterCaixaProduto).mockRejectedValue({ status: 404, data: { erro: 'x' } })
    useLojaAtual().definir({ id: 5, nome: 'Outra própria', rede: null, propria: true })
    await flushPromises()
    expect(servico.obterCaixaProduto).toHaveBeenLastCalledWith(expect.anything(), 5, 7)
    expect(c.value).toBeNull()
  })

  it('resposta atrasada de um produto antigo não sobrescreve a do novo', async () => {
    const produto = ref<number | undefined>(7)
    let liberar7!: (v: CaixaProduto) => void
    const outro = { ...caixa, vendidos7Dias: '1.000' }
    vi.mocked(servico.obterCaixaProduto).mockImplementation((_a, _l, id) =>
      id === 7 ? new Promise((r) => (liberar7 = r)) : Promise.resolve(outro))
    const { caixa: c } = usar(produto)
    await nextTick()
    produto.value = 8
    await flushPromises()
    liberar7(caixa)
    await flushPromises()
    expect(c.value).toEqual(outro)
  })

  it('recarregar busca de novo o mesmo produto e atualiza o valor', async () => {
    const c = usar(ref(7))
    await flushPromises()
    const novo = { ...caixa, divergencia: 'caixa_acima' as const }
    vi.mocked(servico.obterCaixaProduto).mockResolvedValue(novo)
    await c.recarregar()
    expect(servico.obterCaixaProduto).toHaveBeenCalledTimes(2)
    expect(servico.obterCaixaProduto).toHaveBeenLastCalledWith(expect.anything(), 3, 7)
    expect(c.caixa.value).toEqual(novo)
  })

  it('recarregar com erro limpa o valor velho; em loja comum não chama a API', async () => {
    const c = usar(ref(7))
    await flushPromises()
    vi.mocked(servico.obterCaixaProduto).mockRejectedValue({ status: 500, data: {} })
    await c.recarregar()
    expect(c.caixa.value).toBeNull()
    vi.mocked(servico.obterCaixaProduto).mockClear()
    useLojaAtual().definir({ id: 4, nome: 'Outra', rede: null })
    await flushPromises()
    await c.recarregar()
    expect(servico.obterCaixaProduto).not.toHaveBeenCalled()
  })
})
