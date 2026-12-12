import { afterEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ConferenciaNfce from '~/components/ConferenciaNfce.vue'
import type { ConferenciaNfce as Conferencia } from '~/types/nfce'

const chave = (c: string) => c.repeat(44)
const base = (extra: Partial<Conferencia> = {}): Conferencia => ({
  periodo: { inicio: '2026-11-01', fim: '2026-11-03' },
  naLista: 1011, importadas: 575,
  faltando: [{ linha: 12, chave: chave('1'), numero: 16780, serie: 22, dia: '2026-11-03', valorTotal: '28.70', extraido: true }],
  chavesInvalidas: [], valoresDiferentes: [],
  valorNaLista: '29018.36', valorImportadoNaLista: '16500.00', valorImportado: '16500.00',
  somaConfere: true, foraDaLista: 0,
  ...extra,
})
const montar = (conferencia: Conferencia, copiado = false) =>
  mountSuspended(ConferenciaNfce, { props: { conferencia, copiado }, attachTo: document.body })
const texto = (w: { text: () => string }) => w.text().replace(/\s/g, ' ')
/** Largura da janela do happy-dom; o display do Vuetify acompanha pelo evento resize. */
const tela = (largura: number) =>
  (window as unknown as { happyDOM: { setViewport: (v: { width: number; height: number }) => void } }).happyDOM.setViewport({ width: largura, height: 800 })

describe('ConferenciaNfce', () => {
  it('resume: na lista × importadas e quantas faltam (a lista), com o período', async () => {
    const t = texto(await montar(base()))
    expect(t).toContain('1.011 na lista × 575 importadas · faltam 1 ')
    expect(t).not.toContain('com chave inválida')
    expect(t).toContain('01/11/2026 a 03/11/2026')
  })

  it('aceita período nulo', async () => {
    expect(texto(await montar(base({ periodo: null })))).not.toContain('Período')
  })

  it('soma que confere: ícone e valor importado, mais o total da planilha', async () => {
    const w = await montar(base())
    const t = texto(w)
    expect(t).toMatch(/Soma confere: R\$ 16\.500,00/)
    expect(t).toMatch(/Total da planilha: R\$ 29\.018,36/)
    expect(w.find('[data-testid="soma"] .v-icon').exists()).toBe(true)
    expect(w.find('[data-testid="soma"]').attributes('data-confere')).toBe('true')
  })

  it('soma que não confere: ícone de alerta e os dois valores', async () => {
    const w = await montar(base({ somaConfere: false, valorImportadoNaLista: '16500.00', valorImportado: '16400.50' }))
    expect(texto(w)).toMatch(/Soma não confere: R\$ 16\.500,00 na planilha × R\$ 16\.400,50 nos XML/)
    expect(w.find('[data-testid="soma"] .v-icon').exists()).toBe(true)
    expect(w.find('[data-testid="soma"]').attributes('data-confere')).toBe('false')
  })

  it('lista as notas que faltam: série, número, dia, valor e se já foi extraída', async () => {
    const w = await montar(base({
      faltando: [
        { linha: 12, chave: chave('1'), numero: 16780, serie: 22, dia: '2026-11-03', valorTotal: '28.70', extraido: true },
        { linha: 13, chave: chave('2'), numero: null, serie: 22, dia: null, valorTotal: null, extraido: false },
      ],
    }))
    const linhas = w.findAll('tbody tr').map((l) => texto(l))
    expect(linhas).toHaveLength(2)
    expect(linhas[0]).toContain('22')
    expect(linhas[0]).toContain('16780')
    expect(linhas[0]).toContain('03/11/2026')
    expect(linhas[0]).toMatch(/R\$ 28,70/)
    expect(linhas[0]).toContain('Já extraída')
    expect(linhas[1]).toContain('Não extraída')
    expect(linhas[1]).toContain('—')
    expect(texto(w)).toContain('importe aquela pasta de novo')
  })

  it('pagina a lista quando há muitas notas faltando', async () => {
    const faltando = Array.from({ length: 25 }, (_, i) => ({ linha: i + 2, chave: String(i).padStart(44, '0'), numero: 100 + i, serie: 1, dia: '2026-11-01', valorTotal: '1.00', extraido: false }))
    const w = await montar(base({ faltando }))
    expect(w.findAll('tbody tr').length).toBeLessThan(25)
  })

  it('o botão copiar emite copiar-chaves; mostra confirmação depois de copiar', async () => {
    const w = await montar(base())
    const botao = w.findAll('button').find((b) => b.text().includes('Copiar chaves'))!
    expect(botao.text()).toContain('(1)')
    await botao.trigger('click')
    expect(w.emitted('copiar-chaves')).toHaveLength(1)
    const copiado = await montar(base(), true)
    expect(texto(copiado)).toContain('Chaves copiadas')
  })

  it('sem notas faltando, avisa que está tudo importado e não mostra tabela nem botão', async () => {
    const w = await montar(base({ faltando: [], importadas: 1011 }))
    expect(texto(w)).toContain('Nenhuma nota faltando')
    expect(w.find('table').exists()).toBe(false)
    expect(w.findAll('button').some((b) => b.text().includes('Copiar'))).toBe(false)
  })

  it('esconde as seções vazias e a observação de fora da lista', async () => {
    const t = texto(await montar(base()))
    for (const s of ['Chaves inválidas', 'Valores diferentes', 'fora da lista', 'não estão na planilha']) expect(t).not.toContain(s)
  })

  it('lista chaves inválidas e valores diferentes em painéis', async () => {
    const w = await montar(base({
      chavesInvalidas: [{ linha: 757, numero: 16781, serie: 22, chave: '9'.repeat(40) }, { linha: 800, numero: null, serie: null, chave: null }],
      valoresDiferentes: [{ linha: 30, chave: chave('3'), numero: 10, serie: 21, naLista: '10.00', importado: '9.90' }],
    }))
    expect(w.findComponent({ name: 'VExpansionPanels' }).exists()).toBe(true)
    const t = texto(w)
    expect(t).toContain('Chaves inválidas (2)')
    expect(t).toContain('linha 757')
    expect(t).toContain('16781')
    expect(t).toContain('9'.repeat(40))
    expect(t).toContain('Confira no Alterdata')
    expect(t).toContain('Valores diferentes (1)')
    expect(t).toMatch(/R\$ 10,00 na lista × R\$ 9,90 no XML/)
  })

  it('observa as notas importadas que não estão na planilha', async () => {
    const t = texto(await montar(base({ foraDaLista: 3 })))
    expect(t).toContain('3 notas importadas nesta loja, dentro do período da planilha, não estão na planilha')
    expect(texto(await montar(base({ foraDaLista: 1 })))).toContain('1 nota importada nesta loja')
  })

  it('o "faltam" do resumo é o tamanho da lista e as chaves inválidas entram à parte', async () => {
    const faltando = Array.from({ length: 435 }, (_, i) => ({ linha: i + 2, chave: String(i).padStart(44, '0'), numero: i, serie: 1, dia: null, valorTotal: null, extraido: false }))
    const um = base({ faltando, chavesInvalidas: [{ linha: 757, numero: 1, serie: 22, chave: '9'.repeat(40) }] })
    const t = texto(await montar(um))
    expect(t).toContain('1.011 na lista × 575 importadas · faltam 435 · 1 com chave inválida')
    expect(t).toContain('Notas que faltam importar (435)')
    const dois = base({ faltando, chavesInvalidas: [um.chavesInvalidas[0]!, { linha: 8, numero: null, serie: null, chave: null }] })
    expect(texto(await montar(dois))).toContain('faltam 435 · 2 com chave inválida')
  })

  it('valor nulo na planilha mostra "sem valor na planilha"; série e número nulos viram traço', async () => {
    const w = await montar(base({
      valoresDiferentes: [{ linha: 30, chave: chave('3'), numero: null, serie: null, naLista: null, importado: '9.90' }],
    }))
    const t = texto(w)
    expect(t).toContain('sem valor na planilha × R$ 9,90 no XML')
    expect(t).toContain('linha 30 · série — · número —')
    expect(t).not.toContain('R$ 0,00')
  })

  it('os detalhes dos painéis quebram a linha: a legenda do Vuetify fica presa a uma linha e cortava a chave em "Chave:…"', async () => {
    const w = await montar(base({
      chavesInvalidas: [{ linha: 757, numero: 16781, serie: 22, chave: '9'.repeat(40) }],
      valoresDiferentes: [{ linha: 30, chave: chave('3'), numero: null, serie: null, naLista: null, importado: '9.90' }],
    }))
    const detalhes = w.findAll('.v-expansion-panel-text .text-break').map((d) => texto(d))
    expect(detalhes).toEqual([`Chave: ${'9'.repeat(40)}`, 'sem valor na planilha × R$ 9,90 no XML'])
    expect(w.findAll('.v-expansion-panel-text .v-list-item-subtitle')).toHaveLength(0)
  })

  describe('largura da tela', () => {
    afterEach(() => tela(1024))

    it('no celular (abaixo de 600 px) a tabela das que faltam vira linhas empilhadas e a coluna XML não some', async () => {
      tela(390)
      const w = await montar(base())
      const linha = w.find('tbody tr')
      expect(linha.classes()).toContain('v-data-table__tr--mobile')
      expect(texto(linha)).toMatch(/XML\s*Já extraída/)
    })

    it('do tablet para cima a tabela continua em colunas', async () => {
      tela(600)
      const w = await montar(base())
      expect(w.find('tbody tr').classes()).not.toContain('v-data-table__tr--mobile')
    })
  })

  it('série nula na tabela de faltando vira traço', async () => {
    const w = await montar(base({
      faltando: [{ linha: 12, chave: chave('1'), numero: 5, serie: null, dia: null, valorTotal: null, extraido: false }],
    }))
    expect(texto(w.findAll('tbody tr')[0]!)).toMatch(/^—\s*5/)
  })

  it('mostra um campo somente leitura com as chaves quando a cópia automática falha', async () => {
    const w = await mountSuspended(ConferenciaNfce, {
      props: { conferencia: base({ faltando: [
        { linha: 1, chave: chave('1'), numero: 1, serie: 1, dia: null, valorTotal: null, extraido: false },
        { linha: 2, chave: chave('2'), numero: 2, serie: 1, dia: null, valorTotal: null, extraido: false },
      ] }), copiado: false, copiaFalhou: true },
      attachTo: document.body,
    })
    const campo = w.findComponent({ name: 'VTextarea' })
    expect(campo.exists()).toBe(true)
    expect(campo.props('readonly')).toBe(true)
    expect((campo.find('textarea').element as HTMLTextAreaElement).value).toBe(`${chave('1')}\n${chave('2')}`)
    const sem = await montar(base())
    expect(sem.findComponent({ name: 'VTextarea' }).exists()).toBe(false)
  })
})
