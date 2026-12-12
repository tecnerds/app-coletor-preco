import type { ArquivoXml, LeituraXml } from '../nfce.js';

/** Lê um XML de NFC-e (nota autorizada ou cancelamento); o que não serve volta como ignorado, com o motivo. */
export interface LeitorNfcePorta {
  ler(arquivo: ArquivoXml): LeituraXml;
}
