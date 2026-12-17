import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import * as coletas from '~/servicos/coletas'
import * as produtos from '~/servicos/produtos'
import type { Coleta, ItemListaColeta, UltimoPreco } from '~/types/api'

vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), excluirColeta: vi.fn() }))
vi.mock('~/servicos/produtos', () => ({ consultarPrecoPorEan: vi.fn(), criarProduto: vi.fn(), buscarProdutoPorEan: vi.fn() }))

const EAN_CAFE = '7891000100103'
const EAN_COCA = '7894900701517'
const LOJA = { id: 3, nome: 'SuperBom', rede: null }
const produto = (id: number, nome: string, ean: string | null) => ({ id, ean, ncm: null, nome, marca: null, unidade: 'UN', criadoEm: '' })
const cafe: ItemListaColeta = {
  produto: produto(7, 'CAFE', EAN_CAFE),
  codigo: null,
  preco: '18.99',
  emPromocao: true,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  imagem: null,
  origem: 'manual',
  situacao: 'pendente',
}
const ultimo = (lojaId: number, preco: string): UltimoPreco => ({
  lojaId,
  lojaNome: `Loja ${lojaId}`,
  lojaRede: null,
  preco,
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
})
const coleta: Coleta = {
  id: 40,
  produtoId: 7,
  lojaId: 3,
  preco: '18.99',
  emPromocao: true,
  coletadoEm: '2026-12-17T10:00:00.000Z',
  coletadoPor: 1,
  origem: 'manual',
  criadoEm: '',
}
const iniciar = (itens: ItemListaColeta[] = [cafe]) => useColetaContinua(ref(itens))

