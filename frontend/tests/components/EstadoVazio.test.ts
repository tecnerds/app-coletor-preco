import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import EstadoVazio from '~/components/EstadoVazio.vue'

describe('EstadoVazio', () => {
  it('mostra o ícone e a mensagem', async () => {
    const wrapper = await mountSuspended(EstadoVazio, { props: { mensagem: 'Nada por aqui', icone: 'M0 0h1v1z' } })
    expect(wrapper.text()).toContain('Nada por aqui')
    expect(wrapper.find('.v-icon').exists()).toBe(true)
  })

  it('mostra a dica quando informada', async () => {
    const wrapper = await mountSuspended(EstadoVazio, { props: { mensagem: 'Nada', dica: 'Tente outra busca' } })
    expect(wrapper.text()).toContain('Tente outra busca')
  })
})
