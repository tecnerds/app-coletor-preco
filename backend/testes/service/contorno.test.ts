import { describe, expect, it } from 'vitest';
import { limitesDoContorno, prepararContorno } from '../../service/contorno.js';

// Foto de 800x600; o produto ocupa o quadrado (200,100)-(600,500).
const QUADRADO = [
  { x: 200, y: 100 },
  { x: 600, y: 100 },
  { x: 600, y: 500 },
  { x: 200, y: 500 },
];

describe('prepararContorno', () => {
  it('aceita o contorno de um produto dentro da foto', () => {
    expect(prepararContorno(QUADRADO, 800, 600)).toEqual(QUADRADO);
  });

  it('traz para a borda os pontos que a IA marcou fora da foto', () => {
    const contorno = prepararContorno(
      [
        { x: -30, y: -10 },
        { x: 900, y: 50 },
        { x: 700, y: 650 },
      ],
      800,
      600,
    );

    expect(contorno).toEqual([
      { x: 0, y: 0 },
      { x: 800, y: 50 },
      { x: 700, y: 600 },
    ]);
  });

  it('sem contorno, com menos de 3 pontos ou com pontos inválidos, usa a foto inteira (null)', () => {
    expect(prepararContorno(null, 800, 600)).toBeNull();
    expect(prepararContorno(QUADRADO.slice(0, 2), 800, 600)).toBeNull();
    expect(prepararContorno([...QUADRADO.slice(0, 2), { x: Number.NaN, y: 3 }], 800, 600)).toBeNull();
  });

  it('ignora contorno pequeno demais para ser o produto (menos de 2% da foto)', () => {
    const pequeno = [
      { x: 10, y: 10 },
      { x: 60, y: 10 },
      { x: 60, y: 60 },
      { x: 10, y: 60 },
    ];

    expect(prepararContorno(pequeno, 800, 600)).toBeNull();
  });
});

describe('limitesDoContorno', () => {
  it('devolve o retângulo que envolve o contorno', () => {
    expect(
      limitesDoContorno([
        { x: 250, y: 120 },
        { x: 590, y: 100 },
        { x: 410, y: 480 },
      ]),
    ).toEqual({ x: 250, y: 100, largura: 340, altura: 380 });
  });
});
