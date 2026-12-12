import type { StatementSync } from 'node:sqlite';
import { deflateRawSync } from 'node:zlib';
import type { Banco } from '../infraestrutura/banco.js';
import type { ItemVendido, NfceGravada, NovaNfce, SituacaoNfce } from '../service/nfce.js';
import type { RepositorioNfcePorta } from '../service/portas/repositorios.js';

/** NFC-e importadas da loja, com itens e pagamentos. O XML fica compactado (deflate, sem cabeçalho). */
export class RepositorioNfce implements RepositorioNfcePorta {
  private readonly sqlBuscar: StatementSync;
  private readonly sqlInserir: StatementSync;
  private readonly sqlInserirItem: StatementSync;
  private readonly sqlInserirPagamento: StatementSync;
  private readonly sqlMarcarCancelada: StatementSync;
  private readonly sqlItensVendidos: StatementSync;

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
}
