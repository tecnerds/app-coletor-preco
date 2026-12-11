import { ErroValidacao } from './erros.js';

/** Texto obrigatório: aplica trim e rejeita vazio. */
export function textoObrigatorio(valor: string, rotulo: string): string {
  const limpo = valor.trim();
  if (!limpo) throw new ErroValidacao(`${rotulo} é obrigatório`);
  return limpo;
}

/** Texto opcional: aplica trim; ausente ou vazio vira null. */
export function textoOpcional(valor: string | null | undefined): string | null {
  return valor?.trim() || null;
}
