import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ImagemProduto from '~/components/ImagemProduto.vue'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))

const padrao = { imagem: null, carregando: false, nome: 'CAFE PILAO 500G' }

async function montar(props: Record<string, unknown>, mobile = false) {
  tela.mobile = mobile
  const wrapper = await mountSuspended(ImagemProduto, { props: { ...padrao, ...props }, attachTo: document.body })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}
type Montado = Awaited<ReturnType<typeof montar>>['wrapper']
const botao = (w: Montado, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))

describe('ImagemProduto (vitrine do produto)', () => {
  it('mostra a foto do Open Food Facts com o crédito', async () => {
    const { wrapper, texto } = await montar({ imagem: { url: '/imagens/fanta.jpg', origem: 'openfoodfacts' } })

    expect(wrapper.findComponent({ name: 'VImg' }).props('src')).toBe('/api/imagens/fanta.jpg')
    expect(texto).toContain('Foto: Open Food Facts')
    wrapper.unmount()
  })

  it('foto tirada pelo app aparece sem crédito, num quadro branco quadrado', async () => {
    const { wrapper, texto } = await montar({ imagem: { url: '/imagens/cafe.jpg', origem: 'foto' } })

    expect(wrapper.findComponent({ name: 'VImg' }).props('src')).toBe('/api/imagens/cafe.jpg')
    expect(wrapper.find('.vitrine').exists()).toBe(true)
    expect(texto).not.toContain('Open Food Facts')
    wrapper.unmount()
  })

  it('tocar na foto abre ela grande; Fechar volta', async () => {
    const { wrapper } = await montar({ imagem: { url: '/imagens/cafe.jpg', origem: 'foto' } })

    const ampliar = wrapper.find('button[aria-label="Ampliar a foto de CAFE PILAO 500G"]')
    expect(ampliar.exists()).toBe(true)
    await ampliar.trigger('click')
    await flushPromises()

    const dialogo = wrapper.findComponent({ name: 'VDialog' })
    expect(dialogo.props('modelValue')).toBe(true)
    expect(document.body.querySelector('[data-testid="foto-ampliada"]')).not.toBeNull()
    ;(document.body.querySelector('button[aria-label="Fechar"]') as HTMLButtonElement).click()
    await flushPromises()
    expect(dialogo.props('modelValue')).toBe(false)
    wrapper.unmount()
  })

  it('enquanto carrega, mostra o espaço da foto', async () => {
    const { wrapper } = await montar({ carregando: true })

    expect(wrapper.find('[data-testid="imagem-carregando"]').exists()).toBe(true)
    expect(botao(wrapper, 'Adicionar foto')).toBeUndefined()
    wrapper.unmount()
  })

  it('sem foto, mostra o quadro vazio; com a foto pendente no cadastro, oferece Adicionar foto', async () => {
    const semOferta = await montar({})
    expect(semOferta.wrapper.find('[data-testid="imagem-vazia"]').exists()).toBe(true)
    expect(semOferta.texto).toContain('Sem foto')
    expect(semOferta.wrapper.findComponent({ name: 'VImg' }).exists()).toBe(false)
    expect(botao(semOferta.wrapper, 'Adicionar foto')).toBeUndefined()
    semOferta.wrapper.unmount()

    const { wrapper } = await montar({ podeAdicionar: true })
    await botao(wrapper, 'Adicionar foto')!.trigger('click')
    expect(wrapper.emitted('adicionar')).toHaveLength(1)
    wrapper.unmount()
  })

  it('no celular, sem foto vira uma linha baixa, para o preço subir na tela; no notebook, continua o quadro', async () => {
    const noCelular = await montar({ podeAdicionar: true }, true)
    expect(noCelular.wrapper.find('[data-testid="imagem-vazia"]').classes()).toContain('sem-foto--linha')
    expect(botao(noCelular.wrapper, 'Adicionar foto')).toBeDefined()
    noCelular.wrapper.unmount()

    const noNotebook = await montar({ podeAdicionar: true }, false)
    expect(noNotebook.wrapper.find('[data-testid="imagem-vazia"]').classes()).not.toContain('sem-foto--linha')
    noNotebook.wrapper.unmount()
  })
})
