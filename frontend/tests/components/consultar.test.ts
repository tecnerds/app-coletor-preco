import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ConsultarPagina from '~/pages/consultar.vue'
import CartaoPrecoLoja from '~/components/CartaoPrecoLoja.vue'
import ComparativoLojas from '~/components/ComparativoLojas.vue'
import AssistenteCadastro from '~/components/AssistenteCadastro.vue'
import BotaoFotografarProduto from '~/components/BotaoFotografarProduto.vue'
import BotaoCompletarCadastro from '~/components/BotaoCompletarCadastro.vue'
import FolhaAcao from '~/components/FolhaAcao.vue'
import FormularioPreco from '~/components/FormularioPreco.vue'
import FormularioProduto from '~/components/FormularioProduto.vue'
import ImagemProduto from '~/components/ImagemProduto.vue'
import LeitorCodigoBarras from '~/components/LeitorCodigoBarras.vue'
import ListaCandidatos from '~/components/ListaCandidatos.vue'
import * as caixaServico from '~/servicos/caixa'
import * as coletas from '~/servicos/coletas'
import * as identificacoes from '~/servicos/identificacoes'
import * as imagens from '~/servicos/imagens'
import * as precos from '~/servicos/precos'
import * as produtos from '~/servicos/produtos'
import type { CadastroProduto, Identificacao, PrecoNaLoja, PreviaCadastro, UltimoPreco } from '~/types/api'
import * as utilImagem from '~/utils/imagem'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/precos', () => ({ pesquisarPrecosDaLoja: vi.fn() }))
vi.mock('~/servicos/caixa', () => ({ obterCaixaProduto: vi.fn() }))
vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn(), excluirColeta: vi.fn() }))
vi.mock('~/servicos/imagens', () => ({ obterImagemProduto: vi.fn() }))
vi.mock('~/servicos/identificacoes', () => ({
  identificarPorFoto: vi.fn(),
  prepararImagemEcommerce: vi.fn(),
  previaCadastro: vi.fn(),
  confirmarCadastro: vi.fn(),
  desfazerCadastro: vi.fn(),
  obterSituacaoCadastro: vi.fn(),
}))
vi.mock('~/utils/imagem', async (original) => ({ ...(await original<typeof utilImagem>()), reduzirFoto: vi.fn() }))
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
  consultarPrecoPorEan: vi.fn(),
}))
vi.mock('vue-qrcode-reader', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    QrcodeStream: defineComponent({ name: 'QrcodeStreamFalso', setup: () => () => h('div') }),
    QrcodeCapture: defineComponent({ name: 'QrcodeCaptureFalso', setup: () => () => h('div') }),
    setZXingModuleOverrides: vi.fn(),
  }
})
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/x.wasm' }))

const LOJA = { id: 3, nome: 'Supermercado Vanusa', rede: null }
const EAN = '7894900701517'
const criadoEm = '2026-01-01T00:00:00.000Z'
const coca = { id: 7, ean: EAN, ncm: null, nome: 'COCA COLA ZERO PET 2L', marca: null, unidade: 'UN', criadoEm }
const cafe = { id: 8, ean: null, ncm: null, nome: 'CAFE PIMPINELA 250G GOLDEN', marca: null, unidade: 'UN', criadoEm }
const itemCoca: PrecoNaLoja = {
  produto: coca,
  codigo: '002482',
  preco: '11.99',
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  imagem: '/imagens/coca.jpg',
}
const itemCafe: PrecoNaLoja = { produto: cafe, codigo: '000003', preco: null, emPromocao: false, coletadoEm: null, imagem: null }
const fotoCoca = { url: '/imagens/coca.jpg', origem: 'openfoodfacts' as const }
const fotoReduzida = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })
const preco = (lojaId: number, lojaNome: string, valor: string): UltimoPreco => ({
  lojaId,
  lojaNome,
  lojaRede: null,
  preco: valor,
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
})
const precosCoca = [preco(5, 'Atacadão', '10.99'), preco(LOJA.id, LOJA.nome, '11.99'), preco(9, 'Carrefour', '12.49')]
const erroHttp = (status: number) => ({ status, data: { erro: 'x' } })
const cadastroCafe: CadastroProduto = { ...cafe, categoria: 'MERCEARIA', subcategoria: 'CAFE', codigoBarrasErp: '7,89608E+12' }
const EAN_CAFE = '7896081234563'
const leituraCoca = {
  ehProduto: true,
  nome: 'REFRIG COCA COLA ZERO 2L',
  marca: 'COCA-COLA',
  tamanho: '2L',
  codigoBarrasImpresso: null,
  codigoEtiqueta: null,
  categoria: null,
  subcategoria: null,
  termosBusca: ['COCA COLA ZERO'],
  confianca: 'alta' as const,
  mesmoProduto: null,
}
const identificacao = (parcial: Partial<Identificacao>): Identificacao => ({
  id: 21,
  resultado: 'nao_encontrado',
  por: null,
  produtos: [],
  leitura: leituraCoca,
  aviso: null,
  ...parcial,
})
const previaCafe: PreviaCadastro = {
  produto: cadastroCafe,
  checagens: { digitoVerificador: true, erp: 'confere', outroProduto: null, cadastrado: 'vazio', impresso: 'nao_lido' },
  alteracoes: [{ campo: 'ean', valorAnterior: null, valorNovo: EAN_CAFE, origem: 'leitor' }],
  bloqueio: null,
}
const fotoDoCelular = new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' })

