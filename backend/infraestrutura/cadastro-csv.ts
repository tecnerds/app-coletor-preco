import { validarEan } from '../service/ean.js';
import { ErroValidacao } from '../service/erros.js';
import type { ArquivoImportacao, ProdutoImportado } from '../service/tipos.js';

const COLUNAS = ['plu', 'nome', 'unidade', 'codigo_barra', 'ativo'] as const;

/**
 * Lê o CSV de cadastro de produtos do ERP (separado por `;`, em Windows-1252) e monta um arquivo
 * de importação só com os produtos ativos, sem vendas.
 */
export function lerCadastroCsv(conteudo: Uint8Array, origem: string): ArquivoImportacao {
  const [cabecalho = '', ...linhas] = new TextDecoder('windows-1252')
    .decode(conteudo)
    .split(/\r?\n/)
    .filter((linha) => linha.trim() !== '');

  const nomes = cabecalho.split(';').map((nome) => nome.trim());
  const faltando = COLUNAS.filter((coluna) => !nomes.includes(coluna));
  if (faltando.length > 0) {
    throw new ErroValidacao(`Coluna(s) obrigatória(s) ausente(s) no CSV: ${faltando.join(', ')}`);
  }
  const indice = Object.fromEntries(COLUNAS.map((coluna) => [coluna, nomes.indexOf(coluna)])) as Record<
    (typeof COLUNAS)[number],
    number
  >;

  const produtos: ProdutoImportado[] = [];
  for (const linha of linhas) {
    const campos = linha.split(';');
    const campo = (coluna: (typeof COLUNAS)[number]) => (campos[indice[coluna]] ?? '').trim();
    if (campo('ativo').toUpperCase() !== 'S') continue;

    produtos.push({
      // O Excel tira os zeros à esquerda; no ERP o código tem 6 dígitos.
      codigo: campo('plu').padStart(6, '0'),
      ean: eanOuNulo(campo('codigo_barra')),
      nome: campo('nome'),
      unidade: campo('unidade') || null,
    });
  }

  return { origem, produtos, vendas: [] };
}

/** Código de barras que não é EAN válido (notação científica do Excel, código de balança) vira null. */
function eanOuNulo(codigo: string): string | null {
  try {
    return validarEan(codigo);
  } catch (erro) {
    if (!(erro instanceof ErroValidacao)) throw erro;
    return null;
  }
}
