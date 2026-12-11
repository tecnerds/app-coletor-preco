import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FormularioEntrada from '~/components/FormularioEntrada.vue'

const props = { erros: {}, carregando: false }

describe('FormularioEntrada', () => {
  it('o botão fica desabilitado enquanto a quantidade está vazia', async () => {
    const wrapper = await mountSuspended(FormularioEntrada, { props })
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.find('input[inputmode="decimal"]').setValue('4')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('emite salvar com os dados digitados', async () => {
    const wrapper = await mountSuspended(FormularioEntrada, { props })
    await wrapper.find('input[inputmode="decimal"]').setValue('4')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('salvar')![0]).toEqual([{ quantidade: '4', custo: '', documento: '' }])
  })
})
