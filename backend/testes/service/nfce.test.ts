import { describe, expect, it } from 'vitest';
import { ErroValidacao } from '../../service/erros.js';
import {
  centavosDoXml,
  chaveAcessoValida,
  chavesDoRelatorio,
  conferirRelatorio,
  decomporChave,
  diaLocal,
  divergenciaCaixa,
  eanDoXml,
  formatarCnpj,
  instanteDoXml,
  limitesDoDia,
  milesimosDoXml,
  numerosFaltando,
  precoEfetivoCentavos,
  precoPagoCentavos,
  validarChaveAcesso,
} from '../../service/nfce.js';
import type { LinhaRelatorioXml } from '../../service/nfce.js';
import { chaveDe } from '../fixtures/nfce.js';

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

describe('preço pago no caixa', () => {
  // Balança: 0,535 kg × R$ 29,90 = R$ 15,9965, e a nota arredonda o item para R$ 16,00.
  const QUEIJO = {
    precoUnitarioCentavos: 2990,
    quantidadeMilesimos: 535,
    valorBrutoCentavos: 1600,
    valorLiquidoCentavos: 1600,
  };

  it('é o preço unitário da nota quando o item não teve desconto nem acréscimo', () => {
    // Dividir R$ 16,00 por 0,535 kg daria R$ 29,91: um centavo a mais que a etiqueta.
    expect(precoPagoCentavos(QUEIJO)).toBe(2990);
  });

  it('com desconto, é o valor pago dividido pela quantidade', () => {
    // 2 unidades de R$ 14,95 com R$ 3,00 de desconto saem a R$ 13,45 cada.
    expect(
      precoPagoCentavos({ precoUnitarioCentavos: 1495, quantidadeMilesimos: 2000, valorBrutoCentavos: 2990, valorLiquidoCentavos: 2690 }),
    ).toBe(1345);
  });

  it('com acréscimo (vOutro), também é o valor pago dividido pela quantidade', () => {
    expect(
      precoPagoCentavos({ precoUnitarioCentavos: 1000, quantidadeMilesimos: 1000, valorBrutoCentavos: 1000, valorLiquidoCentavos: 1050 }),
    ).toBe(1050);
  });
});

