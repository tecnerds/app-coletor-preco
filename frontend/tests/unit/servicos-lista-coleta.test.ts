import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ajustarLista,
  desmarcarNaoEncontrado,
  listarAjustes,
  marcarNaoEncontrado,
  obterListaColeta,
  removerAjuste,
} from '../../servicos/lista-coleta'

const api = vi.fn()
const clienteApi = api as never

describe('serviço da lista de coleta', () => {
  beforeEach(() => {
    api.mockReset().mockResolvedValue('resposta')
  })

  it('obterListaColeta faz GET na loja', async () => {
    expect(await obterListaColeta(clienteApi, 3)).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/lojas/3/lista-coleta')
  })

  it('marcar e desmarcar não encontrado', async () => {
    await marcarNaoEncontrado(clienteApi, 3, 7)
    expect(api).toHaveBeenLastCalledWith('/lojas/3/lista-coleta/7/nao-encontrado', { method: 'PUT' })
    await desmarcarNaoEncontrado(clienteApi, 3, 7)
    expect(api).toHaveBeenLastCalledWith('/lojas/3/lista-coleta/7/nao-encontrado', { method: 'DELETE' })
  })

  it('ajustes do administrador', async () => {
    await listarAjustes(clienteApi)
    expect(api).toHaveBeenLastCalledWith('/lista-coleta/ajustes')
    await ajustarLista(clienteApi, 7, 'tirar')
    expect(api).toHaveBeenLastCalledWith('/lista-coleta/ajustes/7', { method: 'PUT', body: { tipo: 'tirar' } })
    await removerAjuste(clienteApi, 7)
    expect(api).toHaveBeenLastCalledWith('/lista-coleta/ajustes/7', { method: 'DELETE' })
  })
})
