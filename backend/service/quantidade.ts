import { ErroValidacao } from './erros.js';

// Sinal opcional, até 9 dígitos inteiros e 3 decimais; aceita ponto ou vírgula como separador.
const FORMATO_QUANTIDADE = /^([+-])?(\d{0,9})(?:[.,](\d{1,3}))?$/;

/** Converte um número em texto para milésimos inteiros, sem ponto flutuante. O sinal só é aceito quando permitido. */
function converter(valor: string | number, permitirSinal: boolean): number {
  // O número vira texto antes de qualquer conta, para não passar por aritmética de float.
  const texto = String(valor).trim();
  const partes = FORMATO_QUANTIDADE.exec(texto);
  const inteiros = partes?.[2] ?? '';
  const decimais = partes?.[3] ?? '';
  if (!partes || (partes[1] && !permitirSinal) || (inteiros === '' && decimais === '')) {
    throw new ErroValidacao('Quantidade inválida: use até 3 casas decimais, como 0.112');
  }

  const milesimos = Number(inteiros || '0') * 1000 + Number(decimais.padEnd(3, '0'));
  return partes[1] === '-' ? -milesimos : milesimos;
}

/** Quantidade positiva em milésimos: "0,112" → 112, "4" → 4000. */
export function paraMilesimos(valor: string | number): number {
  const milesimos = converter(valor, false);
  if (milesimos <= 0) throw new ErroValidacao('Quantidade deve ser maior que zero');
  return milesimos;
}

/** Quantidade com sinal (ajuste de estoque); zero não é permitido. */
export function paraMilesimosComSinal(valor: string | number): number {
  const milesimos = converter(valor, true);
  if (milesimos === 0) throw new ErroValidacao('Quantidade não pode ser zero');
  return milesimos;
}

/** Quantidade contada no inventário: zero é válido, negativo não. */
export function paraMilesimosNaoNegativo(valor: string | number): number {
  const milesimos = converter(valor, true);
  if (milesimos < 0) throw new ErroValidacao('Quantidade não pode ser negativa');
  return milesimos;
}

/** Formata milésimos com sempre 3 casas: 112 → "0.112", -4000 → "-4.000". */
export function formatarMilesimos(milesimos: number): string {
  const sinal = milesimos < 0 ? '-' : '';
  const absoluto = Math.abs(milesimos);
  const inteiros = Math.floor(absoluto / 1000);
  const resto = String(absoluto % 1000).padStart(3, '0');
  return `${sinal}${inteiros}.${resto}`;
}
