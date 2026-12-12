import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ImportarPagina from '~/pages/estoque/importar.vue'
import * as importacao from '~/servicos/importacao'
import * as nfce from '~/servicos/nfce'

mockNuxtImport('useDisplay', () => () => ({ mobile: ref(false) }))
vi.mock('~/servicos/importacao', () => ({ previaImportacao: vi.fn(), importarVendas: vi.fn(), listarImportacoes: vi.fn() }))
vi.mock('~/servicos/nfce', () => ({ previaNfce: vi.fn(), importarNfce: vi.fn(), conferirRelatorioNfce: vi.fn() }))

const previa = (extra = {}) => ({
  cnpjEmitente: '11222333000181', cnpjNovoNaLoja: true,
  notas: { novas: 2, canceladas: 0, jaImportadas: 0, cancelamentosDeImportadas: 0 },
  periodo: { inicio: '2026-11-01', fim: '2026-11-02' }, valorTotal: '57.85', itens: 3,
  produtos: { existentes: 0, novos: 2 }, eansRecuperados: [], ncmsPreenchidos: 3,
  divergencias: [], numerosFaltando: [], ignorados: [], avisos: [],
  ...extra,
})
const conferencia = {
  periodo: { inicio: '2026-11-01', fim: '2026-11-03' }, naLista: 1011, importadas: 575,
  faltando: [{ linha: 12, chave: '7'.repeat(44), numero: 16780, serie: 22, dia: '2026-11-03', valorTotal: '28.70', extraido: true }],
  chavesInvalidas: [], valoresDiferentes: [], valorNaLista: '29018.36', valorImportadoNaLista: '16500.00',
  valorImportado: '16500.00', somaConfere: true, foraDaLista: 0,
}
const planilha = new File([new Uint8Array([0xd0, 0xcf])], 'relatorio.xls')
const TITULO_CONFERENCIA = 'Conferir com o relatório do Gerenciador de XML (.xls)'
const resultado = { importacaoId: 3, notas: 4, canceladas: 1, cancelamentos: 2, produtosCriados: 1, movimentos: 7, coletas: 6, eansRecuperados: 1, ncmsPreenchidos: 3 }
const xml = (nome: string, caminho = '', conteudo = '<nfe/>') =>
  ({ name: nome, webkitRelativePath: caminho, text: async () => conteudo }) as unknown as File

async function montar() {
  useTokenAcesso().value = 'token'
  const wrapper = await mountSuspended(ImportarPagina, { route: '/estoque/importar', attachTo: document.body })
  await flushPromises()
  return wrapper
}
const botao = (w: VueWrapper, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))

async function escolherOrigemNfce(w: VueWrapper) {
  await botao(w, 'Pasta de XML da NFC-e (Alterdata)')!.trigger('click')
  await flushPromises()
}
async function escolherPasta(w: VueWrapper, arquivos: File[]) {
  const input = w.find('input[webkitdirectory]')
  Object.defineProperty(input.element, 'files', { value: arquivos, configurable: true })
  await input.trigger('change')
  await flushPromises()
}
async function prepararPrevia(extra = {}) {
  vi.mocked(nfce.previaNfce).mockResolvedValue(previa(extra))
  const w = await montar()
  await escolherOrigemNfce(w)
  await escolherPasta(w, [xml('a.xml', 'mes/a.xml'), xml('b.XML'), xml('x.txt')])
  return w
}

