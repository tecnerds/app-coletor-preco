import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FormularioProduto from '~/components/FormularioProduto.vue'

const props = { ean: '7891000100103', erros: {}, carregando: false }

describe('FormularioProduto', () => {
  it('mostra o EAN somente leitura', async () => {
    const wrapper = await mountSuspended(FormularioProduto, { props })
    const campoEan = wrapper.findAll('input').find((i) => (i.element as HTMLInputElement).value === '7891000100103')!
    expect(campoEan.attributes('readonly')).toBeDefined()
  })

  it('tem os campos nome, marca e unidade', async () => {
    const wrapper = await mountSuspended(FormularioProduto, { props })
    for (const rotulo of ['Nome', 'Marca', 'Unidade']) expect(wrapper.text()).toContain(rotulo)
  })

  it('oferece as unidades un, kg, g, L, ml, pct e cx', async () => {
    const wrapper = await mountSuspended(FormularioProduto, { props })
    expect(wrapper.findComponent({ name: 'VCombobox' }).props('items')).toEqual(['un', 'kg', 'g', 'L', 'ml', 'pct', 'cx'])
  })

  it('emite salvar com os dados aparados e vazios como null', async () => {
    const wrapper = await mountSuspended(FormularioProduto, { props })
    const nome = wrapper.findAll('input').find((i) => i.attributes('readonly') === undefined)!
    await nome.setValue('  Leite integral ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('salvar')![0]).toEqual([{ nome: 'Leite integral', marca: null, unidade: null }])
  })

  it('não emite salvar sem o nome', async () => {
    const wrapper = await mountSuspended(FormularioProduto, { props })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('salvar')).toBeUndefined()
    expect(wrapper.text()).toContain('Campo obrigatório')
  })

  it('emite cancelar', async () => {
    const wrapper = await mountSuspended(FormularioProduto, { props })
    await wrapper.findAll('button').find((b) => b.text() === 'Cancelar')!.trigger('click')
    expect(wrapper.emitted('cancelar')).toHaveLength(1)
  })

  it('mostra erros por campo', async () => {
    const wrapper = await mountSuspended(FormularioProduto, {
      props: { ...props, erros: { nome: 'Nome inválido', marca: 'Marca inválida' } },
    })
    expect(wrapper.text()).toContain('Nome inválido')
    expect(wrapper.text()).toContain('Marca inválida')
  })
})
