import { describe, expect, it } from 'vitest'
import { formatarCnpj } from '../../utils/cnpj'
import { formatarDiaIso } from '../../utils/datas'

describe('formatarCnpj', () => {
  it('formata 14 dígitos', () => expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81'))
  it('devolve o texto como veio se não tiver 14 dígitos', () => expect(formatarCnpj('123')).toBe('123'))
})

describe('formatarDiaIso', () => {
  it("'2026-11-02' → '02/11/2026'", () => expect(formatarDiaIso('2026-11-02')).toBe('02/11/2026'))
})
