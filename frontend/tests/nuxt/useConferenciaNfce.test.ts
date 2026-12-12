import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as nfce from '~/servicos/nfce'
import type { ConferenciaNfce } from '~/types/nfce'

vi.mock('~/servicos/nfce', () => ({ previaNfce: vi.fn(), importarNfce: vi.fn(), conferirRelatorioNfce: vi.fn() }))

const conferencia: ConferenciaNfce = {
  periodo: { inicio: '2026-11-01', fim: '2026-11-03' }, naLista: 1011, importadas: 575,
  faltando: [
    { linha: 12, chave: 'A'.repeat(44), numero: 16780, serie: 22, dia: '2026-11-03', valorTotal: '28.70', extraido: true },
    { linha: 13, chave: 'B'.repeat(44), numero: 16782, serie: 22, dia: null, valorTotal: null, extraido: false },
  ],
  chavesInvalidas: [], valoresDiferentes: [], valorNaLista: '29018.36', valorImportadoNaLista: '16500.00',
  valorImportado: '16500.00', somaConfere: true, foraDaLista: 0,
}
const planilha = new File([new Uint8Array([1])], 'r.xls')
const erroHttp = (status: number, erro = 'x') => ({ status, data: { erro } })

describe('useConferenciaNfce', () => {
  beforeEach(() => {
    vi.mocked(nfce.conferirRelatorioNfce).mockReset().mockResolvedValue(conferencia)
    useLojaAtual().definir({ id: 3, nome: 'Própria', rede: null, propria: true })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('envia a planilha da loja atual e guarda o resultado', async () => {
    const c = useConferenciaNfce()
    expect(c.resultado.value).toBeNull()
    await c.conferir(planilha)
    expect(nfce.conferirRelatorioNfce).toHaveBeenCalledWith(expect.anything(), 3, planilha)
    expect(c.resultado.value).toEqual(conferencia)
    expect(c.carregando.value).toBe(false)
  })

  it('sem arquivo (campo limpo) não chama a API e limpa o resultado', async () => {
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    await c.conferir(null)
    expect(nfce.conferirRelatorioNfce).toHaveBeenCalledOnce()
    expect(c.resultado.value).toBeNull()
  })

  it('413 vira "Planilha grande demais (máx. 10 MB)"', async () => {
    vi.mocked(nfce.conferirRelatorioNfce).mockRejectedValue(erroHttp(413))
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    expect(c.mensagemErro.value).toBe('Planilha grande demais (máx. 10 MB)')
    expect(c.resultado.value).toBeNull()
  })

  it('422 usa a mensagem da API; loja não própria marca lojaNaoPropria', async () => {
    vi.mocked(nfce.conferirRelatorioNfce).mockRejectedValue(erroHttp(422, 'A planilha tem notas do CNPJ X, mas a loja é do CNPJ Y'))
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    expect(c.mensagemErro.value).toBe('A planilha tem notas do CNPJ X, mas a loja é do CNPJ Y')
    expect(c.lojaNaoPropria.value).toBe(false)
    vi.mocked(nfce.conferirRelatorioNfce).mockRejectedValue(erroHttp(422, 'Conferência só existe para loja própria'))
    await c.conferir(planilha)
    expect(c.lojaNaoPropria.value).toBe(true)
  })

  it('erro de rede mostra a mensagem de falta de conexão', async () => {
    vi.mocked(nfce.conferirRelatorioNfce).mockRejectedValue(new TypeError('Failed to fetch'))
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    expect(c.mensagemErro.value).toContain('Sem conexão')
  })

  it('copiarChaves copia as chaves que faltam, uma por linha', async () => {
    const escrever = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText: escrever } })
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    await c.copiarChaves()
    expect(escrever).toHaveBeenCalledWith(`${'A'.repeat(44)}\n${'B'.repeat(44)}`)
    expect(c.copiado.value).toBe(true)
  })

  it('se a cópia falhar, mostra o erro', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('negado')) } })
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    await c.copiarChaves()
    expect(c.copiado.value).toBe(false)
    expect(c.mensagemErro.value).toBe('Não foi possível copiar automaticamente: selecione as chaves abaixo e copie.')
    expect(c.copiaFalhou.value).toBe(true)
  })

  it('sem navigator.clipboard (contexto não seguro) também cai no campo de texto', async () => {
    vi.stubGlobal('navigator', {})
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    await c.copiarChaves()
    expect(c.copiaFalhou.value).toBe(true)
  })

  it('reiniciar limpa tudo', async () => {
    const c = useConferenciaNfce()
    await c.conferir(planilha)
    c.reiniciar()
    expect(c.resultado.value).toBeNull()
    expect(c.mensagemErro.value).toBe('')
  })
})
