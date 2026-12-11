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

      expect(identificacoes.identificarPorFoto).not.toHaveBeenCalled()
      expect(c.identificacaoId.value).toBe(21)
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

    it('sem o recorte de fundo, avisa e deixa seguir sem a foto e-commerce', async () => {
      vi.mocked(identificacoes.prepararImagemEcommerce).mockRejectedValue({
        status: 503,
        data: { erro: 'Recorte de fundo não configurado: a foto e-commerce fica para depois' },
      })
      const c = useCompletarCadastro()
      c.iniciar(8)
      await c.fotografar(arquivo)

      expect(c.imagemPrevia.value).toBeNull()
      expect(c.erroImagem.value).toMatch(/Recorte de fundo/)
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

  describe('passo 2: código de barras', () => {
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
      c.confirmarCodigo()
      expect(c.passo.value).toBe('revisao')
    })

    it('código bloqueado não passa para a revisão', async () => {
      vi.mocked(identificacoes.previaCadastro).mockResolvedValue({
        ...previa,
        checagens: { ...checagensOk, erp: 'nao_confere' },
        bloqueio: 'O código de barras lido não confere com o do ERP (7,89608E+12)',
      })
      const c = await noPassoCodigo()

      await c.lerEan('7891000100103')
      c.confirmarCodigo()

      expect(c.passo.value).toBe('codigo')
    })

    it('ler de novo apaga a conferência anterior', async () => {
      const c = await noPassoCodigo()
      await c.lerEan(EAN)

      c.lerDeNovo()

      expect(c.previa.value).toBeNull()
      expect(c.ean.value).toBe('')
    })
  })

  describe('passo 3: revisão, salvar e desfazer', () => {
    async function naRevisao() {
      const c = useCompletarCadastro()
      c.iniciar(8, 21)
      await vi.waitFor(() => expect(c.preparandoImagem.value).toBe(false))
      c.confirmarFoto()
      await c.lerEan(EAN)
      c.confirmarCodigo()
      return c
    }

    it('salva com as sugestões da IA que o repositor não recusou e atualiza a situação', async () => {
      const c = await naRevisao()
      c.alternarSugestao('marca')
      expect(c.recusados.value).toEqual(['marca'])
      c.alternarSugestao('marca')
      c.alternarSugestao('categoria')

      await c.salvar()

      expect(identificacoes.confirmarCadastro).toHaveBeenCalledWith(expect.anything(), 21, {
        produtoId: 8,
        ean: EAN,
        recusados: ['categoria'],
      })
      expect(c.passo.value).toBe('concluido')
      expect(c.resultado.value?.alteracoes).toHaveLength(3)
      expect(identificacoes.obterSituacaoCadastro).toHaveBeenCalledWith(expect.anything(), 8)
    })

    it('erro ao salvar fica na revisão com a mensagem', async () => {
      vi.mocked(identificacoes.confirmarCadastro).mockRejectedValue({
        status: 409,
        data: { erro: 'Este código de barras já é do produto REFRIG COCA COLA 2L' },
      })
      const c = await naRevisao()

      await c.salvar()

      expect(c.passo.value).toBe('revisao')
      expect(c.erro.value).toMatch(/REFRIG COCA COLA 2L/)
    })

    it('desfazer volta o cadastro e atualiza a situação', async () => {
      const c = await naRevisao()
      await c.salvar()

      await c.desfazer()

      expect(identificacoes.desfazerCadastro).toHaveBeenCalledWith(expect.anything(), 21)
      expect(c.passo.value).toBe('desfeito')
      expect(identificacoes.obterSituacaoCadastro).toHaveBeenCalledTimes(2)
    })

    it('fechar esconde o assistente; iniciar de novo começa do zero', async () => {
      const c = await naRevisao()
      c.fechar()
      expect(c.aberto.value).toBe(false)

      c.iniciar(9)
      expect(c.passo.value).toBe('foto')
      expect(c.previa.value).toBeNull()
      expect(c.recusados.value).toEqual([])
      expect(c.imagemPrevia.value).toBeNull()
    })
  })
})
