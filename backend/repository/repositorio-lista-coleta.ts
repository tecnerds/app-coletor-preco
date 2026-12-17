import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type {
  AjusteLista,
  AjusteListaDetalhado,
  ProdutoDaLista,
  TipoAjusteLista,
  VendasProduto,
} from '../service/lista-coleta.js';
import type { RepositorioListaColetaPorta } from '../service/portas/repositorios.js';
import type { OrigemColeta } from '../service/tipos.js';

interface LinhaProduto {
  id: number;
  ean: string | null;
  nome: string;
  marca: string | null;
  unidade: string | null;
  ncm: string | null;
  criado_em: string;
  codigo: string | null;
  preco_centavos: number | null;
  em_promocao: number | null;
  coletado_em: string | null;
  origem: OrigemColeta | null;
  imagem: string | null;
  conferido_em: string | null;
  nao_encontrado_em: string | null;
}

interface LinhaAjuste {
  produto_id: number;
  produto_nome: string;
  tipo: TipoAjusteLista;
  ajustado_por: string;
  ajustado_em: string;
}

export class RepositorioListaColeta implements RepositorioListaColetaPorta {
  private readonly sqlUltimaVenda: StatementSync;
  private readonly sqlVendas: StatementSync;
  private readonly sqlProdutos: StatementSync;
  private readonly sqlMarcar: StatementSync;
  private readonly sqlDesmarcar: StatementSync;
  private readonly sqlListarAjustes: StatementSync;
  private readonly sqlAjustar: StatementSync;
  private readonly sqlRemoverAjuste: StatementSync;

  constructor(banco: Banco) {
    // Venda sai do estoque (quantidade negativa); a positiva é devolução.
    this.sqlUltimaVenda = banco.prepare(`
      SELECT max(m.data) AS data
      FROM movimentos_estoque m
      JOIN lojas l ON l.id = m.loja_id
      WHERE l.propria = 1 AND m.tipo = 'venda' AND m.quantidade_milesimos < 0`);
    this.sqlVendas = banco.prepare(`
      SELECT m.produto_id, count(*) AS vendas
      FROM movimentos_estoque m
      JOIN lojas l ON l.id = m.loja_id
      WHERE l.propria = 1 AND m.tipo = 'venda' AND m.quantidade_milesimos < 0 AND m.data >= :desde
      GROUP BY m.produto_id`);

    // Os produtos chegam como array JSON e saem na mesma ordem. Coleta excluída não conta.
    this.sqlProdutos = banco.prepare(`
      WITH escolhidos AS (
        SELECT key AS posicao, value AS produto_id FROM json_each(:produtos)
      ),
      coletas AS (
        SELECT produto_id, preco_centavos, em_promocao, coletado_em, origem,
               ROW_NUMBER() OVER (PARTITION BY produto_id ORDER BY coletado_em DESC, id DESC) AS posicao,
               max(CASE WHEN origem = 'manual' THEN coletado_em END) OVER (PARTITION BY produto_id) AS conferido_em
        FROM coletas_preco
        WHERE loja_id = :lojaId AND excluida_em IS NULL
          AND produto_id IN (SELECT produto_id FROM escolhidos)
      )
      SELECT p.id, p.ean, p.nome, p.marca, p.unidade, p.ncm, p.criado_em,
             (SELECT min(codigo) FROM codigos_produto_loja WHERE loja_id = :lojaId AND produto_id = p.id) AS codigo,
             c.preco_centavos, c.em_promocao, c.coletado_em, c.origem, c.conferido_em,
             i.arquivo AS imagem, n.marcado_em AS nao_encontrado_em
      FROM escolhidos e
      JOIN produtos p ON p.id = e.produto_id
      LEFT JOIN coletas c ON c.produto_id = p.id AND c.posicao = 1
      LEFT JOIN imagens_produto i ON i.produto_id = p.id
      LEFT JOIN produtos_nao_encontrados n ON n.produto_id = p.id AND n.loja_id = :lojaId
      ORDER BY e.posicao`);

    this.sqlMarcar = banco.prepare(`
      INSERT INTO produtos_nao_encontrados (loja_id, produto_id, marcado_por, marcado_em)
      VALUES (:lojaId, :produtoId, :usuarioId, :quando)
      ON CONFLICT (loja_id, produto_id) DO UPDATE SET marcado_por = excluded.marcado_por, marcado_em = excluded.marcado_em`);
    this.sqlDesmarcar = banco.prepare('DELETE FROM produtos_nao_encontrados WHERE loja_id = ? AND produto_id = ?');

    this.sqlListarAjustes = banco.prepare(`
      SELECT a.produto_id, p.nome AS produto_nome, a.tipo, u.nome AS ajustado_por, a.ajustado_em
      FROM lista_coleta_ajustes a
      JOIN produtos p ON p.id = a.produto_id
      JOIN usuarios u ON u.id = a.ajustado_por
      ORDER BY p.nome, p.id`);
    this.sqlAjustar = banco.prepare(`
      INSERT INTO lista_coleta_ajustes (produto_id, tipo, ajustado_por, ajustado_em)
      VALUES (:produtoId, :tipo, :usuarioId, :quando)
      ON CONFLICT (produto_id) DO UPDATE
        SET tipo = excluded.tipo, ajustado_por = excluded.ajustado_por, ajustado_em = excluded.ajustado_em`);
    this.sqlRemoverAjuste = banco.prepare('DELETE FROM lista_coleta_ajustes WHERE produto_id = ?');
  }

