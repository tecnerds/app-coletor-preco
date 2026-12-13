// Cupom fiscal (NFC-e) de outra loja, consultado pela chave de acesso.
import { ErroValidacao } from './erros.js';
import { decomporChave, validarChaveAcesso } from './nfce.js';

const MODELO_NFCE = '65';
const UF_RIO_DE_JANEIRO = '33';
const SUFIXOS_SOCIETARIOS = new Set(['LTDA', 'ME', 'EPP', 'EIRELI', 'SA', 'S/A']);
const CONECTIVOS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/**
 * Tira a chave de acesso de 44 dígitos do que foi lido ou digitado: a URL do QR code
 * (campo `p`, até o primeiro `|`), a chave pura ou a chave com espaços.
 */
export function extrairChaveDoQr(texto: string): string {
  const limpo = texto.trim();
  const candidata = limpo.includes('://') ? chaveDaUrl(limpo) : limpo.replace(/\s+/g, '');
  const chave = validarChaveAcesso(candidata);
  const partes = decomporChave(chave);
  if (partes.modelo !== MODELO_NFCE) throw new ErroValidacao('Este código não é de NFC-e (modelo 65)');
  if (partes.uf !== UF_RIO_DE_JANEIRO) {
    throw new ErroValidacao('Por enquanto só é possível importar cupons do Rio de Janeiro (UF 33)');
  }
  return chave;
}

/** Nome para a loja nova: o fantasia, ou a razão social sem o tipo societário, em caixa de título. */
export function nomeDaLojaDoEmitente(emitente: { nome: string; nomeFantasia: string | null }): string {
  const origem = emitente.nomeFantasia?.trim() || emitente.nome.trim();
  const palavras = origem.split(/\s+/);
  while (palavras.length > 1 && SUFIXOS_SOCIETARIOS.has((palavras.at(-1) ?? '').replace(/[.,]/g, '').toUpperCase())) {
    palavras.pop();
  }
  return palavras.map(emCaixaDeTitulo).join(' ');
}

function chaveDaUrl(url: string): string {
  let parametroP: string | null;
  try {
    parametroP = new URL(url).searchParams.get('p');
  } catch {
    throw new ErroValidacao('QR code inválido: não é uma URL de NFC-e');
  }
  if (!parametroP) throw new ErroValidacao('QR code sem a chave de acesso');
  return parametroP.split('|')[0] ?? '';
}

function emCaixaDeTitulo(palavra: string, posicao: number): string {
  const minuscula = palavra.toLowerCase();
  if (posicao > 0 && CONECTIVOS.has(minuscula)) return minuscula;
  return minuscula.charAt(0).toUpperCase() + minuscula.slice(1);
}
