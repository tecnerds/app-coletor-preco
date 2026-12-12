import { describe, expect, it, vi } from 'vitest'
import type { VueWrapper } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import AssistenteCadastro from '~/components/AssistenteCadastro.vue'
import BotaoFotografarProduto from '~/components/BotaoFotografarProduto.vue'
import EanManual from '~/components/EanManual.vue'
import LeitorCodigoBarras from '~/components/LeitorCodigoBarras.vue'
import type { CadastroProduto, PreviaCadastro } from '~/types/api'

vi.mock('vue-qrcode-reader', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    QrcodeStream: defineComponent({ name: 'QrcodeStreamFalso', setup: () => () => h('div') }),
    setZXingModuleOverrides: vi.fn(),
  }
})
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/x.wasm' }))

const EAN = '7896081234563'
const cafe: CadastroProduto = {
  id: 8,
  ean: null,
  nome: 'CAFE PILAO 500G',
  marca: null,
  unidade: 'UN',
  ncm: null,
  criadoEm: '2026-01-01T00:00:00.000Z',
  categoria: 'MERCEARIA',
  subcategoria: null,
  codigoBarrasErp: '7,89608E+12',
}
const previa: PreviaCadastro = {
  produto: cafe,
  checagens: { digitoVerificador: true, erp: 'confere', outroProduto: null, cadastrado: 'vazio', impresso: 'confere' },
  alteracoes: [
    { campo: 'ean', valorAnterior: null, valorNovo: EAN, origem: 'leitor' },
    { campo: 'marca', valorAnterior: null, valorNovo: 'PILAO', origem: 'ia' },
    { campo: 'subcategoria', valorAnterior: null, valorNovo: 'CAFE', origem: 'ia' },
    { campo: 'imagem', valorAnterior: null, valorNovo: '/imagens/cafe.jpg', origem: 'repositor' },
  ],
  bloqueio: null,
}

async function montar(props: Record<string, unknown>) {
  const wrapper = await mountSuspended(AssistenteCadastro, {
    props: { passo: 'foto', nomeProduto: 'CAFE PILAO 500G', temFoto: false, ...props },
  })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}
const botao = (w: VueWrapper, rotulo: string) => w.findAll('button').find((b) => b.text().includes(rotulo))

