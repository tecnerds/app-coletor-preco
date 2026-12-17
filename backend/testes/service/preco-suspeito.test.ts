import { describe, expect, it } from 'vitest';
import { conferirPreco } from '../../service/preco-suspeito.js';
import type { UltimoPrecoPorLoja } from '../../service/tipos.js';

const VANUSA = 1;
const SUPERBOM = 2;
const MERCADO = 3;
const ultimo = (lojaId: number, precoCentavos: number): UltimoPrecoPorLoja => ({
  lojaId,
  lojaNome: `Loja ${lojaId}`,
  lojaRede: null,
  precoCentavos,
  emPromocao: false,
  coletadoEm: '2026-12-10T10:00:00.000Z',
});

describe('conferirPreco', () => {
  describe('com preço anterior nesta loja', () => {
    const ultimos = [ultimo(VANUSA, 1000), ultimo(SUPERBOM, 5000)];

    it.each([1000, 1400, 600, 1250])('%i centavos, até 40%% de diferença, passa', (preco) => {
      expect(conferirPreco(preco, VANUSA, ultimos)).toEqual({ suspeito: false });
    });

    it.each([1401, 599, 100_000, 10])('%i centavos, mais de 40%% de diferença, é suspeito', (preco) => {
      expect(conferirPreco(preco, VANUSA, ultimos)).toEqual({ suspeito: true, referencia: ultimos[0] });
    });

    it('as outras lojas não contam: concorrente mais caro é normal', () => {
      expect(conferirPreco(1000, VANUSA, ultimos).suspeito).toBe(false);
    });
  });

  describe('sem preço nesta loja', () => {
    const ultimos = [ultimo(VANUSA, 1000), ultimo(MERCADO, 2000)];

    it('compara com o preço mais próximo entre as outras', () => {
      expect(conferirPreco(1300, SUPERBOM, ultimos)).toEqual({ suspeito: false });
      expect(conferirPreco(2700, SUPERBOM, ultimos)).toEqual({ suspeito: false });
    });

    it('longe de todas é suspeito e aponta a mais próxima', () => {
      expect(conferirPreco(1_500_000, SUPERBOM, ultimos)).toEqual({ suspeito: true, referencia: ultimos[1] });
      expect(conferirPreco(100, SUPERBOM, ultimos)).toEqual({ suspeito: true, referencia: ultimos[0] });
    });
  });

  describe('sem preço em loja nenhuma', () => {
    it('até R$ 500,00 passa', () => {
      expect(conferirPreco(50_000, VANUSA, [])).toEqual({ suspeito: false });
    });

    it('acima de R$ 500,00 pede confirmação, sem referência', () => {
      expect(conferirPreco(50_001, VANUSA, [])).toEqual({ suspeito: true, referencia: null });
    });
  });
});
