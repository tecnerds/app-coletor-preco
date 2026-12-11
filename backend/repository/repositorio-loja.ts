import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioLojaPorta } from '../service/portas/repositorios.js';
import type { Loja, NovaLoja } from '../service/tipos.js';

interface LinhaLoja {
  id: number;
  nome: string;
  rede: string | null;
  cidade: string | null;
  endereco: string | null;
  propria: number;
  criado_em: string;
}

export class RepositorioLoja implements RepositorioLojaPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlListar: StatementSync;
  private readonly sqlBuscarPorId: StatementSync;
  private readonly sqlAtualizar: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO lojas (nome, rede, cidade, endereco, propria)
       VALUES (:nome, :rede, :cidade, :endereco, :propria) RETURNING *`,
    );
    this.sqlAtualizar = banco.prepare('UPDATE lojas SET propria = :propria WHERE id = :id RETURNING *');
    this.sqlListar = banco.prepare('SELECT * FROM lojas ORDER BY nome, id');
    this.sqlBuscarPorId = banco.prepare('SELECT * FROM lojas WHERE id = ?');
  }

  inserir(nova: NovaLoja): Loja {
    return paraLoja(this.sqlInserir.get({ ...nova, propria: nova.propria ? 1 : 0 }) as unknown as LinhaLoja);
  }

  listar(): Loja[] {
    return (this.sqlListar.all() as unknown as LinhaLoja[]).map(paraLoja);
  }

  atualizar(id: number, campos: { propria: boolean }): Loja | undefined {
    const linha = this.sqlAtualizar.get({ id, propria: campos.propria ? 1 : 0 }) as unknown as LinhaLoja | undefined;
    return linha && paraLoja(linha);
  }

  buscarPorId(id: number): Loja | undefined {
    const linha = this.sqlBuscarPorId.get(id) as unknown as LinhaLoja | undefined;
    return linha && paraLoja(linha);
  }
}

function paraLoja(linha: LinhaLoja): Loja {
  return {
    id: linha.id,
    nome: linha.nome,
    rede: linha.rede,
    cidade: linha.cidade,
    endereco: linha.endereco,
    propria: linha.propria === 1,
    criadoEm: linha.criado_em,
  };
}
