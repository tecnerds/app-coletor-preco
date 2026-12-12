import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ComparativoLojas from '~/components/ComparativoLojas.vue'
import type { UltimoPreco } from '~/types/api'
import { compararPrecos } from '~/utils/comparacao-precos'

const AQUI = 3
const preco = (lojaId: number, lojaNome: string, valor: string, coletadoEm = '2026-12-01T10:00:00.000Z'): UltimoPreco => ({
  lojaId,
  lojaNome,
  lojaRede: null,
  preco: valor,
  emPromocao: false,
  coletadoEm,
})
const atacadao = preco(5, 'Atacadão', '10.99')
const aqui = preco(AQUI, 'Supermercado Vanusa', '11.99', '2026-12-04T09:00:00.000Z')
const carrefour = { ...preco(9, 'Carrefour', '12.49'), lojaRede: 'Carrefour Brasil', emPromocao: true }

async function montar(precos: UltimoPreco[]) {
  const wrapper = await mountSuspended(ComparativoLojas, { props: { comparacao: compararPrecos(precos, AQUI)! } })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}
type Montado = Awaited<ReturnType<typeof montar>>['wrapper']
const marcadores = (w: Montado) => w.findAll('[data-testid="marcador-loja"]')
const linhas = (w: Montado) => w.findAll('[data-testid="linha-loja"]').map((l) => l.text().replace(/\s/g, ' '))

describe('ComparativoLojas', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('mostra a faixa de preço com um marcador por loja e esta loja em destaque', async () => {
    const { wrapper, texto } = await montar([carrefour, aqui, atacadao])

    expect(wrapper.find('h2').text()).toBe('Comparação entre lojas')
    expect(texto).toContain('De R$ 10,99 a R$ 12,49 em 3 lojas')
    const todos = marcadores(wrapper)
    expect(todos.map((m) => m.attributes('style'))).toEqual([
      expect.stringContaining('left: 0%'),
      expect.stringContaining('left: 66.67%'),
      expect.stringContaining('left: 100%'),
    ])
    expect(todos.map((m) => m.classes('marcador--atual'))).toEqual([false, true, false])
    expect(wrapper.find('[data-testid="rotulo-atual"]').text()).toBe('Esta loja')
  })

  it('cada marcador diz a loja, o preço e quando foi coletado, para o leitor de tela e ao passar o mouse', async () => {
    const { wrapper } = await montar([carrefour, aqui, atacadao])

    expect(marcadores(wrapper).map((m) => m.attributes('aria-label')?.replace(/\s/g, ' '))).toEqual([
      'Atacadão: R$ 10,99, há 3 dias',
      'Supermercado Vanusa (esta loja): R$ 11,99, há 1 h',
      'Carrefour: R$ 12,49 em promoção, há 3 dias',
    ])
    expect(marcadores(wrapper).every((m) => m.element.tagName === 'BUTTON')).toBe(true)
  })

  it('a lista traz todas as lojas, do menor para o maior preço, com a diferença para esta loja', async () => {
    const { wrapper } = await montar([carrefour, aqui, atacadao])

    const [primeira, segunda, terceira] = linhas(wrapper)
    expect(primeira).toContain('Atacadão')
    expect(primeira).toContain('R$ 10,99')
    expect(primeira).toContain('Menor preço')
    expect(primeira).toContain('R$ 1,00 mais barato')
    expect(segunda).toContain('Supermercado Vanusa')
    expect(segunda).toContain('Esta loja')
    expect(segunda).not.toMatch(/mais (barato|caro)/)
    expect(terceira).toContain('Carrefour Brasil')
    expect(terceira).toContain('Promoção')
    expect(terceira).toContain('R$ 0,50 mais caro')
  })

  it('a linha desta loja fica destacada e diz "Esta loja" junto de quando foi coletado, sem etiqueta à parte', async () => {
    const { wrapper } = await montar([carrefour, aqui, atacadao])

    const linha = wrapper.findAll('[data-testid="linha-loja"]')[1]!
    expect(linha.classes('loja--atual')).toBe(true)
    expect(linha.find('[data-testid="detalhe-loja"]').text().replace(/\s/g, ' ')).toBe('Esta loja · há 1 h')
    expect(linha.findAllComponents({ name: 'VChip' })).toHaveLength(0)
  })

  it('todas com o mesmo preço: diz isso e põe os marcadores no meio', async () => {
    const { wrapper, texto } = await montar([{ ...atacadao, preco: '11.99' }, aqui])

    expect(texto).toContain('Mesmo preço em 2 lojas')
    expect(marcadores(wrapper).every((m) => m.attributes('style')?.includes('left: 50%'))).toBe(true)
    expect(linhas(wrapper)[0]).toContain('mesmo preço')
  })

  it('sem preço nesta loja: nenhum destaque e nenhuma diferença', async () => {
    const { wrapper } = await montar([carrefour, atacadao])

    expect(wrapper.find('.marcador--atual').exists()).toBe(false)
    expect(wrapper.find('[data-testid="rotulo-atual"]').exists()).toBe(false)
    expect(linhas(wrapper).join(' ')).not.toMatch(/mais (barato|caro)/)
  })
})
