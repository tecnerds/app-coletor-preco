import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LeitorCodigoBarras from '~/components/LeitorCodigoBarras.vue'

const { sobrescrever, camera } = vi.hoisted(() => ({ sobrescrever: vi.fn(), camera: { aoVivo: true } }))

vi.mock('~/utils/camera', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/camera')>()),
  cameraAoVivoDisponivel: () => camera.aoVivo,
}))

vi.mock('vue-qrcode-reader', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    QrcodeStream: defineComponent({
      name: 'QrcodeStreamFalso',
      props: ['formats', 'constraints', 'track', 'torch'],
      emits: ['detect', 'error', 'camera-on'],
      setup: () => () => h('div', { class: 'qrcode-falso' }),
    }),
    QrcodeCapture: defineComponent({
      name: 'QrcodeCaptureFalso',
      props: ['formats'],
      emits: ['detect'],
      setup: () => () => h('input', { type: 'file', class: 'captura-falsa' }),
    }),
    setZXingModuleOverrides: sobrescrever,
  }
})
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/_nuxt/zxing_reader.hash.wasm' }))

async function montar(props: { ignorar?: string } = {}) {
  const wrapper = await mountSuspended(LeitorCodigoBarras, { props })
  // O componente da biblioteca é carregado de forma assíncrona (import dinâmico).
  await vi.waitFor(() => expect(wrapper.findComponent({ name: 'QrcodeStreamFalso' }).exists()).toBe(true))
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof montar>>
const leitor = (wrapper: Wrapper) => wrapper.findComponent({ name: 'QrcodeStreamFalso' })
const captura = (wrapper: Wrapper) => wrapper.findComponent({ name: 'QrcodeCaptureFalso' })
const botao = (wrapper: Wrapper, rotulo: string) => wrapper.findAll('button').find((b) => b.text().includes(rotulo))

describe('LeitorCodigoBarras', () => {
  beforeEach(() => {
    camera.aoVivo = true
    sobrescrever.mockClear()
  })

  it('usa os formatos EAN/UPC e a câmera traseira', async () => {
    const wrapper = await montar()
    expect(leitor(wrapper).props('formats')).toEqual(['ean_13', 'ean_8', 'upc_a', 'upc_e'])
    expect(leitor(wrapper).props('constraints')).toMatchObject({ facingMode: 'environment' })
  })

  // Sem pedir resolução, o celular costuma dar um vídeo de 640×480, no qual as barras finas do EAN-13 borram.
  it('pede a maior resolução que a câmera der (ideal, não exact)', async () => {
    const wrapper = await montar()
    expect(leitor(wrapper).props('constraints')).toEqual({
      facingMode: 'environment',
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    })
  })

  // A biblioteca varre o vídeo com mais frequência quando recebe uma função track, o que ajuda a ler o EAN-13.
  it('fornece uma função track para varrer o vídeo com mais frequência', async () => {
    const wrapper = await montar()
    expect(typeof leitor(wrapper).props('track')).toBe('function')
  })

  describe('lanterna', () => {
    it('só oferece a luz quando a câmera tem lanterna', async () => {
      const wrapper = await montar()
      expect(botao(wrapper, 'Acender luz')).toBeUndefined()
      leitor(wrapper).vm.$emit('camera-on', { torch: true })
      await flushPromises()
      expect(botao(wrapper, 'Acender luz')).toBeDefined()
    })

    it('não oferece a luz quando a câmera não tem lanterna', async () => {
      const wrapper = await montar()
      leitor(wrapper).vm.$emit('camera-on', {})
      await flushPromises()
      expect(botao(wrapper, 'Acender luz')).toBeUndefined()
    })

    it('acender e apagar alterna a lanterna da câmera', async () => {
      const wrapper = await montar()
      leitor(wrapper).vm.$emit('camera-on', { torch: true })
      await flushPromises()
      expect(leitor(wrapper).props('torch')).toBe(false)

      await botao(wrapper, 'Acender luz')!.trigger('click')
      expect(leitor(wrapper).props('torch')).toBe(true)

      await botao(wrapper, 'Apagar luz')!.trigger('click')
      expect(leitor(wrapper).props('torch')).toBe(false)
    })
  })

  it('serve o wasm localmente em vez da CDN', async () => {
    await montar()
    const { locateFile } = sobrescrever.mock.calls[0]![0]
    expect(locateFile('zxing_reader.wasm', '')).toBe('/_nuxt/zxing_reader.hash.wasm')
    expect(locateFile('outro.js', 'prefixo/')).toBe('prefixo/outro.js')
  })

  it('emite detectado só uma vez, com o primeiro código', async () => {
    const wrapper = await montar()
    leitor(wrapper).vm.$emit('detect', [{ rawValue: '7891000100103' }, { rawValue: '999' }])
    leitor(wrapper).vm.$emit('detect', [{ rawValue: '7891000100103' }])
    expect(wrapper.emitted('detectado')).toEqual([['7891000100103']])
  })

  // A câmera reabre ainda apontada para o produto que acabou de ser coletado.
  describe('código que acabou de ser lido', () => {
    const ULTIMO = '7891000100103'

    it('não é lido de novo sozinho: avisa e oferece abrir', async () => {
      const wrapper = await montar({ ignorar: ULTIMO })
      leitor(wrapper).vm.$emit('detect', [{ rawValue: ULTIMO }])
      await flushPromises()
      expect(wrapper.emitted('detectado')).toBeUndefined()
      expect(wrapper.text()).toContain('Você acabou de ler este código')

      await botao(wrapper, 'Abrir de novo')!.trigger('click')
      expect(wrapper.emitted('detectado')).toEqual([[ULTIMO]])
    })

    it('outro código é lido normalmente, mesmo com os dois na imagem', async () => {
      const wrapper = await montar({ ignorar: ULTIMO })
      leitor(wrapper).vm.$emit('detect', [{ rawValue: ULTIMO }])
      leitor(wrapper).vm.$emit('detect', [{ rawValue: ULTIMO }, { rawValue: '7896081234563' }])
      expect(wrapper.emitted('detectado')).toEqual([['7896081234563']])
    })
  })

  it.each([
    ['NotAllowedError', 'Permita o acesso à câmera em Ajustes › Safari › Câmera'],
    ['NotFoundError', 'Nenhuma câmera encontrada'],
    ['InsecureContextError', 'A câmera exige HTTPS'],
    ['QualquerOutro', 'Não foi possível abrir a câmera'],
  ])('erro %s mostra a mensagem correta', async (nome, mensagem) => {
    const wrapper = await montar()
    leitor(wrapper).vm.$emit('error', Object.assign(new Error('x'), { name: nome }))
    await flushPromises()
    expect(wrapper.text()).toContain(mensagem)
  })

  it('o botão "Digitar o código" emite usar-manual, mesmo com erro', async () => {
    const wrapper = await montar()
    leitor(wrapper).vm.$emit('error', Object.assign(new Error('x'), { name: 'NotAllowedError' }))
    await flushPromises()
    await wrapper.findAll('button').find((b) => b.text().includes('Digitar o código'))!.trigger('click')
    expect(wrapper.emitted('usar-manual')).toHaveLength(1)
  })

  it('com câmera ao vivo não mostra o modo foto', async () => {
    const wrapper = await montar()
    expect(botao(wrapper, 'Fotografar o código')).toBeUndefined()
  })

  it('se a câmera ao vivo falhar, oferece Fotografar o código como alternativa', async () => {
    const wrapper = await montar()
    leitor(wrapper).vm.$emit('error', Object.assign(new Error('x'), { name: 'NotAllowedError' }))
    await flushPromises()
    expect(botao(wrapper, 'Fotografar o código')).toBeDefined()
    await vi.waitFor(() => expect(captura(wrapper).exists()).toBe(true))
  })

  describe('sem câmera ao vivo (HTTP pela rede local)', () => {
    afterEach(() => vi.restoreAllMocks())

    async function montarModoFoto() {
      camera.aoVivo = false
      const wrapper = await mountSuspended(LeitorCodigoBarras)
      await vi.waitFor(() => expect(captura(wrapper).exists()).toBe(true))
      return wrapper
    }

    it('não abre o vídeo: explica e oferece Fotografar o código com os formatos EAN/UPC', async () => {
      const wrapper = await montarModoFoto()
      expect(wrapper.findComponent({ name: 'QrcodeStreamFalso' }).exists()).toBe(false)
      expect(wrapper.text()).toContain('Tire uma foto do código de barras')
      expect(botao(wrapper, 'Fotografar o código')).toBeDefined()
      expect(captura(wrapper).props('formats')).toEqual(['ean_13', 'ean_8', 'upc_a', 'upc_e'])
    })

    it('Fotografar o código abre a câmera do aparelho (seletor de arquivo)', async () => {
      const abrir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
      const wrapper = await montarModoFoto()
      await botao(wrapper, 'Fotografar o código')!.trigger('click')
      expect(abrir).toHaveBeenCalledTimes(1)
      expect(abrir.mock.contexts[0]).toBe(captura(wrapper).element)
    })

    it('foto com código emite detectado uma vez, com o primeiro código', async () => {
      const wrapper = await montarModoFoto()
      captura(wrapper).vm.$emit('detect', [{ rawValue: '7891000100103' }, { rawValue: '999' }])
      captura(wrapper).vm.$emit('detect', [{ rawValue: '7891000100103' }])
      expect(wrapper.emitted('detectado')).toEqual([['7891000100103']])
    })

    it('a foto é um gesto de quem usa: vale mesmo para o código que acabou de ser lido', async () => {
      const wrapper = await montarModoFoto()
      await wrapper.setProps({ ignorar: '7891000100103' })
      captura(wrapper).vm.$emit('detect', [{ rawValue: '7891000100103' }])
      expect(wrapper.emitted('detectado')).toEqual([['7891000100103']])
    })

    it('foto sem código avisa para tentar de novo e não emite', async () => {
      const wrapper = await montarModoFoto()
      captura(wrapper).vm.$emit('detect', [])
      await flushPromises()
      expect(wrapper.text()).toContain('Nenhum código encontrado na foto')
      expect(wrapper.emitted('detectado')).toBeUndefined()
    })

    it('serve o wasm localmente também no modo foto', async () => {
      await montarModoFoto()
      const { locateFile } = sobrescrever.mock.calls[0]![0]
      expect(locateFile('zxing_reader.wasm', '')).toBe('/_nuxt/zxing_reader.hash.wasm')
    })

    it('Digitar o código continua disponível', async () => {
      const wrapper = await montarModoFoto()
      await botao(wrapper, 'Digitar o código')!.trigger('click')
      expect(wrapper.emitted('usar-manual')).toHaveLength(1)
    })
  })
})
