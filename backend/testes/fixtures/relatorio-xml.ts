import { criarXls, type CelulaXls } from './xls.js';

/** Uma linha do relatório do Gerenciador de XML, só com o que a conferência usa. */
export interface NotaDoRelatorio {
  /** "Extraido" quando o XML já foi gravado na pasta de extração. */
  situacao?: string;
  /** Data como o Alterdata exporta: 'dd/mm/aaaa', sem hora. */
  emissao: string;
  numero: number;
  modelo?: '65' | '55';
  serie: number;
  valor: number | null;
  chave: string;
}

// Cabeçalho como o Alterdata Shop grava (a coluna da situação vem sem título).
const CABECALHO: CelulaXls[] = [
  '',
  'Emissão eletrônica',
  'Emissão do documento',
  'Referência do documento',
  'Número documento fiscal',
  'Modelo',
  'Série',
  'Pessoa',
  'Valor total',
  'Base ICMS',
  'Valor ICMS',
  'Chave acesso',
];

/** Planilha do Excel 97 como o Gerenciador de XML exporta: cabeçalho, uma linha por nota e a linha de totais. */
export function relatorioDoGerenciador(notas: readonly NotaDoRelatorio[]): Uint8Array {
  const linhas = notas.map((nota): CelulaXls[] => [
    nota.situacao ?? null,
    nota.emissao,
    nota.emissao,
    null,
    nota.numero,
    nota.modelo ?? '65',
    nota.serie,
    null,
    nota.valor,
    0,
    0,
    nota.chave,
  ]);
  const totalCentavos = notas.reduce((soma, nota) => soma + Math.round((nota.valor ?? 0) * 100), 0);
  return criarXls([CABECALHO, ...linhas, [null, null, null, null, null, null, null, null, totalCentavos / 100, 0, 0, null]]);
}
