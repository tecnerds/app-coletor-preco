import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import HistoricoPagina from '~/pages/historico.vue'
import * as servico from '~/servicos/coletas'
import * as lojas from '~/servicos/lojas'
import type { ColetaDetalhada } from '~/types/api'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)
vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn(), excluirColeta: vi.fn() }))
vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

const coleta = (id: number, produtoId = id): ColetaDetalhada => ({
  id,
  produtoId,
  lojaId: 3,
  preco: '5.00',
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  coletadoPor: 1,
  origem: 'manual',
  criadoEm: '2026-12-01T10:00:00.000Z',
  produtoNome: `Produto ${id}`,
  lojaNome: 'Mercado Central',
  coletadoPorNome: 'Ana',
  podeExcluir: true,
})
const pagina = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => coleta(inicio + i))

const conta = (perfil: 'admin' | 'repositor') => ({ id: 1, nome: 'Ana', email: 'a@x.com', perfil, ativo: true, criadoEm: '' })
const botaoNaTela = (rotulo: string) =>
  Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes(rotulo)) as HTMLButtonElement | undefined
async function tocar(rotulo: string) {
  botaoNaTela(rotulo)!.click()
  await flushPromises()
}

async function montar() {
  const wrapper = await mountSuspended(HistoricoPagina, { route: '/historico', attachTo: document.body })
  await flushPromises()
  return wrapper
}
const botao = (w: Awaited<ReturnType<typeof montar>>, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))

