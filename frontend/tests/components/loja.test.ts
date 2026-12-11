import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import LojaPagina from '~/pages/loja.vue'
import FormularioLoja from '~/components/FormularioLoja.vue'
import * as servico from '~/servicos/lojas'

const { navegarPara, tela } = vi.hoisted(() => ({ navegarPara: vi.fn(), tela: { mobile: false } }))
mockNuxtImport('navigateTo', () => navegarPara)
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

const base = { endereco: null, propria: false, criadoEm: '2026-01-01T00:00:00.000Z' }
const lojaA = { id: 1, nome: 'Mercado Central', rede: 'Rede Azul', cidade: 'São Paulo', ...base }
const lojaPropria = { id: 5, nome: 'Minha Loja', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '2026-01-01T00:00:00.000Z' }
const lojaB = { id: 2, nome: 'Atacadão', rede: null, cidade: 'Campinas', ...base }

async function montar() {
  const wrapper = await mountSuspended(LojaPagina, { route: '/loja' })
  await flushPromises()
  return wrapper
}

describe('página /loja', () => {
  beforeEach(() => {
    tela.mobile = false
    navegarPara.mockReset()
    useLojaAtual().limpar()
    vi.mocked(servico.listarLojas).mockReset().mockResolvedValue([lojaA, lojaB])
    vi.mocked(servico.criarLoja).mockReset()
  })

  it('mostra o título e a lista de lojas', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Escolha a loja')
    expect(wrapper.text()).toContain('Mercado Central')
    expect(wrapper.text()).toContain('Atacadão')
  })

  it('filtra pela digitação sem diferenciar maiúsculas', async () => {
    const wrapper = await montar()
    await wrapper.find('input[type="text"]').setValue('CAMPINAS')
    expect(wrapper.text()).toContain('Atacadão')
    expect(wrapper.text()).not.toContain('Mercado Central')
  })

  it('mostra o estado vazio quando nada combina', async () => {
    const wrapper = await montar()
    await wrapper.find('input[type="text"]').setValue('zzz')
    expect(wrapper.text()).toContain('Nenhuma loja encontrada')
  })

  it('clicar numa loja define a loja atual e volta para a página inicial', async () => {
    const wrapper = await montar()
    const item = wrapper.findAll('.v-list-item').find((i) => i.text().includes('Atacadão'))!
    await item.trigger('click')
    expect(useLojaAtual().loja.value).toEqual({ id: 2, nome: 'Atacadão', rede: null, propria: false })
    expect(navegarPara).toHaveBeenCalledWith('/consultar')
  })

  it('loja-propria: mostra o chip Própria só nas lojas próprias', async () => {
    vi.mocked(servico.listarLojas).mockResolvedValue([lojaA, lojaPropria])
    const wrapper = await montar()
    const itens = wrapper.findAll('.v-list-item')
    expect(itens.find((i) => i.text().includes('Minha Loja'))!.text()).toContain('Própria')
    expect(itens.find((i) => i.text().includes('Mercado Central'))!.text()).not.toContain('Própria')
  })

  it('loja-propria: escolher uma loja própria guarda propria true na loja atual', async () => {
    vi.mocked(servico.listarLojas).mockResolvedValue([lojaPropria])
    const wrapper = await montar()
    await wrapper.find('.v-list-item').trigger('click')
    expect(useLojaAtual().loja.value).toEqual({ id: 5, nome: 'Minha Loja', rede: null, propria: true })
  })

  it('mostra o erro ao falhar o carregamento', async () => {
    vi.mocked(servico.listarLojas).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })

  it('o erro oferece Tentar de novo, que recarrega as lojas', async () => {
    vi.mocked(servico.listarLojas).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue([])
    const wrapper = await montar()
    const botao = wrapper.findAll('button').find((b) => b.text().includes('Tentar de novo'))!
    await botao.trigger('click')
    await flushPromises()
    expect(servico.listarLojas).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Sem conexão com o servidor')
  })

  describe('nova loja', () => {
    async function abrirFormulario(mobile: boolean) {
      tela.mobile = mobile
      const wrapper = await montar()
      const botao = wrapper.findAll('button').find((b) => b.text().includes('Nova loja'))!
      await botao.trigger('click')
      await flushPromises()
      return wrapper
    }

    it('no notebook abre o formulário num v-dialog', async () => {
      const wrapper = await abrirFormulario(false)
      expect(wrapper.findComponent(FormularioLoja).exists()).toBe(true)
      expect(wrapper.findComponent({ name: 'VDialog' }).exists()).toBe(true)
      expect(wrapper.findComponent({ name: 'VBottomSheet' }).exists()).toBe(false)
    })

    it('no celular abre o formulário num v-bottom-sheet', async () => {
      const wrapper = await abrirFormulario(true)
      expect(wrapper.findComponent(FormularioLoja).exists()).toBe(true)
      expect(wrapper.findComponent({ name: 'VBottomSheet' }).exists()).toBe(true)
    })

    it('ao salvar cria, define como atual e vai para a página inicial', async () => {
      vi.mocked(servico.criarLoja).mockResolvedValue({ ...lojaB, id: 9, nome: 'Nova', rede: null })
      const wrapper = await abrirFormulario(false)
      wrapper.findComponent(FormularioLoja).vm.$emit('salvar', { nome: 'Nova', rede: null, cidade: null, endereco: null })
      await vi.waitFor(() => expect(navegarPara).toHaveBeenCalledWith('/consultar'))
      expect(servico.criarLoja).toHaveBeenCalledWith(expect.anything(), { nome: 'Nova', rede: null, cidade: null, endereco: null })
      expect(useLojaAtual().loja.value).toEqual({ id: 9, nome: 'Nova', rede: null, propria: false })
    })

    it('erros de campo da API vão para o formulário', async () => {
      vi.mocked(servico.criarLoja).mockRejectedValue({
        status: 422,
        data: { erro: 'Dados inválidos', detalhes: [{ campo: 'nome', mensagem: 'Nome muito longo' }] },
      })
      const wrapper = await abrirFormulario(false)
      wrapper.findComponent(FormularioLoja).vm.$emit('salvar', { nome: 'x', rede: null, cidade: null, endereco: null })
      await flushPromises()
      expect(wrapper.findComponent(FormularioLoja).props('erros')).toEqual({ nome: 'Nome muito longo' })
      expect(navegarPara).not.toHaveBeenCalled()
    })

    it('erro sem campos mostra a mensagem num alerta', async () => {
      vi.mocked(servico.criarLoja).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await abrirFormulario(false)
      wrapper.findComponent(FormularioLoja).vm.$emit('salvar', { nome: 'x', rede: null, cidade: null, endereco: null })
      await flushPromises()
      expect(document.body.textContent).toContain('Sem conexão com o servidor')
    })
  })
})
