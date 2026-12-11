import { describe, expect, it } from 'vitest'
import { descreverChecagens, descreverPendencias, ROTULOS_CAMPOS } from '../../utils/cadastro'

const ok = {
  digitoVerificador: true,
  erp: 'confere' as const,
  outroProduto: null,
  cadastrado: 'vazio' as const,
  impresso: 'confere' as const,
}

describe('cadastro do produto', () => {
  it('nomeia cada campo para o repositor', () => {
    expect(ROTULOS_CAMPOS).toEqual({
      ean: 'Código de barras',
      marca: 'Marca',
      categoria: 'Categoria',
      subcategoria: 'Subcategoria',
      imagem: 'Foto para e-commerce',
    })
  })

  it('descreve o que falta numa frase', () => {
    expect(descreverPendencias(['ean', 'marca', 'imagem'])).toBe('código de barras, marca e foto para e-commerce')
    expect(descreverPendencias(['imagem'])).toBe('foto para e-commerce')
    expect(descreverPendencias([])).toBe('')
  })

  it('checagens do código de barras que passam', () => {
    expect(descreverChecagens(ok, '7,89608E+12')).toEqual([
      { situacao: 'ok', texto: 'Dígito verificador correto' },
      { situacao: 'ok', texto: 'Confere com o código do ERP (7,89608E+12)' },
      { situacao: 'ok', texto: 'Não está em outro produto' },
      { situacao: 'ok', texto: 'O produto ainda não tinha código de barras' },
      { situacao: 'ok', texto: 'Bate com o número impresso na foto' },
    ])
  })

  it('checagens que bloqueiam (erro) e as que só pedem atenção (alerta)', () => {
    expect(
      descreverChecagens(
        {
          digitoVerificador: false,
          erp: 'nao_confere',
          outroProduto: { id: 7, nome: 'REFRIG COCA COLA 2L' },
          cadastrado: 'diferente',
          impresso: 'nao_confere',
        },
        '7,89608E+12',
      ),
    ).toEqual([
      { situacao: 'erro', texto: 'Dígito verificador inválido' },
      { situacao: 'erro', texto: 'Não confere com o código do ERP (7,89608E+12)' },
      { situacao: 'erro', texto: 'Já é do produto REFRIG COCA COLA 2L' },
      { situacao: 'erro', texto: 'Diferente do código já cadastrado' },
      { situacao: 'alerta', texto: 'Diferente do número que a IA leu na foto: confira' },
    ])
    expect(descreverChecagens({ ...ok, erp: 'sem_referencia', cadastrado: 'igual', impresso: 'nao_lido' }, null)).toEqual([
      { situacao: 'ok', texto: 'Dígito verificador correto' },
      { situacao: 'alerta', texto: 'O ERP não tem este código para conferir' },
      { situacao: 'ok', texto: 'Não está em outro produto' },
      { situacao: 'ok', texto: 'Igual ao código já cadastrado' },
    ])
  })
})
