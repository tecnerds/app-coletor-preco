import { ErroValidacao } from './erros.js';

export const LIMITE_MAXIMO = 200;
const LIMITE_PADRAO = 50;

/** Aplica os padrões e valida limite (1 a 200) e deslocamento (>= 0). */
export function resolverPaginacao(filtro: { limite?: number; deslocamento?: number }): {
  limite: number;
  deslocamento: number;
} {
  const { limite = LIMITE_PADRAO, deslocamento = 0 } = filtro;
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO) {
    throw new ErroValidacao(`Limite deve estar entre 1 e ${LIMITE_MAXIMO}`);
  }
  if (!Number.isInteger(deslocamento) || deslocamento < 0) {
    throw new ErroValidacao('Deslocamento não pode ser negativo');
  }
  return { limite, deslocamento };
}
