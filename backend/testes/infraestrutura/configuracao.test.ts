import { describe, expect, it } from 'vitest';
import { lerConfiguracao } from '../../infraestrutura/configuracao.js';

describe('lerConfiguracao', () => {
  it('retorna a PORTA do ambiente como número no campo porta', () => {
    const configuracao = lerConfiguracao({ PORTA: '3000' });

    expect(configuracao.porta).toBe(3000);
  });
});