describe('página /estoque/importar: origem pasta de XML da NFC-e', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.mocked(importacao.listarImportacoes).mockReset().mockResolvedValue([])
    vi.mocked(nfce.previaNfce).mockReset()
    vi.mocked(nfce.importarNfce).mockReset().mockResolvedValue(resultado)
    vi.mocked(nfce.conferirRelatorioNfce).mockReset().mockResolvedValue(conferencia)
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
  })

  it('começa na origem JSON e a pasta só aparece ao escolher a origem NFC-e', async () => {
    const w = await montar()
    expect(w.findComponent({ name: 'VFileInput' }).exists()).toBe(true)
    expect(w.find('input[webkitdirectory]').exists()).toBe(false)
    await escolherOrigemNfce(w)
    expect(w.findAllComponents({ name: 'VFileInput' }).some((c) => c.props('label')?.includes('.json'))).toBe(false)
    const input = w.find('input[webkitdirectory]')
    expect(input.exists()).toBe(true)
    expect(input.attributes('multiple')).toBeDefined()
    expect(botao(w, 'Escolher pasta')).toBeDefined()
  })

  it('o seletor de origem ocupa uma linha só dele e não encolhe os botões', async () => {
    const w = await montar()
    const seletor = w.find('[role="group"][aria-label="Origem das vendas"]')
    expect(seletor.exists()).toBe(true)
    // d-flex: bloco na linha inteira, e o "Escolher pasta" vai para a linha de baixo.
    // h-auto anulava os 48 px do grupo; os botões (height: auto no grupo) encolhiam para a altura do texto.
    expect(seletor.classes()).toContain('d-flex')
    expect(seletor.classes()).not.toContain('h-auto')
    expect(seletor.classes()).not.toContain('flex-wrap')
  })

  it('no celular o rótulo da origem NFC-e é curto; o completo aparece da tela sm para cima', async () => {
    const w = await montar()
    const opcao = botao(w, 'XML da NFC-e')!
    expect(opcao.find('.d-sm-none').text()).toBe('XML da NFC-e')
    expect(opcao.find('.d-none.d-sm-inline').text()).toBe('Pasta de XML da NFC-e (Alterdata)')
  })

  it('ler a pasta mostra quantos XMLs foram lidos e a prévia', async () => {
    const w = await prepararPrevia()
    expect(nfce.previaNfce).toHaveBeenCalledWith(expect.anything(), 3, {
      arquivos: [{ nome: 'mes/a.xml', conteudo: '<nfe/>' }, { nome: 'b.XML', conteudo: '<nfe/>' }],
    })
    const texto = w.text()
    expect(texto).toContain('2 arquivos XML lidos')
    expect(texto).toContain('11.222.333/0001-81')
    expect(texto).toContain('será gravado na loja')
    expect(botao(w, 'Importar')!.attributes('disabled')).toBeUndefined()
  })

  it('sem notas novas, canceladas nem cancelamentos o botão Importar fica desabilitado', async () => {
    const w = await prepararPrevia({ notas: { novas: 0, canceladas: 0, jaImportadas: 5, cancelamentosDeImportadas: 0 } })
    expect(botao(w, 'Importar')!.attributes('disabled')).toBeDefined()
  })

  it('importar envia o lote, mostra o progresso e depois o resultado, e atualiza o histórico', async () => {
    const w = await prepararPrevia()
    let liberar!: (r: typeof resultado) => void
    vi.mocked(nfce.importarNfce).mockReturnValue(new Promise((r) => (liberar = r)))
    await botao(w, 'Importar')!.trigger('click')
    await flushPromises()
    expect(w.findComponent({ name: 'VProgressLinear' }).exists()).toBe(true)
    expect(w.findComponent({ name: 'VProgressLinear' }).props('indeterminate')).toBe(true)

    liberar(resultado)
    await flushPromises()
    expect(nfce.importarNfce).toHaveBeenCalledWith(expect.anything(), 3, {
      arquivos: [{ nome: 'mes/a.xml', conteudo: '<nfe/>' }, { nome: 'b.XML', conteudo: '<nfe/>' }],
    })
    const texto = w.text()
    expect(texto).toContain('Importação concluída')
    for (const parte of ['4 notas importadas', '1 cancelada', '2 cancelamentos', '1 produto criado', '7 movimentos', '6 preços gravados', '1 EAN recuperado', '3 NCMs preenchidos']) {
      expect(texto).toContain(parte)
    }
    expect(importacao.listarImportacoes).toHaveBeenCalledTimes(2)
  })

  it('413 mostra a mensagem de lote grande demais', async () => {
    vi.mocked(nfce.previaNfce).mockRejectedValue({ status: 413, data: { erro: 'x' } })
    const w = await montar()
    await escolherOrigemNfce(w)
    await escolherPasta(w, [xml('a.xml')])
    expect(w.text()).toContain('Lote grande demais: importe uma pasta menor, por exemplo um mês por vez')
  })

  it('erro da API aparece com a mensagem dela', async () => {
    vi.mocked(nfce.previaNfce).mockRejectedValue({ status: 409, data: { erro: 'As notas são do CNPJ 11.222.333/0001-81, que já é da loja Centro' } })
    const w = await montar()
    await escolherOrigemNfce(w)
    await escolherPasta(w, [xml('a.xml')])
    expect(w.text()).toContain('que já é da loja Centro')
  })

  it('422 de loja não própria oferece ir para o estoque', async () => {
    vi.mocked(nfce.previaNfce).mockRejectedValue({ status: 422, data: { erro: 'Importação só existe para loja própria' } })
    const w = await montar()
    await escolherOrigemNfce(w)
    await escolherPasta(w, [xml('a.xml')])
    expect(w.find('.v-alert').text()).toContain('Importação só existe para loja própria')
    expect(w.find('.v-alert').findAllComponents({ name: 'VBtn' }).some((b: VueWrapper<any>) => b.props('to') === '/estoque')).toBe(true)
  })

  describe('conferência com a planilha do Gerenciador de XML', () => {
    const campoPlanilha = (w: VueWrapper) => w.findAllComponents({ name: 'VFileInput' }).find((c) => c.props('label')?.includes('.xls'))!
    async function escolherPlanilha(w: VueWrapper) {
      campoPlanilha(w).vm.$emit('update:modelValue', [planilha])
      await flushPromises()
    }

    it('só aparece na origem NFC-e', async () => {
      const w = await montar()
      expect(w.text()).not.toContain(TITULO_CONFERENCIA)
      await escolherOrigemNfce(w)
      expect(w.text()).toContain(TITULO_CONFERENCIA)
      expect(campoPlanilha(w).find('input').attributes('accept')).toContain('.xls')
    })

    it('enviar a planilha mostra o resumo, a soma e as notas que faltam', async () => {
      const w = await montar()
      await escolherOrigemNfce(w)
      await escolherPlanilha(w)
      expect(nfce.conferirRelatorioNfce).toHaveBeenCalledWith(expect.anything(), 3, planilha)
      const t = w.text().replace(/\s/g, ' ')
      expect(t).toContain('1.011 na lista × 575 importadas · faltam 1')
      expect(t).toContain('Soma confere')
      expect(t).toContain('16780')
      expect(w.findComponent({ name: 'ConferenciaNfce' }).exists()).toBe(true)
    })

    it('copiar chaves grava as chaves no clipboard, uma por linha', async () => {
      const escrever = vi.fn().mockResolvedValue(undefined)
      vi.stubGlobal('navigator', { clipboard: { writeText: escrever } })
      const w = await montar()
      await escolherOrigemNfce(w)
      await escolherPlanilha(w)
      await botao(w, 'Copiar chaves')!.trigger('click')
      await flushPromises()
      expect(escrever).toHaveBeenCalledWith('7'.repeat(44))
      expect(w.text()).toContain('Chaves copiadas')
      vi.unstubAllGlobals()
    })

    it('413 mostra "Planilha grande demais (máx. 10 MB)"', async () => {
      vi.mocked(nfce.conferirRelatorioNfce).mockRejectedValue({ status: 413, data: { erro: 'x' } })
      const w = await montar()
      await escolherOrigemNfce(w)
      await escolherPlanilha(w)
      expect(w.text()).toContain('Planilha grande demais (máx. 10 MB)')
    })

    it('422 mostra a mensagem da API (planilha de outro CNPJ)', async () => {
      vi.mocked(nfce.conferirRelatorioNfce).mockRejectedValue({ status: 422, data: { erro: 'A planilha tem notas do CNPJ 1, mas a loja é do CNPJ 2' } })
      const w = await montar()
      await escolherOrigemNfce(w)
      await escolherPlanilha(w)
      expect(w.text()).toContain('A planilha tem notas do CNPJ 1, mas a loja é do CNPJ 2')
      expect(w.findComponent({ name: 'ConferenciaNfce' }).exists()).toBe(false)
    })

    it('fica disponível também depois de importar a pasta', async () => {
      const w = await prepararPrevia()
      await botao(w, 'Importar')!.trigger('click')
      await flushPromises()
      expect(w.text()).toContain('Importação concluída')
      expect(w.text()).toContain(TITULO_CONFERENCIA)
    })
  })
})
