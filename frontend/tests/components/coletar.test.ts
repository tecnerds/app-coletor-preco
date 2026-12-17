import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ColetarPagina from '~/pages/coletar.vue'
import FolhaRegistroPreco from '~/components/FolhaRegistroPreco.vue'
import FormularioProduto from '~/components/FormularioProduto.vue'
import LeitorCodigoBarras from '~/components/LeitorCodigoBarras.vue'
import * as coletas from '~/servicos/coletas'
import * as servico from '~/servicos/lista-coleta'
import * as produtos from '~/servicos/produtos'
import type { ItemListaColeta, ListaColeta, SituacaoColeta } from '~/types/api'

const { tela } = vi.hoisted(() => ({ tela: { mobile: true } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/lista-coleta', () => ({
  obterListaColeta: vi.fn(),
  marcarNaoEncontrado: vi.fn(),
  desmarcarNaoEncontrado: vi.fn(),
  listarAjustes: vi.fn(),
  ajustarLista: vi.fn(),
  removerAjuste: vi.fn(),
}))
vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), excluirColeta: vi.fn() }))
vi.mock('~/servicos/produtos', () => ({
  consultarPrecoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  buscarProdutos: vi.fn(),
}))
vi.mock('vue-qrcode-reader', async () => {
  const { defineComponent, h } = await import('vue')
  const falso = (name: string) => defineComponent({ name, setup: () => () => h('div') })
  return { QrcodeStream: falso('QrcodeStreamFalso'), QrcodeCapture: falso('QrcodeCaptureFalso'), setZXingModuleOverrides: vi.fn() }
})
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/x.wasm' }))

const EAN_CAFE = '7891000100103'
const EAN_COCA = '7894900701517'
const haDias = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString()
const produto = (id: number, nome: string, ean: string | null = null) => ({ id, ean, ncm: null, nome, marca: null, unidade: 'UN', criadoEm: '' })
const item = (id: number, nome: string, situacao: SituacaoColeta, extra: Partial<ItemListaColeta> = {}): ItemListaColeta => ({
  produto: produto(id, nome),
  codigo: null,
  preco: null,
  emPromocao: false,
  coletadoEm: null,
  imagem: null,
  origem: null,
  situacao,
  ...extra,
})
const cafe = item(1, 'CAFE PILAO', 'pendente', {
  produto: produto(1, 'CAFE PILAO', EAN_CAFE),
  codigo: '000123',
  preco: '18.99',
  coletadoEm: haDias(8),
  origem: 'manual',
})
const arroz = item(2, 'ARROZ', 'pendente')
const leite = item(3, 'LEITE', 'em_dia', { preco: '5.49', coletadoEm: haDias(1), origem: 'manual' })
const lista = (itens: ItemListaColeta[]): ListaColeta => {
  const quantos = (s: SituacaoColeta) => itens.filter((i) => i.situacao === s).length
  return {
    itens,
    resumo: { total: itens.length, emDia: quantos('em_dia'), naoEncontrados: quantos('nao_encontrado'), pendentes: quantos('pendente') },
  }
}
const coletaSalva = {
  id: 40,
  produtoId: 1,
  lojaId: 3,
  preco: '18.99',
  emPromocao: false,
  coletadoEm: haDias(0),
  coletadoPor: 1,
  origem: 'manual' as const,
  criadoEm: '',
}
const conta = (perfil: 'admin' | 'repositor') => ({ id: 1, nome: 'Ana', email: 'a@x.com', perfil, ativo: true, criadoEm: '' })

