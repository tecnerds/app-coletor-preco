import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import EanManual from '~/components/EanManual.vue'

describe('EanManual', () => {
  it('tem rótulo, teclado numérico e sem autocompletar', async () => {
    const wrapper = await mountSuspended(EanManual)
    const input = wrapper.find('input')
    expect(wrapper.text()).toContain('Código de barras')
    expect(input.attributes('inputmode')).toBe('numeric')
    expect(input.attributes('autocomplete')).toBe('off')
  })

  it('Enter emite buscar com o valor e limpa o campo (leitor USB)', async () => {
    const wrapper = await mountSuspended(EanManual)
    const input = wrapper.find('input')
    await input.setValue('7891000100103')
    await input.trigger('keydown.enter')
    expect(wrapper.emitted('buscar')![0]).toEqual(['7891000100103'])
    expect(input.element.value).toBe('')
  })

  it('o botão Buscar emite buscar e limpa o campo', async () => {
    const wrapper = await mountSuspended(EanManual)
    await wrapper.find('input').setValue('123')
    await wrapper.findAll('button').find((b) => b.text() === 'Buscar')!.trigger('click')
    expect(wrapper.emitted('buscar')![0]).toEqual(['123'])
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
  })

  it('não emite buscar com o campo vazio', async () => {
    const wrapper = await mountSuspended(EanManual)
    await wrapper.find('input').trigger('keydown.enter')
    expect(wrapper.emitted('buscar')).toBeUndefined()
  })

  it('mostra o erro recebido', async () => {
    const wrapper = await mountSuspended(EanManual, { props: { erro: 'Código de barras inválido' } })
    expect(wrapper.text()).toContain('Código de barras inválido')
  })

  it('focar() coloca o foco no campo', async () => {
    const wrapper = await mountSuspended(EanManual, { attachTo: document.body })
    ;(wrapper.vm as unknown as { focar: () => void }).focar()
    expect(document.activeElement).toBe(wrapper.find('input').element)
    wrapper.unmount()
  })

  it('com autofocus o campo recebe o foco ao montar', async () => {
    const wrapper = await mountSuspended(EanManual, { props: { autofocus: true }, attachTo: document.body })
    await vi.waitFor(() => expect(document.activeElement).toBe(wrapper.find('input').element))
    wrapper.unmount()
  })
})
