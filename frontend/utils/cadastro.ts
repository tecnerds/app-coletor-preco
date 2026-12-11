import type { CampoCadastro, ChecagensEan } from '~/types/api'

/** Nome de cada campo do cadastro para o repositor. */
export const ROTULOS_CAMPOS: Record<CampoCadastro, string> = {
  ean: 'Código de barras',
  marca: 'Marca',
  categoria: 'Categoria',
  subcategoria: 'Subcategoria',
  imagem: 'Foto para e-commerce',
}

/** "código de barras, marca e foto para e-commerce". */
export function descreverPendencias(pendencias: CampoCadastro[]): string {
  const nomes = pendencias.map((campo) => ROTULOS_CAMPOS[campo].toLowerCase())
  if (nomes.length <= 1) return nomes.join('')
  return `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
}

export interface ChecagemDescrita {
  /** erro bloqueia o salvamento; alerta só pede atenção. */
  situacao: 'ok' | 'alerta' | 'erro'
  texto: string
}

/** As checagens do código de barras lido, em frases para o repositor conferir. */
export function descreverChecagens(checagens: ChecagensEan, codigoErp: string | null): ChecagemDescrita[] {
  const lista: ChecagemDescrita[] = [
    checagens.digitoVerificador
      ? { situacao: 'ok', texto: 'Dígito verificador correto' }
      : { situacao: 'erro', texto: 'Dígito verificador inválido' },
  ]

  if (checagens.erp === 'confere') lista.push({ situacao: 'ok', texto: `Confere com o código do ERP (${codigoErp})` })
  else if (checagens.erp === 'nao_confere') {
    lista.push({ situacao: 'erro', texto: `Não confere com o código do ERP (${codigoErp})` })
  } else lista.push({ situacao: 'alerta', texto: 'O ERP não tem este código para conferir' })

  lista.push(
    checagens.outroProduto
      ? { situacao: 'erro', texto: `Já é do produto ${checagens.outroProduto.nome}` }
      : { situacao: 'ok', texto: 'Não está em outro produto' },
  )

  const cadastrado: Record<ChecagensEan['cadastrado'], ChecagemDescrita> = {
    vazio: { situacao: 'ok', texto: 'O produto ainda não tinha código de barras' },
    igual: { situacao: 'ok', texto: 'Igual ao código já cadastrado' },
    diferente: { situacao: 'erro', texto: 'Diferente do código já cadastrado' },
  }
  lista.push(cadastrado[checagens.cadastrado])

  if (checagens.impresso === 'confere') lista.push({ situacao: 'ok', texto: 'Bate com o número impresso na foto' })
  if (checagens.impresso === 'nao_confere') {
    lista.push({ situacao: 'alerta', texto: 'Diferente do número que a IA leu na foto: confira' })
  }
  return lista
}
