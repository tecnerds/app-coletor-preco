import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioColetaPorta } from '../service/portas/repositorios.js';
import type {
  ColetaDetalhada,
  ColetaPreco,
  FiltroColetas,
  NovaColetaPreco,
  UltimoPrecoPorLoja,
} from '../service/tipos.js';

interface LinhaColeta {
  id: number;
  produto_id: number;
  loja_id: number;
  preco_centavos: number;
  em_promocao: number;
  coletado_em: string;
  coletado_por: number;
  criado_em: string;
}

interface LinhaColetaDetalhada extends LinhaColeta {
  produto_nome: string;
  loja_nome: string;
}

interface LinhaUltimoPreco {
  loja_id: number;
  loja_nome: string;
  loja_rede: string | null;
  preco_centavos: number;
  em_promocao: number;
  coletado_em: string;
}

export class RepositorioColeta implements RepositorioColetaPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlListar: StatementSync;
  private readonly sqlUltimosPorLoja: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(`
      INSERT INTO coletas_preco (produto_id, loja_id, preco_centavos, em_promocao, coletado_em, coletado_por)
      VALUES (:produtoId, :lojaId, :precoCentavos, :emPromocao, :coletadoEm, :coletadoPor)
      RETURNING *`);

    // Filtros opcionais com SQL fixo: parâmetro NULL desliga a condição.
    this.sqlListar = banco.prepare(`
      SELECT c.*, p.nome AS produto_nome, l.nome AS loja_nome
      FROM coletas_preco c
      JOIN produtos p ON p.id = c.produto_id
      JOIN lojas l ON l.id = c.loja_id
      WHERE (:produtoId IS NULL OR c.produto_id = :produtoId)
        AND (:lojaId IS NULL OR c.loja_id = :lojaId)
      ORDER BY c.coletado_em DESC, c.id DESC
      LIMIT :limite OFFSET :deslocamento`);

    // Numera as coletas de cada loja da mais recente para a mais antiga e fica só com a primeira.
    this.sqlUltimosPorLoja = banco.prepare(`
      SELECT loja_id, loja_nome, loja_rede, preco_centavos, em_promocao, coletado_em
      FROM (
        SELECT c.loja_id, l.nome AS loja_nome, l.rede AS loja_rede,
               c.preco_centavos, c.em_promocao, c.coletado_em,
               ROW_NUMBER() OVER (PARTITION BY c.loja_id ORDER BY c.coletado_em DESC, c.id DESC) AS posicao
        FROM coletas_preco c
        JOIN lojas l ON l.id = c.loja_id
        WHERE c.produto_id = :produtoId
      )
      WHERE posicao = 1
      ORDER BY preco_centavos, loja_nome`);
  }

  inserir(nova: NovaColetaPreco): ColetaPreco {
    const linha = this.sqlInserir.get({ ...nova, emPromocao: nova.emPromocao ? 1 : 0 });
    return paraColeta(linha as unknown as LinhaColeta);
  }

  listar(filtro: FiltroColetas): ColetaDetalhada[] {
    const linhas = this.sqlListar.all({
      produtoId: filtro.produtoId ?? null,
      lojaId: filtro.lojaId ?? null,
      limite: filtro.limite,
      deslocamento: filtro.deslocamento,
    }) as unknown as LinhaColetaDetalhada[];
    return linhas.map((linha) => ({ ...paraColeta(linha), produtoNome: linha.produto_nome, lojaNome: linha.loja_nome }));
  }

  ultimosPorLoja(produtoId: number): UltimoPrecoPorLoja[] {
    const linhas = this.sqlUltimosPorLoja.all({ produtoId }) as unknown as LinhaUltimoPreco[];
    return linhas.map((linha) => ({
      lojaId: linha.loja_id,
      lojaNome: linha.loja_nome,
      lojaRede: linha.loja_rede,
      precoCentavos: linha.preco_centavos,
      emPromocao: linha.em_promocao === 1,
      coletadoEm: linha.coletado_em,
    }));
  }
}

function paraColeta(linha: LinhaColeta): ColetaPreco {
  return {
    id: linha.id,
    produtoId: linha.produto_id,
    lojaId: linha.loja_id,
    precoCentavos: linha.preco_centavos,
    emPromocao: linha.em_promocao === 1,
    coletadoEm: linha.coletado_em,
    coletadoPor: linha.coletado_por,
    criadoEm: linha.criado_em,
  };
}