type Wrapper = VueWrapper

async function montar(mobile: boolean, rota = '/consultar') {
  tela.mobile = mobile
  const wrapper = await mountSuspended(ConsultarPagina, { route: rota, attachTo: document.body })
  await flushPromises()
  return wrapper
}
const texto = (w: { text: () => string }) => w.text().replace(/\s/g, ' ')
const botao = (w: Wrapper, rotulo: string) => w.findAll('button').find((b) => b.text().includes(rotulo))
const botaoComLink = (w: Wrapper, destino: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.props('to') === destino)
// O primeiro input de texto (o botão de foto tem um input de arquivo escondido).
const campoBusca = (w: Wrapper) => w.find('input:not([type="file"])')
const campoDeBusca = (w: Wrapper) =>
  w.findAllComponents({ name: 'VTextField' }).find((c) => c.props('label') === 'Buscar produto')
const itemDaLista = (w: Wrapper, nome: string) => w.findAll('.v-list-item').find((item) => item.text().includes(nome))
const folha = (w: Wrapper, titulo: string) => w.findAllComponents(FolhaAcao).find((f) => f.props('titulo') === titulo)!
const botaoNaTela = (rotulo: string) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(rotulo)) as HTMLButtonElement | undefined
const coletaSalva = (preco: string, emPromocao: boolean) => ({
  id: 40,
  produtoId: coca.id,
  lojaId: LOJA.id,
  preco,
  emPromocao,
  coletadoEm: '2026-12-11T15:00:00.000Z',
  coletadoPor: 1,
  origem: 'manual' as const,
  criadoEm: '2026-12-11T15:00:00.000Z',
})

async function digitar(w: Wrapper, busca: string) {
  await campoBusca(w).setValue(busca)
  await vi.waitFor(() => expect(precos.pesquisarPrecosDaLoja).toHaveBeenCalledWith(expect.anything(), LOJA.id, busca))
  await flushPromises()
}

async function enviarCodigo(w: Wrapper, codigo: string) {
  await campoBusca(w).setValue(codigo)
  await campoBusca(w).trigger('keydown', { key: 'Enter' })
  await flushPromises()
}

