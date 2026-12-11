import { ErroValidacao } from './erros.js';

// Até 9 dígitos de reais e 2 de centavos; aceita ponto ou vírgula como separador.
const FORMATO_PRECO = /^(\d{1,9})(?:[.,](\d{1,2}))?$/;

/** Converte um preço em texto ("12.90" ou "12,90") para centavos inteiros, sem usar ponto flutuante. */
export function paraCentavos(valor: string): number {
  const partes = FORMATO_PRECO.exec(valor.trim());
  if (!partes) {
    throw new ErroValidacao('Preço inválido: use o formato 12.90');
  }

  const [, reais, decimais = ''] = partes;
  const centavos = Number(reais) * 100 + Number(decimais.padEnd(2, '0'));

  if (centavos <= 0) {
    throw new ErroValidacao('Preço deve ser maior que zero');
  }
  return centavos;
}

/** Formata centavos como texto decimal com duas casas: 1290 → "12.90". */
export function formatarCentavos(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const resto = String(centavos % 100).padStart(2, '0');
  return `${reais}.${resto}`;
}
