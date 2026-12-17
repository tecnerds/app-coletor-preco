import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioMovimentoPorta } from '../service/portas/repositorios.js';
import { termosDeBusca } from '../service/texto.js';
import type {
  FiltroExtrato,
  FiltroSaldos,
  ItemExtrato,
  MovimentoEstoque,
  NovoMovimento,
  SaldoProduto,
  TipoMovimento,
} from '../service/tipos.js';

interface LinhaMovimento {
  id: number;
  loja_id: number;
  produto_id: number;
  tipo: TipoMovimento;
  quantidade_milesimos: number;
  quantidade_contada_milesimos: number | null;
  custo_unitario_centavos: number | null;
  documento: string | null;
  data: string;
  importacao_id: number | null;
  registrado_por: number;
  criado_em: string;
}

interface LinhaExtrato extends LinhaMovimento {
  saldo_acumulado_milesimos: number;
}

interface LinhaSaldo {
  produto_id: number;
  nome: string;
  ean: string | null;
  unidade: string | null;
  codigo_loja: string | null;
  saldo_milesimos: number;
  ultimo_movimento_em: string | null;
  ultimo_inventario_em: string | null;
}

/** Livro de movimentos de estoque: imutável, o saldo é a soma dos movimentos. */
export class RepositorioMovimento implements RepositorioMovimentoPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlSaldo: StatementSync;
  private readonly sqlSaldos: StatementSync;
  private readonly sqlSaldoDoProduto: StatementSync;
  private readonly sqlExtrato: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      `INSERT INTO movimentos_estoque
         (loja_id, produto_id, tipo, quantidade_milesimos, quantidade_contada_milesimos,
          custo_unitario_centavos, documento, data, importacao_id, registrado_por)
       VALUES (:lojaId, :produtoId, :tipo, :quantidadeMilesimos, :quantidadeContadaMilesimos,
               :custoUnitarioCentavos, :documento, :data, :importacaoId, :registradoPor)
       RETURNING *`,
    );
    this.sqlSaldo = banco.prepare(
      `SELECT COALESCE(SUM(quantidade_milesimos), 0) AS saldo
       FROM movimentos_estoque WHERE loja_id = ? AND produto_id = ?`,
    );
    // Filtros opcionais com SQL fixo: parâmetro NULL desliga a condição.
    // A busca filtra os produtos numa subconsulta, para examinar cada nome uma vez, e não por movimento.
    this.sqlSaldos = banco.prepare(
      `SELECT p.id AS produto_id, p.nome, p.ean, p.unidade,
              (SELECT MIN(c.codigo) FROM codigos_produto_loja c
                WHERE c.loja_id = m.loja_id AND c.produto_id = p.id) AS codigo_loja,
              SUM(m.quantidade_milesimos) AS saldo_milesimos,
              MAX(m.data) AS ultimo_movimento_em,
              MAX(CASE WHEN m.tipo = 'inventario' THEN m.data END) AS ultimo_inventario_em
       FROM movimentos_estoque m
       JOIN produtos p ON p.id = m.produto_id
       WHERE m.loja_id = :lojaId
         AND (:busca IS NULL OR p.id IN (
               SELECT b.id FROM produtos b
               WHERE b.ean = :busca
                  OR NOT EXISTS (SELECT 1 FROM json_each(:termos) t WHERE NOT nome_contem_termo(b.nome, t.value))))
       GROUP BY p.id
       HAVING (:situacao IS NULL
               OR (:situacao = 'negativo' AND saldo_milesimos < 0 AND ultimo_inventario_em IS NOT NULL)
               OR (:situacao = 'nao_inventariado' AND saldo_milesimos < 0 AND ultimo_inventario_em IS NULL)
               OR (:situacao = 'zerado' AND saldo_milesimos = 0)
               OR (:situacao = 'positivo' AND saldo_milesimos > 0))
       ORDER BY p.nome, p.id
       LIMIT :limite OFFSET :deslocamento`,
    );
    this.sqlSaldoDoProduto = banco.prepare(
      `SELECT p.id AS produto_id, p.nome, p.ean, p.unidade,
              (SELECT MIN(c.codigo) FROM codigos_produto_loja c
                WHERE c.loja_id = :lojaId AND c.produto_id = p.id) AS codigo_loja,
              COALESCE(SUM(m.quantidade_milesimos), 0) AS saldo_milesimos,
              MAX(m.data) AS ultimo_movimento_em,
              MAX(CASE WHEN m.tipo = 'inventario' THEN m.data END) AS ultimo_inventario_em
       FROM produtos p
       LEFT JOIN movimentos_estoque m ON m.produto_id = p.id AND m.loja_id = :lojaId
       WHERE p.id = :produtoId
       GROUP BY p.id`,
    );
    // O saldo acumulado é calculado sobre todos os movimentos; só depois a página é recortada.
    this.sqlExtrato = banco.prepare(
      `SELECT * FROM (
         SELECT m.*,
                SUM(m.quantidade_milesimos) OVER (ORDER BY m.data, m.id) AS saldo_acumulado_milesimos
         FROM movimentos_estoque m
         WHERE m.loja_id = :lojaId AND m.produto_id = :produtoId
       )
       ORDER BY data DESC, id DESC
       LIMIT :limite OFFSET :deslocamento`,
    );
  }

  inserir(novo: NovoMovimento): MovimentoEstoque {
    return paraMovimento(this.sqlInserir.get({ ...novo }) as unknown as LinhaMovimento);
  }

  saldo(lojaId: number, produtoId: number): number {
    return (this.sqlSaldo.get(lojaId, produtoId) as unknown as { saldo: number }).saldo;
  }

  saldos(lojaId: number, filtro: FiltroSaldos): SaldoProduto[] {
    const busca = filtro.busca?.trim() || null;
    const linhas = this.sqlSaldos.all({
      lojaId,
      busca,
      termos: JSON.stringify(termosDeBusca(busca ?? '')),
      situacao: filtro.situacao ?? null,
      limite: filtro.limite,
      deslocamento: filtro.deslocamento,
    }) as unknown as LinhaSaldo[];
    return linhas.map(paraSaldo);
  }

  /** Saldo de um produto na loja; zero e datas nulas se não houve movimento, undefined se o produto não existe. */
  saldoDoProduto(lojaId: number, produtoId: number): SaldoProduto | undefined {
    const linha = this.sqlSaldoDoProduto.get({ lojaId, produtoId }) as unknown as LinhaSaldo | undefined;
    return linha && paraSaldo(linha);
  }

  extrato(lojaId: number, produtoId: number, filtro: FiltroExtrato): ItemExtrato[] {
    const linhas = this.sqlExtrato.all({
      lojaId,
      produtoId,
      limite: filtro.limite,
      deslocamento: filtro.deslocamento,
    }) as unknown as LinhaExtrato[];
    return linhas.map((linha) => ({
      ...paraMovimento(linha),
      saldoAcumuladoMilesimos: linha.saldo_acumulado_milesimos,
    }));
  }
}

function paraMovimento(linha: LinhaMovimento): MovimentoEstoque {
  return {
    id: linha.id,
    lojaId: linha.loja_id,
    produtoId: linha.produto_id,
    tipo: linha.tipo,
    quantidadeMilesimos: linha.quantidade_milesimos,
    quantidadeContadaMilesimos: linha.quantidade_contada_milesimos,
    custoUnitarioCentavos: linha.custo_unitario_centavos,
    documento: linha.documento,
    data: linha.data,
    importacaoId: linha.importacao_id,
    registradoPor: linha.registrado_por,
    criadoEm: linha.criado_em,
  };
}

function paraSaldo(linha: LinhaSaldo): SaldoProduto {
  return {
    produtoId: linha.produto_id,
    nome: linha.nome,
    ean: linha.ean,
    unidade: linha.unidade,
    codigoLoja: linha.codigo_loja,
    saldoMilesimos: linha.saldo_milesimos,
    ultimoMovimentoEm: linha.ultimo_movimento_em,
    ultimoInventarioEm: linha.ultimo_inventario_em,
  };
}
