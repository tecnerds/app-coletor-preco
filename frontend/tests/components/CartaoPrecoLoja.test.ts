import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CartaoPrecoLoja from '~/components/CartaoPrecoLoja.vue'

const produto = {
  id: 7,
  ean: '7894900701517',
  ncm: null,
  nome: 'COCA COLA ZERO PET 2L',
  marca: 'COCA-COLA',
  unidade: 'UN',
  criadoEm: '2026-01-01T00:00:00.000Z',
}
const preco = {
  lojaId: 1,
  lojaNome: 'Supermercado Vanusa',
  lojaRede: null,
  preco: '11.99',
  emPromocao: false,
  coletadoEm: '2026-12-01T12:00:00.000Z',
}

async function montar(props: Record<string, unknown>, slots: Record<string, () => string> = {}) {
  const wrapper = await mountSuspended(CartaoPrecoLoja, { props: { produto, preco, ...props }, slots })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}
const selo = (wrapper: Awaited<ReturnType<typeof montar>>['wrapper'], texto: string) =>
  wrapper.findAllComponents({ name: 'VChip' }).find((chip) => chip.text().replace(/\s/g, ' ').includes(texto))

describe('CartaoPrecoLoja (painel do produto)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T15:00:00.000Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('mostra a marca em destaque, o nome como título e os dados do cadastro em etiquetas', async () => {
    const { wrapper, texto } = await montar({ codigo: '002482', categoria: 'BEBIDAS', subcategoria: 'REFRIGERANTE' })

    expect(wrapper.find('[data-testid="marca"]').text()).toBe('COCA-COLA')
    expect(wrapper.find('h2').text()).toBe('COCA COLA ZERO PET 2L')
    expect(texto).toContain('EAN 7894900701517')
    expect(texto).toContain('Cód. 002482')
    expect(texto).toContain('UN')
    expect(texto).toContain('BEBIDAS · REFRIGERANTE')
  })

  it('sem marca, código, EAN nem categoria, não mostra esses campos', async () => {
    const { wrapper, texto } = await montar({ produto: { ...produto, marca: null, ean: null, unidade: null }, codigo: null })

    expect(wrapper.find('[data-testid="marca"]').exists()).toBe(false)
    expect(texto).not.toContain('Cód.')
    expect(texto).not.toContain('EAN')
    expect(texto).not.toContain('·')
  })

  it('preço como etiqueta de gôndola: R$ pequeno, reais grandes e centavos no alto, lido inteiro pelo leitor de tela', async () => {
    const { wrapper } = await montar({})

    const etiqueta = wrapper.find('[data-testid="preco-loja"]')
    expect(etiqueta.find('.d-sr-only').text().replace(/\s/g, ' ')).toBe('R$ 11,99')
    expect(etiqueta.find('.preco__moeda').text()).toBe('R$')
    expect(etiqueta.find('.preco__inteiros').text()).toBe('11')
    expect(etiqueta.find('.preco__centavos').text()).toBe(',99')
    expect(etiqueta.find('.preco__moeda').attributes('aria-hidden')).toBe('true')
    expect(wrapper.text()).toContain('Preço nesta loja')
  })

  it('selo de idade do preço: verde até 7 dias, âmbar até 30 e vermelho depois, sempre com ícone e texto', async () => {
    const recente = await montar({})
    expect(selo(recente.wrapper, 'Atualizado há 3 h')?.props('color')).toBe('success')
    expect(recente.texto).not.toContain('Confira na gôndola')

    const semanas = await montar({ preco: { ...preco, coletadoEm: '2026-11-20T12:00:00.000Z' } })
    expect(selo(semanas.wrapper, 'Atualizado há 11 dias')?.props('color')).toBe('warning')

    const antigo = await montar({ preco: { ...preco, coletadoEm: '2026-09-19T12:00:00.000Z' } })
    const seloAntigo = selo(antigo.wrapper, 'Atualizado há 2 meses')
    expect(seloAntigo?.props('color')).toBe('error')
    expect(seloAntigo?.props('prependIcon')).toBeTruthy()
    expect(antigo.texto).toContain('19/09/2026')
    expect(antigo.texto).toContain('Preço com mais de 30 dias. Confira na gôndola e registre o de hoje.')
  })

  it('mostra o selo Promoção só quando o preço é de promoção', async () => {
    expect((await montar({})).texto).not.toContain('Promoção')
    expect(selo((await montar({ preco: { ...preco, emPromocao: true } })).wrapper, 'Promoção')).toBeDefined()
  })

  it('resume a comparação com as outras lojas', async () => {
    const menor = await montar({ resumo: { situacao: 'menor', lojas: 3, empate: false } })
    expect(selo(menor.wrapper, 'Menor preço entre 3 lojas')?.props('color')).toBe('success')

    const empate = await montar({ resumo: { situacao: 'menor', lojas: 2, empate: true } })
    expect(empate.texto).toContain('Menor preço entre 2 lojas, empatado')

    const acima = await montar({ resumo: { situacao: 'acima', diferenca: '1.00', lojaMenor: 'Atacadão' } })
    expect(acima.texto).toContain('R$ 1,00 acima do menor preço (Atacadão)')

    const semPreco = await montar({
      preco: null,
      resumo: { situacao: 'sem_preco', menorPreco: '10.99', lojaMenor: 'Atacadão' },
    })
    expect(semPreco.texto).toContain('Menor preço registrado: R$ 10,99 (Atacadão)')

    expect((await montar({ resumo: null })).texto).not.toContain('menor preço')
  })

  it('sem preço nesta loja, avisa em vez de mostrar um valor', async () => {
    const { wrapper, texto } = await montar({ preco: null })

    expect(texto).toContain('Sem preço registrado nesta loja')
    expect(wrapper.find('[data-testid="preco-loja"]').exists()).toBe(false)
    expect(texto).not.toContain('Atualizado')
  })

  it('as ações (Registrar preço) ficam dentro do painel, abaixo do preço', async () => {
    const { wrapper } = await montar({}, { acoes: () => 'Registrar preço' })

    const html = wrapper.html()
    expect(html.indexOf('data-testid="preco-loja"')).toBeLessThan(html.indexOf('Registrar preço'))
  })

  it('o preço vem logo abaixo do nome; as etiquetas do cadastro ficam no rodapé, depois das ações', async () => {
    const { wrapper } = await montar({ codigo: '002482' }, { acoes: () => 'Registrar preço' })

    const html = wrapper.html()
    expect(html.indexOf('</h2>')).toBeLessThan(html.indexOf('data-testid="preco-loja"'))
    expect(html.indexOf('Registrar preço')).toBeLessThan(html.indexOf('data-testid="etiquetas"'))
    expect(wrapper.find('[data-testid="etiquetas"]').text().replace(/\s/g, ' ')).toContain('EAN 7894900701517')
  })

  describe('No caixa (loja própria)', () => {
    const caixa = {
      ultimaVenda: { preco: '29.90', vendidoEm: '2026-12-01T13:00:00.000Z', emPromocao: false },
      vendidos7Dias: '32.000',
      unidade: 'UN',
      gondola: { preco: '29.90', coletadoEm: '2026-11-27T12:00:00.000Z', emPromocao: false },
      divergencia: null,
    }
    const linha = (wrapper: Awaited<ReturnType<typeof montar>>['wrapper']) => wrapper.find('[data-testid="no-caixa"]')

    it('mostra preço, idade e quantidade vendida em 7 dias', async () => {
      const { wrapper } = await montar({ caixa, lojaPropria: true })
      expect(linha(wrapper).text().replace(/\s/g, ' ')).toBe('No caixa: R$ 29,90 · há 2 h · 32 un vendidos em 7 dias')
    })

    it('usa a unidade do caixa na quantidade (KG com casas decimais)', async () => {
      const { wrapper } = await montar({ caixa: { ...caixa, vendidos7Dias: '0.535', unidade: 'KG' }, lojaPropria: true })
      expect(linha(wrapper).text()).toContain('0,535 kg vendidos em 7 dias')
    })

    it('indica promoção quando o item teve desconto', async () => {
      const normal = await montar({ caixa, lojaPropria: true })
      expect(linha(normal.wrapper).text().toLowerCase()).not.toContain('promoção')
      const promo = await montar({ caixa: { ...caixa, ultimaVenda: { ...caixa.ultimaVenda, emPromocao: true } }, lojaPropria: true })
      expect(linha(promo.wrapper).text().toLowerCase()).toContain('promoção')
    })

    it('sem última venda não mostra a linha', async () => {
      const { wrapper, texto } = await montar({ caixa: { ...caixa, ultimaVenda: null }, lojaPropria: true })
      expect(linha(wrapper).exists()).toBe(false)
      expect(texto).not.toContain('No caixa')
    })

    it('em loja que não é a própria, ou sem caixa, não mostra nada', async () => {
      const comum = await montar({ caixa: { ...caixa, divergencia: 'caixa_acima' }, lojaPropria: false })
      expect(comum.texto).not.toContain('No caixa')
      expect(comum.wrapper.find('.v-alert').exists()).toBe(false)
      expect((await montar({ caixa: null, lojaPropria: true })).texto).not.toContain('No caixa')
    })

    it('caixa acima da gôndola: aviso com ícone, título, valores e a Lei 10.962/2004', async () => {
      const { wrapper, texto } = await montar({
        caixa: { ...caixa, ultimaVenda: { ...caixa.ultimaVenda, preco: '31.90' }, divergencia: 'caixa_acima' },
        lojaPropria: true,
      })
      const alerta = wrapper.findComponent({ name: 'VAlert' })
      expect(alerta.props('type')).toBe('warning')
      expect(alerta.find('.v-icon').exists()).toBe(true)
      expect(texto).toContain('Caixa diferente da gôndola')
      expect(texto).toContain(
        'O caixa cobrou R$ 31,90; na gôndola está R$ 29,90 (coletado há 4 dias). Pela Lei 10.962/2004 (art. 5º), havendo divergência o cliente paga o menor preço.',
      )
    })

    it('caixa abaixo da gôndola: aviso informativo com ícone e texto', async () => {
      const { wrapper, texto } = await montar({
        caixa: { ...caixa, ultimaVenda: { ...caixa.ultimaVenda, preco: '27.90' }, divergencia: 'caixa_abaixo' },
        lojaPropria: true,
      })
      const alerta = wrapper.findComponent({ name: 'VAlert' })
      expect(alerta.props('type')).toBe('info')
      expect(alerta.find('.v-icon').exists()).toBe(true)
      expect(texto).toContain('Caixa abaixo da gôndola: R$ 27,90 no caixa, R$ 29,90 na gôndola (coletado há 4 dias). Confira a etiqueta.')
    })

    it('sem divergência não mostra alerta', async () => {
      const { wrapper } = await montar({ caixa, lojaPropria: true })
      expect(wrapper.find('.v-alert').exists()).toBe(false)
    })
  })
})
