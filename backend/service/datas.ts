import { ErroValidacao } from './erros.js';

// Tolerância para relógio de celular adiantado.
const TOLERANCIA_FUTURO_MS = 5 * 60 * 1000;

/**
 * Normaliza uma data para ISO em UTC (o SQLite ordena essas datas como texto).
 * Sem data informada usa o momento atual; data além de 5 minutos no futuro é rejeitada.
 */
export function resolverData(informada: string | undefined, agora: Date, rotulo: string): string {
  if (informada === undefined) return agora.toISOString();

  const data = new Date(informada);
  if (Number.isNaN(data.getTime())) throw new ErroValidacao(`Data ${rotulo} inválida`);
  if (data.getTime() > agora.getTime() + TOLERANCIA_FUTURO_MS) {
    throw new ErroValidacao(`Data ${rotulo} não pode estar no futuro`);
  }
  return data.toISOString();
}
