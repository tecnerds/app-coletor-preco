import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ImagemProduto from '~/components/ImagemProduto.vue'

const padrao = { imagem: null, carregando: false }

async function montar(props: Record<string, unknown>) {
  const wrapper = await mountSuspended(ImagemProduto, { props: { ...padrao, ...props } })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}
const botaoFoto = (w: Awaited<ReturnType<typeof montar>>['wrapper']) =>
  w.findAll('button').find((b) => b.text().includes('Tirar foto do produto'))

describe('ImagemProduto', () => {
  it('mostra a foto do Open Food Facts com o crédito', async () => {
    const { wrapper, texto } = await montar({ imagem: { url: '/imagens/fanta.jpg', origem: 'openfoodfacts' } })
    expect(wrapper.findComponent({ name: 'VImg' }).props('src')).toBe('/api/imagens/fanta.jpg')
    expect(texto).toContain('Foto: Open Food Facts')
    expect(botaoFoto(wrapper)).toBeUndefined()
  })

  it('foto tirada pelo app aparece sem crédito', async () => {
    const { wrapper, texto } = await montar({ imagem: { url: '/imagens/cafe.jpg', origem: 'foto' } })
    expect(wrapper.findComponent({ name: 'VImg' }).props('src')).toBe('/api/imagens/cafe.jpg')
    expect(texto).not.toContain('Open Food Facts')
  })

  it('enquanto carrega, mostra o espaço da foto sem o botão', async () => {
    const { wrapper } = await montar({ carregando: true })
    expect(wrapper.find('[data-testid="imagem-carregando"]').exists()).toBe(true)
    expect(botaoFoto(wrapper)).toBeUndefined()
  })

  it('sem foto, mostra só o espaço com o ícone do produto: a foto vem de Fotografar produto', async () => {
    const { wrapper } = await montar({})
    expect(wrapper.find('[data-testid="imagem-vazia"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'VImg' }).exists()).toBe(false)
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
    expect(botaoFoto(wrapper)).toBeUndefined()
  })
})