describe('useColetaContinua', () => {
  beforeEach(() => {
    useLojaAtual().definir(LOJA)
    vi.mocked(coletas.criarColeta).mockReset().mockResolvedValue(coleta)
    vi.mocked(produtos.criarProduto).mockReset()
    vi.mocked(produtos.consultarPrecoPorEan)
      .mockReset()
      .mockResolvedValue({ produto: produto(8, 'COCA', EAN_COCA), precos: [ultimo(5, '10.99'), ultimo(3, '11.99')] })
  })

  it('tocar num item abre o registro dele com o último preço da loja, sem abrir a câmera depois', async () => {
    const c = iniciar()
    c.abrirItem(cafe)
    expect(c.registro.aberto.value).toBe(true)
    expect(c.emColeta.value).toEqual({
      id: 7,
      nome: 'CAFE',
      item: cafe,
      ultimo: { lojaId: 3, lojaNome: 'SuperBom', lojaRede: null, preco: '18.99', emPromocao: true, coletadoEm: cafe.coletadoEm },
    })
    expect(await c.salvar({ preco: '18.99', emPromocao: true })).toMatchObject({ preco: '18.99' })
    expect(c.leitorAberto.value).toBe(false)
  })

  it('item ainda sem preço nesta loja abre sem o último preço', () => {
    const c = iniciar()
    c.abrirItem({ ...cafe, preco: null, coletadoEm: null, origem: null })
    expect(c.emColeta.value!.ultimo).toBeNull()
  })

  it('escanear um produto da lista abre o registro na hora, sem consultar a API', async () => {
    const c = iniciar()
    c.escanear()
    expect(c.leitorAberto.value).toBe(true)
    await c.lerCodigo(EAN_CAFE)
    expect(produtos.consultarPrecoPorEan).not.toHaveBeenCalled()
    expect(c.emColeta.value).toMatchObject({ id: 7, ultimo: { preco: '18.99' } })
    expect(c.leitorAberto.value).toBe(false)
  })

  it('produto fora da lista também é coletado, com o último preço desta loja', async () => {
    const c = iniciar()
    c.escanear()
    const lendo = c.lerCodigo(EAN_COCA)
    expect(c.leitura.value).toBe('consultando')
    await lendo
    expect(c.emColeta.value).toEqual({ id: 8, nome: 'COCA', item: null, ultimo: ultimo(3, '11.99') })
    expect(c.registro.aberto.value).toBe(true)
  })

  it('depois de salvar, a câmera reabre e ignora o código que acabou de ler', async () => {
    const c = iniciar()
    c.escanear()
    expect(c.ultimoCodigo.value).toBe('')
    await c.lerCodigo(EAN_CAFE)
    await c.salvar({ preco: '18.99', emPromocao: false })
    expect(c.leitorAberto.value).toBe(true)
    expect(c.leitura.value).toBe('lendo')
    expect(c.ultimoCodigo.value).toBe(EAN_CAFE)
  })

  it('fechar o registro sem salvar também volta para a câmera; só fechar a câmera encerra', async () => {
    const c = iniciar()
    c.escanear()
    await c.lerCodigo(EAN_CAFE)
    c.registro.fechar()
    expect(c.leitorAberto.value).toBe(true)

    c.leitorAberto.value = false
    expect(c.leitorAberto.value).toBe(false)
    c.abrirItem(cafe)
    c.registro.fechar()
    expect(c.leitorAberto.value).toBe(false)
  })

  it('recomeçar a escanear esquece o último código', async () => {
    const c = iniciar()
    c.escanear()
    await c.lerCodigo(EAN_CAFE)
    c.registro.fechar()
    c.leitorAberto.value = false
    c.escanear()
    expect(c.ultimoCodigo.value).toBe('')
  })

  it('preço suspeito espera a confirmação com a câmera fechada', async () => {
    vi.mocked(coletas.criarColeta).mockRejectedValueOnce({ status: 409, data: { codigo: 'preco_suspeito', referencia: null } })
    const c = iniciar()
    c.escanear()
    await c.lerCodigo(EAN_CAFE)
    expect(await c.salvar({ preco: '1899', emPromocao: false })).toBeNull()
    expect(c.registro.confirmacao.value).not.toBeNull()
    expect(c.leitorAberto.value).toBe(false)
    expect(await c.confirmar()).not.toBeNull()
    expect(c.leitorAberto.value).toBe(true)
  })

  describe('código que não está no cadastro', () => {
    beforeEach(() => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue({ status: 404, data: { erro: 'x' } })
    })

    it('oferece continuar escaneando', async () => {
      const c = iniciar()
      c.escanear()
      await c.lerCodigo(EAN_COCA)
      expect(c.leitura.value).toBe('nao_cadastrado')
      expect(c.leitorAberto.value).toBe(true)
      c.continuar()
      expect(c.leitura.value).toBe('lendo')
    })

    it('ou cadastrar, e segue direto para o preço', async () => {
      vi.mocked(produtos.criarProduto).mockResolvedValue(produto(9, 'NOVO', EAN_COCA))
      const c = iniciar()
      c.escanear()
      await c.lerCodigo(EAN_COCA)
      c.cadastrar()
      expect(c.cadastro.aberto.value).toBe(true)
      expect(c.cadastro.ean.value).toBe(EAN_COCA)
      expect(c.leitorAberto.value).toBe(false)

      await c.salvarCadastro({ nome: 'NOVO', marca: null, unidade: null })
      expect(c.emColeta.value).toEqual({ id: 9, nome: 'NOVO', item: null, ultimo: null })
      expect(c.registro.aberto.value).toBe(true)
    })

    it('desistir do cadastro volta para a câmera', async () => {
      const c = iniciar()
      c.escanear()
      await c.lerCodigo(EAN_COCA)
      c.cadastrar()
      c.cadastro.fechar()
      expect(c.leitorAberto.value).toBe(true)
      expect(c.leitura.value).toBe('lendo')
    })
  })

  it('sem conexão, mostra o motivo e deixa continuar', async () => {
    vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(new Error('rede'))
    const c = iniciar()
    c.escanear()
    await c.lerCodigo(EAN_COCA)
    expect(c.leitura.value).toBe('erro')
    expect(c.erroLeitura.value).toContain('Sem conexão')
  })

  it('código digitado errado nem chega à API', async () => {
    const c = iniciar()
    c.escanear()
    await c.lerCodigo('123')
    expect(c.leitura.value).toBe('erro')
    expect(c.erroLeitura.value).toBe('Código de barras inválido')
    expect(produtos.consultarPrecoPorEan).not.toHaveBeenCalled()
  })

  it('fechar a câmera durante a consulta descarta a resposta', async () => {
    const c = iniciar()
    c.escanear()
    const lendo = c.lerCodigo(EAN_COCA)
    c.leitorAberto.value = false
    await lendo
    expect(c.registro.aberto.value).toBe(false)
  })
})
