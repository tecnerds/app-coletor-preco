import { ErroValidacao } from './erros.js';

/** Texto obrigatório: aplica trim e rejeita vazio. */
export function textoObrigatorio(valor: string, rotulo: string): string {
  const limpo = valor.trim();
  if (!limpo) throw new ErroValidacao(`${rotulo} é obrigatório`);
  return limpo;
}

/** Forma de comparar textos na busca: minúsculas e sem acento ("Café" vira "cafe"). */
export function normalizarParaBusca(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Palavras digitadas na busca, já normalizadas. */
export function termosDeBusca(texto: string): string[] {
  return normalizarParaBusca(texto).split(/\s+/).filter(Boolean);
}

/** Texto opcional: aplica trim; ausente ou vazio vira null. */
export function textoOpcional(valor: string | null | undefined): string | null {
  return valor?.trim() || null;
}
