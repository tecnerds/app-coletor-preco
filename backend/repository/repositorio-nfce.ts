import type { StatementSync } from 'node:sqlite';
import { deflateRawSync } from 'node:zlib';
import type { Banco } from '../infraestrutura/banco.js';
import type {
  ItemNfceComProduto,
  ItemVendido,
  NfceDetalhada,
  NfceGravada,
  NovaNfce,
  PagamentoNfce,
  ResumoNfce,
  SituacaoNfce,
  UltimaVendaNfce,
} from '../service/nfce.js';
import type { RepositorioNfcePorta } from '../service/portas/repositorios.js';

interface LinhaNfce {
  chave: string;
  loja_id: number;
  numero: number;
  serie: number;
  emitida_em: string;
  tipo_emissao: number;
  situacao: SituacaoNfce;
  protocolo: string;
  autorizada_em: string | null;
  cancelada_em: string | null;
  valor_produtos_centavos: number;
  desconto_centavos: number;
  valor_total_centavos: number;
  tributos_centavos: number | null;
  troco_centavos: number;
  consumidor_identificado: number;
}

interface LinhaResumo
  extends Pick<
    LinhaNfce,
    'chave' | 'numero' | 'serie' | 'emitida_em' | 'tipo_emissao' | 'situacao' | 'valor_total_centavos' | 'consumidor_identificado'
  > {
  itens: number;
}

interface LinhaItem {
  numero_item: number;
  produto_id: number;
  codigo: string;
  ean: string | null;
  descricao: string;
  ncm: string | null;
  cfop: string | null;
  unidade: string | null;
  quantidade_milesimos: number;
  preco_unitario_centavos: number;
  valor_bruto_centavos: number;
  desconto_centavos: number;
  outros_centavos: number;
  valor_liquido_centavos: number;
}

type LinhaUltimaVenda = Pick<
  LinhaItem,
  'preco_unitario_centavos' | 'quantidade_milesimos' | 'valor_bruto_centavos' | 'desconto_centavos' | 'valor_liquido_centavos'
> & { emitida_em: string };

/** NFC-e importadas da loja, com itens e pagamentos. O XML fica compactado (deflate, sem cabeçalho). */
export class RepositorioNfce implements RepositorioNfcePorta {
  private readonly sqlBuscar: StatementSync;
  private readonly sqlInserir: StatementSync;
  private readonly sqlInserirItem: StatementSync;
  private readonly sqlInserirPagamento: StatementSync;
  private readonly sqlMarcarCancelada: StatementSync;
  private readonly sqlItensVendidos: StatementSync;
  private readonly sqlListar: StatementSync;
  private readonly sqlDetalhar: StatementSync;
  private readonly sqlItens: StatementSync;
  private readonly sqlPagamentos: StatementSync;
  private readonly sqlUltimaVenda: StatementSync;
  private readonly sqlQuantidadeVendida: StatementSync;
  private readonly sqlValoresDasNotas: StatementSync;
  private readonly sqlContarForaDaLista: StatementSync;

