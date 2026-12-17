import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import type { RepositorioColetaPorta } from '../service/portas/repositorios.js';
import type {
  ColetaDetalhada,
  ColetaPreco,
  FiltroColetas,
  NovaColetaPreco,
  OrigemColeta,
  PrecoNaLoja,
  UltimoPrecoPorLoja,
} from '../service/tipos.js';

const LIMITE_PESQUISA_PRECOS = 50;

interface LinhaColeta {
  id: number;
  produto_id: number;
  loja_id: number;
  preco_centavos: number;
  em_promocao: number;
  coletado_em: string;
  coletado_por: number;
  origem: OrigemColeta;
  criado_em: string;
}

interface LinhaColetaDetalhada extends LinhaColeta {
  produto_nome: string;
  loja_nome: string;
  coletado_por_nome: string;
}

interface LinhaUltimoPreco {
  loja_id: number;
  loja_nome: string;
  loja_rede: string | null;
  preco_centavos: number;
  em_promocao: number;
  coletado_em: string;
}

interface LinhaPrecoNaLoja {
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
  imagem: string | null;
}

/** Toda consulta filtra excluida_em IS NULL: coleta excluída só existe para auditoria. */
export class RepositorioColeta implements RepositorioColetaPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarPorId: StatementSync;
  private readonly sqlExcluir: StatementSync;
  private readonly sqlListar: StatementSync;
  private readonly sqlUltimosPorLoja: StatementSync;
  private readonly sqlPesquisarPrecosDaLoja: StatementSync;
  private readonly sqlAnterior: StatementSync;
  private readonly sqlUltimaDaOrigem: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(`
      INSERT INTO coletas_preco (produto_id, loja_id, preco_centavos, em_promocao, coletado_em, coletado_por, origem)
      VALUES (:produtoId, :lojaId, :precoCentavos, :emPromocao, :coletadoEm, :coletadoPor, :origem)
      RETURNING *`);

    this.sqlBuscarPorId = banco.prepare('SELECT * FROM coletas_preco WHERE id = ? AND excluida_em IS NULL');
    this.sqlExcluir = banco.prepare(
      'UPDATE coletas_preco SET excluida_em = :quando, excluida_por = :usuarioId WHERE id = :id AND excluida_em IS NULL',
    );

    this.sqlAnterior = banco.prepare(`
      SELECT * FROM coletas_preco
      WHERE produto_id = :produtoId AND loja_id = :lojaId AND coletado_em < :antesDe AND excluida_em IS NULL
      ORDER BY coletado_em DESC, id DESC
      LIMIT 1`);
    this.sqlUltimaDaOrigem = banco.prepare(`
      SELECT * FROM coletas_preco
      WHERE produto_id = :produtoId AND loja_id = :lojaId AND origem = :origem AND excluida_em IS NULL
      ORDER BY coletado_em DESC, id DESC
      LIMIT 1`);

    // Filtros opcionais com SQL fixo: parâmetro NULL desliga a condição.
    this.sqlListar = banco.prepare(`
      SELECT c.*, p.nome AS produto_nome, l.nome AS loja_nome, u.nome AS coletado_por_nome
      FROM coletas_preco c
      JOIN produtos p ON p.id = c.produto_id
      JOIN lojas l ON l.id = c.loja_id
      JOIN usuarios u ON u.id = c.coletado_por
      WHERE c.excluida_em IS NULL
        AND (:produtoId IS NULL OR c.produto_id = :produtoId)
        AND (:lojaId IS NULL OR c.loja_id = :lojaId)
        AND (:coletadoPor IS NULL OR c.coletado_por = :coletadoPor)
        AND (:origem IS NULL OR c.origem = :origem)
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
        WHERE c.produto_id = :produtoId AND c.excluida_em IS NULL
      )
      WHERE posicao = 1
      ORDER BY preco_centavos, loja_nome`);

    // SQL fixo: os termos chegam como array JSON (json_each), e :codigo NULL desliga a busca por código/EAN.
    // Ordem: código da loja ou EAN exato, depois nomes que começam pelo primeiro termo, depois alfabética.
    this.sqlPesquisarPrecosDaLoja = banco.prepare(`
      WITH ultima AS (
        SELECT produto_id, preco_centavos, em_promocao, coletado_em
        FROM (
          SELECT produto_id, preco_centavos, em_promocao, coletado_em,
                 ROW_NUMBER() OVER (PARTITION BY produto_id ORDER BY coletado_em DESC, id DESC) AS posicao
          FROM coletas_preco
          WHERE loja_id = :lojaId AND excluida_em IS NULL
        )
        WHERE posicao = 1
      ),
      codigos AS (
        SELECT produto_id, min(codigo) AS codigo
        FROM codigos_produto_loja
        WHERE loja_id = :lojaId
        GROUP BY produto_id
      ),
      exatos AS (
        SELECT produto_id FROM codigos_produto_loja
        WHERE :codigo IS NOT NULL AND loja_id = :lojaId AND ltrim(codigo, '0') = ltrim(:codigo, '0')
        UNION
        SELECT id FROM produtos WHERE :codigo IS NOT NULL AND ean = :codigo
        UNION
        SELECT id FROM produtos WHERE id = :produtoId
      ),
      candidatos AS (
        SELECT p.*, c.codigo,
               normalizar_busca(p.nome) AS nome_busca,
               p.id IN (SELECT produto_id FROM exatos) AS exato
        FROM produtos p
        LEFT JOIN codigos c ON c.produto_id = p.id
      )
      SELECT k.id, k.ean, k.nome, k.marca, k.unidade, k.ncm, k.criado_em, k.codigo,
             u.preco_centavos, u.em_promocao, u.coletado_em, i.arquivo AS imagem
      FROM candidatos k
      LEFT JOIN ultima u ON u.produto_id = k.id
      LEFT JOIN imagens_produto i ON i.produto_id = k.id
      WHERE k.exato
         OR (NOT :somenteExatos
             AND NOT EXISTS (SELECT 1 FROM json_each(:termos) t WHERE instr(k.nome_busca, t.value) = 0))
      ORDER BY k.exato DESC, instr(k.nome_busca, :primeiro) = 1 DESC, k.nome, k.id
      LIMIT :limite`);
  }

  inserir(nova: NovaColetaPreco): ColetaPreco {
    const linha = this.sqlInserir.get({ ...nova, emPromocao: nova.emPromocao ? 1 : 0 });
    return paraColeta(linha as unknown as LinhaColeta);
  }

  buscarPorId(id: number): ColetaPreco | undefined {
    const linha = this.sqlBuscarPorId.get(id) as unknown as LinhaColeta | undefined;
    return linha && paraColeta(linha);
  }

  excluir(id: number, usuarioId: number, quando: string): void {
    this.sqlExcluir.run({ id, usuarioId, quando });
  }

  anterior(produtoId: number, lojaId: number, antesDe: string): ColetaPreco | undefined {
    const linha = this.sqlAnterior.get({ produtoId, lojaId, antesDe }) as unknown as LinhaColeta | undefined;
    return linha && paraColeta(linha);
  }

  ultimaDaOrigem(produtoId: number, lojaId: number, origem: OrigemColeta): ColetaPreco | undefined {
    const linha = this.sqlUltimaDaOrigem.get({ produtoId, lojaId, origem }) as unknown as LinhaColeta | undefined;
    return linha && paraColeta(linha);
  }

  listar(filtro: FiltroColetas): ColetaDetalhada[] {
    const linhas = this.sqlListar.all({
      produtoId: filtro.produtoId ?? null,
      lojaId: filtro.lojaId ?? null,
      coletadoPor: filtro.coletadoPor ?? null,
      origem: filtro.origem ?? null,
      limite: filtro.limite,
      deslocamento: filtro.deslocamento,
    }) as unknown as LinhaColetaDetalhada[];
    return linhas.map((linha) => ({
      ...paraColeta(linha),
      produtoNome: linha.produto_nome,
      lojaNome: linha.loja_nome,
      coletadoPorNome: linha.coletado_por_nome,
    }));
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

  pesquisarPrecosDaLoja(lojaId: number, termos: string[], codigo: string | null): PrecoNaLoja[] {
    return this.precosDaLoja({ lojaId, codigo, produtoId: null, termos, somenteExatos: 0 });
  }

  precosExatosNaLoja(lojaId: number, chave: { codigo: string | null; produtoId: number | null }): PrecoNaLoja[] {
    return this.precosDaLoja({ lojaId, ...chave, termos: [], somenteExatos: 1 });
  }

  private precosDaLoja(parametros: {
    lojaId: number;
    codigo: string | null;
    produtoId: number | null;
    termos: string[];
    somenteExatos: number;
  }): PrecoNaLoja[] {
    const linhas = this.sqlPesquisarPrecosDaLoja.all({
      ...parametros,
      termos: JSON.stringify(parametros.termos),
      primeiro: parametros.termos[0] ?? '',
      limite: LIMITE_PESQUISA_PRECOS,
    }) as unknown as LinhaPrecoNaLoja[];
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
    origem: linha.origem,
    criadoEm: linha.criado_em,
  };
}
