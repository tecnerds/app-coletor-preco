import { normalizarParaBusca } from './texto.js';
import type { ConferenciaErp, ParCategoria } from './tipos.js';

const TAMANHO_MAXIMO_ERP = 60;
const NOTACAO_CIENTIFICA = /^(\d)(?:[.,](\d+))?E\+?(\d+)$/i;

/**
 * Confere o EAN lido com o código de barras do ERP. O CSV passou pelo Excel, que gravou o código
 * em notação científica com 6 dígitos significativos (`7,89608E+12`): aí o EAN confere quando o
 * arredondamento dele dá o mesmo número. Código curto (balança, interno) não serve de referência.
 */
export function eanConfereComErp(ean: string, codigoErp: string | null): ConferenciaErp {
  const referencia = codigoErp?.trim() ?? '';

  if (/^\d+$/.test(referencia)) {
    if (referencia.length < 8) return 'sem_referencia';
    return referencia === ean ? 'confere' : 'nao_confere';
  }

  const partes = NOTACAO_CIENTIFICA.exec(referencia);
  if (!partes) return 'sem_referencia';
  const [, inteiro = '', decimais = '', expoenteTexto = '0'] = partes;
  const expoente = Number(expoenteTexto);
  if (decimais.length > expoente || ean.length !== expoente + 1) return 'nao_confere';

  // Em inteiros: o ERP vale mantissa × 10^(expoente − decimais), e o arredondamento cobre meia
  // unidade do último dígito significativo para cada lado.
  const unidade = 10n ** BigInt(expoente - decimais.length);
  const valorErp = BigInt(inteiro + decimais) * unidade;
  const diferenca = BigInt(ean) - valorErp;
  const dobroDaDiferenca = 2n * (diferenca < 0n ? -diferenca : diferenca);
  return dobroDaDiferenca <= unidade ? 'confere' : 'nao_confere';
}

/** Código do produto como o ERP grava: 6 dígitos com zeros à esquerda (o Excel tira os zeros do PLU). */
export function codigoDoErp(codigo: string): string {
  return codigo.trim().padStart(6, '0');
}

/** Escreve como o cadastro do ERP: maiúsculas, sem acento, espaços simples e até 60 caracteres. */
export function normalizarPadraoErp(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TAMANHO_MAXIMO_ERP)
    .trimEnd();
}

/**
 * Aceita só categoria e subcategoria que existem nas listas do ERP, devolvendo-as escritas como no
 * ERP. Subcategoria que não pertence à categoria é descartada.
 */
export function categoriaDoErp(
  categoria: string | null,
  subcategoria: string | null,
  pares: readonly ParCategoria[],
): { categoria: string | null; subcategoria: string | null } {
  const mesmaCategoria = categoria
    ? pares.filter((par) => normalizarParaBusca(par.categoria) === normalizarParaBusca(categoria))
    : [];
  const primeiro = mesmaCategoria[0];
  if (!primeiro) return { categoria: null, subcategoria: null };

  const par = subcategoria
    ? mesmaCategoria.find((item) => normalizarParaBusca(item.subcategoria) === normalizarParaBusca(subcategoria))
    : undefined;
  return { categoria: primeiro.categoria, subcategoria: par?.subcategoria ?? null };
}
