import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioCodigoProdutoLojaPorta } from '../service/portas/repositorios.js';

export interface CodigoProdutoLoja {
  lojaId: number;
  codigo: string;
  produtoId: number;
}

/** Código interno que cada loja usa para o produto (o produto pode nem ter EAN). */
export class RepositorioCodigoProdutoLoja implements RepositorioCodigoProdutoLojaPorta {
  private readonly sqlBuscar: StatementSync;
  private readonly sqlVincular: StatementSync;
  private readonly sqlListarPorProduto: StatementSync;

  constructor(banco: Banco) {
    this.sqlBuscar = banco.prepare('SELECT produto_id FROM codigos_produto_loja WHERE loja_id = ? AND codigo = ?');
    this.sqlVincular = banco.prepare(
      `INSERT INTO codigos_produto_loja (loja_id, codigo, produto_id) VALUES (:lojaId, :codigo, :produtoId)
       ON CONFLICT (loja_id, codigo) DO UPDATE SET produto_id = excluded.produto_id`,
    );
    this.sqlListarPorProduto = banco.prepare(
      'SELECT loja_id, codigo, produto_id FROM codigos_produto_loja WHERE produto_id = ? ORDER BY loja_id, codigo',
    );
  }

  buscar(lojaId: number, codigo: string): number | undefined {
    const linha = this.sqlBuscar.get(lojaId, codigo) as unknown as { produto_id: number } | undefined;
    return linha?.produto_id;
  }

  vincular(lojaId: number, codigo: string, produtoId: number): void {
    this.sqlVincular.run({ lojaId, codigo, produtoId });
  }

  listarPorProduto(produtoId: number): CodigoProdutoLoja[] {
    const linhas = this.sqlListarPorProduto.all(produtoId) as unknown as {
      loja_id: number;
      codigo: string;
      produto_id: number;
    }[];
    return linhas.map((linha) => ({ lojaId: linha.loja_id, codigo: linha.codigo, produtoId: linha.produto_id }));
  }
}
