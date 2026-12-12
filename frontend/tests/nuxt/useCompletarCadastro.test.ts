import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as identificacoes from '~/servicos/identificacoes'
import type { CadastroProduto, PreviaCadastro, SituacaoCadastro } from '~/types/api'
import * as utilImagem from '~/utils/imagem'

vi.mock('~/servicos/identificacoes', () => ({
  identificarPorFoto: vi.fn(),
  prepararImagemEcommerce: vi.fn(),
  previaCadastro: vi.fn(),
  confirmarCadastro: vi.fn(),
  desfazerCadastro: vi.fn(),
  obterSituacaoCadastro: vi.fn(),
}))
vi.mock('~/utils/imagem', async (original) => ({ ...(await original<typeof utilImagem>()), reduzirFoto: vi.fn() }))

const LOJA = { id: 3, nome: 'Supermercado Vanusa', rede: null }
const EAN = '7896081234563'
const arquivo = new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' })
const reduzida = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })
const cafe: CadastroProduto = {
  id: 8,
  ean: null,
  nome: 'CAFE PILAO 500G',
  marca: null,
  unidade: 'UN',
  ncm: null,
  criadoEm: '2026-01-01T00:00:00.000Z',
  categoria: 'MERCEARIA',
  subcategoria: 'CAFE',
  codigoBarrasErp: '7,89608E+12',
}
const situacao: SituacaoCadastro = { produto: cafe, imagemEcommerce: null, pendencias: ['ean', 'marca', 'imagem'] }
const checagensOk = {
  digitoVerificador: true,
  erp: 'confere' as const,
  outroProduto: null,
  cadastrado: 'vazio' as const,
  impresso: 'confere' as const,
}
const previa: PreviaCadastro = {
  produto: cafe,
  checagens: checagensOk,
  alteracoes: [
    { campo: 'ean', valorAnterior: null, valorNovo: EAN, origem: 'leitor' },
    { campo: 'marca', valorAnterior: null, valorNovo: 'PILAO', origem: 'ia' },
    { campo: 'imagem', valorAnterior: null, valorNovo: '/imagens/cafe.jpg', origem: 'repositor' },
  ],
  bloqueio: null,
}
const identificacaoCafe = {
  id: 21,
  resultado: 'encontrado' as const,
  por: 'escolhido' as const,
  produtos: [],
  leitura: null,
  aviso: null,
}

