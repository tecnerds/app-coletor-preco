import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as importacao from '~/servicos/importacao'

vi.mock('~/servicos/importacao', () => ({
  previaImportacao: vi.fn(),
  importarVendas: vi.fn(),
  listarImportacoes: vi.fn(),
}))

const arquivoJson = { produtos: [], vendas: [] }
const arquivo = (conteudo: string) => ({ text: async () => conteudo }) as unknown as File
const previa = {
  jaImportado: false,
  totais: { produtos: 2, produtosNovos: 1, produtosExistentes: 1, semEan: 0, vendas: 5 },
  periodo: { inicio: '2026-09-01', fim: '2026-09-19' },
  avisos: [],
  conflitos: [],
}
const resultado = { importacaoId: 9, produtosCriados: 1, produtosExistentes: 1, movimentos: 5, coletas: 5 }
const historico = [{
  id: 9, origem: 'x', periodoInicio: '2026-09-01', periodoFim: '2026-09-19',
  totalProdutos: 2, totalVendas: 5, importadoPor: 1, criadoEm: '2026-09-20T10:00:00.000Z',
}]
const erroHttp = (status: number, data: unknown = { erro: 'x' }) => ({ status, data })

describe('useImportacao', () => {
  beforeEach(() => {
    vi.mocked(importacao.previaImportacao).mockReset().mockResolvedValue(previa)
    vi.mocked(importacao.importarVendas).mockReset().mockResolvedValue(resultado)
    vi.mocked(importacao.listarImportacoes).mockReset().mockResolvedValue(historico)
    useLojaAtual().definir({ id: 3, nome: 'Mercado A', rede: null })
  })

  it('começa vazio', () => {
    const i = useImportacao()
    expect(i.previa.value).toBeNull()
    expect(i.resultado.value).toBeNull()
    expect(i.mensagemErro.value).toBe('')
  })

  describe('selecionarArquivo', () => {
    it('JSON inválido gera erro e não chama a API', async () => {
      const i = useImportacao()
      await i.selecionarArquivo(arquivo('{nao json'))
      expect(i.mensagemErro.value).toBe('Arquivo inválido: não é um JSON de importação de vendas')
      expect(importacao.previaImportacao).not.toHaveBeenCalled()
    })

    it('JSON sem produtos[] e vendas[] gera o mesmo erro', async () => {
      const i = useImportacao()
      await i.selecionarArquivo(arquivo('{"produtos": []}'))
      expect(i.mensagemErro.value).toBe('Arquivo inválido: não é um JSON de importação de vendas')
    })

    it('arquivo válido chama a prévia e guarda o resultado', async () => {
      const i = useImportacao()
      await i.selecionarArquivo(arquivo(JSON.stringify(arquivoJson)))
      expect(importacao.previaImportacao).toHaveBeenCalledWith(expect.anything(), 3, arquivoJson)
      expect(i.previa.value).toEqual(previa)
    })

    it('null (arquivo removido) limpa o estado', async () => {
      const i = useImportacao()
      await i.selecionarArquivo(arquivo(JSON.stringify(arquivoJson)))
      await i.selecionarArquivo(null)
      expect(i.previa.value).toBeNull()
    })

    it('erro da prévia vira mensagem e marca lojaNaoPropria no 422 de estoque', async () => {
      vi.mocked(importacao.previaImportacao).mockRejectedValue(erroHttp(422, { erro: 'Estoque só existe para loja própria' }))
      const i = useImportacao()
      await i.selecionarArquivo(arquivo(JSON.stringify(arquivoJson)))
      expect(i.mensagemErro.value).toBe('Estoque só existe para loja própria')
      expect(i.lojaNaoPropria.value).toBe(true)
      expect(i.previa.value).toBeNull()
    })
  })

  describe('confirmar', () => {
    async function comPrevia() {
      const i = useImportacao()
      await i.selecionarArquivo(arquivo(JSON.stringify(arquivoJson)))
      return i
    }

    it('importa, guarda o resultado e recarrega o histórico', async () => {
      const i = await comPrevia()
      await i.confirmar()
      expect(importacao.importarVendas).toHaveBeenCalledWith(expect.anything(), 3, arquivoJson)
      expect(i.resultado.value).toEqual(resultado)
      expect(i.historico.value).toEqual(historico)
    })

    it('409 vira "Este arquivo já foi importado nesta loja"', async () => {
      vi.mocked(importacao.importarVendas).mockRejectedValue(erroHttp(409))
      const i = await comPrevia()
      await i.confirmar()
      expect(i.mensagemErro.value).toBe('Este arquivo já foi importado nesta loja')
      expect(i.resultado.value).toBeNull()
    })

    it('422 mostra os conflitos devolvidos', async () => {
      const conflitos = [{ codigoProduto: '10', mensagem: 'EAN diferente' }]
      vi.mocked(importacao.importarVendas).mockRejectedValue(erroHttp(422, { erro: 'Conflitos', conflitos }))
      const i = await comPrevia()
      await i.confirmar()
      expect(i.conflitos.value).toEqual(conflitos)
    })

    it('sem arquivo selecionado não faz nada', async () => {
      const i = useImportacao()
      await i.confirmar()
      expect(importacao.importarVendas).not.toHaveBeenCalled()
    })
  })

  it('carregarHistorico preenche a lista', async () => {
    const i = useImportacao()
    await i.carregarHistorico()
    expect(importacao.listarImportacoes).toHaveBeenCalledWith(expect.anything(), 3)
    expect(i.historico.value).toEqual(historico)
  })

  it('reiniciar limpa prévia, resultado e erros', async () => {
    const i = useImportacao()
    await i.selecionarArquivo(arquivo(JSON.stringify(arquivoJson)))
    await i.confirmar()
    i.reiniciar()
    expect(i.previa.value).toBeNull()
    expect(i.resultado.value).toBeNull()
    expect(i.mensagemErro.value).toBe('')
  })
})