describe('caixa × gôndola', () => {
  it('sem um dos dois preços não há o que comparar', () => {
    expect(divergenciaCaixa(null, 1499)).toBeNull();
    expect(divergenciaCaixa(1499, null)).toBeNull();
    expect(divergenciaCaixa(null, null)).toBeNull();
  });

  it('preços iguais não divergem', () => {
    expect(divergenciaCaixa(1499, 1499)).toBeNull();
  });

  it('aponta se o caixa cobrou mais ou menos que a gôndola', () => {
    expect(divergenciaCaixa(1599, 1499)).toBe('caixa_acima');
    expect(divergenciaCaixa(1399, 1499)).toBe('caixa_abaixo');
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

describe('conferência com o relatório do Gerenciador de XML', () => {
  const CHAVE_101 = chaveDe({ numero: 101 });
  const CHAVE_102 = chaveDe({ numero: 102 });
  const CHAVE_103 = chaveDe({ numero: 103 });
  const CHAVE_7 = chaveDe({ numero: 7, serie: 901, tipoEmissao: 9 });
  // 40 dígitos, como a da nota que não chegou a ser autorizada.
  const CHAVE_CURTA = CHAVE_101.slice(0, 40);

  function linha(campos: Partial<LinhaRelatorioXml> & Pick<LinhaRelatorioXml, 'linha'>): LinhaRelatorioXml {
    return {
      situacao: null,
      emitidaEm: '2026-11-01T03:00:00.000Z',
      numero: 1,
      modelo: '65',
      serie: 1,
      valorTotalCentavos: 1000,
      chave: null,
      ...campos,
    };
  }

  const LINHAS: LinhaRelatorioXml[] = [
    linha({ linha: 2, numero: 101, valorTotalCentavos: 5759, chave: CHAVE_101, situacao: 'Extraido' }),
    linha({
      linha: 3,
      numero: 7,
      serie: 901,
      valorTotalCentavos: 1495,
      chave: CHAVE_7,
      emitidaEm: '2026-11-02T03:00:00.000Z',
      situacao: 'Extraído',
    }),
    linha({ linha: 4, numero: 103, valorTotalCentavos: 2590, chave: CHAVE_103 }),
    linha({ linha: 5, numero: 102, valorTotalCentavos: 1399, chave: CHAVE_102 }),
    linha({ linha: 6, numero: 16781, serie: 22, valorTotalCentavos: null, chave: CHAVE_CURTA }),
    // A NF-e (modelo 55) e a linha de totais ficam de fora.
    linha({ linha: 7, numero: 5, modelo: '55', valorTotalCentavos: 99900, chave: chaveDe({ numero: 5, modelo: '55' }) }),
    linha({ linha: 8, numero: null, modelo: null, serie: null, valorTotalCentavos: 110143, chave: null, emitidaEm: null }),
  ];

  it('valida a chave sem lançar erro', () => {
    expect(chaveAcessoValida(CHAVE_101)).toBe(true);
    expect(chaveAcessoValida(CHAVE_CURTA)).toBe(false);
    expect(chaveAcessoValida(`${CHAVE_101.slice(0, 43)}${(Number(CHAVE_101[43]) + 1) % 10}`)).toBe(false);
    expect(chaveAcessoValida(null)).toBe(false);
  });

  it('as chaves das NFC-e da planilha são só as válidas, sem repetir', () => {
    const repetida = linha({ linha: 9, numero: 101, chave: CHAVE_101 });
    expect(chavesDoRelatorio([...LINHAS, repetida])).toEqual([CHAVE_101, CHAVE_7, CHAVE_103, CHAVE_102]);
  });

  it('conta as NFC-e já importadas, lista o que falta e compara os valores e as somas', () => {
    // 101 e 102 importadas; a 102 com valor diferente do da planilha.
    const importadas = new Map([
      [CHAVE_101, 5759],
      [CHAVE_102, 1300],
    ]);

    expect(conferirRelatorio(LINHAS, importadas)).toEqual({
      periodo: { inicio: '2026-11-01', fim: '2026-11-02' },
      naLista: 5,
      importadas: 2,
      // Em ordem de série e número: a 103 (série 1) antes da 7 (série 901).
      faltando: [
        { linha: 4, chave: CHAVE_103, numero: 103, serie: 1, dia: '2026-11-01', valorTotalCentavos: 2590, extraido: false },
        { linha: 3, chave: CHAVE_7, numero: 7, serie: 901, dia: '2026-11-02', valorTotalCentavos: 1495, extraido: true },
      ],
      chavesInvalidas: [{ linha: 6, numero: 16781, serie: 22, chave: CHAVE_CURTA }],
      valoresDiferentes: [
        { linha: 5, chave: CHAVE_102, numero: 102, serie: 1, naListaCentavos: 1399, importadoCentavos: 1300 },
      ],
      valorNaListaCentavos: 5759 + 1495 + 2590 + 1399,
      valorImportadoNaListaCentavos: 5759 + 1399,
      valorImportadoCentavos: 5759 + 1300,
      somaConfere: false,
    });
  });

  it('a soma confere quando os valores das notas importadas batem com a planilha', () => {
    const importadas = new Map([
      [CHAVE_101, 5759],
      [CHAVE_102, 1399],
    ]);

    expect(conferirRelatorio(LINHAS, importadas)).toMatchObject({
      importadas: 2,
      valoresDiferentes: [],
      valorImportadoNaListaCentavos: 7158,
      valorImportadoCentavos: 7158,
      somaConfere: true,
    });
  });

  it('planilha sem NFC-e não tem período', () => {
    expect(conferirRelatorio([], new Map())).toEqual({
      periodo: null,
      naLista: 0,
      importadas: 0,
      faltando: [],
      chavesInvalidas: [],
      valoresDiferentes: [],
      valorNaListaCentavos: 0,
      valorImportadoNaListaCentavos: 0,
      valorImportadoCentavos: 0,
      somaConfere: true,
    });
  });
});
