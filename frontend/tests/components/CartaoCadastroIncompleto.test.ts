import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CartaoCadastroIncompleto from '~/components/CartaoCadastroIncompleto.vue'

describe('CartaoCadastroIncompleto', () => {
  it('diz o que falta e oferece completar agora', async () => {
    const wrapper = await mountSuspended(CartaoCadastroIncompleto, { props: { pendencias: ['ean', 'marca', 'imagem'] } })
    const texto = wrapper.text().replace(/\s/g, ' ')
    expect(texto).toContain('Cadastro incompleto')
    expect(texto).toContain('Falta código de barras, marca e foto para e-commerce')

    await wrapper.findAll('button').find((b) => b.text().includes('Completar agora'))!.trigger('click')
    expect(wrapper.emitted('completar')).toHaveLength(1)
  })
})
