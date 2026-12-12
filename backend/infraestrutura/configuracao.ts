import { registrarLog } from './log.js';

export interface Configuracao {
  porta: number;
  caminhoBanco: string;
  segredoJwt: string;
  expiracaoToken: string;
  /** Pasta onde ficam as fotos dos produtos. */
  pastaImagens: string;
  /** Máximo de buscas de foto no Open Food Facts a cada 24 horas; 0 desliga a busca. */
  limiteDiarioImagens: number;
  /** Fotos originais tiradas para identificar produtos (não são servidas). */
  pastaFotosIdentificacao: string;
  /** Modelo do Claude que lê a foto da embalagem. */
  modeloIa: string;
  /** Máximo de chamadas à IA a cada 24 horas; 0 desliga a IA. */
  limiteDiarioIa: number;
  /** Chave do Photoroom (recorte de fundo da foto de e-commerce); null usa só o contorno da IA. */
  chavePhotoroom: string | null;
}

const SEGREDO_DESENVOLVIMENTO = 'segredo-somente-para-desenvolvimento';
export const CAMINHO_BANCO_PADRAO = 'dados/coletor.db';
export const PASTA_IMAGENS_PADRAO = 'dados/imagens';
/** Fotos originais tiradas para identificar produtos: não são servidas. */
export const PASTA_FOTOS_IDENTIFICACAO_PADRAO = 'dados/fotos-identificacao';
export const LIMITE_DIARIO_IMAGENS_PADRAO = 30;
export const MODELO_IA_PADRAO = 'claude-opus-5-5';
export const LIMITE_DIARIO_IA_PADRAO = 300;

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

  const chavePhotoroom = env.PHOTOROOM_API_KEY?.trim() || null;
  if (chavePhotoroom?.startsWith('sandbox_')) {
    registrarLog('warn', 'config.photoroom_sandbox', {
      message: "Chave sandbox do Photoroom: as fotos de e-commerce saem com marca-d'água",
    });
  }

  return {
    porta,
    caminhoBanco: env.CAMINHO_BANCO || CAMINHO_BANCO_PADRAO,
    segredoJwt,
    expiracaoToken: env.EXPIRACAO_TOKEN || '8h',
    pastaImagens: env.PASTA_IMAGENS || PASTA_IMAGENS_PADRAO,
    limiteDiarioImagens: lerLimite('IMAGENS_LIMITE_DIARIO', env.IMAGENS_LIMITE_DIARIO, LIMITE_DIARIO_IMAGENS_PADRAO),
    pastaFotosIdentificacao: env.PASTA_FOTOS_IDENTIFICACAO || PASTA_FOTOS_IDENTIFICACAO_PADRAO,
    modeloIa: env.MODELO_IA || MODELO_IA_PADRAO,
    limiteDiarioIa: lerLimite('IA_LIMITE_DIARIO', env.IA_LIMITE_DIARIO, LIMITE_DIARIO_IA_PADRAO),
    chavePhotoroom,
  };
}

/** Limite diário: inteiro não negativo; 0 desliga. */
function lerLimite(nome: string, texto: string | undefined, padrao: number): number {
  if (!texto) return padrao;
  const limite = Number(texto);
  if (!Number.isInteger(limite) || limite < 0) {
    throw new Error(`${nome} inválido: ${texto}`);
  }
  return limite;
}
