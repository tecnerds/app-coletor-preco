import { describe, expect, it } from 'vitest';
import { ErroValidacao } from '../../service/erros.js';
import {
  centavosDoXml,
  decomporChave,
  diaLocal,
  eanDoXml,
  formatarCnpj,
  instanteDoXml,
  limitesDoDia,
  milesimosDoXml,
  numerosFaltando,
  precoEfetivoCentavos,
  validarChaveAcesso,
} from '../../service/nfce.js';

// Chaves inventadas para os testes, com dígito verificador válido (CNPJ de exemplo 11.222.333/0001-81).
const CHAVE_NORMAL = '33261111222333000181650010000001011101010108';
const CHAVE_CONTINGENCIA = '33261111222333000181659010000000079707070701';

describe('chave de acesso da NFC-e', () => {
  it('aceita uma chave de 44 dígitos com o dígito verificador certo', () => {
    expect(validarChaveAcesso(` ${CHAVE_NORMAL} `)).toBe(CHAVE_NORMAL);
  });

  it.each([
    ['curta', CHAVE_NORMAL.slice(0, 43)],
    ['com letra', `${CHAVE_NORMAL.slice(0, 43)}X`],
    ['com o dígito verificador errado', `${CHAVE_NORMAL.slice(0, 43)}9`],
  ])('recusa a chave %s', (_caso, chave) => {
    expect(() => validarChaveAcesso(chave)).toThrow(ErroValidacao);
  });

  it('separa UF, mês, CNPJ do emitente, modelo, série, número e tipo de emissão', () => {
    expect(decomporChave(CHAVE_NORMAL)).toEqual({
      uf: '33',
      anoMes: '2611',
      cnpj: '11222333000181',
      modelo: '65',
      serie: 1,
      numero: 101,
      tipoEmissao: 1,
    });
    expect(decomporChave(CHAVE_CONTINGENCIA)).toMatchObject({ serie: 901, numero: 7, tipoEmissao: 9 });
  });
});

describe('números do XML', () => {
  it('quantidade com até 4 casas vira milésimos, arredondando a quarta casa', () => {
    expect(milesimosDoXml('1.0000')).toEqual({ milesimos: 1000, arredondado: false });
    expect(milesimosDoXml('2')).toEqual({ milesimos: 2000, arredondado: false });
    expect(milesimosDoXml('0.5350')).toEqual({ milesimos: 535, arredondado: false });
    expect(milesimosDoXml('0.5355')).toEqual({ milesimos: 536, arredondado: true });
  });

  it.each(['0.0000', '0.0004', '-1.0000', '1,5', 'abc', ''])('recusa a quantidade %j', (texto) => {
    expect(() => milesimosDoXml(texto)).toThrow(ErroValidacao);
  });

  it('valor com até 10 casas vira centavos, arredondando a partir da terceira casa', () => {
    expect(centavosDoXml('14.6900000000')).toEqual({ centavos: 1469, arredondado: false });
    expect(centavosDoXml('29.90')).toEqual({ centavos: 2990, arredondado: false });
    expect(centavosDoXml('0.00')).toEqual({ centavos: 0, arredondado: false });
    expect(centavosDoXml('7')).toEqual({ centavos: 700, arredondado: false });
    expect(centavosDoXml('29.9950000000')).toEqual({ centavos: 3000, arredondado: true });
    expect(centavosDoXml('3.3333333333')).toEqual({ centavos: 333, arredondado: true });
  });

  it.each(['-1.00', '1,00', '1.', 'R$ 1,00', ''])('recusa o valor %j', (texto) => {
    expect(() => centavosDoXml(texto)).toThrow(ErroValidacao);
  });
});

describe('preço efetivo do item', () => {
  it('é o valor pago dividido pela quantidade, arredondado ao centavo', () => {
    expect(precoEfetivoCentavos(1469, 1000)).toBe(1469);
    // Desconto: 2 unidades de R$ 14,95 com R$ 3,00 de desconto saem a R$ 13,45 cada.
    expect(precoEfetivoCentavos(2690, 2000)).toBe(1345);
    // Balança: 0,535 kg por R$ 16,00 é R$ 29,906... o quilo.
    expect(precoEfetivoCentavos(1600, 535)).toBe(2991);
  });
});

describe('EAN do item no XML', () => {
  it('devolve o GTIN válido', () => {
    expect(eanDoXml('7891000100103')).toBe('7891000100103');
    expect(eanDoXml(' 7896000300034 ')).toBe('7896000300034');
  });

  it.each([
    ['SEM GTIN', 'SEM GTIN'],
    ['vazio', ''],
    ['ausente', undefined],
    ['com dígito verificador errado', '7891000100100'],
    ['de uso interno (começa com 2)', '2000001234563'],
  ])('não aproveita o código %s', (_caso, codigo) => {
    expect(eanDoXml(codigo)).toBeNull();
  });
});

describe('dia da venda', () => {
  it('é o dia no fuso de São Paulo, não o dia em UTC', () => {
    expect(diaLocal('2026-11-02T02:30:00.000Z')).toBe('2026-11-01');
    expect(diaLocal('2026-11-02T03:00:00.000Z')).toBe('2026-11-02');
  });
});

describe('números faltando na sequência', () => {
  it('aponta os buracos de cada série, em ordem', () => {
    const notas = [
      { serie: 22, numero: 5 },
      { serie: 22, numero: 1 },
      { serie: 22, numero: 2 },
      { serie: 23, numero: 10 },
      { serie: 23, numero: 12 },
      { serie: 22, numero: 2 },
    ];
    expect(numerosFaltando(notas)).toEqual([
      { serie: 22, de: 3, ate: 4 },
      { serie: 23, de: 11, ate: 11 },
    ]);
  });

  it('sem buraco, devolve lista vazia', () => {
    expect(numerosFaltando([{ serie: 1, numero: 1 }, { serie: 1, numero: 2 }])).toEqual([]);
  });
});

describe('data e hora do XML', () => {
  it('converte a data com fuso para UTC', () => {
    expect(instanteDoXml('2026-11-01T09:17:16-03:00')).toBe('2026-11-01T12:17:16.000Z');
    expect(instanteDoXml(' 2026-11-01T22:30:00-03:00 ')).toBe('2026-11-02T01:30:00.000Z');
  });

  it.each(['2026-11-01T09:17:16', '01/11/2026 09:17', '2026-13-01T09:17:16-03:00', ''])(
    'recusa a data sem fuso ou inválida %j',
    (texto) => {
      expect(() => instanteDoXml(texto)).toThrow(ErroValidacao);
    },
  );
});

describe('CNPJ nas mensagens', () => {
  it('escreve com pontos, barra e traço', () => {
    expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81');
  });
});

describe('limites do dia no fuso da loja', () => {
  it('o dia começa à meia-noite de São Paulo (3 h em UTC) e vai até a meia-noite seguinte', () => {
    expect(limitesDoDia('2026-11-01')).toEqual({ inicio: '2026-11-01T03:00:00.000Z', fim: '2026-11-02T03:00:00.000Z' });
    expect(limitesDoDia('2026-12-31')).toEqual({ inicio: '2026-12-31T03:00:00.000Z', fim: '2027-01-01T03:00:00.000Z' });
  });

  it('recusa dia fora do formato AAAA-MM-DD', () => {
    expect(() => limitesDoDia('01/11/2026')).toThrow(ErroValidacao);
    expect(() => limitesDoDia('2026-02-30')).toThrow(ErroValidacao);
  });
});