  constructor(banco: Banco) {
    this.sqlBuscar = banco.prepare('SELECT loja_id, situacao FROM nfce WHERE chave = ?');
    this.sqlInserir = banco.prepare(`
      INSERT INTO nfce
        (chave, loja_id, numero, serie, emitida_em, tipo_emissao, situacao, protocolo, autorizada_em, cancelada_em,
         valor_produtos_centavos, desconto_centavos, valor_total_centavos, tributos_centavos, troco_centavos,
         consumidor_identificado, xml_compactado, importacao_id)
      VALUES
        (:chave, :lojaId, :numero, :serie, :emitidaEm, :tipoEmissao, :situacao, :protocolo, :autorizadaEm, :canceladaEm,
         :valorProdutosCentavos, :descontoCentavos, :valorTotalCentavos, :tributosCentavos, :trocoCentavos,
         :consumidorIdentificado, :xmlCompactado, :importacaoId)`);
    this.sqlInserirItem = banco.prepare(`
      INSERT INTO itens_nfce
        (chave, numero_item, produto_id, codigo, ean, descricao, ncm, cfop, unidade, quantidade_milesimos,
         preco_unitario_centavos, valor_bruto_centavos, desconto_centavos, outros_centavos, valor_liquido_centavos)
      VALUES
        (:chave, :numeroItem, :produtoId, :codigo, :ean, :descricao, :ncm, :cfop, :unidade, :quantidadeMilesimos,
         :precoUnitarioCentavos, :valorBrutoCentavos, :descontoCentavos, :outrosCentavos, :valorLiquidoCentavos)`);
    this.sqlInserirPagamento = banco.prepare(
      'INSERT INTO pagamentos_nfce (chave, ordem, forma, valor_centavos) VALUES (?, ?, ?, ?)',
    );
    this.sqlMarcarCancelada = banco.prepare("UPDATE nfce SET situacao = 'cancelada', cancelada_em = ? WHERE chave = ?");
    this.sqlItensVendidos = banco.prepare(
      'SELECT produto_id, quantidade_milesimos FROM itens_nfce WHERE chave = ? ORDER BY numero_item',
    );
    // Intervalo opcional com SQL fixo: parâmetro NULL desliga o limite.
    this.sqlListar = banco.prepare(`
      SELECT n.chave, n.numero, n.serie, n.emitida_em, n.tipo_emissao, n.situacao, n.valor_total_centavos,
             n.consumidor_identificado, (SELECT count(*) FROM itens_nfce i WHERE i.chave = n.chave) AS itens
      FROM nfce n
      WHERE n.loja_id = :lojaId
        AND (:de IS NULL OR n.emitida_em >= :de)
        AND (:ate IS NULL OR n.emitida_em < :ate)
      ORDER BY n.emitida_em DESC, n.serie DESC, n.numero DESC
      LIMIT :limite OFFSET :deslocamento`);
    this.sqlDetalhar = banco.prepare(`
      SELECT chave, loja_id, numero, serie, emitida_em, tipo_emissao, situacao, protocolo, autorizada_em, cancelada_em,
             valor_produtos_centavos, desconto_centavos, valor_total_centavos, tributos_centavos, troco_centavos,
             consumidor_identificado
      FROM nfce WHERE chave = ?`);
    this.sqlItens = banco.prepare('SELECT * FROM itens_nfce WHERE chave = ? ORDER BY numero_item');
    this.sqlPagamentos = banco.prepare(
      'SELECT forma, valor_centavos FROM pagamentos_nfce WHERE chave = ? ORDER BY ordem',
    );
    this.sqlUltimaVenda = banco.prepare(`
      SELECT i.preco_unitario_centavos, i.quantidade_milesimos, i.valor_bruto_centavos, i.desconto_centavos,
             i.valor_liquido_centavos, n.emitida_em
      FROM itens_nfce i JOIN nfce n ON n.chave = i.chave
      WHERE i.produto_id = :produtoId AND n.loja_id = :lojaId AND n.situacao = 'autorizada'
      ORDER BY n.emitida_em DESC, n.serie DESC, n.numero DESC, i.numero_item DESC
      LIMIT 1`);
    this.sqlQuantidadeVendida = banco.prepare(`
      SELECT coalesce(sum(i.quantidade_milesimos), 0) AS total
      FROM itens_nfce i JOIN nfce n ON n.chave = i.chave
      WHERE i.produto_id = :produtoId AND n.loja_id = :lojaId AND n.situacao = 'autorizada' AND n.emitida_em >= :desde`);
    // As chaves chegam como um único parâmetro JSON (lista de tamanho variável sem montar SQL).
    this.sqlValoresDasNotas = banco.prepare(`
      SELECT chave, valor_total_centavos FROM nfce
      WHERE loja_id = :lojaId AND chave IN (SELECT value FROM json_each(:chaves))`);
    this.sqlContarForaDaLista = banco.prepare(`
      SELECT count(*) AS total FROM nfce
      WHERE loja_id = :lojaId AND emitida_em >= :de AND emitida_em < :ate
        AND chave NOT IN (SELECT value FROM json_each(:chaves))`);
  }

  valoresDasNotas(lojaId: number, chaves: readonly string[]): { chave: string; valorTotalCentavos: number }[] {
    const linhas = this.sqlValoresDasNotas.all({ lojaId, chaves: JSON.stringify(chaves) }) as unknown as {
      chave: string;
      valor_total_centavos: number;
    }[];
    return linhas.map((linha) => ({ chave: linha.chave, valorTotalCentavos: linha.valor_total_centavos }));
  }

  contarForaDaLista(lojaId: number, intervalo: { de: string; ate: string }, chaves: readonly string[]): number {
    const { de, ate } = intervalo;
    const linha = this.sqlContarForaDaLista.get({ lojaId, de, ate, chaves: JSON.stringify(chaves) }) as unknown as {
      total: number;
    };
    return linha.total;
  }

  ultimaVenda(lojaId: number, produtoId: number): UltimaVendaNfce | undefined {
    const linha = this.sqlUltimaVenda.get({ lojaId, produtoId }) as unknown as LinhaUltimaVenda | undefined;
    return (
      linha && {
        precoUnitarioCentavos: linha.preco_unitario_centavos,
        quantidadeMilesimos: linha.quantidade_milesimos,
        valorBrutoCentavos: linha.valor_bruto_centavos,
        descontoCentavos: linha.desconto_centavos,
        valorLiquidoCentavos: linha.valor_liquido_centavos,
        emitidaEm: linha.emitida_em,
      }
    );
  }

  quantidadeVendida(lojaId: number, produtoId: number, desde: string): number {
    return (this.sqlQuantidadeVendida.get({ lojaId, produtoId, desde }) as unknown as { total: number }).total;
  }

  buscar(chave: string): NfceGravada | undefined {
    const linha = this.sqlBuscar.get(chave) as unknown as { loja_id: number; situacao: SituacaoNfce } | undefined;
    return linha && { lojaId: linha.loja_id, situacao: linha.situacao };
  }

