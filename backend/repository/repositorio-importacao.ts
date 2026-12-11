import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioImportacaoPorta } from '../service/portas/repositorios.js';
import type { Importacao, NovaImportacao } from '../service/tipos.js';

interface LinhaImportacao {
  id: number;
  loja_id: number;
  hash: string;
  origem: string | null;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  total_produtos: number;
  total_vendas: number;
  importado_por: number;
  criado_em: string;
}

export class RepositorioImportacao implements RepositorioImportacaoPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarPorHash: StatementSync;
  private readonly sqlListar: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO importacoes
         (loja_id, hash, origem, periodo_inicio, periodo_fim, total_produtos, total_vendas, importado_por)
       VALUES (:lojaId, :hash, :origem, :periodoInicio, :periodoFim, :totalProdutos, :totalVendas, :importadoPor)
       RETURNING *`,
    );
    this.sqlBuscarPorHash = banco.prepare('SELECT * FROM importacoes WHERE loja_id = ? AND hash = ?');
    this.sqlListar = banco.prepare('SELECT * FROM importacoes WHERE loja_id = ? ORDER BY id DESC');
  }

  inserir(nova: NovaImportacao): Importacao {
    return paraImportacao(this.sqlInserir.get({ ...nova }) as unknown as LinhaImportacao);
  }

  buscarPorHash(lojaId: number, hash: string): Importacao | undefined {
    const linha = this.sqlBuscarPorHash.get(lojaId, hash) as unknown as LinhaImportacao | undefined;
    return linha && paraImportacao(linha);
  }

  listar(lojaId: number): Importacao[] {
    return (this.sqlListar.all(lojaId) as unknown as LinhaImportacao[]).map(paraImportacao);
  }
}

function paraImportacao(linha: LinhaImportacao): Importacao {
  return {
    id: linha.id,
    lojaId: linha.loja_id,
    hash: linha.hash,
    origem: linha.origem,
    periodoInicio: linha.periodo_inicio,
    periodoFim: linha.periodo_fim,
    totalProdutos: linha.total_produtos,
    totalVendas: linha.total_vendas,
    importadoPor: linha.importado_por,
    criadoEm: linha.criado_em,
  };
}
