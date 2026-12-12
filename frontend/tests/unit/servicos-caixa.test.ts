import { describe, expect, it, vi } from 'vitest'
import { obterCaixaProduto } from '../../servicos/caixa'

describe('servicos/caixa', () => {
  it('obterCaixaProduto faz GET /lojas/:id/produtos/:produtoId/caixa', async () => {
    const api = vi.fn().mockResolvedValue('resposta')
    expect(await obterCaixaProduto(api as never, 3, 7)).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/lojas/3/produtos/7/caixa')
  })
})
