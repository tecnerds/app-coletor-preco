import { describe, expect, it } from 'vitest';
import { categoriaDoErp, codigoDoErp, eanConfereComErp, normalizarPadraoErp } from '../../service/erp.js';

describe('eanConfereComErp', () => {
  it('confere o EAN lido com o código em notação científica que o Excel gravou', () => {
    // 7,89608E+12 = 7.896.080.000.000; o Excel arredondou para 6 dígitos significativos.
    expect(eanConfereComErp('7896080000003', '7,89608E+12')).toBe('confere');
    expect(eanConfereComErp('7896084999990', '7,89608E+12')).toBe('confere');
    expect(eanConfereComErp('7896075000000', '7,89608E+12')).toBe('confere');
  });

  it('não confere quando o EAN está fora da faixa que o arredondamento cobre', () => {
    expect(eanConfereComErp('7896085000005', '7,89608E+12')).toBe('nao_confere');
    expect(eanConfereComErp('7891000100103', '7,89608E+12')).toBe('nao_confere');
    // Mesmos dígitos iniciais, outra quantidade de dígitos (EAN-8 contra EAN-13).
    expect(eanConfereComErp('78960800', '7,89608E+12')).toBe('nao_confere');
  });

  it('aceita o ponto como separador decimal e o expoente em minúsculas', () => {
    expect(eanConfereComErp('7896080000003', '7.89608e+12')).toBe('confere');
  });

  it('compara dígito a dígito quando o ERP tem o código inteiro', () => {
    expect(eanConfereComErp('7894900701517', '7894900701517')).toBe('confere');
    expect(eanConfereComErp('7894900701517', '7894900701500')).toBe('nao_confere');
  });

  it('não tem referência quando o ERP não tem código, ou tem código de balança ou interno', () => {
    expect(eanConfereComErp('7894900701517', null)).toBe('sem_referencia');
    expect(eanConfereComErp('7894900701517', '')).toBe('sem_referencia');
    expect(eanConfereComErp('7894900701517', '256')).toBe('sem_referencia');
    expect(eanConfereComErp('7894900701517', 'SEM CODIGO')).toBe('sem_referencia');
  });
});

describe('normalizarPadraoErp', () => {
  it('escreve como o ERP: maiúsculas, sem acento e com espaços simples', () => {
    expect(normalizarPadraoErp('  Café  Pilão   500g ')).toBe('CAFE PILAO 500G');
    expect(normalizarPadraoErp('Açúcar União')).toBe('ACUCAR UNIAO');
  });

  it('corta em 60 caracteres, sem deixar espaço no fim', () => {
    const longo = 'AMACIANTE CONCENTRADO COMFORT PURO CUIDADO 500ML REFIL ECONOMICO PROMO';

    const normalizado = normalizarPadraoErp(longo);

    expect(normalizado).toHaveLength(normalizado.trimEnd().length);
    expect(normalizado.length).toBeLessThanOrEqual(60);
    expect(longo.startsWith(normalizado)).toBe(true);
  });
});

describe('categoriaDoErp', () => {
  const pares = [
    { categoria: 'MERCEARIA', subcategoria: 'CAFE' },
    { categoria: 'MERCEARIA', subcategoria: 'ACUCAR' },
    { categoria: 'LIMPEZA', subcategoria: 'AMACIANTE' },
  ];

  it('aceita o par categoria/subcategoria que existe no ERP, escrito como no ERP', () => {
    expect(categoriaDoErp('Mercearia', 'café', pares)).toEqual({ categoria: 'MERCEARIA', subcategoria: 'CAFE' });
  });

  it('fica só com a categoria quando a subcategoria não existe nela', () => {
    expect(categoriaDoErp('MERCEARIA', 'AMACIANTE', pares)).toEqual({ categoria: 'MERCEARIA', subcategoria: null });
    expect(categoriaDoErp('MERCEARIA', null, pares)).toEqual({ categoria: 'MERCEARIA', subcategoria: null });
  });

  it('descarta categoria que não está na lista do ERP', () => {
    expect(categoriaDoErp('BEBIDAS', 'REFRIGERANTE', pares)).toEqual({ categoria: null, subcategoria: null });
    expect(categoriaDoErp(null, 'CAFE', pares)).toEqual({ categoria: null, subcategoria: null });
  });
});

describe('codigoDoErp', () => {
  it('completa o código com zeros à esquerda até 6 dígitos, como o ERP grava (o PLU do CSV e o cProd da NFC-e)', () => {
    expect(codigoDoErp('1')).toBe('000001');
    expect(codigoDoErp(' 3 ')).toBe('000003');
    expect(codigoDoErp('000001')).toBe('000001');
    expect(codigoDoErp('1234567')).toBe('1234567');
  });
});
