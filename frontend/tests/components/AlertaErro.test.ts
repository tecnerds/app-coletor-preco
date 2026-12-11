import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import AlertaErro from '~/components/AlertaErro.vue'

describe('AlertaErro', () => {
  it('mostra a mensagem com role alert', async () => {
    const wrapper = await mountSuspended(AlertaErro, { props: { mensagem: 'Falhou' } })
    expect(wrapper.text()).toContain('Falhou')
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })

  it('o botão Tentar de novo emite tentar-novamente', async () => {
    const wrapper = await mountSuspended(AlertaErro, { props: { mensagem: 'Falhou' } })
    const botao = wrapper.findAll('button').find((b) => b.text().includes('Tentar de novo'))!
    await botao.trigger('click')
    expect(wrapper.emitted('tentar-novamente')).toHaveLength(1)
  })

  it('sem listener de nova tentativa, não mostra o botão', async () => {
    const wrapper = await mountSuspended(AlertaErro, { props: { mensagem: 'Falhou', semAcao: true } })
    expect(wrapper.text()).not.toContain('Tentar de novo')
  })
})
