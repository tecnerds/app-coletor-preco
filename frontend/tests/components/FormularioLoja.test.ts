import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FormularioLoja from '~/components/FormularioLoja.vue'

const props = { erros: {}, carregando: false }

describe('FormularioLoja', () => {
  it('tem os campos nome, rede, cidade e endereço', async () => {
    const wrapper = await mountSuspended(FormularioLoja, { props })
    const texto = wrapper.text()
    for (const rotulo of ['Nome', 'Rede', 'Cidade', 'Endereço']) expect(texto).toContain(rotulo)
  })

  it('emite salvar com os dados aparados e vazios como null', async () => {
    const wrapper = await mountSuspended(FormularioLoja, { props })
    const campos = wrapper.findAll('input')
    await campos[0]!.setValue('  Mercado A ')
    await campos[1]!.setValue('Rede A')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('salvar')![0]).toEqual([
      { nome: 'Mercado A', rede: 'Rede A', cidade: null, endereco: null, propria: false },
    ])
  })

  it('loja-propria: tem o checkbox Loja própria e emite propria true quando marcado', async () => {
    const wrapper = await mountSuspended(FormularioLoja, { props })
    expect(wrapper.text()).toContain('Loja própria')
    await wrapper.find('input').setValue('Mercado A')
    await wrapper.find('input[type="checkbox"]').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('salvar')![0]![0]).toMatchObject({ nome: 'Mercado A', propria: true })
  })

  it('não emite salvar sem o nome', async () => {
    const wrapper = await mountSuspended(FormularioLoja, { props })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('salvar')).toBeUndefined()
    expect(wrapper.text()).toContain('Campo obrigatório')
  })

  it('mostra os erros por campo vindos da API', async () => {
    const wrapper = await mountSuspended(FormularioLoja, { props: { erros: { nome: 'Nome muito longo' }, carregando: false } })
    expect(wrapper.text()).toContain('Nome muito longo')
  })
})
