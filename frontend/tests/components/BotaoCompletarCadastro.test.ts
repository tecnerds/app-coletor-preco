import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import BotaoCompletarCadastro from '~/components/BotaoCompletarCadastro.vue'

describe('BotaoCompletarCadastro', () => {
  it('discreto: diz o que falta e, ao tocar, pede para completar', async () => {
    const wrapper = await mountSuspended(BotaoCompletarCadastro, { props: { pendencias: ['ean', 'marca', 'imagem'] } })
    const texto = wrapper.text().replace(/\s/g, ' ')
    expect(texto).toContain('Completar cadastro')
    expect(texto).toContain('Falta código de barras, marca e foto para e-commerce')
    // Não é um alerta: o preço continua sendo o destaque da tela.
    expect(wrapper.findComponent({ name: 'VAlert' }).exists()).toBe(false)

    await wrapper.find('.v-list-item').trigger('click')
    expect(wrapper.emitted('completar')).toHaveLength(1)
  })
})
