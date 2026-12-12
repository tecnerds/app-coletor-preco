import { describe, expect, it } from 'vitest';
import { LeitorRelatorioXls } from '../../infraestrutura/relatorio-gerenciador-xml.js';
import { ErroValidacao } from '../../service/erros.js';
import { criarXls, type CelulaXls } from '../fixtures/xls.js';

// Textos do cabeçalho como o Alterdata Shop grava (a coluna da situação vem sem título).
const CABECALHO: CelulaXls[] = [
  '',
  'Emissão eletrônica',
  'Emissão do documento',
  'Referência do documento',
  'Número documento fiscal',
  'Modelo',
  'Série',
  'Pessoa',
  'Valor total',
  'Base ICMS',
  'Valor ICMS',
  'Chave acesso',
];

const CHAVE_A = '33261111222333000181650210000100011000100019';
const CHAVE_B = '33261111222333000181650220000100021000100026';

/** 2026-11-01 09:17:16 (hora da loja) como data serial do Excel. */
const SERIAL_09_17_16 = 46327 + (9 * 3600 + 17 * 60 + 16) / 86400;

function linhaNota(campos: Partial<Record<'situacao' | 'emissao' | 'numero' | 'modelo' | 'serie' | 'valor' | 'chave', CelulaXls>>): CelulaXls[] {
  return [
    campos.situacao ?? null,
    campos.emissao ?? SERIAL_09_17_16,
    campos.emissao ?? SERIAL_09_17_16,
    null,
    campos.numero ?? 1,
    campos.modelo ?? '65',
    campos.serie ?? 21,
    'CONSUMIDOR',
    campos.valor ?? 10.5,
    0,
    0,
    campos.chave ?? CHAVE_A,
  ];
}

const leitor = new LeitorRelatorioXls();

