import { describe, expect, it } from 'vitest'
import { traduzirErroApi } from '../../utils/erros'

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
  it('503 da API (serviço externo indisponível, como IA ou recorte) mostra o motivo que ela deu', () => {
    expect(
      traduzirErroApi({ status: 503, data: { erro: 'Os créditos do serviço de recorte de fundo acabaram' } }).mensagem,
    ).toBe('Os créditos do serviço de recorte de fundo acabaram')
    expect(traduzirErroApi({ status: 503 }).mensagem).toBe('Erro no servidor. Tente de novo.')
  })
  it('sem corpo usa mensagem genérica de erro', () => {
    expect(traduzirErroApi({ status: 404 }).mensagem).toBe('Erro inesperado.')
  })
  it('valor não-objeto é tratado como erro de rede', () => {
    expect(traduzirErroApi(undefined).status).toBeNull()
  })
})