  ultimaVendaEm(): string | null {
    return (this.sqlUltimaVenda.get() as unknown as { data: string | null }).data;
  }

  vendasDesde(desde: string): VendasProduto[] {
    const linhas = this.sqlVendas.all({ desde }) as unknown as { produto_id: number; vendas: number }[];
    return linhas.map((linha) => ({ produtoId: linha.produto_id, vendas: linha.vendas }));
  }

  produtosNaLoja(lojaId: number, produtos: readonly number[]): ProdutoDaLista[] {
    const linhas = this.sqlProdutos.all({ lojaId, produtos: JSON.stringify(produtos) }) as unknown as LinhaProduto[];
    return linhas.map((linha) => ({
      produto: {
        id: linha.id,
        ean: linha.ean,
        nome: linha.nome,
        marca: linha.marca,
        unidade: linha.unidade,
        ncm: linha.ncm,
        criadoEm: linha.criado_em,
      },
      codigo: linha.codigo,
      precoCentavos: linha.preco_centavos,
      emPromocao: linha.em_promocao === 1,
      coletadoEm: linha.coletado_em,
      imagem: linha.imagem,
      origem: linha.origem,
      conferidoEm: linha.conferido_em,
      naoEncontradoEm: linha.nao_encontrado_em,
    }));
  }

  marcarNaoEncontrado(lojaId: number, produtoId: number, usuarioId: number, quando: string): void {
    this.sqlMarcar.run({ lojaId, produtoId, usuarioId, quando });
  }

  desmarcarNaoEncontrado(lojaId: number, produtoId: number): void {
    this.sqlDesmarcar.run(lojaId, produtoId);
  }

  listarAjustes(): AjusteListaDetalhado[] {
    const linhas = this.sqlListarAjustes.all() as unknown as LinhaAjuste[];
    return linhas.map((linha) => ({
      produtoId: linha.produto_id,
      produtoNome: linha.produto_nome,
      tipo: linha.tipo,
      ajustadoPor: linha.ajustado_por,
      ajustadoEm: linha.ajustado_em,
    }));
  }

  ajustar(ajuste: AjusteLista, usuarioId: number, quando: string): void {
    this.sqlAjustar.run({ produtoId: ajuste.produtoId, tipo: ajuste.tipo, usuarioId, quando });
  }

  removerAjuste(produtoId: number): void {
    this.sqlRemoverAjuste.run(produtoId);
  }
}