describe('página /consultar (Preço)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    useTokenAcesso().value = 'token' // senão o middleware global redireciona para o login
    useLojaAtual().definir(LOJA)
    vi.mocked(precos.pesquisarPrecosDaLoja).mockReset().mockResolvedValue([itemCoca, itemCafe])
    vi.mocked(produtos.consultarPrecoPorEan).mockReset().mockResolvedValue({ produto: coca, precos: precosCoca })
    vi.mocked(produtos.listarUltimosPrecos).mockReset().mockResolvedValue(precosCoca)
    vi.mocked(produtos.obterProduto).mockReset().mockResolvedValue(cafe)
    vi.mocked(produtos.criarProduto).mockReset().mockResolvedValue(coca)
    vi.mocked(coletas.criarColeta).mockReset().mockResolvedValue(coletaSalva('10.50', true))
    vi.mocked(imagens.obterImagemProduto).mockReset().mockResolvedValue({ imagem: null })
    vi.mocked(utilImagem.reduzirFoto).mockReset().mockResolvedValue(fotoReduzida)
    vi.mocked(identificacoes.identificarPorFoto).mockReset().mockResolvedValue(identificacao({}))
    vi.mocked(identificacoes.obterSituacaoCadastro)
      .mockReset()
      .mockResolvedValue({ produto: cadastroCafe, imagemEcommerce: null, pendencias: [] })
    vi.mocked(identificacoes.prepararImagemEcommerce).mockReset().mockResolvedValue({ imagem: '/imagens/cafe-ecommerce.jpg' })
    vi.mocked(identificacoes.previaCadastro).mockReset().mockResolvedValue(previaCafe)
    vi.mocked(identificacoes.confirmarCadastro)
      .mockReset()
      .mockResolvedValue({ produto: { ...cadastroCafe, ean: EAN_CAFE }, alteracoes: previaCafe.alteracoes })
    vi.mocked(identificacoes.desfazerCadastro).mockReset().mockResolvedValue({ produto: cadastroCafe, desfeitas: 1 })
  })

  describe('notebook', () => {
    it('mostra o título, a loja atual, o campo de busca em foco e a dica, sem buscar nada', async () => {
      const wrapper = await montar(false)
      expect(texto(wrapper)).toContain('Preço')
      expect(texto(wrapper)).toContain('Supermercado Vanusa')
      expect(botaoComLink(wrapper, '/loja')!.text()).toContain('Trocar')
      expect(texto(wrapper)).toContain('Escaneie ou digite o nome do produto')
      await vi.waitFor(() => expect(document.activeElement).toBe(campoBusca(wrapper).element))
      expect(botao(wrapper, 'Escanear código')).toBeDefined()
      expect(botao(wrapper, 'Usar webcam')).toBeUndefined()
      const campo = wrapper.findComponent({ name: 'VTextField' })
      expect(campo.props('label')).toBe('Buscar produto')
      expect(campo.props('hint')).toBe('Nome, código da loja ou EAN')
      expect(precos.pesquisarPrecosDaLoja).not.toHaveBeenCalled()
    })

    it('digitar lista os produtos com o código da loja e o preço, ou "sem preço"', async () => {
      const wrapper = await montar(false)
      await digitar(wrapper, 'coca')

      expect(texto(itemDaLista(wrapper, 'COCA COLA ZERO PET 2L')!)).toContain('Cód. 002482')
      expect(texto(itemDaLista(wrapper, 'COCA COLA ZERO PET 2L')!)).toContain('R$ 11,99')
      expect(texto(itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!)).toContain('sem preço')
    })

    it('a lista mostra a miniatura da foto do produto, quando houver', async () => {
      const wrapper = await montar(false)
      await digitar(wrapper, 'coca')

      const miniaturas = wrapper.findAllComponents({ name: 'VImg' }).map((imagem) => imagem.props('src'))
      expect(miniaturas).toEqual(['/api/imagens/coca.jpg'])
    })

    it('abrir o produto carrega e mostra a foto dele', async () => {
      vi.mocked(imagens.obterImagemProduto).mockResolvedValue({ imagem: fotoCoca })
      const wrapper = await montar(false)
      await digitar(wrapper, 'coca')
      await itemDaLista(wrapper, 'COCA COLA ZERO PET 2L')!.trigger('click')
      await flushPromises()

      expect(imagens.obterImagemProduto).toHaveBeenCalledWith(expect.anything(), coca.id)
      expect(wrapper.findComponent(ImagemProduto).props('imagem')).toEqual(fotoCoca)
    })

    it('busca sem resultado mostra o estado vazio', async () => {
      vi.mocked(precos.pesquisarPrecosDaLoja).mockResolvedValue([])
      const wrapper = await montar(false)
      await digitar(wrapper, 'xyz')
      expect(texto(wrapper)).toContain('Nenhum produto encontrado')
    })

    it('tocar num produto mostra o preço da loja em destaque e as outras lojas', async () => {
      const wrapper = await montar(false)
      await digitar(wrapper, 'coca')
      await itemDaLista(wrapper, 'COCA COLA ZERO PET 2L')!.trigger('click')
      await flushPromises()

      expect(produtos.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), coca.id)
      const cartao = wrapper.findComponent(CartaoPrecoLoja)
      expect(cartao.props('preco')).toMatchObject({ lojaId: LOJA.id, preco: '11.99' })
      expect(cartao.props('codigo')).toBe('002482')
      expect(cartao.props('resumo')).toEqual({ situacao: 'acima', diferenca: '1.00', lojaMenor: 'Atacadão' })
      const comparativo = wrapper.findComponent(ComparativoLojas)
      expect(comparativo.props('comparacao').itens.map((item: { preco: UltimoPreco }) => item.preco.lojaNome)).toEqual([
        'Atacadão',
        LOJA.nome,
        'Carrefour',
      ])
      expect(itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')).toBeUndefined()
    })

    it('produto sem preço nesta loja avisa no cartão', async () => {
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])
      const wrapper = await montar(false)
      await digitar(wrapper, 'cafe')
      await itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!.trigger('click')
      await flushPromises()
      expect(texto(wrapper)).toContain('Sem preço registrado nesta loja')
      expect(wrapper.findComponent(ComparativoLojas).exists()).toBe(false)
    })

    it('Voltar retorna à lista com a mesma busca', async () => {
      const wrapper = await montar(false)
      await digitar(wrapper, 'coca')
      await itemDaLista(wrapper, 'COCA COLA ZERO PET 2L')!.trigger('click')
      await flushPromises()
      await botao(wrapper, 'Voltar')!.trigger('click')
      await flushPromises()

      expect(wrapper.findComponent(CartaoPrecoLoja).exists()).toBe(false)
      expect(itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')).toBeDefined()
      expect((campoBusca(wrapper).element as HTMLInputElement).value).toBe('coca')
    })

    it('Enter com código de barras abre o produto direto e limpa o campo para o próximo', async () => {
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)

      expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('preco')).toMatchObject({ preco: '11.99' })
      // No notebook a busca fica na tela com o produto aberto: o leitor USB digita o próximo código nela.
      expect(campoDeBusca(wrapper)).toBeDefined()
      expect((campoBusca(wrapper).element as HTMLInputElement).value).toBe('')
    })

    it('Registrar preço abre o formulário na própria tela; salvar atualiza o preço da loja e avisa', async () => {
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      expect(wrapper.findAllComponents({ name: 'VBtn' }).some((b) => (b.props('to') as string | undefined)?.startsWith('/coletar'))).toBe(false)

      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      expect(folha(wrapper, 'Registrar preço').props('modelValue')).toBe(true)
      wrapper.findComponent(FormularioPreco).vm.$emit('salvar', { preco: '10,50', emPromocao: true })
      await flushPromises()

      expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), {
        produtoId: coca.id,
        lojaId: LOJA.id,
        preco: '10.50',
        emPromocao: true,
      })
      expect(folha(wrapper, 'Registrar preço').props('modelValue')).toBe(false)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('preco')).toMatchObject({ preco: '10.50', emPromocao: true })
      expect(wrapper.findComponent(CartaoPrecoLoja).props('resumo')).toEqual({ situacao: 'menor', lojas: 3, empate: false })
      expect(document.body.textContent).toContain('Preço salvo')
    })

    it('Mesmo preço grava de novo o último preço desta loja com um toque', async () => {
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      botaoNaTela('Mesmo preço')!.click()
      await flushPromises()

      expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), {
        produtoId: coca.id,
        lojaId: LOJA.id,
        preco: '11.99',
        emPromocao: precosCoca.find((p) => p.lojaId === LOJA.id)!.emPromocao,
      })
      expect(folha(wrapper, 'Registrar preço').props('modelValue')).toBe(false)
    })

    it('Desfazer, no aviso, exclui o preço salvo e traz de volta o anterior', async () => {
      vi.mocked(coletas.excluirColeta).mockReset().mockResolvedValue(undefined)
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(FormularioPreco).vm.$emit('salvar', { preco: '10,50', emPromocao: true })
      await flushPromises()
      expect(wrapper.findComponent(CartaoPrecoLoja).props('preco')).toMatchObject({ preco: '10.50' })

      botaoNaTela('Desfazer')!.click()
      await flushPromises()

      expect(coletas.excluirColeta).toHaveBeenCalledWith(expect.anything(), 40)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('preco')).toMatchObject({ preco: '11.99' })
      expect(document.body.textContent).toContain('Preço desfeito')
    })

    it('produto sem código de barras também registra preço', async () => {
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])
      vi.mocked(coletas.criarColeta).mockResolvedValue({ ...coletaSalva('18.90', false), produtoId: cafe.id })
      const wrapper = await montar(false)
      await digitar(wrapper, 'cafe')
      await itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!.trigger('click')
      await flushPromises()

      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(FormularioPreco).vm.$emit('salvar', { preco: '18,9', emPromocao: false })
      await flushPromises()

      expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), {
        produtoId: cafe.id,
        lojaId: LOJA.id,
        preco: '18.90',
        emPromocao: false,
      })
      expect(wrapper.findComponent(CartaoPrecoLoja).props('preco')).toMatchObject({ preco: '18.90' })
    })

    it('preço fora do normal pede confirmação na folha: Corrigir volta com o valor digitado; confirmar salva', async () => {
      const suspeito = {
        status: 409,
        data: { erro: 'x', codigo: 'preco_suspeito', referencia: precosCoca[0] },
      }
      vi.mocked(coletas.criarColeta).mockRejectedValueOnce(suspeito).mockRejectedValueOnce(suspeito)
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      const campo = () => wrapper.findComponent(FormularioPreco).find('input').element as HTMLInputElement
      await wrapper.findComponent(FormularioPreco).find('input').setValue('105000')
      await wrapper.findComponent(FormularioPreco).find('form').trigger('submit')
      await flushPromises()

      expect(document.body.textContent).toContain('Está certo, salvar')
      expect(wrapper.findComponent(FormularioPreco).isVisible()).toBe(false)

      botaoNaTela('Corrigir')!.click()
      await flushPromises()
      expect(botaoNaTela('Está certo, salvar')).toBeUndefined()
      expect(campo().value).toBe('1.050,00')

      await wrapper.findComponent(FormularioPreco).find('form').trigger('submit')
      await flushPromises()
      botaoNaTela('Está certo, salvar')!.click()
      await flushPromises()

      expect(coletas.criarColeta).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ preco: '1050.00', confirmado: true }),
      )
      expect(folha(wrapper, 'Registrar preço').props('modelValue')).toBe(false)
      expect(document.body.textContent).toContain('Preço salvo')
    })

    it('erro ao registrar o preço fica no formulário, que continua aberto', async () => {
      vi.mocked(coletas.criarColeta).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(FormularioPreco).vm.$emit('salvar', { preco: '10,50', emPromocao: false })
      await flushPromises()

      expect(folha(wrapper, 'Registrar preço').props('modelValue')).toBe(true)
      expect(document.body.textContent).toContain('Sem conexão com o servidor')
    })

    it('código de barras não encontrado: Cadastrar produto já vem com o código e, salvo, abre o produto para registrar o preço', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(erroHttp(404))
      vi.mocked(produtos.listarUltimosPrecos).mockResolvedValue([])
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      expect(texto(wrapper)).toContain('Produto não encontrado')
      expect(texto(wrapper)).toContain(EAN)

      await botao(wrapper, 'Cadastrar produto')!.trigger('click')
      await flushPromises()
      const formulario = wrapper.findComponent(FormularioProduto)
      expect(formulario.props('ean')).toBe(EAN)
      formulario.vm.$emit('salvar', { nome: 'COCA COLA ZERO PET 2L', marca: null, unidade: null })
      await flushPromises()

      expect(produtos.criarProduto).toHaveBeenCalledWith(expect.anything(), {
        ean: EAN,
        nome: 'COCA COLA ZERO PET 2L',
        marca: null,
        unidade: null,
      })
      expect(folha(wrapper, 'Cadastrar produto').props('modelValue')).toBe(false)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toEqual(coca)
      expect(folha(wrapper, 'Registrar preço').props('modelValue')).toBe(true)
    })

    it('?produto= (vindo de Minhas coletas) abre o produto direto', async () => {
      const wrapper = await montar(false, `/consultar?produto=${cafe.id}`)
      expect(produtos.obterProduto).toHaveBeenCalledWith(expect.anything(), cafe.id)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toEqual(cafe)
    })

    it('?ean= (endereço antigo da coleta) abre pelo código de barras', async () => {
      const wrapper = await montar(false, `/consultar?ean=${EAN}`)
      expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toEqual(coca)
    })

    it('erro de rede aparece num alerta que pode ser fechado', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)
      expect(texto(wrapper)).toContain('Sem conexão com o servidor')
      await wrapper.find('.v-alert .v-alert__close button').trigger('click')
      await flushPromises()
      expect(texto(wrapper)).not.toContain('Sem conexão com o servidor')
    })
  })

  describe('celular', () => {
    it('mostra Escanear e Fotografar lado a lado, sem Usar webcam, e não abre o teclado sozinho', async () => {
      const wrapper = await montar(true)
      expect(botao(wrapper, 'Escanear')).toBeDefined()
      expect(wrapper.findAllComponents(BotaoFotografarProduto).map((b) => b.props('rotulo'))).toEqual(['Fotografar'])
      expect(botao(wrapper, 'Usar webcam')).toBeUndefined()
      const campo = wrapper.findComponent({ name: 'VTextField' })
      expect(campo.props('label')).toBe('Buscar produto')
      expect(campo.props('hint')).toBe('Nome, código da loja ou EAN')
      expect(campoBusca(wrapper).exists()).toBe(true)
      expect(document.activeElement).not.toBe(campoBusca(wrapper).element)
    })

    it('Escanear abre o leitor em tela cheia; o código detectado fecha e mostra o preço', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Escanear')!.trigger('click')
      await flushPromises()
      expect(wrapper.findComponent({ name: 'VDialog' }).props('fullscreen')).toBe(true)

      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('detectado', EAN)
      await flushPromises()
      expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      expect(wrapper.findComponent(CartaoPrecoLoja).exists()).toBe(true)
      // Pronto para escanear o próximo sem voltar de tela.
      expect(botao(wrapper, 'Escanear')).toBeDefined()
    })

    it('sem código de barras, o leitor oferece fotografar o produto', async () => {
      vi.mocked(identificacoes.identificarPorFoto).mockResolvedValue(
        identificacao({ resultado: 'encontrado', por: 'nome', produtos: [itemCafe] }),
      )
      const wrapper = await montar(true)
      await botao(wrapper, 'Escanear')!.trigger('click')
      await flushPromises()

      const semCodigo = wrapper.findAllComponents(BotaoFotografarProduto).find((b) => b.props('rotulo') === 'Sem código? Fotografar o produto')!
      semCodigo.vm.$emit('foto', fotoDoCelular)
      await flushPromises()

      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      expect(identificacoes.identificarPorFoto).toHaveBeenCalledWith(expect.anything(), LOJA.id, fotoReduzida, undefined)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toEqual(cafe)
    })

    it('"Digitar o código" dentro do leitor fecha o diálogo e foca a busca', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Escanear')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('usar-manual')
      await flushPromises()
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      await vi.waitFor(() => expect(document.activeElement).toBe(campoBusca(wrapper).element))
    })

    it('com o produto aberto, a busca sai para o preço caber na tela; Escanear fica e Voltar traz a busca', async () => {
      const wrapper = await montar(true)
      await enviarCodigo(wrapper, EAN)

      expect(wrapper.findComponent(CartaoPrecoLoja).exists()).toBe(true)
      expect(campoDeBusca(wrapper)).toBeUndefined()
      expect(botao(wrapper, 'Escanear')).toBeDefined()

      await botao(wrapper, 'Voltar')!.trigger('click')
      await flushPromises()
      expect(campoDeBusca(wrapper)).toBeDefined()
    })

    it('com o produto aberto, "Digitar o código" no leitor volta para a busca e a foca', async () => {
      const wrapper = await montar(true)
      await enviarCodigo(wrapper, EAN)
      await botao(wrapper, 'Escanear')!.trigger('click')
      await flushPromises()

      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('usar-manual')
      await flushPromises()

      expect(wrapper.findComponent(CartaoPrecoLoja).exists()).toBe(false)
      await vi.waitFor(() => expect(document.activeElement).toBe(campoBusca(wrapper).element))
    })
  })

  describe('identificar pela foto e completar o cadastro', () => {
    async function fotografar(w: Wrapper, resposta: Identificacao) {
      vi.mocked(identificacoes.identificarPorFoto).mockResolvedValue(resposta)
      w.findComponent(BotaoFotografarProduto).vm.$emit('foto', fotoDoCelular)
      await flushPromises()
    }

    it('Fotografar aparece no celular e no notebook', async () => {
      expect(botao(await montar(true), 'Fotografar')).toBeDefined()
      expect(botao(await montar(false), 'Fotografar produto')).toBeDefined()
    })

    it('a foto que acha o produto abre direto com o preço', async () => {
      const wrapper = await montar(true)

      await fotografar(wrapper, identificacao({ resultado: 'encontrado', por: 'ean', produtos: [itemCoca] }))

      expect(identificacoes.identificarPorFoto).toHaveBeenCalledWith(expect.anything(), LOJA.id, fotoReduzida, undefined)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toEqual(coca)
      expect(produtos.listarUltimosPrecos).toHaveBeenCalledWith(expect.anything(), coca.id)
    })

    it('com candidatos pergunta "É este?"; escolher abre o produto', async () => {
      const wrapper = await montar(true)

      await fotografar(wrapper, identificacao({ resultado: 'candidatos', por: 'nome', produtos: [itemCoca, itemCafe] }))
      const lista = wrapper.findComponent(ListaCandidatos)
      expect(lista.props('produtos')).toEqual([itemCoca, itemCafe])
      lista.vm.$emit('escolher', itemCafe)
      await flushPromises()

      expect(wrapper.findComponent(ListaCandidatos).exists()).toBe(false)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toEqual(cafe)
    })

    it('"Nenhum destes" preenche a busca com o que a IA leu', async () => {
      const wrapper = await montar(true)
      await fotografar(wrapper, identificacao({ resultado: 'candidatos', por: 'nome', produtos: [itemCoca] }))

      wrapper.findComponent(ListaCandidatos).vm.$emit('nenhum')
      await flushPromises()

      expect((campoBusca(wrapper).element as HTMLInputElement).value).toBe('COCA COLA ZERO')
      await vi.waitFor(() =>
        expect(precos.pesquisarPrecosDaLoja).toHaveBeenCalledWith(expect.anything(), LOJA.id, 'COCA COLA ZERO'),
      )
    })

    it('foto sem produto no cadastro avisa', async () => {
      const wrapper = await montar(true)

      await fotografar(wrapper, identificacao({ aviso: 'IA indisponível no momento. Procure pelo código de barras ou pelo nome.' }))

      expect(texto(wrapper)).toContain('Não achei este produto pela foto')
      expect(texto(wrapper)).toContain('IA indisponível no momento')
    })

    it('código de barras não cadastrado sugere fotografar a frente', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(erroHttp(404))
      const wrapper = await montar(false)
      await enviarCodigo(wrapper, EAN)

      const frente = wrapper.findAllComponents(BotaoFotografarProduto).find((b) => b.props('rotulo') === 'Fotografar a frente')!
      expect(frente.findComponent({ name: 'VBtn' }).props('color')).toBe('primary')
      expect(botao(wrapper, 'Cadastrar produto')).toBeDefined()
    })

    it('produto com cadastro completo não mostra Completar cadastro', async () => {
      const wrapper = await montar(false)
      await digitar(wrapper, 'cafe')
      await itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!.trigger('click')
      await flushPromises()

      expect(identificacoes.obterSituacaoCadastro).toHaveBeenCalledWith(expect.anything(), cafe.id)
      expect(wrapper.findComponent(BotaoCompletarCadastro).exists()).toBe(false)
    })

    it('cadastro incompleto: Completar cadastro fica abaixo do preço e abre o assistente, que pede a foto', async () => {
      vi.mocked(identificacoes.obterSituacaoCadastro).mockResolvedValue({
        produto: cadastroCafe,
        imagemEcommerce: null,
        pendencias: ['ean', 'marca', 'imagem'],
      })
      const wrapper = await montar(false)
      await digitar(wrapper, 'cafe')
      await itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!.trigger('click')
      await flushPromises()

      const completar = wrapper.findComponent(BotaoCompletarCadastro)
      expect(completar.props('pendencias')).toEqual(['ean', 'marca', 'imagem'])
      // O preço e Registrar preço vêm antes: são o que o repositor procura.
      const html = wrapper.html()
      expect(html.indexOf('data-testid="preco-loja"')).toBeGreaterThan(-1)
      expect(html.indexOf('data-testid="preco-loja"')).toBeLessThan(html.indexOf('Registrar preço'))
      expect(html.indexOf('Registrar preço')).toBeLessThan(html.indexOf('Completar cadastro'))
      completar.vm.$emit('completar')
      await flushPromises()

      const assistente = wrapper.findComponent(AssistenteCadastro)
      expect(assistente.props()).toMatchObject({ passo: 'foto', nomeProduto: cafe.nome, temFoto: false })
      assistente.vm.$emit('foto', fotoDoCelular)
      await flushPromises()
      // A foto tirada no assistente vai com o produto, para a IA conferir.
      expect(identificacoes.identificarPorFoto).toHaveBeenCalledWith(expect.anything(), LOJA.id, fotoReduzida, cafe.id)
      expect(wrapper.findComponent(AssistenteCadastro).props('imagemPrevia')).toBe('/imagens/cafe-ecommerce.jpg')
    })

    it('o painel mostra a categoria do cadastro; a foto fica grande e, se faltar, Adicionar foto abre o assistente', async () => {
      vi.mocked(identificacoes.obterSituacaoCadastro).mockResolvedValue({
        produto: cadastroCafe,
        imagemEcommerce: null,
        pendencias: ['ean', 'imagem'],
      })
      const wrapper = await montar(false)
      await digitar(wrapper, 'cafe')
      await itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!.trigger('click')
      await flushPromises()

      expect(wrapper.findComponent(CartaoPrecoLoja).props()).toMatchObject({ categoria: 'MERCEARIA', subcategoria: 'CAFE' })
      const foto = wrapper.findComponent(ImagemProduto)
      expect(foto.props()).toMatchObject({ nome: cafe.nome, podeAdicionar: true })
      foto.vm.$emit('adicionar')
      await flushPromises()

      expect(wrapper.findComponent(AssistenteCadastro).props()).toMatchObject({ passo: 'foto', nomeProduto: cafe.nome })
    })

    it('com a foto já no cadastro, não oferece Adicionar foto', async () => {
      vi.mocked(identificacoes.obterSituacaoCadastro).mockResolvedValue({
        produto: cadastroCafe,
        imagemEcommerce: '/imagens/cafe.jpg',
        pendencias: ['ean'],
      })
      const wrapper = await montar(false)
      await digitar(wrapper, 'cafe')
      await itemDaLista(wrapper, 'CAFE PIMPINELA 250G GOLDEN')!.trigger('click')
      await flushPromises()

      expect(wrapper.findComponent(ImagemProduto).props('podeAdicionar')).toBe(false)
    })

    it('produto achado pela foto sem escolha: o assistente reaproveita a foto e pede para confirmar', async () => {
      vi.mocked(identificacoes.obterSituacaoCadastro).mockResolvedValue({ produto: cadastroCafe, imagemEcommerce: null, pendencias: ['ean'] })
      const wrapper = await montar(true)
      await fotografar(wrapper, identificacao({ id: 33, resultado: 'encontrado', por: 'nome', produtos: [itemCafe] }))
      wrapper.findComponent(BotaoCompletarCadastro).vm.$emit('completar')
      await flushPromises()

      expect(wrapper.findComponent(AssistenteCadastro).props()).toMatchObject({ passo: 'foto', temFoto: true })
      expect(identificacoes.identificarPorFoto).toHaveBeenCalledTimes(1)
      expect(identificacoes.prepararImagemEcommerce).toHaveBeenCalledWith(expect.anything(), 33)
    })

    it('produto escolhido em "É este?": o assistente pula a foto, salva, fecha e oferece Desfazer', async () => {
      vi.mocked(identificacoes.obterSituacaoCadastro).mockResolvedValue({ produto: cadastroCafe, imagemEcommerce: null, pendencias: ['ean'] })
      const wrapper = await montar(true)
      await fotografar(wrapper, identificacao({ id: 33, resultado: 'candidatos', por: 'nome', produtos: [itemCafe] }))
      wrapper.findComponent(ListaCandidatos).vm.$emit('escolher', itemCafe)
      await flushPromises()
      wrapper.findComponent(BotaoCompletarCadastro).vm.$emit('completar')
      await flushPromises()

      const assistente = () => wrapper.findComponent(AssistenteCadastro)
      expect(assistente().props()).toMatchObject({ passo: 'codigo', temFoto: true })
      expect(identificacoes.identificarPorFoto).toHaveBeenCalledTimes(1)

      assistente().vm.$emit('ean', EAN_CAFE)
      await flushPromises()
      expect(identificacoes.previaCadastro).toHaveBeenCalledWith(expect.anything(), 33, { produtoId: cafe.id, ean: EAN_CAFE })
      vi.mocked(imagens.obterImagemProduto).mockClear()
      assistente().vm.$emit('salvar')
      await flushPromises()

      expect(identificacoes.confirmarCadastro).toHaveBeenCalledWith(expect.anything(), 33, {
        produtoId: cafe.id,
        ean: EAN_CAFE,
        recusados: [],
      })
      expect(assistente().exists()).toBe(false)
      // A foto nova e o EAN gravado já aparecem no produto aberto.
      expect(imagens.obterImagemProduto).toHaveBeenCalledWith(expect.anything(), cafe.id)
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toMatchObject({ ean: EAN_CAFE })
      expect(document.body.textContent).toContain('Cadastro salvo')

      botaoNaTela('Desfazer')!.click()
      await flushPromises()
      expect(identificacoes.desfazerCadastro).toHaveBeenCalledWith(expect.anything(), 33)
      expect(document.body.textContent).toContain('Alterações desfeitas')
      expect(wrapper.findComponent(CartaoPrecoLoja).props('produto')).toMatchObject({ ean: null })
    })
  })
  describe('No caixa', () => {
    const caixa = {
      ultimaVenda: { preco: '12.50', vendidoEm: '2026-12-11T13:00:00.000Z', emPromocao: false },
      vendidos7Dias: '32.000', unidade: 'UN',
      gondola: { preco: '11.99', coletadoEm: '2026-12-01T10:00:00.000Z', emPromocao: false },
      divergencia: 'caixa_acima' as const,
    }
    const abrirCoca = async () => {
      const wrapper = await montar(false)
      await digitar(wrapper, 'coca')
      await itemDaLista(wrapper, 'COCA COLA ZERO PET 2L')!.trigger('click')
      await flushPromises()
      return wrapper
    }

    beforeEach(() => {
      vi.mocked(caixaServico.obterCaixaProduto).mockReset().mockResolvedValue(caixa)
    })

    it('na loja própria busca o caixa do produto e mostra a linha e a divergência', async () => {
      useLojaAtual().definir({ ...LOJA, propria: true })
      const wrapper = await abrirCoca()
      expect(caixaServico.obterCaixaProduto).toHaveBeenCalledWith(expect.anything(), LOJA.id, coca.id)
      expect(texto(wrapper)).toContain('No caixa: R$ 12,50')
      expect(texto(wrapper)).toContain('Caixa diferente da gôndola')
    })

    it('em loja que não é a própria não chama a API nem mostra a linha', async () => {
      const wrapper = await abrirCoca()
      expect(caixaServico.obterCaixaProduto).not.toHaveBeenCalled()
      expect(texto(wrapper)).not.toContain('No caixa')
    })

    it('se a API falhar, o cartão aparece sem a linha', async () => {
      useLojaAtual().definir({ ...LOJA, propria: true })
      vi.mocked(caixaServico.obterCaixaProduto).mockRejectedValue(erroHttp(500))
      const wrapper = await abrirCoca()
      expect(texto(wrapper)).toContain('COCA COLA ZERO PET 2L')
      expect(texto(wrapper)).not.toContain('No caixa')
    })

    it('depois de registrar o preço busca o caixa de novo, para a divergência não ficar velha', async () => {
      useLojaAtual().definir({ ...LOJA, propria: true })
      const wrapper = await abrirCoca()
      expect(texto(wrapper)).toContain('Caixa diferente da gôndola')
      // Páginas de testes anteriores seguem montadas e também chamam o mock: conta só daqui em diante.
      vi.mocked(caixaServico.obterCaixaProduto).mockClear()
      vi.mocked(caixaServico.obterCaixaProduto).mockResolvedValue({ ...caixa, divergencia: null })
      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(FormularioPreco).vm.$emit('salvar', { preco: '12,50', emPromocao: false })
      await flushPromises()

      expect(caixaServico.obterCaixaProduto).toHaveBeenCalledTimes(1)
      expect(caixaServico.obterCaixaProduto).toHaveBeenCalledWith(expect.anything(), LOJA.id, coca.id)
      expect(texto(wrapper)).not.toContain('Caixa diferente da gôndola')
    })

    it('se o registro do preço falhar, o caixa não é buscado de novo', async () => {
      useLojaAtual().definir({ ...LOJA, propria: true })
      vi.mocked(coletas.criarColeta).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await abrirCoca()
      vi.mocked(caixaServico.obterCaixaProduto).mockClear()
      await botao(wrapper, 'Registrar preço')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(FormularioPreco).vm.$emit('salvar', { preco: '12,50', emPromocao: false })
      await flushPromises()
      expect(caixaServico.obterCaixaProduto).not.toHaveBeenCalled()
    })
  })
})
