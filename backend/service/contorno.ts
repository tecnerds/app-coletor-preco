import type { Ponto } from './tipos.js';

/** Fração mínima da foto que o contorno precisa cobrir: abaixo disso não é o produto, é ruído. */
export const AREA_MINIMA_CONTORNO = 0.02;

export interface Retangulo {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/**
 * Contorno do produto (marcado pela IA) pronto para virar máscara: pontos trazidos para dentro da foto,
 * pelo menos um triângulo e área mínima. Quando não serve, null: a foto inteira é usada.
 */
export function prepararContorno(
  pontos: readonly Ponto[] | null | undefined,
  largura: number,
  altura: number,
): Ponto[] | null {
  if (!pontos || pontos.length < 3 || largura <= 0 || altura <= 0) return null;
  if (!pontos.every((ponto) => Number.isFinite(ponto.x) && Number.isFinite(ponto.y))) return null;
  const dentro = pontos.map((ponto) => ({ x: limitar(ponto.x, largura), y: limitar(ponto.y, altura) }));
  return areaDoPoligono(dentro) >= AREA_MINIMA_CONTORNO * largura * altura ? dentro : null;
}

/** Retângulo que envolve o contorno. */
export function limitesDoContorno(pontos: readonly Ponto[]): Retangulo {
  const xs = pontos.map((ponto) => ponto.x);
  const ys = pontos.map((ponto) => ponto.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, largura: Math.max(...xs) - x, altura: Math.max(...ys) - y };
}

function limitar(valor: number, maximo: number): number {
  return Math.min(Math.max(valor, 0), maximo);
}

/** Área pela fórmula do laço (shoelace); vale para qualquer polígono simples, em qualquer sentido. */
function areaDoPoligono(pontos: readonly Ponto[]): number {
  let dobro = 0;
  pontos.forEach((ponto, indice) => {
    const proximo = pontos[(indice + 1) % pontos.length] as Ponto;
    dobro += ponto.x * proximo.y - proximo.x * ponto.y;
  });
  return Math.abs(dobro) / 2;
}
