import { loadEnvFile } from "node:process";
import { registrarLog } from './log.js';
loadEnvFile();
export interface Configuracao {
  porta: number;
  caminhoBanco: string;
  segredoJwt: string;
  expiracaoToken: string;
}

const SEGREDO_DESENVOLVIMENTO = 'segredo-somente-para-desenvolvimento';
export const CAMINHO_BANCO_PADRAO = 'dados/coletor.db';

export function lerConfiguracao(env: NodeJS.ProcessEnv = process.env): Configuracao {
  let segredoJwt = env.SEGREDO_JWT;
  if (!segredoJwt) {
    if (env.NODE_ENV === 'production') {
      throw new Error('SEGREDO_JWT é obrigatório em produção');
    }
    registrarLog('warn', 'config.development_jwt_secret', {
      message: 'SEGREDO_JWT não definido; usando segredo de desenvolvimento',
    });
    segredoJwt = SEGREDO_DESENVOLVIMENTO;
  }

  const portaTexto = env.PORTA;
  if (!portaTexto) {
    throw new Error('PORTA é obrigatória no arquivo .env');
  }

  const porta = Number(portaTexto);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
    throw new Error(`PORTA inválida: ${portaTexto}`);
  }

  return {
    porta,
    caminhoBanco: env.CAMINHO_BANCO || CAMINHO_BANCO_PADRAO,
    segredoJwt,
    expiracaoToken: env.EXPIRACAO_TOKEN || '8h',
  };
}
