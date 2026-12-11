import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as identificacoes from '~/servicos/identificacoes'
import type { Identificacao } from '~/types/api'
import * as utilImagem from '~/utils/imagem'

vi.mock('~/servicos/identificacoes', () => ({ identificarPorFoto: vi.fn() }))
vi.mock('~/utils/imagem', async (original) => ({ ...(await original<typeof utilImagem>()), reduzirFoto: vi.fn() }))

const LOJA = { id: 3, nome: 'Supermercado Vanusa', rede: null }
const arquivo = new File([new Uint8Array([1, 2, 3])], 'IMG_0001.HEIC', { type: 'image/heic' })
const reduzida = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })
const leitura = {
  ehProduto: true,
  nome: 'REFRIG COCA COLA ZERO 2L',
  marca: 'COCA-COLA',
  tamanho: '2L',
  codigoBarrasImpresso: null,
  codigoEtiqueta: null,
  categoria: null,
  subcategoria: null,
  termosBusca: ['COCA COLA ZERO 2L', 'COCA COLA'],
  confianca: 'alta' as const,
  mesmoProduto: null,
}
const candidatos: Identificacao = { id: 12, resultado: 'candidatos', por: 'nome', produtos: [], leitura, aviso: null }

/** Promessa que o teste resolve quando quiser. */
function adiada<T>() {
  let resolver!: (valor: T) => void
  const promessa = new Promise<T>((r) => (resolver = r))
  return { promessa, resolver }
}

describe('useIdentificacao', () => {
  beforeEach(() => {
    useLojaAtual().definir(LOJA)
    vi.mocked(identificacoes.identificarPorFoto).mockReset().mockResolvedValue(candidatos)
    vi.mocked(utilImagem.reduzirFoto).mockReset().mockResolvedValue(reduzida)
  })

  it('reduz a foto para até 1600 px e manda identificar na loja atual', async () => {
    const i = useIdentificacao()

    const promessa = i.fotografar(arquivo)
    expect(i.identificando.value).toBe(true)
    const resultado = await promessa

    expect(utilImagem.reduzirFoto).toHaveBeenCalledWith(arquivo, 1600)
    expect(identificacoes.identificarPorFoto).toHaveBeenCalledWith(expect.anything(), LOJA.id, reduzida, undefined)
    expect(resultado).toEqual(candidatos)
    expect(i.identificacao.value).toEqual(candidatos)
    expect(i.identificando.value).toBe(false)
  })

  it('a busca sugerida é o termo mais específico que a IA leu, ou o nome', async () => {
    const i = useIdentificacao()
    expect(i.buscaSugerida.value).toBe('')

    await i.fotografar(arquivo)
    expect(i.buscaSugerida.value).toBe('COCA COLA ZERO 2L')

    vi.mocked(identificacoes.identificarPorFoto).mockResolvedValue({
      ...candidatos,
      leitura: { ...leitura, termosBusca: [] },
    })
    await i.fotografar(arquivo)
    expect(i.buscaSugerida.value).toBe('REFRIG COCA COLA ZERO 2L')
  })

  it('foto que o navegador não consegue abrir avisa sem chamar a API', async () => {
    vi.mocked(utilImagem.reduzirFoto).mockRejectedValue(new Error('formato'))
    const i = useIdentificacao()

    expect(await i.fotografar(arquivo)).toBeNull()

    expect(i.erro.value).toBe('Não foi possível ler a foto')
    expect(identificacoes.identificarPorFoto).not.toHaveBeenCalled()
    expect(i.identificando.value).toBe(false)
  })

  it('erro da API vira mensagem', async () => {
    vi.mocked(identificacoes.identificarPorFoto).mockRejectedValue({ status: 422, data: { erro: 'Envie uma foto em JPEG, PNG ou WebP' } })
    const i = useIdentificacao()

    await i.fotografar(arquivo)

    expect(i.erro.value).toBe('Envie uma foto em JPEG, PNG ou WebP')
    expect(i.identificacao.value).toBeNull()
  })

  it('limpar descarta a identificação e a resposta pendente', async () => {
    const lenta = adiada<Identificacao>()
    vi.mocked(identificacoes.identificarPorFoto).mockReturnValue(lenta.promessa)
    const i = useIdentificacao()
    const promessa = i.fotografar(arquivo)
    await vi.waitFor(() => expect(identificacoes.identificarPorFoto).toHaveBeenCalled())

    i.limpar()
    lenta.resolver(candidatos)
    await promessa

    expect(i.identificacao.value).toBeNull()
    expect(i.identificando.value).toBe(false)
  })
})
