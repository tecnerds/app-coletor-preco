import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FormularioPreco from '~/components/FormularioPreco.vue'

const props = { erros: {}, carregando: false }

describe('FormularioPreco', () => {
  it('tem prefixo R$ e teclado de números', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props })
    expect(wrapper.text()).toContain('R$')
    expect(wrapper.find('input[inputmode="numeric"]').exists()).toBe(true)
  })

  it('o campo de preço recebe o foco ao montar', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props, attachTo: document.body })
    await vi.waitFor(() => expect(document.activeElement).toBe(wrapper.find('input[inputmode="numeric"]').element))
    wrapper.unmount()
  })

  it('Enter (envio do formulário) emite salvar com o texto digitado e promoção desligada', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props })
    await wrapper.find('input[inputmode="numeric"]').setValue('12,90')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('salvar')![0]).toEqual([{ preco: '12,90', emPromocao: false }])
  })

  it('o switch Em promoção liga emPromocao', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props })
    expect(wrapper.text()).toContain('Em promoção')
    await wrapper.find('input[inputmode="numeric"]').setValue('500')
    await wrapper.find('input[type="checkbox"]').setValue(true)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('salvar')![0]).toEqual([{ preco: '5,00', emPromocao: true }])
  })

  it('o botão Salvar mostra loading', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props: { ...props, carregando: true } })
    expect(wrapper.find('button[type="submit"]').classes()).toContain('v-btn--loading')
  })

  it('mostra o erro do preço', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props: { erros: { preco: 'Preço inválido' }, carregando: false } })
    expect(wrapper.text()).toContain('Preço inválido')
  })

  it('o botão Salvar fica desabilitado enquanto o preço está vazio', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props })
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.find('input[inputmode="numeric"]').setValue('3,50')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('digitar só os números preenche os centavos: 1500 é R$ 15,00, não R$ 1.500', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props })
    await wrapper.find('input[inputmode="numeric"]').setValue('1500')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('salvar')![0]).toEqual([{ preco: '15,00', emPromocao: false }])
  })

  it('o campo de preço pede o botão Salvar como ação do teclado', async () => {
    const wrapper = await mountSuspended(FormularioPreco, { props })
    expect(wrapper.find('input[inputmode="numeric"]').attributes('enterkeyhint')).toBe('done')
  })

  describe('Mesmo preço', () => {
    const ha8Dias = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()
    const ultimo = { lojaId: 3, lojaNome: 'SuperBom', lojaRede: null, preco: '18.99', emPromocao: false, coletadoEm: ha8Dias }
    const montar = (extra: object) => mountSuspended(FormularioPreco, { props: { ...props, ...extra } })
    const mesmo = (w: Awaited<ReturnType<typeof montar>>) => w.findAll('button').find((b) => b.text().includes('Mesmo preço'))

    it('mostra o último preço da loja com a idade e grava o mesmo valor com um toque, sem digitar', async () => {
      const wrapper = await montar({ ultimo })
      const texto = wrapper.text().replace(/\s/g, ' ')
      expect(texto).toContain('Último preço: R$ 18,99 · há 8 dias')
      await mesmo(wrapper)!.trigger('click')
      expect(wrapper.emitted('salvar')).toEqual([[{ preco: '18.99', emPromocao: false }]])
    })

    it('repete também a promoção, e avisa', async () => {
      const wrapper = await montar({ ultimo: { ...ultimo, emPromocao: true } })
      expect(wrapper.text()).toContain('em promoção')
      await mesmo(wrapper)!.trigger('click')
      expect(wrapper.emitted('salvar')).toEqual([[{ preco: '18.99', emPromocao: true }]])
    })

    it('sem preço nesta loja, não aparece', async () => {
      expect(mesmo(await montar({ ultimo: null }))).toBeUndefined()
    })

    it('enquanto salva, não aceita outro toque', async () => {
      expect(mesmo(await montar({ ultimo, carregando: true }))!.attributes('disabled')).toBeDefined()
    })
  })
})
