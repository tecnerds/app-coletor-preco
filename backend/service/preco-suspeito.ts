import type { UltimoPrecoPorLoja } from './tipos.js';

/** Diferença máxima, em %, para o último preço conhecido. Nos preços do caixa, menos de 2% das mudanças passam disso. */
const DIFERENCA_MAXIMA = 40;
/** Sem nenhum preço para comparar, acima disto (R$ 500,00) é mais provável um erro de digitação. */
const LIMITE_SEM_REFERENCIA_CENTAVOS = 50_000;

/** referencia: o preço usado na comparação; null quando o produto ainda não tem preço em loja nenhuma. */
export type ConferenciaPreco = { suspeito: false } | { suspeito: true; referencia: UltimoPrecoPorLoja | null };

/**
 * Confere se o preço coletado parece erro de digitação. Vale o último preço nesta loja; sem ele, o mais
 * próximo entre as outras, porque preço diferente do concorrente é normal. Suspeito não é proibido:
 * quem coleta confere a etiqueta e confirma.
 */
export function conferirPreco(precoCentavos: number, lojaId: number, ultimos: UltimoPrecoPorLoja[]): ConferenciaPreco {
  const referencia = ultimos.find((ultimo) => ultimo.lojaId === lojaId) ?? maisProximo(precoCentavos, ultimos);
  if (!referencia) {
    return precoCentavos > LIMITE_SEM_REFERENCIA_CENTAVOS ? { suspeito: true, referencia: null } : { suspeito: false };
  }
  // Em centavos inteiros, sem dividir: 40% exatos não viram 40,000001%.
  const longe = distancia(precoCentavos, referencia) * 100 > referencia.precoCentavos * DIFERENCA_MAXIMA;
  return longe ? { suspeito: true, referencia } : { suspeito: false };
}

function maisProximo(precoCentavos: number, ultimos: UltimoPrecoPorLoja[]): UltimoPrecoPorLoja | undefined {
  return [...ultimos].sort((a, b) => distancia(precoCentavos, a) - distancia(precoCentavos, b))[0];
}

const distancia = (precoCentavos: number, ultimo: UltimoPrecoPorLoja) => Math.abs(precoCentavos - ultimo.precoCentavos);