let wrapper: VueWrapper
async function montar() {
  wrapper = (await mountSuspended(ColetarPagina, { route: '/coletar', attachTo: document.body })) as unknown as VueWrapper
  await flushPromises()
}
const texto = () => wrapper.text().replace(/\s+/g, ' ')
const naTela = () => document.body.textContent!.replace(/\s+/g, ' ')
const nomes = () => wrapper.findAll('.v-list-item-title').map((t) => t.text())
const botaoNaTela = (rotulo: string) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(rotulo)) as HTMLButtonElement | undefined
async function tocar(rotulo: string) {
  botaoNaTela(rotulo)!.click()
  await flushPromises()
}
async function tocarItem(nome: string) {
  await wrapper.findAll('.v-list-item').find((i) => i.text().includes(nome))!.trigger('click')
  await flushPromises()
}
async function filtrar(rotulo: string) {
  await wrapper.findAll('.v-chip').find((c) => c.text().includes(rotulo))!.trigger('click')
  await flushPromises()
}
const folha = () => wrapper.findComponent(FolhaRegistroPreco)
const leitor = () => wrapper.findComponent(LeitorCodigoBarras)
async function ler(codigo: string) {
  leitor().vm.$emit('detectado', codigo)
  await flushPromises()
}

describe('página /coletar (Coleta)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    tela.mobile = true
    useState('usuario').value = conta('repositor')
    useTokenAcesso().value = 'token'
    useLojaAtual().definir({ id: 3, nome: 'SuperBom', rede: null })
    vi.mocked(servico.obterListaColeta).mockReset().mockResolvedValue(lista([cafe, arroz, leite]))
    vi.mocked(servico.marcarNaoEncontrado).mockReset().mockResolvedValue(undefined)
    vi.mocked(servico.desmarcarNaoEncontrado).mockReset().mockResolvedValue(undefined)
    vi.mocked(servico.listarAjustes).mockReset().mockResolvedValue([])
    vi.mocked(servico.ajustarLista).mockReset().mockResolvedValue(undefined)
    vi.mocked(servico.removerAjuste).mockReset().mockResolvedValue(undefined)
    vi.mocked(coletas.criarColeta).mockReset().mockResolvedValue(coletaSalva)
    vi.mocked(coletas.excluirColeta).mockReset().mockResolvedValue(undefined)
    vi.mocked(produtos.buscarProdutos).mockReset().mockResolvedValue([])
    vi.mocked(produtos.consultarPrecoPorEan)
      .mockReset()
      .mockResolvedValue({ produto: produto(8, 'COCA COLA', EAN_COCA), precos: [] })
  })
  afterEach(() => wrapper?.unmount())

  describe('lista', () => {
    it('mostra a loja, quanto falta e os pendentes, com o preço que já se conhece', async () => {
      await montar()
      expect(texto()).toContain('SuperBom')
      expect(texto()).toContain('1 de 3 em dia')
      expect(nomes()).toEqual(['CAFE PILAO', 'ARROZ'])
      expect(texto()).toContain('Cód. 000123 · há 8 dias')
      expect(texto()).toContain('R$ 18,99')
      expect(texto()).toContain('sem preço')
    })

    it('os filtros mostram os que estão em dia e os não encontrados', async () => {
      await montar()
      await filtrar('Em dia')
      expect(nomes()).toEqual(['LEITE'])
      await filtrar('Não encontrados')
      expect(nomes()).toEqual([])
      expect(texto()).toContain('Nenhum produto marcado como não encontrado')
    })

    it('preço do caixa é identificado, porque não conta como coleta', async () => {
      vi.mocked(servico.obterListaColeta).mockResolvedValue(lista([{ ...cafe, codigo: null, origem: 'nfce' }]))
      await montar()
      expect(texto()).toContain('no caixa há 8 dias')
    })

    it('com tudo coletado, comemora em vez de mostrar uma lista vazia', async () => {
      vi.mocked(servico.obterListaColeta).mockResolvedValue(lista([leite]))
      await montar()
      expect(texto()).toContain('Nada pendente nesta loja')
    })

    it('lista vazia explica de onde ela vem', async () => {
      vi.mocked(servico.obterListaColeta).mockResolvedValue(lista([]))
      await montar()
      expect(texto()).toContain('A lista ainda está vazia')
      expect(texto()).toContain('vendas')
    })

    it('se não carregar, oferece tentar de novo', async () => {
      vi.mocked(servico.obterListaColeta).mockRejectedValueOnce(new Error('rede'))
      await montar()
      expect(texto()).toContain('Sem conexão')
      expect(texto()).not.toContain('A lista ainda está vazia')
      await tocar('Tentar de novo')
      expect(nomes()).toEqual(['CAFE PILAO', 'ARROZ'])
    })
  })

  describe('registrar tocando no item', () => {
    it('Mesmo preço grava com um toque, atualiza a lista e não abre a câmera', async () => {
      await montar()
      await tocarItem('CAFE PILAO')
      vi.mocked(servico.obterListaColeta).mockResolvedValue(lista([arroz, leite, { ...cafe, situacao: 'em_dia' }]))
      await tocar('Mesmo preço')

      expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), { produtoId: 1, lojaId: 3, preco: '18.99', emPromocao: false })
      expect(folha().props('modelValue')).toBe(false)
      expect(nomes()).toEqual(['ARROZ'])
      expect(texto()).toContain('2 de 3 em dia')
      expect(naTela()).toContain('Preço salvo: R$ 18,99')
      expect(leitor().exists()).toBe(false)
    })

    it('Desfazer exclui o preço e o item volta', async () => {
      await montar()
      await tocarItem('CAFE PILAO')
      await tocar('Mesmo preço')
      vi.mocked(servico.obterListaColeta).mockClear()
      await tocar('Desfazer')
      expect(coletas.excluirColeta).toHaveBeenCalledWith(expect.anything(), 40)
      expect(servico.obterListaColeta).toHaveBeenCalledTimes(1)
      expect(naTela()).toContain('Preço desfeito')
    })

    it('Não achei nesta loja tira dos pendentes, com Desfazer', async () => {
      await montar()
      await tocarItem('ARROZ')
      vi.mocked(servico.obterListaColeta).mockResolvedValue(lista([cafe, { ...arroz, situacao: 'nao_encontrado' }, leite]))
      await tocar('Não achei nesta loja')
      expect(servico.marcarNaoEncontrado).toHaveBeenCalledWith(expect.anything(), 3, 2)
      expect(folha().props('modelValue')).toBe(false)
      expect(nomes()).toEqual(['CAFE PILAO'])

      await tocar('Desfazer')
      expect(servico.desmarcarNaoEncontrado).toHaveBeenCalledWith(expect.anything(), 3, 2)
    })

    it('se "Não achei" falhar, a folha continua aberta com o motivo', async () => {
      vi.mocked(servico.marcarNaoEncontrado).mockRejectedValue(new Error('rede'))
      await montar()
      await tocarItem('ARROZ')
      await tocar('Não achei nesta loja')
      expect(folha().props('modelValue')).toBe(true)
      expect(naTela()).toContain('Sem conexão')
    })

    it('só o pendente oferece Não achei, e repositor não vê as opções do administrador', async () => {
      await montar()
      await filtrar('Em dia')
      await tocarItem('LEITE')
      expect(botaoNaTela('Não achei')).toBeUndefined()
      expect(botaoNaTela('Tirar da lista')).toBeUndefined()
      expect(botaoNaTela('Ajustar lista')).toBeUndefined()
    })
  })

  describe('leitura contínua', () => {
    it('escaneia, salva e a câmera volta para o próximo, com Desfazer à mão', async () => {
      await montar()
      await tocar('Escanear')
      expect(leitor().props('ignorar')).toBe('')
      await ler(EAN_CAFE)
      expect(leitor().exists()).toBe(false)
      expect(naTela()).toContain('CAFE PILAO')
      // Quem escaneou está com o produto na mão.
      expect(botaoNaTela('Não achei')).toBeUndefined()

      await tocar('Mesmo preço')
      expect(leitor().exists()).toBe(true)
      expect(leitor().props('ignorar')).toBe(EAN_CAFE)
      expect(naTela()).toContain('Preço salvo')
      expect(botaoNaTela('Desfazer')).toBeDefined()

      await ler(EAN_COCA)
      expect(folha().props()).toMatchObject({ modelValue: true, produtoNome: 'COCA COLA', ultimo: null })
      // O aviso do anterior sai da frente do botão Salvar.
      expect(botaoNaTela('Desfazer')).toBeUndefined()
    })

    it('fechar a câmera encerra', async () => {
      await montar()
      await tocar('Escanear')
      ;(document.querySelector('button[aria-label="Fechar"]') as HTMLButtonElement).click()
      await flushPromises()
      expect(leitor().exists()).toBe(false)
    })

    it('código não cadastrado: continuar escaneando ou cadastrar e seguir para o preço', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue({ status: 404, data: { erro: 'x' } })
      vi.mocked(produtos.criarProduto).mockResolvedValue(produto(9, 'PRODUTO NOVO', EAN_COCA))
      await montar()
      await tocar('Escanear')
      await ler(EAN_COCA)
      expect(naTela()).toContain(EAN_COCA)
      await tocar('Continuar escaneando')
      expect(leitor().exists()).toBe(true)

      await ler(EAN_COCA)
      await tocar('Cadastrar')
      wrapper.findComponent(FormularioProduto).vm.$emit('salvar', { nome: 'PRODUTO NOVO', marca: null, unidade: null })
      await flushPromises()
      expect(folha().props()).toMatchObject({ modelValue: true, produtoNome: 'PRODUTO NOVO' })
    })

    it('dá para digitar o código, e a digitação continua depois de salvar', async () => {
      await montar()
      await tocar('Escanear')
      leitor().vm.$emit('usar-manual')
      await flushPromises()
      const digitar = wrapper.findComponent({ name: 'EanManual' })
      digitar.vm.$emit('buscar', EAN_CAFE)
      await flushPromises()
      await tocar('Mesmo preço')
      expect(wrapper.findComponent({ name: 'EanManual' }).exists()).toBe(true)
      await tocar('Usar a câmera')
      expect(leitor().exists()).toBe(true)
    })
  })

  describe('administrador', () => {
    beforeEach(() => {
      useState('usuario').value = conta('admin')
    })

    it('Tirar da lista, na folha do item, vale para todas as lojas', async () => {
      await montar()
      await tocarItem('ARROZ')
      vi.mocked(servico.obterListaColeta).mockResolvedValue(lista([cafe, leite]))
      await tocar('Tirar da lista')
      expect(servico.ajustarLista).toHaveBeenCalledWith(expect.anything(), 2, 'tirar')
      expect(folha().props('modelValue')).toBe(false)
      expect(nomes()).toEqual(['CAFE PILAO'])
      expect(naTela()).toContain('saiu da lista de todas as lojas')
    })

    it('Ajustar lista mostra os ajustes feitos e volta ao automático', async () => {
      vi.mocked(servico.listarAjustes).mockResolvedValue([
        { produtoId: 5, produtoNome: 'BISC. DE FUBA', tipo: 'tirar', ajustadoPor: 'Ana', ajustadoEm: haDias(3) },
      ])
      await montar()
      await tocar('Ajustar lista')
      expect(naTela()).toContain('BISC. DE FUBA')
      expect(naTela()).toContain('Tirado por Ana · há 3 dias')

      vi.mocked(servico.obterListaColeta).mockClear()
      await tocar('Voltar ao automático')
      expect(servico.removerAjuste).toHaveBeenCalledWith(expect.anything(), 5)
      expect(servico.obterListaColeta).toHaveBeenCalledTimes(1)
    })

    it('Ajustar lista busca um produto e o inclui', async () => {
      vi.mocked(produtos.buscarProdutos).mockResolvedValue([produto(8, 'COCA COLA ZERO')])
      await montar()
      await tocar('Ajustar lista')
      const campo = document.querySelector<HTMLInputElement>('[data-testid="ajustes-lista"] input')!
      campo.value = 'coca'
      campo.dispatchEvent(new Event('input'))
      await vi.waitFor(() => expect(naTela()).toContain('COCA COLA ZERO'))
      vi.mocked(servico.listarAjustes).mockResolvedValue([
        { produtoId: 8, produtoNome: 'COCA COLA ZERO', tipo: 'incluir', ajustadoPor: 'Ana', ajustadoEm: haDias(0) },
      ])
      await tocar('Incluir')
      expect(servico.ajustarLista).toHaveBeenCalledWith(expect.anything(), 8, 'incluir')
      expect(naTela()).toContain('Incluído por Ana')
      expect(botaoNaTela('Incluir')).toBeUndefined()
    })
  })
})
