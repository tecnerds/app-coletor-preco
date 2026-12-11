import { randomUUID } from 'node:crypto';
import type { TipoImagem } from './tipos.js';

/** Maior foto aceita: o app reduz a foto antes de enviar, então isso sobra. */
export const TAMANHO_MAXIMO_IMAGEM = 2 * 1024 * 1024;

const EXTENSOES: Record<TipoImagem, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TIPOS_POR_EXTENSAO = Object.fromEntries(
  Object.entries(EXTENSOES).map(([tipo, extensao]) => [extensao, tipo as TipoImagem]),
) as Record<string, TipoImagem>;
const PADRAO_NOME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function comeca(bytes: Uint8Array, assinatura: number[], inicio = 0): boolean {
  return bytes.length >= inicio + assinatura.length && assinatura.every((valor, i) => bytes[inicio + i] === valor);
}
const ascii = (texto: string) => [...texto].map((letra) => letra.charCodeAt(0));

/** Reconhece a imagem pela assinatura do arquivo (não confia na extensão nem no Content-Type). */
export function detectarTipoImagem(bytes: Uint8Array): TipoImagem | null {
  if (comeca(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (comeca(bytes, PNG)) return 'image/png';
  if (comeca(bytes, ascii('RIFF')) && comeca(bytes, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}

/** Nome aleatório: não dá para adivinhar o endereço de uma foto, e dois envios nunca se sobrescrevem. */
export function novoNomeArquivoImagem(tipo: TipoImagem): string {
  return `${randomUUID()}.${EXTENSOES[tipo]}`;
}

export function ehNomeArquivoImagem(nome: string): boolean {
  return PADRAO_NOME.test(nome);
}

export function tipoPeloNome(nome: string): TipoImagem | null {
  if (!ehNomeArquivoImagem(nome)) return null;
  return TIPOS_POR_EXTENSAO[nome.slice(nome.lastIndexOf('.') + 1)] ?? null;
}
