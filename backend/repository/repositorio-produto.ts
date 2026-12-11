import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import { ErroConflito } from '../service/erros.js';
import type { RepositorioProdutoPorta } from '../service/portas/repositorios.js';
import type { NovoProduto, Produto } from '../service/tipos.js';
import { ehViolacaoUnica } from './sqlite.js';

const LIMITE_PESQUISA = 100;

interface LinhaProduto {
  id: number;
  ean: string | null;
  nome: string;
  marca: string | null;
  unidade: string | null;
  ncm: string | null;
  criado_em: string;
}

export class RepositorioProduto implements RepositorioProdutoPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarPorId: StatementSync;
  private readonly sqlBuscarPorEan: StatementSync;
  private readonly sqlPesquisarPorNome: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO produtos (ean, nome, marca, unidade, ncm)
       VALUES (:ean, :nome, :marca, :unidade, :ncm) RETURNING *`,
    );
    this.sqlBuscarPorId = banco.prepare('SELECT * FROM produtos WHERE id = ?');
    this.sqlBuscarPorEan = banco.prepare('SELECT * FROM produtos WHERE ean = ?');
    // instr() em vez de LIKE: assim % e _ digitados pelo usuário não viram curingas. Também casa EAN exato.
    this.sqlPesquisarPorNome = banco.prepare(
      `SELECT * FROM produtos
       WHERE instr(lower(nome), lower(:termo)) > 0 OR ean = :termo
       ORDER BY nome, id LIMIT :limite`,
    );
  }

  inserir(novo: NovoProduto): Produto {
    try {
      return paraProduto(this.sqlInserir.get({ ...novo, ncm: novo.ncm ?? null }) as unknown as LinhaProduto);
    } catch (erro) {
      if (ehViolacaoUnica(erro)) throw new ErroConflito('Já existe um produto com este EAN');
      throw erro;
    }
  }

  buscarPorId(id: number): Produto | undefined {
    const linha = this.sqlBuscarPorId.get(id) as unknown as LinhaProduto | undefined;
    return linha && paraProduto(linha);
  }

  buscarPorEan(ean: string): Produto | undefined {
    const linha = this.sqlBuscarPorEan.get(ean) as unknown as LinhaProduto | undefined;
    return linha && paraProduto(linha);
  }

  pesquisarPorNome(termo: string): Produto[] {
    const linhas = this.sqlPesquisarPorNome.all({ termo, limite: LIMITE_PESQUISA }) as unknown as LinhaProduto[];
    return linhas.map(paraProduto);
  }
}

function paraProduto(linha: LinhaProduto): Produto {
  return {
    id: linha.id,
    ean: linha.ean,
    nome: linha.nome,
    marca: linha.marca,
    unidade: linha.unidade,
    ncm: linha.ncm,
    criadoEm: linha.criado_em,
  };
}
