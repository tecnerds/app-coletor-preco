import { describe, expect, it } from 'vitest'
import { resolverApiUrl } from '../../utils/api-url'

describe('resolverApiUrl', () => {
  it('usa a porta local atual da API quando não há sobrescrição', () => {
    expect(resolverApiUrl(undefined)).toBe('http://localhost:8000')
  })

  it('preserva API_URL configurada para Docker ou outra máquina', () => {
    expect(resolverApiUrl('http://api-interna:3000')).toBe('http://api-interna:3000')
  })
})