describe('useCompletarCadastro', () => {
  beforeEach(() => {
    useLojaAtual().definir(LOJA)
    vi.mocked(identificacoes.obterSituacaoCadastro).mockReset().mockResolvedValue(situacao)
    vi.mocked(identificacoes.identificarPorFoto).mockReset().mockResolvedValue(identificacaoCafe)
    vi.mocked(identificacoes.prepararImagemEcommerce).mockReset().mockResolvedValue({ imagem: '/imagens/cafe.jpg' })
    vi.mocked(identificacoes.previaCadastro).mockReset().mockResolvedValue(previa)
    vi.mocked(identificacoes.confirmarCadastro)
      .mockReset()
      .mockResolvedValue({ produto: { ...cafe, ean: EAN, marca: 'PILAO' }, alteracoes: previa.alteracoes })
    vi.mocked(identificacoes.desfazerCadastro).mockReset().mockResolvedValue({ produto: cafe, desfeitas: 3 })
    vi.mocked(utilImagem.reduzirFoto).mockReset().mockResolvedValue(reduzida)
  })

  it('carrega o que falta no cadastro do produto; erro deixa sem situação', async () => {
    const c = useCompletarCadastro()
    await c.carregarSituacao(8)
    expect(identificacoes.obterSituacaoCadastro).toHaveBeenCalledWith(expect.anything(), 8)
    expect(c.situacao.value).toEqual(situacao)

    vi.mocked(identificacoes.obterSituacaoCadastro).mockRejectedValue(new TypeError('Failed to fetch'))
    await c.carregarSituacao(9)
    expect(c.situacao.value).toBeNull()
  })

  describe('passo 1: foto', () => {
    it('sem foto, abre pedindo para fotografar a frente; a IA confere a foto com o produto', async () => {
      const c = useCompletarCadastro()
      c.iniciar(8)
      expect(c.aberto.value).toBe(true)
      expect(c.passo.value).toBe('foto')
      expect(c.identificacaoId.value).toBeNull()

      await c.fotografar(arquivo)

      expect(utilImagem.reduzirFoto).toHaveBeenCalledWith(arquivo, 1600)
      expect(identificacoes.identificarPorFoto).toHaveBeenCalledWith(expect.anything(), LOJA.id, reduzida, 8)
      expect(c.identificacaoId.value).toBe(21)
      // Já prepara a foto para e-commerce, para o repositor conferir.
      expect(identificacoes.prepararImagemEcommerce).toHaveBeenCalledWith(expect.anything(), 21)
      expect(c.imagemPrevia.value).toBe('/imagens/cafe.jpg')
    })

    it('reaproveita a foto da identificação que achou o produto, sem chamar a IA de novo', async () => {
      const c = useCompletarCadastro()

      c.iniciar(8, 21)
      await vi.waitFor(() => expect(c.imagemPrevia.value).toBe('/imagens/cafe.jpg'))

      expect(c.passo.value).toBe('foto')
      expect(identificacoes.identificarPorFoto).not.toHaveBeenCalled()
      expect(c.identificacaoId.value).toBe(21)
    })

    it('o produto já escolhido na lista "É este produto?" pula a foto e vai direto ao código de barras', async () => {
      const c = useCompletarCadastro()

      c.iniciar(8, 21, { fotoConfirmada: true })

      expect(c.passo.value).toBe('codigo')
      await vi.waitFor(() => expect(c.imagemPrevia.value).toBe('/imagens/cafe.jpg'))
    })

    it('sem foto, não dá para pular a foto', () => {
      const c = useCompletarCadastro()
      c.iniciar(8, null, { fotoConfirmada: true })
      expect(c.passo.value).toBe('foto')
    })

    it('mostra o aviso da IA quando a foto não parece ser do produto', async () => {
      vi.mocked(identificacoes.identificarPorFoto).mockResolvedValue({
        ...identificacaoCafe,
        aviso: 'A foto não parece ser de CAFE PILAO 500G. Confira antes de continuar.',
      })
      const c = useCompletarCadastro()
      c.iniciar(8)

      await c.fotografar(arquivo)

      expect(c.aviso.value).toMatch(/não parece ser/)
    })

    it('se a foto de e-commerce falhar, avisa e deixa seguir sem ela', async () => {
      vi.mocked(identificacoes.prepararImagemEcommerce).mockRejectedValue({
        status: 400,
        data: { erro: 'Não foi possível ler a foto. Fotografe de novo.' },
      })
      const c = useCompletarCadastro()
      c.iniciar(8)
      await c.fotografar(arquivo)

      expect(c.imagemPrevia.value).toBeNull()
      expect(c.erroImagem.value).toMatch(/Fotografe de novo/)
      c.confirmarFoto()
      expect(c.passo.value).toBe('codigo')
    })

    it('não passa do passo 1 sem foto', () => {
      const c = useCompletarCadastro()
      c.iniciar(8)
      c.confirmarFoto()
      expect(c.passo.value).toBe('foto')
    })
  })

  describe('passo 2: código de barras e salvar', () => {
    async function noPassoCodigo() {
      const c = useCompletarCadastro()
      c.iniciar(8, 21)
      await vi.waitFor(() => expect(c.preparandoImagem.value).toBe(false))
      c.confirmarFoto()
      return c
    }

    it('o código lido é conferido na API (ERP, outro produto, número impresso)', async () => {
      const c = await noPassoCodigo()

      await c.lerEan(EAN)

      expect(identificacoes.previaCadastro).toHaveBeenCalledWith(expect.anything(), 21, { produtoId: 8, ean: EAN })
      expect(c.ean.value).toBe(EAN)
      expect(c.previa.value).toEqual(previa)
      expect(c.passo.value).toBe('codigo')
    })

    it('pulando a foto, a conferência espera a foto de e-commerce ficar pronta (ela entra no que será preenchido)', async () => {
      let terminarFoto: (valor: { imagem: string }) => void = () => {}
      vi.mocked(identificacoes.prepararImagemEcommerce).mockReturnValue(
        new Promise((resolver) => {
          terminarFoto = resolver
        }),
      )
      const c = useCompletarCadastro()
      c.iniciar(8, 21, { fotoConfirmada: true })

      const conferencia = c.lerEan(EAN)
      await Promise.resolve()
      expect(c.conferindo.value).toBe(true)
      expect(identificacoes.previaCadastro).not.toHaveBeenCalled()

      terminarFoto({ imagem: '/imagens/cafe.jpg' })
      await conferencia
      expect(identificacoes.previaCadastro).toHaveBeenCalledTimes(1)
      expect(c.previa.value).toEqual(previa)
    })

    it('ler de novo apaga a conferência anterior', async () => {
      const c = await noPassoCodigo()
      await c.lerEan(EAN)

      c.lerDeNovo()

      expect(c.previa.value).toBeNull()
      expect(c.ean.value).toBe('')
    })

    it('salvar confirma o código e grava o que o repositor não desmarcou (inclusive a foto); o assistente fecha', async () => {
      const c = await noPassoCodigo()
      await c.lerEan(EAN)
      c.alternarSugestao('marca')
      expect(c.recusados.value).toEqual(['marca'])
      c.alternarSugestao('marca')
      c.alternarSugestao('imagem')

      expect(await c.salvar()).toBe(true)

      expect(identificacoes.confirmarCadastro).toHaveBeenCalledWith(expect.anything(), 21, {
        produtoId: 8,
        ean: EAN,
        recusados: ['imagem'],
      })
      expect(c.aberto.value).toBe(false)
      expect(c.salvo.value).toEqual({
        identificacaoId: 21,
        produto: { ...cafe, ean: EAN, marca: 'PILAO' },
        alteracoes: previa.alteracoes,
      })
      expect(identificacoes.obterSituacaoCadastro).toHaveBeenCalledWith(expect.anything(), 8)
    })

    it('código bloqueado não salva', async () => {
      vi.mocked(identificacoes.previaCadastro).mockResolvedValue({
        ...previa,
        checagens: { ...checagensOk, erp: 'nao_confere' },
        bloqueio: 'O código de barras lido não confere com o do ERP (7,89608E+12)',
      })
      const c = await noPassoCodigo()
      await c.lerEan('7891000100103')

      expect(await c.salvar()).toBe(false)

      expect(identificacoes.confirmarCadastro).not.toHaveBeenCalled()
      expect(c.aberto.value).toBe(true)
    })

    it('sem a conferência do código, não salva', async () => {
      const c = await noPassoCodigo()
      expect(await c.salvar()).toBe(false)
      expect(identificacoes.confirmarCadastro).not.toHaveBeenCalled()
    })

    it('erro ao salvar mantém o assistente aberto com a mensagem', async () => {
      vi.mocked(identificacoes.confirmarCadastro).mockRejectedValue({
        status: 409,
        data: { erro: 'Este código de barras já é do produto REFRIG COCA COLA 2L' },
      })
      const c = await noPassoCodigo()
      await c.lerEan(EAN)

      expect(await c.salvar()).toBe(false)

      expect(c.aberto.value).toBe(true)
      expect(c.salvo.value).toBeNull()
      expect(c.erro.value).toMatch(/REFRIG COCA COLA 2L/)
    })
  })

  describe('desfazer (no aviso "Cadastro salvo")', () => {
    async function salvo() {
      const c = useCompletarCadastro()
      c.iniciar(8, 21, { fotoConfirmada: true })
      await c.lerEan(EAN)
      await c.salvar()
      return c
    }

    it('desfaz o último cadastro salvo e atualiza a situação', async () => {
      const c = await salvo()

      expect(await c.desfazer()).toBe(true)

      expect(identificacoes.desfazerCadastro).toHaveBeenCalledWith(expect.anything(), 21)
      expect(c.salvo.value).toBeNull()
      expect(identificacoes.obterSituacaoCadastro).toHaveBeenCalledTimes(2)
    })

    it('erro ao desfazer devolve a mensagem e mantém o salvo para tentar de novo', async () => {
      vi.mocked(identificacoes.desfazerCadastro).mockRejectedValue(new TypeError('Failed to fetch'))
      const c = await salvo()

      expect(await c.desfazer()).toBe(false)

      expect(c.erro.value).not.toBe('')
      expect(c.salvo.value).not.toBeNull()
    })

    it('sem nada salvo, não chama a API', async () => {
      const c = useCompletarCadastro()
      expect(await c.desfazer()).toBe(false)
      expect(identificacoes.desfazerCadastro).not.toHaveBeenCalled()
    })
  })

  it('fechar esconde o assistente; iniciar de novo começa do zero', async () => {
    const c = useCompletarCadastro()
    c.iniciar(8, 21)
    await vi.waitFor(() => expect(c.preparandoImagem.value).toBe(false))
    c.confirmarFoto()
    await c.lerEan(EAN)
    c.alternarSugestao('marca')
    c.fechar()
    expect(c.aberto.value).toBe(false)

    c.iniciar(9)
    expect(c.passo.value).toBe('foto')
    expect(c.previa.value).toBeNull()
    expect(c.recusados.value).toEqual([])
    expect(c.imagemPrevia.value).toBeNull()
  })
})
