import { ErroValidacao } from './erros.js';

const TAMANHOS_GTIN = new Set([8, 12, 13, 14]);

/** Valida um código de barras GTIN-8/12/13/14 e devolve o código normalizado. */
export function validarEan(codigo: string): string {
  const ean = codigo.trim();

  if (!/^\d+$/.test(ean) || !TAMANHOS_GTIN.has(ean.length)) {
    throw new ErroValidacao('EAN deve ter 8, 12, 13 ou 14 dígitos numéricos');
  }
  if (calcularDigitoVerificador(ean.slice(0, -1)) !== Number(ean.at(-1))) {
    throw new ErroValidacao('Dígito verificador do EAN inválido');
  }
  return ean;
}

/** EAN válido normalizado, ou null para o que não é EAN (vazio, notação científica, código de balança). */
export function eanOuNulo(codigo: string | null | undefined): string | null {
  if (!codigo) return null;
  try {
    return validarEan(codigo);
  } catch (erro) {
    if (!(erro instanceof ErroValidacao)) throw erro;
    return null;
  }
}

// Regra GS1: da direita para a esquerda, multiplica os dígitos por 3 e 1 alternadamente.
function calcularDigitoVerificador(semDigito: string): number {
  let soma = 0;
  for (let posicao = 0; posicao < semDigito.length; posicao++) {
    const digito = Number(semDigito[semDigito.length - 1 - posicao]);
    soma += digito * (posicao % 2 === 0 ? 3 : 1);
  }
  return (10 - (soma % 10)) % 10;
}
