import { describe, expect, it } from 'vitest'
import { filtrarLojas } from '../../utils/lojas'
import type { Loja } from '../../types/api'

const base = { endereco: null, propria: false, criadoEm: '2026-01-01T00:00:00.000Z' }
const lojas: Loja[] = [
  { id: 1, nome: 'Mercado Central', rede: 'Rede Azul', cidade: 'São Paulo', ...base },
  { id: 2, nome: 'Atacadão', rede: null, cidade: 'Campinas', ...base },
  { id: 3, nome: 'Padaria Sol', rede: null, cidade: null, ...base },
]

describe('filtrarLojas', () => {
  it('sem texto devolve todas', () => {
    expect(filtrarLojas(lojas, '')).toEqual(lojas)
    expect(filtrarLojas(lojas, '   ')).toEqual(lojas)
  })

  it('filtra por nome sem diferenciar maiúsculas', () => {
    expect(filtrarLojas(lojas, 'MERCADO').map((l) => l.id)).toEqual([1])
  })

  it('filtra por rede', () => {
    expect(filtrarLojas(lojas, 'azul').map((l) => l.id)).toEqual([1])
  })

  it('filtra por cidade', () => {
    expect(filtrarLojas(lojas, 'campinas').map((l) => l.id)).toEqual([2])
  })

  it('sem resultados devolve lista vazia', () => {
    expect(filtrarLojas(lojas, 'zzz')).toEqual([])
  })
})