describe('LeitorRelatorioXls', () => {
  it('lê o cabeçalho, as notas e a linha de totais', () => {
    const xls = criarXls([
      ['Relatório do Gerenciador de XML'],
      CABECALHO,
      linhaNota({ situacao: 'Extraido', numero: 10001, serie: 21, valor: 12.34, chave: CHAVE_A }),
      linhaNota({ numero: { rk: 10002 }, serie: { rk: 22 }, valor: { rk: 5.5 }, chave: CHAVE_B }),
      [null, null, null, null, null, null, null, null, 17.84],
    ]);

    const linhas = leitor.ler(xls);

    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toEqual({
      linha: 3,
      situacao: 'Extraido',
      emitidaEm: '2026-11-01T12:17:16.000Z',
      numero: 10001,
      modelo: '65',
      serie: 21,
      valorTotalCentavos: 1234,
      chave: CHAVE_A,
    });
    expect(linhas[1]).toMatchObject({ linha: 4, situacao: null, numero: 10002, serie: 22, valorTotalCentavos: 550, chave: CHAVE_B });
    expect(linhas[2]).toMatchObject({ linha: 5, modelo: null, numero: null, valorTotalCentavos: 1784, chave: null, emitidaEm: null });
  });

  it('arredonda o valor para centavos inteiros', () => {
    const linhas = leitor.ler(criarXls([CABECALHO, linhaNota({ valor: 19.99 }), linhaNota({ valor: 0.29 })]));

    expect(linhas.map((l) => l.valorTotalCentavos)).toEqual([1999, 29]);
  });

  it('aceita o valor como texto com vírgula', () => {
    const linhas = leitor.ler(criarXls([CABECALHO, linhaNota({ valor: '1.234,56' }), linhaNota({ valor: '7,5' })]));

    expect(linhas.map((l) => l.valorTotalCentavos)).toEqual([123456, 750]);
  });

  it('lê a data como número serial do Excel e converte da hora da loja para UTC', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ emissao: 46328 + 23 / 24 + 59 / 1440 + 59 / 86400 })]));

    // 02/11/2026 23:59:59 em Brasília = 03/11/2026 02:59:59 UTC
    expect(linha?.emitidaEm).toBe('2026-11-03T02:59:59.000Z');
  });

  it('lê a data como texto só com o dia, como o Alterdata grava, e assume meia-noite na loja', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ emissao: '01/11/2026' })]));

    expect(linha?.emitidaEm).toBe('2026-11-01T03:00:00.000Z');
  });

  it('lê número, modelo, série e valor gravados como texto', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ numero: '10142', modelo: '65', serie: '21', valor: '35,90' })]));

    expect(linha).toMatchObject({ numero: 10142, modelo: '65', serie: 21, valorTotalCentavos: 3590 });
  });

  it('lê a data como texto dd/mm/aaaa hh:mm:ss', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ emissao: '01/11/2026 09:17:16' })]));

    expect(linha?.emitidaEm).toBe('2026-11-01T12:17:16.000Z');
  });

  it('devolve data nula quando a célula não tem data reconhecível', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ emissao: 'sem data' })]));

    expect(linha?.emitidaEm).toBeNull();
  });

  it('mantém a chave com tamanho errado, só com os dígitos', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ chave: ' 3326 1111-2223 3300 0181 6502 1000 0100 01 ' })]));

    expect(linha?.chave).toBe('3326111122233300018165021000010001');
    expect(linha?.chave).toHaveLength(34);
  });

  it('lê a chave gravada como número', () => {
    const [linha] = leitor.ler(criarXls([CABECALHO, linhaNota({ chave: 123456789 })]));

    expect(linha?.chave).toBe('123456789');
  });

  it('devolve o modelo como texto mesmo quando a célula é numérica', () => {
    const linhas = leitor.ler(criarXls([CABECALHO, linhaNota({ modelo: 65 }), linhaNota({ modelo: { rk: 55 } })]));

    expect(linhas.map((l) => l.modelo)).toEqual(['65', '55']);
  });

  it('lê células numéricas seguidas num só registro MULRK (inteiro, ×100 e ponto flutuante)', () => {
    const cabecalho: CelulaXls[] = ['', 'Número documento fiscal', 'Modelo', 'Série', 'Valor total', 'Chave acesso'];
    const linhasXls: CelulaXls[][] = [
      cabecalho,
      // Número, Modelo e Série (RK inteiro) e Valor total (RK com a flag ×100) num só registro.
      [null, { mulrk: [10150, 65, -22, 12.34] }, null, null, null, CHAVE_A],
      // Valor total em RK de ponto flutuante, com e sem a flag ×100.
      [null, { mulrk: [10151, 65, 22, { rkIeee: 1050.25 }] }, null, null, null, CHAVE_B],
      [null, { mulrk: [10152, 65, 22, { rkIeee: 1234, x100: true }] }, null, null, null, CHAVE_A],
    ];

    const linhas = leitor.ler(criarXls(linhasXls));

    expect(linhas.map((l) => [l.numero, l.modelo, l.serie, l.valorTotalCentavos, l.chave])).toEqual([
      [10150, '65', -22, 1234, CHAVE_A],
      [10151, '65', 22, 105025, CHAVE_B],
      [10152, '65', 22, 1234, CHAVE_A],
    ]);
  });

  it('lê o valor total de uma FORMULA com resultado numérico guardado', () => {
    const linhaFormula = linhaNota({ valor: { formula: 35.9 } });

    const [linha] = leitor.ler(criarXls([CABECALHO, linhaFormula]));

    expect(linha?.valorTotalCentavos).toBe(3590);
  });

  it('lê a chave de uma FORMULA com resultado texto, que vem no registro STRING seguinte', () => {
    const [linha] = leitor.ler(
      criarXls([CABECALHO, linhaNota({ chave: { formula: CHAVE_B }, situacao: { formula: 'Extraído ✓' }, numero: 9 })]),
    );

    expect(linha).toMatchObject({ chave: CHAVE_B, situacao: 'Extraído ✓', numero: 9 });
  });

  it('ignora sem quebrar FORMULA com resultado booleano, erro ou vazio', () => {
    const linhas = leitor.ler(
      criarXls([
        CABECALHO,
        linhaNota({ situacao: { formulaBooleana: true }, valor: { formulaErro: 7 }, serie: { formulaVazia: true }, numero: 3 }),
        linhaNota({ numero: 4 }),
      ]),
    );

    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toMatchObject({ situacao: null, valorTotalCentavos: null, serie: null, numero: 3, chave: CHAVE_A });
    expect(linhas[1]).toMatchObject({ numero: 4, serie: 21, valorTotalCentavos: 1050 });
  });

  it('lê textos gravados como LABEL (sem tabela de strings)', () => {
    const xls = criarXls([CABECALHO.map((t) => ({ rotulo: t as string })), linhaNota({ situacao: { rotulo: 'Extraido' } })]);

    expect(leitor.ler(xls)[0]?.situacao).toBe('Extraido');
  });

  it('ignora linhas totalmente vazias', () => {
    const linhas = leitor.ler(criarXls([CABECALHO, [], linhaNota({ numero: 1 }), [null, null], linhaNota({ numero: 2 })]));

    expect(linhas.map((l) => [l.linha, l.numero])).toEqual([
      [3, 1],
      [5, 2],
    ]);
  });

  it('encontra o cabeçalho mesmo com maiúsculas, acentos e espaços diferentes', () => {
    const cabecalho = ['SITUACAO', 'Emissao  Eletronica', 'x', 'x', ' NÚMERO ', 'modelo', 'SERIE', 'x', 'VALOR  TOTAL', 'x', 'x', 'chave'];
    const [linha] = leitor.ler(criarXls([cabecalho, linhaNota({ numero: 7 })]));

    expect(linha).toMatchObject({ numero: 7, serie: 21, chave: CHAVE_A, valorTotalCentavos: 1050 });
  });

  it('lê strings da tabela que precisam de CONTINUE, inclusive uma partida entre dois registros', () => {
    const nomes = Array.from({ length: 40 }, (_, i) => `Situação número ${i} com texto comprido`);
    const linhasXls: CelulaXls[][] = [CABECALHO, ...nomes.map((nome, i) => linhaNota({ situacao: nome, numero: i + 1 }))];

    for (const opcoes of [{ limiteRegistro: 100 }, { limiteRegistro: 101 }, { limiteRegistro: 137, alargarContinuacao: true }]) {
      const linhas = leitor.ler(criarXls(linhasXls, opcoes));

      expect(linhas.map((l) => l.situacao)).toEqual(nomes);
      expect(linhas.map((l) => l.chave)).toEqual(nomes.map(() => CHAVE_A));
    }
  });

  it('lê string de 16 bits (caracteres fora do Latin-1) partida em CONTINUE', () => {
    const nomes = ['Extraído ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓ ✓', 'ação'];
    const xls = criarXls([CABECALHO, ...nomes.map((n) => linhaNota({ situacao: n }))], { limiteRegistro: 41 });

    expect(leitor.ler(xls).map((l) => l.situacao)).toEqual(nomes);
  });

  it.each([
    ['setor de 512 bytes e mini stream', { tamanhoSetor: 512 as const }],
    ['setor de 512 bytes e stream comum', { tamanhoSetor: 512 as const, tamanhoMinimoStream: 20000 }],
    ['setor de 4096 bytes e mini stream', { tamanhoSetor: 4096 as const }],
    ['setor de 4096 bytes e stream comum', { tamanhoSetor: 4096 as const, tamanhoMinimoStream: 20000 }],
  ])('lê arquivo com %s', (_nome, opcoes) => {
    const linhas = leitor.ler(criarXls([CABECALHO, linhaNota({ numero: 5, situacao: 'Extraido' })], opcoes));

    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ numero: 5, situacao: 'Extraido', chave: CHAVE_A });
  });

  it('lê planilha grande com stream comum e FAT em vários setores', () => {
    const notas = Array.from({ length: 1500 }, (_, i) => linhaNota({ numero: i + 1, chave: CHAVE_B }));
    const linhas = leitor.ler(criarXls([CABECALHO, ...notas]));

    expect(linhas).toHaveLength(1500);
    expect(linhas.at(-1)).toMatchObject({ linha: 1501, numero: 1500, chave: CHAVE_B });
  });

  it('recusa arquivo que não é OLE2', () => {
    expect(() => leitor.ler(new TextEncoder().encode('numero;chave\n1;2\n'))).toThrow(
      new ErroValidacao('Arquivo não é uma planilha do Excel 97 (.xls)'),
    );
    expect(() => leitor.ler(new Uint8Array())).toThrow(ErroValidacao);
  });

  it('recusa arquivo OLE2 sem o stream Workbook (BIFF5)', () => {
    const xls = criarXls([CABECALHO], { nomeStream: 'Book', versaoBiff: 0x0500 });

    expect(() => leitor.ler(xls)).toThrow(ErroValidacao);
    expect(() => leitor.ler(xls)).toThrow(/Excel 97/);
  });

  it('recusa stream que não é BIFF8', () => {
    const xls = criarXls([CABECALHO], { versaoBiff: 0x0500 });

    expect(() => leitor.ler(xls)).toThrow(new ErroValidacao('Arquivo não é uma planilha do Excel 97 (.xls)'));
  });

  it('recusa planilha sem o cabeçalho esperado', () => {
    const xls = criarXls([['Produto', 'Preço'], ['Arroz', 5.5]]);

    expect(() => leitor.ler(xls)).toThrow(
      new ErroValidacao('A planilha não parece o relatório do Gerenciador de XML: não achei o cabeçalho com a coluna da chave'),
    );
  });

  it('recusa planilha maior que 10 MB', () => {
    expect(() => leitor.ler(new Uint8Array(10 * 1024 * 1024 + 1))).toThrow(new ErroValidacao('Planilha maior que 10 MB'));
  });
});
