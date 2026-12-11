import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import BotaoFotografarProduto from '~/components/BotaoFotografarProduto.vue'

async function montar(props: Record<string, unknown> = {}) {
  return mountSuspended(BotaoFotografarProduto, { props })
}

describe('BotaoFotografarProduto', () => {
  it('mostra "Fotografar produto" e abre a câmera traseira do celular', async () => {
    const wrapper = await montar()
    expect(wrapper.find('button').text()).toContain('Fotografar produto')
    const campo = wrapper.find('input[type="file"]')
    expect(campo.attributes('accept')).toBe('image/*')
    expect(campo.attributes('capture')).toBe('environment')
  })

  it('aceita outro rótulo', async () => {
    const wrapper = await montar({ rotulo: 'Fotografar a frente' })
    expect(wrapper.find('button').text()).toContain('Fotografar a frente')
  })

  it('o botão abre a câmera e a foto escolhida é emitida; dá para escolher a mesma foto de novo', async () => {
    const wrapper = await montar()
    const campo = wrapper.find('input[type="file"]')
    const abrir = vi.spyOn(campo.element as HTMLInputElement, 'click').mockImplementation(() => {})
    await wrapper.find('button').trigger('click')
    expect(abrir).toHaveBeenCalled()

    const foto = new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' })
    Object.defineProperty(campo.element, 'files', { value: [foto], configurable: true })
    await campo.trigger('change')
    expect(wrapper.emitted('foto')).toEqual([[foto]])
    expect((campo.element as HTMLInputElement).value).toBe('')
  })

  it('carregando, o botão fica ocupado', async () => {
    const wrapper = await montar({ carregando: true })
    expect(wrapper.findComponent({ name: 'VBtn' }).props('loading')).toBe(true)
  })
})
