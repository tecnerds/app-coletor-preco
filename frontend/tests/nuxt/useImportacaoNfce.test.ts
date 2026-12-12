import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as nfce from '~/servicos/nfce'

vi.mock('~/servicos/nfce', () => ({ previaNfce: vi.fn(), importarNfce: vi.fn() }))

const previa = {
  cnpjEmitente: '11222333000181', cnpjNovoNaLoja: false,
  notas: { novas: 2, canceladas: 0, jaImportadas: 0, cancelamentosDeImportadas: 0 },
  periodo: { inicio: '2026-11-01', fim: '2026-11-02' }, valorTotal: '57.85', itens: 3,
  produtos: { existentes: 0, novos: 2 }, eansRecuperados: [], ncmsPreenchidos: 3,
  divergencias: [], numerosFaltando: [], ignorados: [], avisos: [],
}
const resultado = { importacaoId: 3, notas: 2, canceladas: 0, cancelamentos: 0, produtosCriados: 2, movimentos: 3, coletas: 3, eansRecuperados: 0, ncmsPreenchidos: 3 }
const xml = (nome: string, conteudo: string, caminho = '') =>
  ({ name: nome, webkitRelativePath: caminho, text: async () => conteudo }) as unknown as File
const erroHttp = (status: number, erro = 'x') => ({ status, data: { erro } })

describe('useImportacaoNfce', () => {
  beforeEach(() => {
    vi.mocked(nfce.previaNfce).mockReset().mockResolvedValue(previa)
    vi.mocked(nfce.importarNfce).mockReset().mockResolvedValue(resultado)
    useLojaAtual().definir({ id: 3, nome: 'Mercado A', rede: null })
  })

  it('lê só os .xml (sem diferenciar maiúsculas), com o caminho relativo como nome', async () => {
    const i = useImportacaoNfce()
    await i.selecionarPasta([
      xml('a.xml', '<a/>', 'mes/a.xml'), xml('B.XML', '<b/>'), xml('leia.txt', 'x', 'mes/leia.txt'),
    ])
    expect(i.totalXml.value).toBe(2)
    expect(nfce.previaNfce).toHaveBeenCalledWith(expect.anything(), 3, {
      arquivos: [{ nome: 'mes/a.xml', conteudo: '<a/>' }, { nome: 'B.XML', conteudo: '<b/>' }],
    })
    expect(i.previa.value).toEqual(previa)
    expect(i.carregando.value).toBe(false)
  })

  it('pasta sem XML mostra erro e não pede a prévia', async () => {
    const i = useImportacaoNfce()
    await i.selecionarPasta([xml('leia.txt', 'x')])
    expect(i.mensagemErro.value).toBe('Nenhum arquivo .xml encontrado nesta pasta')
    expect(nfce.previaNfce).not.toHaveBeenCalled()
  })

  it('podeImportar só com notas novas, canceladas ou cancelamentos', async () => {
    const i = useImportacaoNfce()
    expect(i.podeImportar.value).toBe(false)
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    expect(i.podeImportar.value).toBe(true)
    vi.mocked(nfce.previaNfce).mockResolvedValue({ ...previa, notas: { novas: 0, canceladas: 0, jaImportadas: 4, cancelamentosDeImportadas: 0 } })
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    expect(i.podeImportar.value).toBe(false)
    vi.mocked(nfce.previaNfce).mockResolvedValue({ ...previa, notas: { novas: 0, canceladas: 0, jaImportadas: 0, cancelamentosDeImportadas: 1 } })
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    expect(i.podeImportar.value).toBe(true)
  })

  it('importar envia o mesmo lote, guarda o resultado e chama aoImportar', async () => {
    const aoImportar = vi.fn()
    const i = useImportacaoNfce({ aoImportar })
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    await i.importar()
    expect(nfce.importarNfce).toHaveBeenCalledWith(expect.anything(), 3, { arquivos: [{ nome: 'a.xml', conteudo: '<a/>' }] })
    expect(i.resultado.value).toEqual(resultado)
    expect(aoImportar).toHaveBeenCalledOnce()
  })

  it('413 mostra a mensagem de lote grande demais', async () => {
    vi.mocked(nfce.previaNfce).mockRejectedValue(erroHttp(413))
    const i = useImportacaoNfce()
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    expect(i.mensagemErro.value).toBe('Lote grande demais: importe uma pasta menor, por exemplo um mês por vez')
    expect(i.previa.value).toBeNull()
  })

  it('outros erros usam a mensagem da API; 422 de loja própria marca lojaNaoPropria', async () => {
    vi.mocked(nfce.previaNfce).mockRejectedValue(erroHttp(409, 'As notas são do CNPJ 1, que já é da loja X'))
    const i = useImportacaoNfce()
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    expect(i.mensagemErro.value).toBe('As notas são do CNPJ 1, que já é da loja X')
    expect(i.lojaNaoPropria.value).toBe(false)
    vi.mocked(nfce.previaNfce).mockRejectedValue(erroHttp(422, 'Importação só existe para loja própria'))
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    expect(i.lojaNaoPropria.value).toBe(true)
  })

  it('erro ao importar mantém a prévia e mostra a mensagem; 413 também', async () => {
    const i = useImportacaoNfce()
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    vi.mocked(nfce.importarNfce).mockRejectedValue(erroHttp(413))
    await i.importar()
    expect(i.mensagemErro.value).toContain('Lote grande demais')
    expect(i.previa.value).not.toBeNull()
    expect(i.resultado.value).toBeNull()
    expect(i.importando.value).toBe(false)
  })

  it('reiniciar limpa tudo', async () => {
    const i = useImportacaoNfce()
    await i.selecionarPasta([xml('a.xml', '<a/>')])
    await i.importar()
    i.reiniciar()
    expect(i.previa.value).toBeNull()
    expect(i.resultado.value).toBeNull()
    expect(i.totalXml.value).toBe(0)
  })
})
