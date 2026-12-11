import { beforeEach, describe, expect, it, vi } from 'vitest'
import { registrarAjuste, registrarEntrada, registrarInventario } from '../../app/servicos/movimentos'
import { importarVendas, listarImportacoes, previaImportacao } from '../../app/servicos/importacao'

const api = vi.fn()
const clienteApi = api as never

beforeEach(() => {
  api.mockReset()
  api.mockResolvedValue('resposta')
})

describe('serviço de movimentos', () => {
  it('registrarEntrada faz POST .../estoque/entradas', async () => {
    const dados = { produtoId: 7, quantidade: '2.000' }
    await registrarEntrada(clienteApi, 3, dados)
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque/entradas', { method: 'POST', body: dados })
  })
  it('registrarInventario faz POST .../estoque/inventario', async () => {
    const dados = { produtoId: 7, quantidadeContada: '0.000' }
    await registrarInventario(clienteApi, 3, dados)
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque/inventario', { method: 'POST', body: dados })
  })
  it('registrarAjuste faz POST .../estoque/ajustes', async () => {
    const dados = { produtoId: 7, quantidade: '-1.000', motivo: 'quebra' }
    await registrarAjuste(clienteApi, 3, dados)
    expect(api).toHaveBeenCalledWith('/lojas/3/estoque/ajustes', { method: 'POST', body: dados })
  })
})

describe('serviço de importação', () => {
  const arquivo = { produtos: [], vendas: [] }
  it('previaImportacao faz POST /lojas/:id/importacoes/previa', async () => {
    await previaImportacao(clienteApi, 3, arquivo)
    expect(api).toHaveBeenCalledWith('/lojas/3/importacoes/previa', { method: 'POST', body: arquivo })
  })
  it('importarVendas faz POST /lojas/:id/importacoes', async () => {
    await importarVendas(clienteApi, 3, arquivo)
    expect(api).toHaveBeenCalledWith('/lojas/3/importacoes', { method: 'POST', body: arquivo })
  })
  it('listarImportacoes faz GET /lojas/:id/importacoes', async () => {
    await listarImportacoes(clienteApi, 3)
    expect(api).toHaveBeenCalledWith('/lojas/3/importacoes')
  })
})