describe('página /historico', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    useState('usuario').value = conta('repositor')
    navegarPara.mockReset()
    useTokenAcesso().value = 'token'
    useLojaAtual().limpar()
    vi.mocked(servico.listarColetas).mockReset().mockResolvedValue(pagina(1, 3))
  })

  it('lista as coletas com produto e loja', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Produto 1')
    expect(wrapper.text()).toContain('Produto 3')
    expect(wrapper.text()).toContain('Mercado Central')
  })

  it('é Minhas coletas, aberta pelo Perfil, com Voltar', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Minhas coletas')
    const voltar = wrapper.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes('Voltar'))!
    expect(voltar.props('to')).toBe('/perfil')
  })

  describe('tocar numa coleta abre os dados dela', () => {
    const doSuperbom = { ...coleta(1, 42), lojaId: 9, lojaNome: 'SuperBom', preco: '15000.00' }
    const abrir = async (item: ColetaDetalhada) => {
      vi.mocked(servico.listarColetas).mockResolvedValue([item])
      const wrapper = await montar()
      await wrapper.find('.v-list-item').trigger('click')
      await flushPromises()
      return wrapper
    }

    beforeEach(() => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
      vi.mocked(servico.excluirColeta).mockReset().mockResolvedValue(undefined)
      vi.mocked(lojas.obterLoja)
        .mockReset()
        .mockResolvedValue({ id: 9, nome: 'SuperBom', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '' })
    })

    it('mostra a loja e o preço daquela coleta, não os da loja atual', async () => {
      await abrir(doSuperbom)
      const folha = document.querySelector('.folha-acao')!.textContent!.replace(/\s/g, ' ')
      expect(folha).toContain('Produto 1')
      expect(folha).toContain('SuperBom')
      expect(folha).toContain('R$ 15.000,00')
      expect(navegarPara).not.toHaveBeenCalled()
    })

    it('na loja atual, Ver produto abre direto', async () => {
      await abrir(coleta(1, 42))
      await tocar('Ver produto')
      expect(navegarPara).toHaveBeenCalledWith('/consultar?produto=42')
      expect(lojas.obterLoja).not.toHaveBeenCalled()
    })

    it('em outra loja, o botão avisa que vai trocar, troca e abre', async () => {
      await abrir(doSuperbom)
      await tocar('Trocar para SuperBom e ver produto')
      expect(useLojaAtual().loja.value).toMatchObject({ id: 9, nome: 'SuperBom' })
      expect(navegarPara).toHaveBeenCalledWith('/consultar?produto=42')
    })

    it('Excluir pede confirmação, exclui e tira da lista', async () => {
      const wrapper = await abrir(doSuperbom)
      await tocar('Excluir')
      expect(servico.excluirColeta).not.toHaveBeenCalled()
      expect(document.body.textContent).toContain('o preço anterior volta a valer')

      await tocar('Sim, excluir')

      expect(servico.excluirColeta).toHaveBeenCalledWith(expect.anything(), 1)
      expect(wrapper.text()).not.toContain('Produto 1')
    })

    it('sem permissão, não oferece Excluir', async () => {
      await abrir({ ...coleta(1), podeExcluir: false })
      expect(botaoNaTela('Ver produto')).toBeDefined()
      expect(botaoNaTela('Excluir')).toBeUndefined()
    })

    it('falha ao excluir mostra o motivo na folha', async () => {
      vi.mocked(servico.excluirColeta).mockRejectedValue(new TypeError('x'))
      await abrir(doSuperbom)
      await tocar('Excluir')
      await tocar('Sim, excluir')
      expect(document.querySelector('.folha-acao')!.textContent).toContain('Sem conexão com o servidor')
    })
  })

  describe('coletas de toda a equipe', () => {
    it('repositor só vê as próprias', async () => {
      expect((await montar()).text()).not.toContain('De toda a equipe')
      expect(servico.listarColetas).toHaveBeenCalledWith(expect.anything(), { origem: 'manual', minhas: true, limite: 20, deslocamento: 0 })
    })

    it('o admin pode ver as de todos, com o nome de quem coletou', async () => {
      useState('usuario').value = conta('admin')
      const wrapper = await montar()
      expect(wrapper.text()).not.toContain('por Ana')
      await wrapper.find('input[type="checkbox"]').setValue(true)
      await flushPromises()
      expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { origem: 'manual', limite: 20, deslocamento: 0 })
      expect(wrapper.text()).toContain('por Ana')
    })
  })

  it('mostra o estado vazio', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Nenhuma coleta registrada')
  })

  it('Carregar mais só aparece com página cheia e acrescenta os itens', async () => {
    expect(botao(await montar(), 'Carregar mais')).toBeUndefined()
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce(pagina(21, 2))
    const wrapper = await montar()
    await botao(wrapper, 'Carregar mais')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Produto 22')
    expect(botao(wrapper, 'Carregar mais')).toBeUndefined()
  })

  it('mostra o erro de carregamento', async () => {
    vi.mocked(servico.listarColetas).mockRejectedValue(new TypeError('x'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })

  it('o erro oferece Tentar de novo, que recarrega a lista', async () => {
    vi.mocked(servico.listarColetas).mockRejectedValueOnce(new TypeError('x')).mockResolvedValue(pagina(1, 2))
    const wrapper = await montar()
    await botao(wrapper, 'Tentar de novo')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Produto 2')
    expect(wrapper.text()).not.toContain('Sem conexão com o servidor')
  })

  it('lista vazia mostra o estado vazio', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.find('.estado-vazio').exists()).toBe(true)
    expect(wrapper.text()).toContain('Nenhuma coleta registrada')
  })

  describe('filtro Só a loja atual', () => {
    it('não aparece sem loja escolhida', async () => {
      const wrapper = await montar()
      expect(wrapper.text()).not.toContain('Só a loja atual')
    })

    it('com loja, alterna o filtro por loja e volta a todas', async () => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
      const wrapper = await montar()
      expect(wrapper.text()).toContain('Só a loja atual')
      await wrapper.find('input[type="checkbox"]').setValue(true)
      await flushPromises()
      expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { lojaId: 3, origem: 'manual', minhas: true, limite: 20, deslocamento: 0 })
      await wrapper.find('input[type="checkbox"]').setValue(false)
      await flushPromises()
      expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { origem: 'manual', minhas: true, limite: 20, deslocamento: 0 })
    })
  })
})