  inserir(nova: NovaNfce): void {
    this.sqlInserir.run({
      chave: nova.chave,
      lojaId: nova.lojaId,
      numero: nova.numero,
      serie: nova.serie,
      emitidaEm: nova.emitidaEm,
      tipoEmissao: nova.tipoEmissao,
      situacao: nova.situacao,
      protocolo: nova.protocolo,
      autorizadaEm: nova.autorizadaEm,
      canceladaEm: nova.canceladaEm,
      valorProdutosCentavos: nova.valorProdutosCentavos,
      descontoCentavos: nova.descontoCentavos,
      valorTotalCentavos: nova.valorTotalCentavos,
      tributosCentavos: nova.tributosCentavos,
      trocoCentavos: nova.trocoCentavos,
      consumidorIdentificado: nova.consumidorIdentificado ? 1 : 0,
      xmlCompactado: deflateRawSync(Buffer.from(nova.xml, 'utf8')),
      importacaoId: nova.importacaoId,
    });
    for (const item of nova.itens) {
      this.sqlInserirItem.run({
        chave: nova.chave,
        numeroItem: item.numero,
        produtoId: item.produtoId,
        codigo: item.codigo,
        ean: item.ean,
        descricao: item.descricao,
        ncm: item.ncm,
        cfop: item.cfop,
        unidade: item.unidade,
        quantidadeMilesimos: item.quantidadeMilesimos,
        precoUnitarioCentavos: item.precoUnitarioCentavos,
        valorBrutoCentavos: item.valorBrutoCentavos,
        descontoCentavos: item.descontoCentavos,
        outrosCentavos: item.outrosCentavos,
        valorLiquidoCentavos: item.valorLiquidoCentavos,
      });
    }
    nova.pagamentos.forEach((pagamento, indice) => {
      this.sqlInserirPagamento.run(nova.chave, indice + 1, pagamento.forma, pagamento.valorCentavos);
    });
  }

  marcarCancelada(chave: string, canceladaEm: string): void {
    this.sqlMarcarCancelada.run(canceladaEm, chave);
  }

  itensVendidos(chave: string): ItemVendido[] {
    const linhas = this.sqlItensVendidos.all(chave) as unknown as { produto_id: number; quantidade_milesimos: number }[];
    return linhas.map((linha) => ({ produtoId: linha.produto_id, quantidadeMilesimos: linha.quantidade_milesimos }));
  }

  listar(
    lojaId: number,
    filtro: { de: string | null; ate: string | null; limite: number; deslocamento: number },
  ): ResumoNfce[] {
    const linhas = this.sqlListar.all({ lojaId, ...filtro }) as unknown as LinhaResumo[];
    return linhas.map((linha) => ({
      chave: linha.chave,
      numero: linha.numero,
      serie: linha.serie,
      emitidaEm: linha.emitida_em,
      tipoEmissao: linha.tipo_emissao,
      situacao: linha.situacao,
      valorTotalCentavos: linha.valor_total_centavos,
      itens: linha.itens,
      consumidorIdentificado: linha.consumidor_identificado === 1,
    }));
  }

  detalhar(chave: string): NfceDetalhada | undefined {
    const linha = this.sqlDetalhar.get(chave) as unknown as LinhaNfce | undefined;
    if (!linha) return undefined;
    const itens = (this.sqlItens.all(chave) as unknown as LinhaItem[]).map(paraItem);
    const pagamentos = (this.sqlPagamentos.all(chave) as unknown as { forma: string; valor_centavos: number }[]).map(
      (pagamento): PagamentoNfce => ({ forma: pagamento.forma, valorCentavos: pagamento.valor_centavos }),
    );
    return {
      chave: linha.chave,
      lojaId: linha.loja_id,
      numero: linha.numero,
      serie: linha.serie,
      emitidaEm: linha.emitida_em,
      tipoEmissao: linha.tipo_emissao,
      situacao: linha.situacao,
      protocolo: linha.protocolo,
      autorizadaEm: linha.autorizada_em,
      canceladaEm: linha.cancelada_em,
      valorProdutosCentavos: linha.valor_produtos_centavos,
      descontoCentavos: linha.desconto_centavos,
      valorTotalCentavos: linha.valor_total_centavos,
      tributosCentavos: linha.tributos_centavos,
      trocoCentavos: linha.troco_centavos,
      consumidorIdentificado: linha.consumidor_identificado === 1,
      itens,
      pagamentos,
    };
  }
}

function paraItem(linha: LinhaItem): ItemNfceComProduto {
  return {
    numero: linha.numero_item,
    produtoId: linha.produto_id,
    codigo: linha.codigo,
    ean: linha.ean,
    descricao: linha.descricao,
    ncm: linha.ncm,
    cfop: linha.cfop,
    unidade: linha.unidade,
    quantidadeMilesimos: linha.quantidade_milesimos,
    precoUnitarioCentavos: linha.preco_unitario_centavos,
    valorBrutoCentavos: linha.valor_bruto_centavos,
    descontoCentavos: linha.desconto_centavos,
    outrosCentavos: linha.outros_centavos,
    valorLiquidoCentavos: linha.valor_liquido_centavos,
  };
}
