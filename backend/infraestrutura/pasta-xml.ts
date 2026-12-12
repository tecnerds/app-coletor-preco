import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { ArquivoXml } from '../service/nfce.js';

/**
 * Lê os arquivos .xml da pasta e das subpastas (a pasta que o Gerenciador de XML do emissor extrai),
 * em ordem de nome. O nome de cada um é o caminho relativo à pasta, com barras normais.
 */
export function lerPastaXml(pasta: string): ArquivoXml[] {
  return readdirSync(pasta, { recursive: true, withFileTypes: true })
    .filter((entrada) => entrada.isFile() && entrada.name.toLowerCase().endsWith('.xml'))
    .map((entrada) => {
      const caminho = join(entrada.parentPath, entrada.name);
      return {
        nome: relative(pasta, caminho).split(sep).join('/'),
        // O readFileSync mantém a marca BOM que editores do Windows gravam no início.
        conteudo: readFileSync(caminho, 'utf8').replace(/^\uFEFF/, ''),
      };
    })
    .sort((a, b) => (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0));
}
