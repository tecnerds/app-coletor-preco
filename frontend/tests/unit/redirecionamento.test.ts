import { describe, expect, it } from 'vitest'
import { destinoSeguro } from '../../app/utils/redirecionamento'

describe('destinoSeguro', () => {
  it('aceita caminho interno', () => {
    expect(destinoSeguro('/produtos?busca=leite')).toBe('/produtos?busca=leite')
  })
  it.each(['//evil.com', 'https://evil.com', 'evil.com', '/\\evil.com', '', undefined, null, ['/a', '/b']])(
    'usa /coletar para %j',
    (valor) => expect(destinoSeguro(valor as never)).toBe('/coletar'),
  )
})
