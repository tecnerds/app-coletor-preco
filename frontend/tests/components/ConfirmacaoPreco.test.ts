import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ConfirmacaoPreco from '~/components/ConfirmacaoPreco.vue'

const ha3Dias = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
const referencia = { lojaId: 1, lojaNome: 'Vanusa', lojaRede: null, preco: '18.99', emPromocao: false, coletadoEm: ha3Dias }
const montar = (props: Record<string, unknown> = {}) =>
  mountSuspended(ConfirmacaoPreco, { props: { preco: '15000.00', referencia, carregando: false, ...props } })
const texto = (w: { text: () => string }) => w.text().replace(/\s/g, ' ')

describe('ConfirmacaoPreco', () => {
  it('mostra o preço digitado e o último, com a loja e a idade', async () => {
    const t = texto(await montar())
    expect(t).toContain('R$ 15.000,00')
    expect(t).toContain('R$ 18,99')
    expect(t).toContain('Vanusa')
    expect(t).toContain('há 3 dias')
  })

  it('sem referência diz que o produto ainda não tem preço', async () => {
    const t = texto(await montar({ referencia: null }))
    expect(t).toContain('R$ 15.000,00')
    expect(t).toContain('ainda não tem preço')
  })

  it('Corrigir e Está certo, salvar emitem cada um o seu evento', async () => {
    const wrapper = await montar()
    const botao = (rotulo: string) => wrapper.findAll('button').find((b) => b.text().includes(rotulo))!
    await botao('Corrigir').trigger('click')
    expect(wrapper.emitted('corrigir')).toHaveLength(1)
    expect(wrapper.emitted('confirmar')).toBeUndefined()
    await botao('Está certo, salvar').trigger('click')
    expect(wrapper.emitted('confirmar')).toHaveLength(1)
  })

  it('enquanto salva, o botão mostra o carregamento', async () => {
    const wrapper = await montar({ carregando: true })
    expect(wrapper.find('.v-btn--loading').text()).toContain('Está certo, salvar')
  })
})
