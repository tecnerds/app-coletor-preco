import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import { ErroConflito } from '../service/erros.js';
import type { RepositorioProdutoPorta } from '../service/portas/repositorios.js';
import { termosDeBusca } from '../service/texto.js';
import type { CadastroProduto, CamposCadastro, NovoProduto, ParCategoria, Produto } from '../service/tipos.js';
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
  categoria: string | null;
  subcategoria: string | null;
  codigo_barras_erp: string | null;
}

export class RepositorioProduto implements RepositorioProdutoPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarPorId: StatementSync;
  private readonly sqlBuscarPorEan: StatementSync;
  private readonly sqlPesquisarPorNome: StatementSync;
  private readonly sqlAtualizarCadastro: StatementSync;
  private readonly sqlListarCategorias: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO produtos (ean, nome, marca, unidade, ncm)
       VALUES (:ean, :nome, :marca, :unidade, :ncm) RETURNING *`,
    );
    this.sqlBuscarPorId = banco.prepare('SELECT * FROM produtos WHERE id = ?');
    this.sqlBuscarPorEan = banco.prepare('SELECT * FROM produtos WHERE ean = ?');
    // Todas as palavras digitadas precisam estar no nome; os termos chegam como array JSON (json_each).
    // Também casa EAN exato.
    this.sqlPesquisarPorNome = banco.prepare(
      `SELECT * FROM produtos
       WHERE ean = :ean
          OR NOT EXISTS (SELECT 1 FROM json_each(:termos) t WHERE NOT nome_contem_termo(nome, t.value))
       ORDER BY nome, id LIMIT :limite`,
    );
    // SQL fixo: cada coluna só muda quando o seu indicador vem ligado.
    this.sqlAtualizarCadastro = banco.prepare(
      `UPDATE produtos SET
         ean = CASE WHEN :mudaEan THEN :ean ELSE ean END,
         marca = CASE WHEN :mudaMarca THEN :marca ELSE marca END,
         categoria = CASE WHEN :mudaCategoria THEN :categoria ELSE categoria END,
         subcategoria = CASE WHEN :mudaSubcategoria THEN :subcategoria ELSE subcategoria END,
         codigo_barras_erp = CASE WHEN :mudaCodigoBarrasErp THEN :codigoBarrasErp ELSE codigo_barras_erp END,
         ncm = CASE WHEN :mudaNcm THEN :ncm ELSE ncm END
       WHERE id = :id`,
    );
    this.sqlListarCategorias = banco.prepare(
      `SELECT DISTINCT categoria, subcategoria FROM produtos
       WHERE categoria IS NOT NULL AND subcategoria IS NOT NULL
       ORDER BY categoria, subcategoria`,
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
    const linhas = this.sqlPesquisarPorNome.all({
      ean: termo,
      termos: JSON.stringify(termosDeBusca(termo)),
      limite: LIMITE_PESQUISA,
    }) as unknown as LinhaProduto[];
    return linhas.map(paraProduto);
  }

  buscarCadastro(id: number): CadastroProduto | undefined {
    const linha = this.sqlBuscarPorId.get(id) as unknown as LinhaProduto | undefined;
    return (
      linha && {
        ...paraProduto(linha),
        categoria: linha.categoria,
        subcategoria: linha.subcategoria,
        codigoBarrasErp: linha.codigo_barras_erp,
      }
    );
  }

  atualizarCadastro(id: number, campos: CamposCadastro): void {
    const muda = (campo: keyof CamposCadastro) => (campo in campos ? 1 : 0);
    try {
      this.sqlAtualizarCadastro.run({
        id,
        mudaEan: muda('ean'),
        ean: campos.ean ?? null,
        mudaMarca: muda('marca'),
        marca: campos.marca ?? null,
        mudaCategoria: muda('categoria'),
        categoria: campos.categoria ?? null,
        mudaSubcategoria: muda('subcategoria'),
        subcategoria: campos.subcategoria ?? null,
        mudaCodigoBarrasErp: muda('codigoBarrasErp'),
        codigoBarrasErp: campos.codigoBarrasErp ?? null,
        mudaNcm: muda('ncm'),
        ncm: campos.ncm ?? null,
      });
    } catch (erro) {
      if (ehViolacaoUnica(erro)) throw new ErroConflito('Já existe um produto com este EAN');
      throw erro;
    }
  }

  listarCategorias(): ParCategoria[] {
    return this.sqlListarCategorias.all() as unknown as ParCategoria[];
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
