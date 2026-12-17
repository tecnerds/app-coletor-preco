import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as coletas from '~/servicos/coletas'

vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn(), excluirColeta: vi.fn() }))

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
  origem: 'manual' as const,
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

  describe('preço fora do normal', () => {
    const referencia = {
      lojaId: 3,
      lojaNome: 'Mercado A',
      lojaRede: null,
      preco: '18.99',
      emPromocao: false,
      coletadoEm: '2026-12-08T15:00:00.000Z',
    }
    const suspeito = erroHttp(409, { erro: 'Preço muito diferente', codigo: 'preco_suspeito', referencia })

    it('pede confirmação em vez de salvar, com o preço e a referência', async () => {
      vi.mocked(coletas.criarColeta).mockRejectedValue(suspeito)
      const r = useRegistrarPreco()
      r.abrir()

      expect(await r.salvar(7, { preco: '15.000,00', emPromocao: false })).toBeNull()

      expect(r.confirmacao.value).toEqual({ preco: '15000.00', referencia })
      expect(r.mensagemErro.value).toBe('')
      expect(r.aberto.value).toBe(true)
      expect(r.salvando.value).toBe(false)
    })

    it('confirmar reenvia o mesmo preço com confirmado: true e fecha', async () => {
      vi.mocked(coletas.criarColeta).mockRejectedValueOnce(suspeito)
      const r = useRegistrarPreco()
      r.abrir()
      await r.salvar(7, { preco: '12,90', emPromocao: true })

      const ultimo = await r.confirmar()

      expect(coletas.criarColeta).toHaveBeenLastCalledWith(expect.anything(), {
        produtoId: 7,
        lojaId: 3,
        preco: '12.90',
        emPromocao: true,
        confirmado: true,
      })
      expect(ultimo).toMatchObject({ lojaId: 3, preco: '12.90' })
      expect(r.confirmacao.value).toBeNull()
      expect(r.aberto.value).toBe(false)
    })

    it('a loja trocada no meio não muda o destino do preço confirmado', async () => {
      vi.mocked(coletas.criarColeta).mockRejectedValueOnce(suspeito)
      const r = useRegistrarPreco()
      await r.salvar(7, { preco: '12,90', emPromocao: false })
      useLojaAtual().definir({ id: 9, nome: 'Outra', rede: null })

      await r.confirmar()

      expect(coletas.criarColeta).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ lojaId: 3 }))
    })

    it('erro ao confirmar aparece na mensagem e mantém a confirmação, para tentar de novo', async () => {
      vi.mocked(coletas.criarColeta).mockRejectedValueOnce(suspeito).mockRejectedValueOnce(new TypeError('Failed to fetch'))
      const r = useRegistrarPreco()
      r.abrir()
      await r.salvar(7, { preco: '12,90', emPromocao: false })

      expect(await r.confirmar()).toBeNull()
      expect(r.mensagemErro.value).toContain('Sem conexão com o servidor')
      expect(r.confirmacao.value).not.toBeNull()
      expect(r.aberto.value).toBe(true)
    })

    it('corrigir volta ao formulário; abrir de novo começa limpo', async () => {
      vi.mocked(coletas.criarColeta).mockRejectedValue(suspeito)
      const r = useRegistrarPreco()
      await r.salvar(7, { preco: '12,90', emPromocao: false })
      r.corrigir()
      expect(r.confirmacao.value).toBeNull()

      await r.salvar(7, { preco: '12,90', emPromocao: false })
      r.abrir()
      expect(r.confirmacao.value).toBeNull()
    })
  })

  describe('desfazer o preço que acabou de salvar', () => {
    beforeEach(() => {
      vi.mocked(coletas.excluirColeta).mockReset().mockResolvedValue(undefined)
    })

    it('exclui a coleta salva', async () => {
      const r = useRegistrarPreco()
      await r.salvar(7, { preco: '12,90', emPromocao: false })

      const promessa = r.desfazer()
      expect(r.desfazendo.value).toBe(true)
      expect(await promessa).toBe(true)

      expect(coletas.excluirColeta).toHaveBeenCalledWith(expect.anything(), 40)
      expect(r.desfazendo.value).toBe(false)
    })

    it('só desfaz uma vez, e nada antes de salvar', async () => {
      const r = useRegistrarPreco()
      expect(await r.desfazer()).toBe(false)
      await r.salvar(7, { preco: '12,90', emPromocao: false })
      await r.desfazer()
      expect(await r.desfazer()).toBe(false)
      expect(coletas.excluirColeta).toHaveBeenCalledOnce()
    })

    it('se falhar, dá o motivo e pode tentar de novo', async () => {
      vi.mocked(coletas.excluirColeta).mockRejectedValueOnce(new TypeError('x'))
      const r = useRegistrarPreco()
      await r.salvar(7, { preco: '12,90', emPromocao: false })
      expect(await r.desfazer()).toBe(false)
      expect(r.erroDesfazer.value).toContain('Sem conexão com o servidor')
      expect(await r.desfazer()).toBe(true)
    })
  })
})
