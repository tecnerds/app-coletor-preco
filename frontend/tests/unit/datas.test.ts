import { beforeAll, describe, expect, it } from 'vitest'
import { formatarDataHora, formatarDataRelativa, formatarIdade, idadeDoPreco } from '../../utils/datas'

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

const DIA = 24 * H

describe('formatarIdade (há quanto tempo o preço foi coletado)', () => {
  it('até 48 h fala como a data relativa', () => {
    expect(formatarIdade(antes(30_000), agora)).toBe('agora há pouco')
    expect(formatarIdade(antes(3 * H), agora)).toBe('há 3 h')
    expect(formatarIdade(antes(30 * H), agora)).toBe('ontem')
  })

  it.each([
    [2 * DIA, 'há 2 dias'],
    [29 * DIA, 'há 29 dias'],
    [30 * DIA, 'há 1 mês'],
    [75 * DIA, 'há 2 meses'],
    [364 * DIA, 'há 12 meses'],
    [365 * DIA, 'há 1 ano'],
    [800 * DIA, 'há 2 anos'],
  ])('%i ms atrás: %s', (ms, texto) => {
    expect(formatarIdade(antes(ms), agora)).toBe(texto)
  })
})

describe('idadeDoPreco (selo verde, âmbar ou vermelho)', () => {
  it.each([
    [0, 'recente'],
    [7 * DIA + 12 * H, 'recente'],
    [8 * DIA, 'atencao'],
    [30 * DIA + 23 * H, 'atencao'],
    [31 * DIA, 'antigo'],
    [-5 * MIN, 'recente'],
  ])('%i ms atrás: %s', (ms, nivel) => {
    expect(idadeDoPreco(antes(ms), agora)).toBe(nivel)
  })
})
