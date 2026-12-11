import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import EstoquePagina from '~/pages/estoque/index.vue'
import * as estoque from '~/servicos/estoque'
import * as lojas from '~/servicos/lojas'
import type { SaldoProduto } from '~/types/estoque'

const { navegarPara, tela } = vi.hoisted(() => ({ navegarPara: vi.fn(), tela: { mobile: false } }))
mockNuxtImport('navigateTo', () => navegarPara)
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/estoque', () => ({ listarSaldos: vi.fn(), obterExtrato: vi.fn(), obterSaldo: vi.fn() }))
vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

const saldo = (id: number, extra: Partial<SaldoProduto> = {}): SaldoProduto => ({
  produtoId: id,
  nome: `Produto ${id}`,
  ean: null,
  unidade: 'UN',
  codigoLoja: String(id),
  saldo: '2.000',
  ultimoMovimentoEm: null,
  ultimoInventarioEm: null,
  ...extra,
})
const pagina = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => saldo(inicio + i))

async function montar() {
  const wrapper = await mountSuspended(EstoquePagina, { route: '/estoque' })
  await flushPromises()
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof montar>>
const botao = (w: Wrapper, texto: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes(texto))

describe('página /estoque', () => {
  beforeEach(() => {
    tela.mobile = false
    navegarPara.mockReset()
    useTokenAcesso().value = 'token'
    useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: true })
    vi.mocked(estoque.listarSaldos).mockReset().mockResolvedValue(pagina(1, 3))
    vi.mocked(lojas.atualizarLoja).mockReset()
  })

  it('exige loja selecionada (middleware loja-selecionada)', () => {
    expect(EstoquePagina).toBeTruthy()
    const rota = useRouter().getRoutes().find((r) => r.path === '/estoque')
    expect(rota?.meta.middleware).toContain('loja-selecionada')
  })

  describe('loja não própria', () => {
    beforeEach(() => useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: false }))

    it('avisa e não carrega saldos', async () => {
      const wrapper = await montar()
      expect(wrapper.text()).toContain('Estoque só existe para loja própria')
      expect(botao(wrapper, 'Entrada')).toBeUndefined()
      expect(estoque.listarSaldos).not.toHaveBeenCalled()
    })

    it('Marcar como loja própria faz o PATCH e passa a mostrar o estoque', async () => {
      vi.mocked(lojas.atualizarLoja).mockResolvedValue({
        id: 3, nome: 'Minha Loja', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '',
      })
      const wrapper = await montar()
      await botao(wrapper, 'Marcar Minha Loja como loja própria')!.trigger('click')
      await flushPromises()
      expect(lojas.atualizarLoja).toHaveBeenCalledWith(expect.anything(), 3, { propria: true })
      expect(wrapper.text()).not.toContain('Estoque só existe')
      expect(wrapper.text()).toContain('Produto 1')
    })

    it('Trocar loja leva a /loja', async () => {
      const wrapper = await montar()
      expect(botao(wrapper, 'Trocar loja')!.props('to')).toBe('/loja')
    })
  })

  describe('loja própria', () => {
    it('mostra o nome da loja e os saldos', async () => {
      const wrapper = await montar()
      expect(wrapper.find('h1').text()).toContain('Minha Loja')
      expect(wrapper.text()).toContain('Produto 1')
      expect(wrapper.text()).toContain('Produto 3')
      expect(estoque.listarSaldos).toHaveBeenCalledWith(expect.anything(), 3, { limite: 30, deslocamento: 0 })
    })

    it('tem os botões Entrada, Inventário e Importar vendas com os destinos', async () => {
      const wrapper = await montar()
      expect(botao(wrapper, 'Entrada')!.props('to')).toBe('/estoque/entrada')
      expect(botao(wrapper, 'Inventário')!.props('to')).toBe('/estoque/inventario')
      expect(botao(wrapper, 'Importar vendas')!.props('to')).toBe('/estoque/importar')
    })

    it('no celular os botões de ação ocupam a largura toda', async () => {
      tela.mobile = true
      const wrapper = await montar()
      for (const t of ['Entrada', 'Inventário', 'Importar vendas']) expect(botao(wrapper, t)!.props('block')).toBe(true)
    })

    it('no notebook os botões ficam em linha, sem block', async () => {
      const wrapper = await montar()
      expect(botao(wrapper, 'Entrada')!.props('block')).toBe(false)
    })

    it('estado vazio', async () => {
      vi.mocked(estoque.listarSaldos).mockResolvedValue([])
      const wrapper = await montar()
      expect(wrapper.text()).toContain('Nenhum movimento ainda.')
      expect(wrapper.text()).toContain('Importe vendas ou faça o inventário.')
    })

    it('clicar num item leva a /estoque/:produtoId', async () => {
      vi.mocked(estoque.listarSaldos).mockResolvedValue([saldo(42)])
      const wrapper = await montar()
      await wrapper.find('.v-list-item').trigger('click')
      expect(navegarPara).toHaveBeenCalledWith('/estoque/42')
    })

    it('a busca usa o texto digitado depois do debounce', async () => {
      const wrapper = await montar()
      vi.mocked(estoque.listarSaldos).mockClear()
      await wrapper.find('input[type="text"]').setValue('leite')
      expect(estoque.listarSaldos).not.toHaveBeenCalled()
      await vi.waitFor(() =>
        expect(estoque.listarSaldos).toHaveBeenCalledWith(expect.anything(), 3, { busca: 'leite', limite: 30, deslocamento: 0 }),
      )
    })

    it('os chips filtram por Negativos, Zerados e voltam a Todos', async () => {
      const wrapper = await montar()
      const chip = (t: string) => wrapper.findAllComponents({ name: 'VChip' }).find((c) => c.text() === t)!
      expect(wrapper.findAllComponents({ name: 'VChip' }).map((c) => c.text())).toEqual(['Todos', 'Negativos', 'Zerados'])
      await chip('Negativos').trigger('click')
      await flushPromises()
      expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, { situacao: 'negativo', limite: 30, deslocamento: 0 })
      await chip('Zerados').trigger('click')
      await flushPromises()
      expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, { situacao: 'zerado', limite: 30, deslocamento: 0 })
      await chip('Todos').trigger('click')
      await flushPromises()
      expect(estoque.listarSaldos).toHaveBeenLastCalledWith(expect.anything(), 3, { limite: 30, deslocamento: 0 })
    })

    it('Carregar mais só aparece com página cheia e acrescenta os itens', async () => {
      expect(botao(await montar(), 'Carregar mais')).toBeUndefined()
      vi.mocked(estoque.listarSaldos).mockResolvedValueOnce(pagina(1, 30)).mockResolvedValueOnce(pagina(31, 2))
      const wrapper = await montar()
      await botao(wrapper, 'Carregar mais')!.trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('Produto 32')
      expect(botao(wrapper, 'Carregar mais')).toBeUndefined()
    })

    it('o erro oferece Tentar de novo, que recarrega os saldos', async () => {
      vi.mocked(estoque.listarSaldos).mockRejectedValueOnce(new TypeError('x')).mockResolvedValue(pagina(1, 2))
      const wrapper = await montar()
      await botao(wrapper, 'Tentar de novo')!.trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('Produto 2')
    })

    it('mostra o erro de carregamento', async () => {
      vi.mocked(estoque.listarSaldos).mockRejectedValue(new TypeError('x'))
      expect((await montar()).text()).toContain('Sem conexão com o servidor')
    })
  })
})
