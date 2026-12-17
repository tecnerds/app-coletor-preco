import { describe, expect, it } from 'vitest'
import { lerPrecoSuspeito, traduzirErroApi } from '../../utils/erros'

describe('traduzirErroApi', () => {
  it('usa o erro do corpo e mapeia detalhes em campos', () => {
    const resultado = traduzirErroApi({
      status: 422,
      data: { erro: 'Dados inválidos', detalhes: [{ campo: 'preco', mensagem: 'Preço inválido' }] },
    })
    expect(resultado).toEqual({
      status: 422,
      mensagem: 'Dados inválidos',
      campos: { preco: 'Preço inválido' },
    })
  })
  it('aceita statusCode', () => {
    expect(traduzirErroApi({ statusCode: 409, data: { erro: 'E-mail já cadastrado' } })).toEqual({
      status: 409,
      mensagem: 'E-mail já cadastrado',
      campos: {},
    })
  })
  it('erro de rede (sem resposta) devolve status null', () => {
    expect(traduzirErroApi(new TypeError('Failed to fetch'))).toEqual({
      status: null,
      mensagem: 'Sem conexão com o servidor. Tente de novo.',
      campos: {},
    })
  })
  it('5xx devolve mensagem genérica', () => {
    expect(traduzirErroApi({ status: 500, data: { erro: 'Erro interno' } }).mensagem).toBe(
      'Erro no servidor. Tente de novo.',
    )
  })
  it('503 da API (serviço externo indisponível, como a IA) mostra o motivo que ela deu', () => {
    expect(
      traduzirErroApi({ status: 503, data: { erro: 'Os créditos da IA acabaram' } }).mensagem,
    ).toBe('Os créditos da IA acabaram')
    expect(traduzirErroApi({ status: 503 }).mensagem).toBe('Erro no servidor. Tente de novo.')
  })
  it('sem corpo usa mensagem genérica de erro', () => {
    expect(traduzirErroApi({ status: 404 }).mensagem).toBe('Erro inesperado.')
  })
  it('valor não-objeto é tratado como erro de rede', () => {
    expect(traduzirErroApi(undefined).status).toBeNull()
  })
})

describe('lerPrecoSuspeito', () => {
  const referencia = {
    lojaId: 3,
    lojaNome: 'Mercado A',
    lojaRede: null,
    preco: '18.99',
    emPromocao: false,
    coletadoEm: '2026-12-11T15:00:00.000Z',
  }

  it('lê a referência do 409 preco_suspeito', () => {
    const erro = { status: 409, data: { erro: 'x', codigo: 'preco_suspeito', referencia } }
    expect(lerPrecoSuspeito(erro)).toEqual({ referencia })
  })

  it('produto sem nenhum preço vem sem referência', () => {
    expect(lerPrecoSuspeito({ status: 409, data: { erro: 'x', codigo: 'preco_suspeito', referencia: null } })).toEqual({
      referencia: null,
    })
  })

  it.each([undefined, new TypeError('Failed to fetch'), { status: 409, data: { erro: 'EAN repetido' } }, { status: 422 }])(
    'outros erros devolvem null',
    (erro) => expect(lerPrecoSuspeito(erro)).toBeNull(),
  )
})
