import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ResumoNfce from '~/components/ResumoNfce.vue'
import type { PreviaNfce } from '~/types/nfce'

const previaBase = (extra: Partial<PreviaNfce> = {}): PreviaNfce => ({
  cnpjEmitente: '11222333000181',
  cnpjNovoNaLoja: false,
  notas: { novas: 2, canceladas: 1, jaImportadas: 5, cancelamentosDeImportadas: 3 },
  periodo: { inicio: '2026-11-01', fim: '2026-11-02' },
  valorTotal: '1257.85',
  itens: 31,
  produtos: { existentes: 4, novos: 2 },
  eansRecuperados: [],
  ncmsPreenchidos: 3,
  divergencias: [],
  numerosFaltando: [],
  ignorados: [],
  avisos: [],
  ...extra,
})

const montar = (previa: PreviaNfce) => mountSuspended(ResumoNfce, { props: { previa }, attachTo: document.body })

describe('ResumoNfce', () => {
  it('mostra CNPJ formatado, notas, período, valor, itens e produtos', async () => {
    const texto = (await montar(previaBase())).text()
    expect(texto).toContain('11.222.333/0001-81')
    expect(texto).not.toContain('será gravado na loja')
    expect(texto).toContain('01/11/2026')
    expect(texto).toContain('02/11/2026')
    expect(texto.replace(/\s/g, ' ')).toMatch(/R\$\s1\.257,85/)
    for (const rotulo of ['Notas novas', 'Canceladas no lote', 'Já importadas', 'Cancelamentos de notas já importadas', 'Itens', 'Produtos do cadastro', 'Produtos novos', 'NCMs preenchidos']) {
      expect(texto).toContain(rotulo)
    }
    expect(texto).toContain('31')
  })

  it('avisa que o CNPJ será gravado na loja', async () => {
    expect((await montar(previaBase({ cnpjNovoNaLoja: true }))).text()).toContain('será gravado na loja')
  })

  it('aceita CNPJ e período nulos', async () => {
    const texto = (await montar(previaBase({ cnpjEmitente: null, periodo: null }))).text()
    expect(texto).toContain('Notas novas')
    expect(texto).not.toContain('Período')
  })

  it('esconde as seções vazias', async () => {
    const texto = (await montar(previaBase())).text()
    for (const secao of ['EANs que voltam ao cadastro', 'Divergências de EAN', 'Números faltando', 'Arquivos ignorados', 'Avisos']) {
      expect(texto).not.toContain(secao)
    }
  })

  it('lista EANs recuperados (recolhível) com código, nome e EAN', async () => {
    const w = await montar(previaBase({ eansRecuperados: [{ produtoId: 1, codigo: '000001', nome: 'AMAC. UAU 1L', ean: '7891240000010' }] }))
    expect(w.findComponent({ name: 'VExpansionPanels' }).exists()).toBe(true)
    const texto = w.text()
    expect(texto).toContain('EANs que voltam ao cadastro (1)')
    expect(texto).toContain('000001')
    expect(texto).toContain('AMAC. UAU 1L')
    expect(texto).toContain('7891240000010')
  })

  it('lista divergências com código, nome, EAN e motivo', async () => {
    const texto = (await montar(previaBase({ divergencias: [{ produtoId: 2, codigo: '000003', nome: 'CAFE 250G', ean: '7896000300034', motivo: 'EAN não confere' }] }))).text()
    expect(texto).toContain('Divergências de EAN (1)')
    for (const parte of ['000003', 'CAFE 250G', '7896000300034', 'EAN não confere']) expect(texto).toContain(parte)
  })

  it('mostra números faltando por série, em número único ou em faixa', async () => {
    const texto = (await montar(previaBase({ numerosFaltando: [{ serie: 22, de: 16781, ate: 16781 }, { serie: 1, de: 1003, ate: 1010 }] }))).text()
    expect(texto).toContain('série 22: 16781')
    expect(texto).toContain('série 1: de 1003 a 1010')
  })

  it('lista arquivos ignorados e avisos', async () => {
    const texto = (await montar(previaBase({
      ignorados: [{ arquivo: 'nfe-entrada.xml', motivo: 'Documento modelo 55' }],
      avisos: [{ arquivo: 'n105.xml', mensagem: 'preço arredondado' }],
    }))).text()
    for (const parte of ['Arquivos ignorados (1)', 'nfe-entrada.xml', 'Documento modelo 55', 'Avisos (1)', 'n105.xml', 'preço arredondado']) {
      expect(texto).toContain(parte)
    }
  })

  it('mostra as duas divergências do mesmo produto com EANs diferentes, sem chave repetida', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const d1 = { produtoId: 2, codigo: '000003', nome: 'CAFE 250G', ean: '7896000300034', motivo: 'motivo um' }
    const d2 = { ...d1, ean: '7896000300041', motivo: 'motivo dois' }
    const outro = { produtoId: 1, codigo: '000001', nome: 'LEITE 1L', ean: '7891000100103', motivo: 'motivo outro' }
    const w = await montar(previaBase({ divergencias: [outro, d1] }))
    await w.setProps({ previa: previaBase({ divergencias: [d2, d1, outro] }) })
    const texto = w.text()
    expect(texto).toContain('Divergências de EAN (3)')
    expect(texto).toContain('7896000300034')
    expect(texto).toContain('7896000300041')
    expect(texto).toContain('motivo dois')
    expect(aviso.mock.calls.flat().join(' ')).not.toContain('Duplicate keys')
    aviso.mockRestore()
  })
})
