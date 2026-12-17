import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cadastrar, entrar, obterPerfil } from '../../servicos/autenticacao'
import { criarLoja, listarLojas, obterLoja } from '../../servicos/lojas'
import {
  buscarProdutoPorEan,
  buscarProdutos,
  consultarPrecoPorEan,
  criarProduto,
  listarUltimosPrecos,
  obterProduto,
} from '../../servicos/produtos'
import { criarColeta, excluirColeta, listarColetas } from '../../servicos/coletas'
import { obterImagemProduto } from '../../servicos/imagens'
import {
  confirmarCadastro,
  desfazerCadastro,
  identificarPorFoto,
  obterSituacaoCadastro,
  prepararImagemEcommerce,
  previaCadastro,
} from '../../servicos/identificacoes'

const api = vi.fn()
const clienteApi = api as never

beforeEach(() => {
  api.mockReset()
  api.mockResolvedValue('resposta')
})

describe('serviço de autenticação', () => {
  it('entrar faz POST /auth/login com e-mail e senha', async () => {
    await entrar(clienteApi, { email: 'a@b.com', senha: '12345678' })
    expect(api).toHaveBeenCalledWith('/auth/login', { method: 'POST', body: { email: 'a@b.com', senha: '12345678' } })
  })
  it('cadastrar faz POST /auth/cadastro', async () => {
    const dados = { nome: 'Ana', email: 'a@b.com', senha: '12345678' }
    await cadastrar(clienteApi, dados)
    expect(api).toHaveBeenCalledWith('/auth/cadastro', { method: 'POST', body: dados })
  })
  it('obterPerfil faz GET /auth/perfil', async () => {
    expect(await obterPerfil(clienteApi)).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/auth/perfil')
  })
})

describe('serviço de lojas', () => {
  it('listarLojas faz GET /lojas', async () => {
    await listarLojas(clienteApi)
    expect(api).toHaveBeenCalledWith('/lojas')
  })
  it('criarLoja faz POST /lojas', async () => {
    await criarLoja(clienteApi, { nome: 'Loja 1' })
    expect(api).toHaveBeenCalledWith('/lojas', { method: 'POST', body: { nome: 'Loja 1' } })
  })
  it('obterLoja faz GET /lojas/:id', async () => {
    await obterLoja(clienteApi, 3)
    expect(api).toHaveBeenCalledWith('/lojas/3')
  })
})

describe('serviço de produtos', () => {
  it('buscarProdutos envia a busca na query', async () => {
    await buscarProdutos(clienteApi, 'leite')
    expect(api).toHaveBeenCalledWith('/produtos', { query: { busca: 'leite' } })
  })
  it('buscarProdutoPorEan faz GET /produtos/ean/:ean', async () => {
    await buscarProdutoPorEan(clienteApi, '7891000100103')
    expect(api).toHaveBeenCalledWith('/produtos/ean/7891000100103')
  })
  it('criarProduto faz POST /produtos', async () => {
    const dados = { ean: '7891000100103', nome: 'Leite' }
    await criarProduto(clienteApi, dados)
    expect(api).toHaveBeenCalledWith('/produtos', { method: 'POST', body: dados })
  })
  it('obterProduto faz GET /produtos/:id', async () => {
    await obterProduto(clienteApi, 7)
    expect(api).toHaveBeenCalledWith('/produtos/7')
  })
  it('listarUltimosPrecos faz GET /produtos/:id/ultimos-precos', async () => {
    await listarUltimosPrecos(clienteApi, 7)
    expect(api).toHaveBeenCalledWith('/produtos/7/ultimos-precos')
  })
  it('consultarPrecoPorEan faz GET /produtos/ean/:ean/precos', async () => {
    expect(await consultarPrecoPorEan(clienteApi, '7891000100103')).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/produtos/ean/7891000100103/precos')
  })
})

describe('serviço de coletas', () => {
  it('criarColeta faz POST /coletas', async () => {
    const dados = { produtoId: 1, lojaId: 2, preco: '5.89', emPromocao: false }
    await criarColeta(clienteApi, dados)
    expect(api).toHaveBeenCalledWith('/coletas', { method: 'POST', body: dados })
  })
  it('listarColetas envia o filtro na query', async () => {
    await listarColetas(clienteApi, { lojaId: 2, limite: 20, deslocamento: 40 })
    expect(api).toHaveBeenCalledWith('/coletas', { query: { lojaId: 2, limite: 20, deslocamento: 40 } })
  })
  it('excluirColeta faz DELETE /coletas/:id', async () => {
    await excluirColeta(clienteApi, 40)
    expect(api).toHaveBeenCalledWith('/coletas/40', { method: 'DELETE' })
  })
  it('listarColetas sem filtro envia query vazia', async () => {
    await listarColetas(clienteApi)
    expect(api).toHaveBeenCalledWith('/coletas', { query: {} })
  })
})

describe('serviço de imagens', () => {
  it('obterImagemProduto faz GET /produtos/:id/imagem', async () => {
    expect(await obterImagemProduto(clienteApi, 7)).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/produtos/7/imagem')
  })
})

describe('serviço de identificação pela foto', () => {
  const foto = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })

  it('identificarPorFoto faz POST /lojas/:id/identificacoes com a foto no corpo e o tipo dela', async () => {
    expect(await identificarPorFoto(clienteApi, 3, foto)).toBe('resposta')
    expect(api).toHaveBeenCalledWith('/lojas/3/identificacoes', {
      method: 'POST',
      body: foto,
      headers: { 'Content-Type': 'image/jpeg' },
      query: {},
    })
  })
  it('identificarPorFoto manda o produto escolhido na query, para a IA conferir a foto', async () => {
    await identificarPorFoto(clienteApi, 3, foto, 7)
    expect(api).toHaveBeenCalledWith('/lojas/3/identificacoes', expect.objectContaining({ query: { produtoId: 7 } }))
  })
  it('prepararImagemEcommerce faz POST /identificacoes/:id/imagem', async () => {
    await prepararImagemEcommerce(clienteApi, 12)
    expect(api).toHaveBeenCalledWith('/identificacoes/12/imagem', { method: 'POST' })
  })
  it('previaCadastro e confirmarCadastro mandam o produto e o EAN lido', async () => {
    await previaCadastro(clienteApi, 12, { produtoId: 7, ean: '7894900701517' })
    expect(api).toHaveBeenCalledWith('/identificacoes/12/previa', {
      method: 'POST',
      body: { produtoId: 7, ean: '7894900701517' },
    })
    await confirmarCadastro(clienteApi, 12, { produtoId: 7, ean: '7894900701517', recusados: ['marca'] })
    expect(api).toHaveBeenCalledWith('/identificacoes/12/confirmar', {
      method: 'POST',
      body: { produtoId: 7, ean: '7894900701517', recusados: ['marca'] },
    })
  })
  it('desfazerCadastro faz POST /identificacoes/:id/desfazer', async () => {
    await desfazerCadastro(clienteApi, 12)
    expect(api).toHaveBeenCalledWith('/identificacoes/12/desfazer', { method: 'POST' })
  })
  it('obterSituacaoCadastro faz GET /produtos/:id/cadastro', async () => {
    await obterSituacaoCadastro(clienteApi, 7)
    expect(api).toHaveBeenCalledWith('/produtos/7/cadastro')
  })
})
