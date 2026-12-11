import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ImportarPagina from '~/pages/estoque/importar.vue'
import * as importacao from '~/servicos/importacao'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/importacao', () => ({
  previaImportacao: vi.fn(),
  importarVendas: vi.fn(),
  listarImportacoes: vi.fn(),
}))

const arquivoJson = { produtos: [], vendas: [] }
const arquivo = (conteudo: string) => ({ text: async () => conteudo }) as unknown as File
const previa = (extra = {}) => ({
  jaImportado: false,
  totais: { produtos: 142, produtosNovos: 100, produtosExistentes: 42, semEan: 7, vendas: 239 },
  periodo: { inicio: '2026-09-01', fim: '2026-09-19' },
  avisos: [{ linha: 4, codigoProduto: '55', mensagem: 'Quantidade fracionada' }],
  conflitos: [],
  ...extra,
})
const resultado = { importacaoId: 9, produtosCriados: 100, produtosExistentes: 42, movimentos: 239, coletas: 239 }
const historico = [{
  id: 8, origem: 'x', periodoInicio: '2026-08-01', periodoFim: '2026-08-31',
  totalProdutos: 120, totalVendas: 200, importadoPor: 1, criadoEm: '2026-09-01T10:00:00.000Z',
}]

type Wrapper = VueWrapper

async function montar() {
  useTokenAcesso().value = 'token'
  const wrapper = await mountSuspended(ImportarPagina, { route: '/estoque/importar', attachTo: document.body })
  await flushPromises()
  return wrapper
}
async function escolher(w: Wrapper, conteudo: string) {
  w.findComponent({ name: 'VFileInput' }).vm.$emit('update:modelValue', [arquivo(conteudo)])
  await flushPromises()
}
const botao = (w: Wrapper, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))
const confirmar = (w: Wrapper) => botao(w, 'Confirmar importação')!

describe('página /estoque/importar', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.mocked(importacao.previaImportacao).mockReset().mockResolvedValue(previa())
    vi.mocked(importacao.importarVendas).mockReset().mockResolvedValue(resultado)
    vi.mocked(importacao.listarImportacoes).mockReset().mockResolvedValue(historico)
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
  })

  it('tem voltar para /estoque, seletor de .json e o histórico da loja', async () => {
    const wrapper = await montar()
    expect(wrapper.findAllComponents({ name: 'VBtn' }).some((b) => b.props('to') === '/estoque')).toBe(true)
    expect(wrapper.find('input[type="file"]').attributes('accept')).toBe('.json,application/json')
    expect(importacao.listarImportacoes).toHaveBeenCalledWith(expect.anything(), 3)
    expect(wrapper.text()).toContain('Importações anteriores')
    expect(wrapper.text()).toContain('01/08/2026')
    expect(wrapper.text()).toContain('200')
  })

  it('arquivo válido mostra totais, período e avisos', async () => {
    const wrapper = await montar()
    await escolher(wrapper, JSON.stringify(arquivoJson))
    expect(importacao.previaImportacao).toHaveBeenCalledWith(expect.anything(), 3, arquivoJson)
    const texto = wrapper.text()
    expect(texto).toContain('142')
    expect(texto).toContain('100')
    expect(texto).toContain('239')
    expect(texto).toContain('7')
    expect(texto).toContain('01/09/2026')
    expect(texto).toContain('19/09/2026')
    expect(wrapper.findComponent({ name: 'VExpansionPanels' }).exists()).toBe(true)
    expect(texto).toContain('Quantidade fracionada')
    expect(confirmar(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('arquivo inválido mostra o erro e não pede a prévia', async () => {
    const wrapper = await montar()
    await escolher(wrapper, 'lixo')
    expect(wrapper.text()).toContain('Arquivo inválido: não é um JSON de importação de vendas')
    expect(importacao.previaImportacao).not.toHaveBeenCalled()
    expect(botao(wrapper, 'Confirmar importação')).toBeUndefined()
  })

  it('conflitos aparecem em alerta e desabilitam a confirmação', async () => {
    vi.mocked(importacao.previaImportacao).mockResolvedValue(previa({ conflitos: [{ codigoProduto: '10', mensagem: 'EAN diferente do cadastro' }] }))
    const wrapper = await montar()
    await escolher(wrapper, JSON.stringify(arquivoJson))
    expect(wrapper.text()).toContain('EAN diferente do cadastro')
    expect(confirmar(wrapper).attributes('disabled')).toBeDefined()
  })

  it('já importado mostra aviso e desabilita a confirmação', async () => {
    vi.mocked(importacao.previaImportacao).mockResolvedValue(previa({ jaImportado: true }))
    const wrapper = await montar()
    await escolher(wrapper, JSON.stringify(arquivoJson))
    expect(wrapper.text()).toContain('já foi importado')
    expect(confirmar(wrapper).attributes('disabled')).toBeDefined()
  })

  it('confirmar mostra o resultado com links e recarrega o histórico', async () => {
    const wrapper = await montar()
    await escolher(wrapper, JSON.stringify(arquivoJson))
    await confirmar(wrapper).trigger('click')
    await flushPromises()
    expect(importacao.importarVendas).toHaveBeenCalledWith(expect.anything(), 3, arquivoJson)
    expect(wrapper.text()).toContain('Importação concluída')
    expect(wrapper.findAllComponents({ name: 'VBtn' }).find((b) => b.props('to') === '/estoque' && b.text().includes('Ver estoque'))).toBeDefined()
    expect(importacao.listarImportacoes).toHaveBeenCalledTimes(2)

    await botao(wrapper, 'Importar outro arquivo')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('Importação concluída')
    expect(wrapper.find('input[type="file"]').exists()).toBe(true)
  })

  it('409 ao confirmar mostra que o arquivo já foi importado', async () => {
    vi.mocked(importacao.importarVendas).mockRejectedValue({ status: 409, data: { erro: 'x' } })
    const wrapper = await montar()
    await escolher(wrapper, JSON.stringify(arquivoJson))
    await confirmar(wrapper).trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Este arquivo já foi importado nesta loja')
  })

  it('loja não própria mostra a mensagem com link para /estoque', async () => {
    vi.mocked(importacao.listarImportacoes).mockRejectedValue({ status: 422, data: { erro: 'Estoque só existe para loja própria' } })
    const wrapper = await montar()
    expect(wrapper.find('.v-alert').text()).toContain('Estoque só existe para loja própria')
    expect(wrapper.find('.v-alert').findAllComponents({ name: 'VBtn' }).some((b: VueWrapper<any>) => b.props('to') === '/estoque')).toBe(true)
  })
})
