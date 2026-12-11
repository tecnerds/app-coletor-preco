import { beforeAll, describe, expect, it } from 'vitest'
import { formatarDataHora, formatarDataRelativa } from '../../app/utils/datas'

beforeAll(() => {
  process.env.TZ = 'America/Sao_Paulo'
})

const agora = new Date('2026-12-01T15:00:00.000Z')
const antes = (ms: number) => new Date(agora.getTime() - ms).toISOString()
const MIN = 60_000
const H = 60 * MIN

describe('formatarDataHora', () => {
  it('formata dia/mês/ano e hora no fuso local', () => {
    expect(formatarDataHora('2026-12-01T17:30:00.000Z')).toBe('01/12/2026 14:30')
  })
})

describe('formatarDataRelativa', () => {
  it('menos de 1 minuto: agora há pouco', () => {
    expect(formatarDataRelativa(antes(30_000), agora)).toBe('agora há pouco')
  })
  it('data no futuro (relógios diferentes) também é agora há pouco', () => {
    expect(formatarDataRelativa(antes(-5 * MIN), agora)).toBe('agora há pouco')
  })
  it('minutos', () => {
    expect(formatarDataRelativa(antes(5 * MIN), agora)).toBe('há 5 min')
    expect(formatarDataRelativa(antes(59 * MIN), agora)).toBe('há 59 min')
  })
  it('horas', () => {
    expect(formatarDataRelativa(antes(3 * H), agora)).toBe('há 3 h')
    expect(formatarDataRelativa(antes(23 * H + 59 * MIN), agora)).toBe('há 23 h')
  })
  it('entre 24 h e 48 h: ontem', () => {
    expect(formatarDataRelativa(antes(24 * H), agora)).toBe('ontem')
    expect(formatarDataRelativa(antes(47 * H), agora)).toBe('ontem')
  })
  it('48 h ou mais: data dd/mm/aaaa', () => {
    expect(formatarDataRelativa('2026-11-20T15:00:00.000Z', agora)).toBe('20/11/2026')
  })
})
