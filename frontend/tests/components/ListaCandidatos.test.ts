import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ListaCandidatos from '~/components/ListaCandidatos.vue'
import type { PrecoNaLoja } from '~/types/api'

const criadoEm = '2026-01-01T00:00:00.000Z'
const coca: PrecoNaLoja = {
  produto: { id: 7, ean: '7894900701517', ncm: null, nome: 'REFRIG COCA COLA 2L', marca: null, unidade: 'UN', criadoEm },
  codigo: '000011',
  preco: '11.99',
  emPromocao: false,
  coletadoEm: criadoEm,
  imagem: '/imagens/coca.jpg',
}
const zero: PrecoNaLoja = {
  ...coca,
  produto: { ...coca.produto, id: 9, ean: null, nome: 'REFRIG COCA COLA ZERO 2L' },
  codigo: '000012',
  preco: null,
  imagem: null,
}

async function montar() {
  const wrapper = await mountSuspended(ListaCandidatos, { props: { produtos: [zero, coca] } })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}

describe('ListaCandidatos', () => {
  it('pergunta "É este?" e lista os candidatos com código, preço e miniatura', async () => {
    const { wrapper, texto } = await montar()
    expect(texto).toContain('É este produto?')
    expect(texto).toContain('REFRIG COCA COLA ZERO 2L')
    expect(texto).toContain('Cód. 000012')
    expect(texto).toContain('sem preço')
    expect(texto).toContain('R$ 11,99')
    expect(wrapper.findAllComponents({ name: 'VImg' }).map((imagem) => imagem.props('src'))).toEqual([
      '/api/imagens/coca.jpg',
    ])
  })

  it('tocar num candidato escolhe; "Nenhum destes" avisa', async () => {
    const { wrapper } = await montar()
    await wrapper.findAll('.v-list-item')[1]!.trigger('click')
    expect(wrapper.emitted('escolher')).toEqual([[coca]])

    await wrapper.findAll('button').find((b) => b.text().includes('Nenhum destes'))!.trigger('click')
    expect(wrapper.emitted('nenhum')).toHaveLength(1)
  })
})