describe('AssistenteCadastro', () => {
  describe('passo 1: foto', () => {
    it('sem foto, pede para fotografar a frente sobre uma superfície clara', async () => {
      const { wrapper, texto } = await montar({})
      expect(texto).toContain('Passo 1 de 2')
      expect(texto).toContain('Fotografe a frente da embalagem de CAFE PILAO 500G, sobre uma superfície clara')
      const fotografar = wrapper.findComponent(BotaoFotografarProduto)
      expect(fotografar.props('rotulo')).toBe('Fotografar a frente')

      const foto = new File([new Uint8Array([1])], 'foto.jpg', { type: 'image/jpeg' })
      fotografar.vm.$emit('foto', foto)
      expect(wrapper.emitted('foto')).toEqual([[foto]])
    })

    it('com a foto e-commerce pronta, mostra a prévia e o nome do ERP para confirmar', async () => {
      const { wrapper, texto } = await montar({ temFoto: true, imagemPrevia: '/imagens/cafe.jpg' })
      expect(wrapper.findComponent({ name: 'VImg' }).props('src')).toBe('/api/imagens/cafe.jpg')
      expect(texto).toContain('CAFE PILAO 500G')

      await botao(wrapper, 'Sim, é este produto')!.trigger('click')
      expect(wrapper.emitted('confirmarFoto')).toHaveLength(1)
      expect(wrapper.findComponent(BotaoFotografarProduto).props('rotulo')).toBe('Fotografar de novo')
    })

    it('preparando a foto, espera para confirmar', async () => {
      const { wrapper, texto } = await montar({ temFoto: true, preparandoImagem: true })
      expect(texto).toContain('Preparando a foto para e-commerce')
      expect(botao(wrapper, 'Sim, é este produto')!.attributes('disabled')).toBeDefined()
    })

    it('mostra o aviso da IA e, sem a foto e-commerce, deixa seguir', async () => {
      const { wrapper, texto } = await montar({
        temFoto: true,
        aviso: 'A foto não parece ser de CAFE PILAO 500G. Confira antes de continuar.',
        erroImagem: 'Não foi possível ler a foto. Fotografe de novo.',
      })
      expect(texto).toContain('A foto não parece ser de CAFE PILAO 500G')
      expect(texto).toContain('Não foi possível ler a foto')
      expect(texto).toContain('salvo sem a foto')
      expect(botao(wrapper, 'Sim, é este produto')!.attributes('disabled')).toBeUndefined()
    })
  })

  describe('passo 2: código de barras e salvar', () => {
    it('escaneia com a câmera ou com o leitor USB/digitação', async () => {
      const { wrapper, texto } = await montar({ passo: 'codigo', temFoto: true })
      expect(texto).toContain('Passo 2 de 2')
      expect(texto).toContain('Escaneie o código de barras de CAFE PILAO 500G')

      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('detectado', EAN)
      wrapper.findComponent(EanManual).vm.$emit('buscar', EAN)
      expect(wrapper.emitted('ean')).toEqual([[EAN], [EAN]])
    })

    it('na mesma tela: o código lido, as checagens e o que será preenchido; Salvar confirma', async () => {
      const { wrapper, texto } = await montar({ passo: 'codigo', temFoto: true, previa, ean: EAN, recusados: ['subcategoria'] })
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      expect(texto).toContain(EAN)
      expect(texto).toContain('Confere com o código do ERP (7,89608E+12)')
      expect(texto).toContain('Não está em outro produto')
      expect(texto).toContain('Bate com o número impresso na foto')
      expect(texto).toContain('Marca')
      expect(texto).toContain('PILAO')
      expect(texto).toContain('sugestão da IA')
      expect(texto).toContain('Foto para e-commerce')
      expect(wrapper.findComponent({ name: 'VImg' }).props('src')).toBe('/api/imagens/cafe.jpg')

      // O código de barras lido não se desmarca; as sugestões da IA e a foto, sim.
      const caixas = wrapper.findAllComponents({ name: 'VCheckboxBtn' })
      expect(caixas.map((caixa) => caixa.props('modelValue'))).toEqual([true, false, true])
      caixas[0]!.vm.$emit('update:modelValue', false)
      caixas[2]!.vm.$emit('update:modelValue', false)
      expect(wrapper.emitted('alternar')).toEqual([['marca'], ['imagem']])

      await botao(wrapper, 'Salvar')!.trigger('click')
      expect(wrapper.emitted('salvar')).toHaveLength(1)
      await botao(wrapper, 'Ler de novo')!.trigger('click')
      expect(wrapper.emitted('lerDeNovo')).toHaveLength(1)
    })

    it('código bloqueado mostra o motivo e não deixa salvar', async () => {
      const bloqueada: PreviaCadastro = {
        ...previa,
        checagens: { ...previa.checagens, erp: 'nao_confere' },
        bloqueio: 'O código de barras lido não confere com o do ERP (7,89608E+12)',
      }
      const { wrapper, texto } = await montar({ passo: 'codigo', temFoto: true, previa: bloqueada, ean: '7891000100103' })
      expect(texto).toContain('O código de barras lido não confere com o do ERP (7,89608E+12)')
      expect(botao(wrapper, 'Salvar')!.attributes('disabled')).toBeDefined()
    })

    it('nada para preencher: avisa e só fecha', async () => {
      const completa: PreviaCadastro = { ...previa, checagens: { ...previa.checagens, cadastrado: 'igual' }, alteracoes: [] }
      const { wrapper, texto } = await montar({ passo: 'codigo', temFoto: true, previa: completa, ean: EAN })
      expect(texto).toContain('o cadastro já está completo')
      expect(botao(wrapper, 'Salvar')).toBeUndefined()
      await botao(wrapper, 'Fechar')!.trigger('click')
      expect(wrapper.emitted('fechar')).toHaveLength(1)
    })

    it('conferindo, mostra o progresso no lugar do leitor', async () => {
      const { wrapper } = await montar({ passo: 'codigo', temFoto: true, conferindo: true })
      expect(wrapper.findComponent({ name: 'VProgressLinear' }).exists()).toBe(true)
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
    })

    it('a foto pulada que falhou aparece no passo do código', async () => {
      const { texto } = await montar({ passo: 'codigo', temFoto: true, erroImagem: 'Não foi possível ler a foto. Fotografe de novo.' })
      expect(texto).toContain('Não foi possível ler a foto')
      expect(texto).toContain('salvo sem a foto')
    })

    it('salvando, o botão fica ocupado; erro aparece', async () => {
      const { wrapper, texto } = await montar({
        passo: 'codigo',
        temFoto: true,
        previa,
        ean: EAN,
        salvando: true,
        erro: 'Este código de barras já é do produto REFRIG COCA COLA 2L',
      })
      expect(wrapper.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes('Salvar'))!.props('loading')).toBe(true)
      expect(texto).toContain('Este código de barras já é do produto REFRIG COCA COLA 2L')
    })
  })
})
