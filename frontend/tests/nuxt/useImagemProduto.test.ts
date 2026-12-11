import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as imagens from '~/servicos/imagens'
import type { ImagemProduto } from '~/types/api'

vi.mock('~/servicos/imagens', () => ({ obterImagemProduto: vi.fn() }))

const fotoFanta: ImagemProduto = { url: '/imagens/fanta.jpg', origem: 'openfoodfacts' }
const fotoCafe: ImagemProduto = { url: '/imagens/cafe.jpg', origem: 'foto' }

/** Promessa que o teste resolve quando quiser. */
function adiada<T>() {
  let resolver!: (valor: T) => void
  const promessa = new Promise<T>((r) => (resolver = r))
  return { promessa, resolver }
}

describe('useImagemProduto', () => {
  beforeEach(() => {
    vi.mocked(imagens.obterImagemProduto).mockReset().mockResolvedValue({ imagem: fotoFanta })
  })

  it('começa sem imagem e sem carregar', () => {
    const i = useImagemProduto()
    expect(i.imagem.value).toBeNull()
    expect(i.carregando.value).toBe(false)
    expect('enviarFoto' in i).toBe(false)
  })

  describe('carregar', () => {
    it('busca a foto do produto', async () => {
      const i = useImagemProduto()
      const promessa = i.carregar(7)
      expect(i.carregando.value).toBe(true)
      await promessa
      expect(imagens.obterImagemProduto).toHaveBeenCalledWith(expect.anything(), 7)
      expect(i.imagem.value).toEqual(fotoFanta)
      expect(i.carregando.value).toBe(false)
    })

    it('produto sem foto fica com imagem null', async () => {
      vi.mocked(imagens.obterImagemProduto).mockResolvedValue({ imagem: null })
      const i = useImagemProduto()
      await i.carregar(8)
      expect(i.imagem.value).toBeNull()
    })

    it('só a resposta do último produto vale', async () => {
      const lenta = adiada<{ imagem: ImagemProduto | null }>()
      vi.mocked(imagens.obterImagemProduto).mockReturnValueOnce(lenta.promessa).mockResolvedValueOnce({ imagem: fotoCafe })
      const i = useImagemProduto()
      const primeira = i.carregar(7)
      await i.carregar(8)
      lenta.resolver({ imagem: fotoFanta })
      await primeira
      expect(i.imagem.value).toEqual(fotoCafe)
      expect(i.carregando.value).toBe(false)
    })

    it('falha ao carregar deixa o produto sem foto, sem erro na tela', async () => {
      vi.mocked(imagens.obterImagemProduto).mockRejectedValue(new TypeError('Failed to fetch'))
      const i = useImagemProduto()
      await i.carregar(7)
      expect(i.imagem.value).toBeNull()
      expect(i.carregando.value).toBe(false)
    })
  })

  it('limpar apaga a imagem e descarta respostas pendentes', async () => {
    const lenta = adiada<{ imagem: ImagemProduto | null }>()
    vi.mocked(imagens.obterImagemProduto).mockReturnValueOnce(lenta.promessa)
    const i = useImagemProduto()
    const pendente = i.carregar(7)
    i.limpar()
    lenta.resolver({ imagem: fotoFanta })
    await pendente
    expect(i.imagem.value).toBeNull()
    expect(i.carregando.value).toBe(false)
  })
})
