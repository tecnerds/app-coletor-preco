import type { ArquivoXml, LeituraXml, LinhaRelatorioXml } from '../nfce.js';

export interface LeitorNfcePorta {
  ler(arquivo: ArquivoXml): LeituraXml;
}

/** Lê a planilha (Excel 97) que o Gerenciador de XML do emissor exporta, para conferir a importação. */
export interface LeitorRelatorioXmlPorta {
  ler(planilha: Uint8Array): LinhaRelatorioXml[];
}
