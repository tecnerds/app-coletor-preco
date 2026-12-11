import { beforeEach, describe, expect, it, vi } from 'vitest'
import { atualizarLoja } from '../../app/servicos/lojas'
import { listarSaldos, obterExtrato, obterSaldo } from '../../app/servicos/estoque'

const api = vi.fn()
const clienteApi = api as never

beforeEach(() => {
  api.mockReset()
  api.mockResolvedValue('resposta')
})

describe('loja-propria: serviço de lojas', () => {
  it('atualizarLoja faz PATCH /lojas/:id com propria', async () => {
    expect(await atualizarLoja(clienteApi, 3, { propria: true })).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/lojas/3', { method: 'PATCH', body: { propria: true } })
  })
})

describe('estoque-saldos: serviço de estoque', () => {
  it('listarSaldos faz GET /lojas/:id/estoque com o filtro na query', async () => {
    await listarSaldos(clienteApi, 3, { busca: 'leite', situacao: 'negativo', limite: 30, deslocamento: 30 })
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque', {
      query: { busca: 'leite', situacao: 'negativo', limite: 30, deslocamento: 30 },
    })
  })

  it('listarSaldos não envia campos indefinidos nem busca vazia', async () => {
    await listarSaldos(clienteApi, 3, { busca: '', situacao: undefined, limite: 30 })
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque', { query: { limite: 30 } })
  })
})

describe('estoque-extrato: serviço de estoque', () => {
  it('obterSaldo faz GET /lojas/:id/estoque/:produtoId', async () => {
    await obterSaldo(clienteApi, 3, 7)
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque/7')
  })

  it('obterExtrato faz GET /lojas/:id/estoque/:produtoId/movimentos', async () => {
    await obterExtrato(clienteApi, 3, 7, { limite: 30, deslocamento: 0 })
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque/7/movimentos', { query: { limite: 30, deslocamento: 0 } })
  })
})
