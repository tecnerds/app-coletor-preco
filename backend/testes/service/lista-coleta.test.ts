import { describe, expect, it } from 'vitest';
import { escolherProdutos, inicioDaJanela, situacaoNaLoja } from '../../service/lista-coleta.js';

const AGORA = new Date('2026-12-17T12:00:00.000Z');
const haDias = (dias: number) => new Date(AGORA.getTime() - dias * 86_400_000).toISOString();

describe('escolherProdutos', () => {
  /** Produtos 1 a n; o 1 é o mais vendido. */
  const vendidos = (n: number) => Array.from({ length: n }, (_, i) => ({ produtoId: i + 1, vendas: n - i }));
  const ateO = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  it('são os 100 com mais vendas, do mais vendido ao menos vendido, em qualquer ordem de entrada', () => {
    expect(escolherProdutos(vendidos(130).reverse(), [])).toEqual(ateO(100));
  });

  it('com menos de 100 produtos vendidos, entram todos; sem vendas, nenhum', () => {
    expect(escolherProdutos(vendidos(3), [])).toEqual([1, 2, 3]);
    expect(escolherProdutos([], [])).toEqual([]);
  });

  it('empate nas vendas sai sempre na mesma ordem', () => {
    const empatados = [7, 3, 5].map((produtoId) => ({ produtoId, vendas: 4 }));
    expect(escolherProdutos(empatados, [])).toEqual([3, 5, 7]);
  });

  it('produto tirado dá lugar ao próximo mais vendido', () => {
    const lista = escolherProdutos(vendidos(130), [{ produtoId: 2, tipo: 'tirar' }]);
    expect(lista).toHaveLength(100);
    expect(lista).not.toContain(2);
    expect(lista.at(-1)).toBe(101);
  });

  it('produto incluído soma aos 100, no lugar que as vendas dele dão; sem vendas, fica no fim', () => {
    const lista = escolherProdutos(vendidos(130), [
      { produtoId: 999, tipo: 'incluir' },
      { produtoId: 120, tipo: 'incluir' },
    ]);
    expect(lista).toEqual([...ateO(100), 120, 999]);
  });

  it('incluir um produto que já está entre os 100 não o repete', () => {
    expect(escolherProdutos(vendidos(130), [{ produtoId: 5, tipo: 'incluir' }])).toEqual(ateO(100));
  });
});

describe('situacaoNaLoja', () => {
  const situacao = (coletadoEm: string | null, naoEncontradoEm: string | null = null) =>
    situacaoNaLoja({ coletadoEm, naoEncontradoEm }, AGORA);

  it('preço da gôndola vale 7 dias', () => {
    expect(situacao(haDias(0))).toBe('em_dia');
    expect(situacao(haDias(7))).toBe('em_dia');
    expect(situacao(haDias(7.01))).toBe('pendente');
    expect(situacao(null)).toBe('pendente');
  });

  it('não encontrado sai dos pendentes por 7 dias, e depois volta', () => {
    expect(situacao(null, haDias(1))).toBe('nao_encontrado');
    expect(situacao(haDias(20), haDias(7))).toBe('nao_encontrado');
    expect(situacao(null, haDias(7.01))).toBe('pendente');
  });

  it('entre a coleta e o "não achei", vale o mais recente', () => {
    expect(situacao(haDias(1), haDias(3))).toBe('em_dia');
    expect(situacao(haDias(3), haDias(1))).toBe('nao_encontrado');
  });
});

it('a janela das vendas são os 90 dias até a última venda importada', () => {
  expect(inicioDaJanela('2026-11-02T15:00:00.000Z')).toBe('2026-08-04T15:00:00.000Z');
});
