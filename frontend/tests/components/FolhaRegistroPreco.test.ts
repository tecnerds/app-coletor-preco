import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ConfirmacaoPreco from '~/components/ConfirmacaoPreco.vue'
import FolhaRegistroPreco from '~/components/FolhaRegistroPreco.vue'
import FormularioPreco from '~/components/FormularioPreco.vue'

const ultimo = {
  lojaId: 3,
  lojaNome: 'SuperBom',
  lojaRede: null,
  preco: '18.99',
  emPromocao: false,
  coletadoEm: '2026-12-01T12:00:00.000Z',
}
let wrapper: VueWrapper | undefined

async function montar(props: Record<string, unknown> = {}, slots = {}) {
  wrapper = (await mountSuspended(FolhaRegistroPreco, {
    props: { modelValue: true, produtoNome: 'CAFE PILAO 500G', ultimo, erros: {}, mensagemErro: '', confirmacao: null, carregando: false, ...props },
    slots,
    attachTo: document.body,
  })) as unknown as VueWrapper
  await flushPromises()
  return wrapper
}
const naTela = () => document.body.textContent!.replace(/\s/g, ' ')

describe('FolhaRegistroPreco', () => {
  afterEach(() => wrapper?.unmount())

  it('mostra o produto e o formulário com o último preço, e repassa o salvar', async () => {
    const w = await montar()
    expect(naTela()).toContain('CAFE PILAO 500G')
    const formulario = w.findComponent(FormularioPreco)
    expect(formulario.props('ultimo')).toEqual(ultimo)
    formulario.vm.$emit('salvar', { preco: '10,00', emPromocao: false })
    expect(w.emitted('salvar')).toEqual([[{ preco: '10,00', emPromocao: false }]])
  })

  it('mostra o erro de quem salva', async () => {
    await montar({ mensagemErro: 'Sem conexão com o servidor' })
    expect(naTela()).toContain('Sem conexão com o servidor')
  })

  it('na confirmação, o formulário some sem perder o valor; Corrigir devolve o foco a ele', async () => {
    const w = await montar()
    await w.findComponent(FormularioPreco).find('input').setValue('1500000')
    await w.setProps({ confirmacao: { preco: '15000.00', referencia: ultimo } })
    expect(w.findComponent(FormularioPreco).isVisible()).toBe(false)

    w.findComponent(ConfirmacaoPreco).vm.$emit('confirmar')
    w.findComponent(ConfirmacaoPreco).vm.$emit('corrigir')
    expect(w.emitted('confirmar')).toHaveLength(1)
    expect(w.emitted('corrigir')).toHaveLength(1)
    await w.setProps({ confirmacao: null })

    const campo = w.findComponent(FormularioPreco).find('input').element as HTMLInputElement
    expect(campo.value).toBe('15.000,00')
    await vi.waitFor(() => expect(document.activeElement).toBe(campo))
  })

  it('aceita ações extras, que somem durante a confirmação', async () => {
    const w = await montar({}, { acoes: () => 'Não achei nesta loja' })
    expect(naTela()).toContain('Não achei nesta loja')
    await w.setProps({ confirmacao: { preco: '15000.00', referencia: ultimo } })
    expect(naTela()).not.toContain('Não achei nesta loja')
  })
})
