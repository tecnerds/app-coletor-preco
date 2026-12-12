import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as lojas from '~/servicos/lojas'

vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

describe('useLojaPropria', () => {
  beforeEach(() => {
    vi.mocked(lojas.atualizarLoja).mockReset()
    useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: false })
  })

  it('marca a loja atual como própria (PATCH) e atualiza a loja escolhida', async () => {
    vi.mocked(lojas.atualizarLoja).mockResolvedValue({
      id: 3, nome: 'Minha Loja', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '',
    })
    const l = useLojaPropria()
    const marcando = l.marcar()
    expect(l.marcando.value).toBe(true)
    await marcando

    expect(lojas.atualizarLoja).toHaveBeenCalledWith(expect.anything(), 3, { propria: true })
    expect(useLojaAtual().ehPropria.value).toBe(true)
    expect(l.erro.value).toBe('')
    expect(l.marcando.value).toBe(false)
  })

  it('em caso de erro mantém a loja e mostra a mensagem', async () => {
    vi.mocked(lojas.atualizarLoja).mockRejectedValue(new TypeError('x'))
    const l = useLojaPropria()
    await l.marcar()
    expect(useLojaAtual().ehPropria.value).toBe(false)
    expect(l.erro.value).toContain('Sem conexão com o servidor')
  })

  it('sem loja escolhida não chama a API', async () => {
    useLojaAtual().limpar()
    await useLojaPropria().marcar()
    expect(lojas.atualizarLoja).not.toHaveBeenCalled()
  })
})
