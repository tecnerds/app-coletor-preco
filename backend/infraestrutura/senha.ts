import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivarChave = promisify(scrypt) as (senha: string, salt: Buffer, tamanho: number) => Promise<Buffer>;

const TAMANHO_SALT = 16;
const TAMANHO_CHAVE = 64;

export async function gerarHashSenha(senha: string): Promise<string> {
  const salt = randomBytes(TAMANHO_SALT);
  const chave = await derivarChave(senha, salt, TAMANHO_CHAVE);
  return `scrypt$${salt.toString('hex')}$${chave.toString('hex')}`;
}

export async function verificarSenha(senha: string, hashArmazenado: string): Promise<boolean> {
  const [algoritmo, saltHex, chaveHex, ...resto] = hashArmazenado.split('$');
  if (algoritmo !== 'scrypt' || !saltHex || !chaveHex || resto.length > 0) return false;
  if (!/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(chaveHex)) return false;

  const esperada = Buffer.from(chaveHex, 'hex');
  if (esperada.length !== TAMANHO_CHAVE) return false;

  const calculada = await derivarChave(senha, Buffer.from(saltHex, 'hex'), TAMANHO_CHAVE);
  return timingSafeEqual(calculada, esperada);
}
