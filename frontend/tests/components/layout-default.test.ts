import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { VApp, VSnackbar } from 'vuetify/components'
import { RouterLink } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import LayoutPadrao from '~/layouts/default.vue'
import { itensNavegacao } from '~/utils/navegacao'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
mockNuxtImport('useAreaSegura', () => () => ({ topo: ref(59), base: ref(34) }))

async function montar(mobile: boolean, rota = '/perfil', conteudo: () => unknown = () => 'Conteúdo da página') {
  tela.mobile = mobile
  // O layout usa componentes que precisam de um v-app (v-layout) como ancestral.
  const Envoltorio = defineComponent({
    render: () => h(VApp, null, () => h(LayoutPadrao, null, conteudo)),
  })
  const wrapper = await mountSuspended(Envoltorio, {
    attachTo: document.body,
    route: rota,
    // O app de teste não registra o RouterLink globalmente; o Vuetify precisa dele para marcar o item ativo.
    global: { components: { RouterLink } },
  })
  await flushPromises()
  return wrapper
}

describe('layout default', () => {
  beforeEach(() => {
    // Com token, o middleware global não redireciona para o login.
    useTokenAcesso().value = 'token'
    useLojaAtual().limpar()
    useState('usuario').value = null
  })

  describe('celular', () => {
    it('mostra a barra inferior e não o menu lateral', async () => {
      const wrapper = await montar(true)
      expect(wrapper.findComponent({ name: 'VBottomNavigation' }).exists()).toBe(true)
      expect(wrapper.findComponent({ name: 'VNavigationDrawer' }).exists()).toBe(false)
    })

    it('a barra inferior tem todos os itens com rótulo, na ordem do menu', async () => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null, propria: true })
      const wrapper = await montar(true)
      const botoes = wrapper.findComponent({ name: 'VBottomNavigation' }).findAllComponents({ name: 'VBtn' })
      expect(botoes.map((b) => b.text())).toEqual(itensNavegacao(true).map((i) => i.titulo))
      expect(botoes.map((b) => b.props('to'))).toEqual(itensNavegacao(true).map((i) => i.para))
    })

    it('em loja concorrente, o Estoque some do menu', async () => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null, propria: false })
      const wrapper = await montar(true)
      const botoes = wrapper.findComponent({ name: 'VBottomNavigation' }).findAllComponents({ name: 'VBtn' })
      expect(botoes.map((b) => b.text())).toEqual(['Preço', 'Coleta', 'Perfil'])
    })

    it('a barra inferior e a barra de topo respeitam a safe-area', async () => {
      const wrapper = await montar(true)
      expect(wrapper.find('.v-bottom-navigation').classes()).toContain('layout-padrao__barra-inferior')
      expect(wrapper.find('.v-app-bar').classes()).toContain('layout-padrao__barra-topo')
    })

    it('soma a safe-area à altura das barras, para o conteúdo e o snackbar não ficarem por baixo', async () => {
      const wrapper = await montar(true)
      expect(wrapper.findComponent({ name: 'VBottomNavigation' }).props('height')).toBe(56 + 34)
      expect(wrapper.findComponent({ name: 'VAppBar' }).props('height')).toBe(48 + 59)
    })

    it('o snackbar dentro do layout já desvia da barra inferior, sem margem manual', async () => {
      await montar(true, '/perfil', () => h(VSnackbar, { modelValue: true, timeout: -1 }, () => 'Preço salvo'))
      const snackbar = document.body.querySelector<HTMLElement>('.v-snackbar')!
      expect(snackbar.textContent).toContain('Preço salvo')
      expect(snackbar.style.getPropertyValue('--v-layout-bottom')).toBe('90px')
    })

    it('o item da rota ativa fica ativo', async () => {
      const wrapper = await montar(true, '/perfil')
      const ativos = wrapper
        .findComponent({ name: 'VBottomNavigation' })
        .findAllComponents({ name: 'VBtn' })
        .filter((b) => b.classes().includes('v-btn--active'))
      expect(ativos.map((b) => b.text())).toEqual(['Perfil'])
    })
  })

  describe('notebook', () => {
    it('mostra o menu lateral permanente e não a barra inferior', async () => {
      const wrapper = await montar(false)
      expect(wrapper.findComponent({ name: 'VBottomNavigation' }).exists()).toBe(false)
      const gaveta = wrapper.findComponent({ name: 'VNavigationDrawer' })
      expect(gaveta.exists()).toBe(true)
      expect(gaveta.props('permanent')).toBe(true)
    })

    it('o menu lateral tem todos os itens e o ativo segue a rota', async () => {
      // /consultar exige loja escolhida.
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null, propria: true })
      const wrapper = await montar(false, '/consultar')
      const itens = wrapper.findComponent({ name: 'VNavigationDrawer' }).findAll('.v-list-item')
      expect(itens.map((i) => i.text())).toEqual(itensNavegacao(true).map((i) => i.titulo))
      const ativos = itens.filter((i) => i.classes().includes('v-list-item--active'))
      expect(ativos.map((i) => i.text())).toEqual(['Preço'])
    })

    it('mostra o nome do usuário e a loja atual no rodapé do menu', async () => {
      useState('usuario').value = { id: 1, nome: 'Ana Souza', email: 'ana@x.com', criadoEm: '' }
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
      const wrapper = await montar(false)
      const rodape = wrapper.find('.layout-padrao__rodape')
      expect(rodape.text()).toContain('Ana Souza')
      expect(rodape.text()).toContain('Mercado Central')
    })

    it('sem loja, não mostra a linha da loja', async () => {
      useState('usuario').value = { id: 1, nome: 'Ana Souza', email: 'ana@x.com', criadoEm: '' }
      const wrapper = await montar(false)
      expect(wrapper.find('.layout-padrao__rodape').text()).not.toContain('Loja')
    })
  })

  it('mostra o título na barra de topo e o conteúdo num container de ~960px', async () => {
    const wrapper = await montar(false)
    expect(wrapper.find('.v-app-bar').text()).toContain('Coletor de Preço')
    expect(wrapper.find('.v-main .layout-padrao__conteudo').text()).toContain('Conteúdo da página')
  })
})
