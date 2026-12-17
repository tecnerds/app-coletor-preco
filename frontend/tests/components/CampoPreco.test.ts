import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CampoPreco from '~/components/CampoPreco.vue'

const montar = (props: Record<string, unknown> = {}) =>
  mountSuspended(CampoPreco, { props: { modelValue: '', label: 'Preço', ...props } })
const valor = (w: Awaited<ReturnType<typeof montar>>) => (w.find('input').element as HTMLInputElement).value

describe('CampoPreco', () => {
  it('tem o rótulo, o prefixo R$ e o teclado só de números', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Preço')
    expect(wrapper.text()).toContain('R$')
    expect(wrapper.find('input').attributes('inputmode')).toBe('numeric')
  })

  it('digitar 1500 mostra 15,00 e emite 15,00', async () => {
    const wrapper = await montar()
    await wrapper.find('input').setValue('1500')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['15,00'])
    expect(valor(wrapper)).toBe('15,00')
  })

  it('cada dígito empurra os anteriores; apagar volta', async () => {
    const wrapper = await montar()
    const campo = wrapper.find('input')
    for (const [digitado, mostrado] of [['1', '0,01'], ['0,015', '0,15'], ['0,159', '1,59'], ['1,5', '0,15'], ['0,1', '0,01'], ['0,0', '']]) {
      await campo.setValue(digitado)
      expect(valor(wrapper)).toBe(mostrado)
    }
  })

  it('letra digitada não fica no campo', async () => {
    const wrapper = await montar()
    await wrapper.find('input').setValue('1500')
    await wrapper.find('input').setValue('15,00x')
    expect(valor(wrapper)).toBe('15,00')
  })

  it('mostra o erro', async () => {
    expect((await montar({ errorMessages: 'Preço inválido' })).text()).toContain('Preço inválido')
  })
})
