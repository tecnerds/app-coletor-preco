import { eanOuNulo } from '../service/ean.js';
import { ErroValidacao } from '../service/erros.js';
import type { ArquivoImportacao, DadosProdutoErp, ProdutoImportado } from '../service/tipos.js';

const COLUNAS_IMPORTACAO = ['plu', 'nome', 'unidade', 'codigo_barra', 'ativo'] as const;
const COLUNAS_DADOS_ERP = ['plu', 'categoria', 'subcategoria', 'codigo_barra', 'ativo'] as const;

/**
 * Lê o CSV de cadastro de produtos do ERP (separado por `;`, em Windows-1252) e monta um arquivo
 * de importação só com os produtos ativos, sem vendas.
 */
export function lerCadastroCsv(conteudo: Uint8Array, origem: string): ArquivoImportacao {
  const produtos: ProdutoImportado[] = lerAtivos(conteudo, COLUNAS_IMPORTACAO).map((campo) => ({
    codigo: codigoDoErp(campo('plu')),
    ean: eanOuNulo(campo('codigo_barra')),
    nome: campo('nome'),
    unidade: campo('unidade') || null,
  }));
  return { origem, produtos, vendas: [] };
}

/**
 * Lê do mesmo CSV os dados do ERP que a importação não traz: categoria, subcategoria e o código
 * de barras exatamente como foi gravado (muitas vezes em notação científica, `7,89608E+12`).
 */
export function lerDadosErpCsv(conteudo: Uint8Array): DadosProdutoErp[] {
  return lerAtivos(conteudo, COLUNAS_DADOS_ERP).map((campo) => ({
    codigo: codigoDoErp(campo('plu')),
    categoria: campo('categoria') || null,
    subcategoria: campo('subcategoria') || null,
    codigoBarrasErp: campo('codigo_barra') || null,
  }));
}

/** Linhas dos produtos ativos, cada uma como uma função que lê a coluna pedida (com trim). */
function lerAtivos<Coluna extends string>(
  conteudo: Uint8Array,
  colunas: readonly Coluna[],
): ((coluna: Coluna) => string)[] {
  const [cabecalho = '', ...linhas] = new TextDecoder('windows-1252')
    .decode(conteudo)
    .split(/\r?\n/)
    .filter((linha) => linha.trim() !== '');

  const nomes = cabecalho.split(';').map((nome) => nome.trim());
  const faltando = colunas.filter((coluna) => !nomes.includes(coluna));
  if (faltando.length > 0) {
    throw new ErroValidacao(`Coluna(s) obrigatória(s) ausente(s) no CSV: ${faltando.join(', ')}`);
  }

  return linhas
    .map((linha) => {
      const campos = linha.split(';');
      return (coluna: Coluna) => (campos[nomes.indexOf(coluna)] ?? '').trim();
    })
    .filter((campo) => campo('ativo' as Coluna).toUpperCase() === 'S');
}

// O Excel tira os zeros à esquerda; no ERP o código tem 6 dígitos.
function codigoDoErp(plu: string): string {
  return plu.padStart(6, '0');
}
