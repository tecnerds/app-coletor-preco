import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import FolhaAcao from '~/components/FolhaAcao.vue'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))

async function montar(mobile: boolean) {
  tela.mobile = mobile
  document.body.innerHTML = ''
  const wrapper = await mountSuspended(FolhaAcao, {
    props: { modelValue: true, titulo: 'Registrar preço' },
    slots: { default: () => 'conteúdo da folha' },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

describe('FolhaAcao', () => {
  it('no celular abre de baixo, perto do polegar', async () => {
    const wrapper = await montar(true)
    expect(wrapper.findComponent({ name: 'VBottomSheet' }).exists()).toBe(true)
    expect(document.body.textContent).toContain('Registrar preço')
    expect(document.body.textContent).toContain('conteúdo da folha')
  })

  it('no notebook abre como diálogo', async () => {
    const wrapper = await montar(false)
    expect(wrapper.findComponent({ name: 'VBottomSheet' }).exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'VDialog' }).exists()).toBe(true)
    expect(document.body.textContent).toContain('conteúdo da folha')
  })

  it('Fechar avisa para fechar', async () => {
    const wrapper = await montar(true)
    ;(document.querySelector('button[aria-label="Fechar"]') as HTMLButtonElement).click()
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })
})
