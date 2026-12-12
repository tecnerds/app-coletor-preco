import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as coletas from '~/servicos/coletas'

vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn() }))

const LOJA = { id: 3, nome: 'Mercado A', rede: 'Rede X' }
const erroHttp = (status: number, data: unknown = { erro: 'x' }) => ({ status, data })
const coleta = {
  id: 40,
  produtoId: 7,
  lojaId: 3,
  preco: '12.90',
  emPromocao: true,
  coletadoEm: '2026-12-11T15:00:00.000Z',
  coletadoPor: 1,
  criadoEm: '2026-12-11T15:00:00.000Z',
}

describe('useRegistrarPreco', () => {
  beforeEach(() => {
    vi.mocked(coletas.criarColeta).mockReset().mockResolvedValue(coleta)
    useLojaAtual().definir(LOJA)
  })

  it('abrir mostra o formulário limpo; fechar esconde', () => {
    const r = useRegistrarPreco()
    r.erros.value = { preco: 'x' }
    r.mensagemErro.value = 'y'

    r.abrir()
    expect(r.aberto.value).toBe(true)
    expect(r.erros.value).toEqual({})
    expect(r.mensagemErro.value).toBe('')

    r.fechar()
    expect(r.aberto.value).toBe(false)
  })

  it('salva o preço normalizado do produto na loja atual e devolve o último preço da loja', async () => {
    const r = useRegistrarPreco()
    r.abrir()

    const promessa = r.salvar(7, { preco: '12,9', emPromocao: true })
    expect(r.salvando.value).toBe(true)
    const ultimo = await promessa

    expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), {
      produtoId: 7,
      lojaId: 3,
      preco: '12.90',
      emPromocao: true,
    })
    expect(ultimo).toEqual({
      lojaId: 3,
      lojaNome: 'Mercado A',
      lojaRede: 'Rede X',
      preco: '12.90',
      emPromocao: true,
      coletadoEm: '2026-12-11T15:00:00.000Z',
    })
    expect(r.aberto.value).toBe(false)
    expect(r.salvando.value).toBe(false)
  })

  it('preço inválido avisa no campo e não chama a API', async () => {
    const r = useRegistrarPreco()
    r.abrir()
    expect(await r.salvar(7, { preco: 'abc', emPromocao: false })).toBeNull()
    expect(r.erros.value.preco).toBe('Preço inválido')
    expect(coletas.criarColeta).not.toHaveBeenCalled()
    expect(r.aberto.value).toBe(true)
  })

  it('sem loja atual avisa e não chama a API', async () => {
    useLojaAtual().limpar()
    const r = useRegistrarPreco()
    expect(await r.salvar(7, { preco: '5', emPromocao: false })).toBeNull()
    expect(r.mensagemErro.value).toBe('Escolha a loja antes de salvar o preço')
    expect(coletas.criarColeta).not.toHaveBeenCalled()
  })

  it('erro de rede fica na mensagem e o formulário continua aberto', async () => {
    vi.mocked(coletas.criarColeta).mockRejectedValue(new TypeError('Failed to fetch'))
    const r = useRegistrarPreco()
    r.abrir()
    expect(await r.salvar(7, { preco: '5', emPromocao: false })).toBeNull()
    expect(r.mensagemErro.value).toContain('Sem conexão com o servidor')
    expect(r.aberto.value).toBe(true)
    expect(r.salvando.value).toBe(false)
  })

  it('422 com campos preenche os erros por campo', async () => {
    vi.mocked(coletas.criarColeta).mockRejectedValue(
      erroHttp(422, { erro: 'Dados inválidos', detalhes: [{ campo: 'preco', mensagem: 'Preço inválido' }] }),
    )
    const r = useRegistrarPreco()
    expect(await r.salvar(7, { preco: '5', emPromocao: false })).toBeNull()
    expect(r.erros.value).toEqual({ preco: 'Preço inválido' })
  })
})
