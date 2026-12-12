import { describe, expect, it } from 'vitest';
import { LeitorNfceXml } from '../../infraestrutura/nfce-xml.js';
import { chaveDe, CNPJ_LOJA, xmlCancelamento, xmlNfce } from '../fixtures/nfce.js';

const leitor = new LeitorNfceXml();
const ler = (conteudo: string) => leitor.ler({ nome: 'nota.xml', conteudo });

const NOTA_COMPLETA = xmlNfce({
  numero: 101,
  dhEmi: '2026-11-01T09:17:16-03:00',
  itens: [
    {
      cProd: '000001',
      cEAN: '7891000100103',
      xProd: 'AMACIANTE EXEMPLO 1L',
      NCM: '38099190',
      qCom: '1.0000',
      vUnCom: '14.6900000000',
      vProd: '14.69',
    },
    { cProd: '3', xProd: 'CAFE EXEMPLO 250G', NCM: '09012100', qCom: '2.0000', vUnCom: '14.9500000000', vProd: '29.90', vDesc: '3.00' },
    { cProd: '000050', xProd: 'QUEIJO MUSSARELA KG', uCom: 'KG', qCom: '0.5350', vUnCom: '29.9000000000', vProd: '16.00' },
  ],
  pagamentos: [{ tPag: '01', vPag: '60.00' }],
  troco: '2.41',
});

const UM_ITEM = [{ cProd: '000001', xProd: 'AMACIANTE EXEMPLO 1L', qCom: '1.0000', vUnCom: '14.69', vProd: '14.69' }];

describe('leitor de XML da NFC-e', () => {
  it('lê a nota autorizada: cabeçalho, itens em centavos e milésimos, totais e pagamentos', () => {
    const leitura = ler(NOTA_COMPLETA);

    expect(leitura.tipo).toBe('nota');
    if (leitura.tipo !== 'nota') return;
    expect(leitura.nota).toMatchObject({
      chave: chaveDe({ numero: 101 }),
      cnpjEmitente: CNPJ_LOJA,
      nomeEmitente: 'MERCADO EXEMPLO LTDA',
      numero: 101,
      serie: 1,
      tipoEmissao: 1,
      emitidaEm: '2026-11-01T12:17:16.000Z',
      protocolo: '333260000000101',
      autorizadaEm: '2026-11-01T12:17:16.000Z',
      valorProdutosCentavos: 6059,
      descontoCentavos: 300,
      valorTotalCentavos: 5759,
      tributosCentavos: 300,
      pagamentos: [{ forma: '01', valorCentavos: 6000 }],
      trocoCentavos: 241,
      consumidorIdentificado: false,
      avisos: [],
    });
    expect(leitura.nota.itens).toEqual([
      {
        numero: 1,
        codigo: '000001',
        ean: '7891000100103',
        descricao: 'AMACIANTE EXEMPLO 1L',
        ncm: '38099190',
        cfop: '5102',
        unidade: 'UN',
        quantidadeMilesimos: 1000,
        precoUnitarioCentavos: 1469,
        valorBrutoCentavos: 1469,
        descontoCentavos: 0,
        outrosCentavos: 0,
        valorLiquidoCentavos: 1469,
      },
      {
        numero: 2,
        codigo: '000003',
        ean: null,
        descricao: 'CAFE EXEMPLO 250G',
        ncm: '09012100',
        cfop: '5102',
        unidade: 'UN',
        quantidadeMilesimos: 2000,
        precoUnitarioCentavos: 1495,
        valorBrutoCentavos: 2990,
        descontoCentavos: 300,
        outrosCentavos: 0,
        valorLiquidoCentavos: 2690,
      },
      {
        numero: 3,
        codigo: '000050',
        ean: null,
        descricao: 'QUEIJO MUSSARELA KG',
        ncm: '21069090',
        cfop: '5102',
        unidade: 'KG',
        quantidadeMilesimos: 535,
        precoUnitarioCentavos: 2990,
        valorBrutoCentavos: 1600,
        descontoCentavos: 0,
        outrosCentavos: 0,
        valorLiquidoCentavos: 1600,
      },
    ]);
    expect(leitura.nota.xmlSemConsumidor).toBe(NOTA_COMPLETA);
  });

  it('marca o consumidor identificado e tira o CPF e o nome dele do XML que será guardado', () => {
    const xml = xmlNfce({
      numero: 102,
      dhEmi: '2026-11-01T22:30:00-03:00',
      itens: UM_ITEM,
      consumidor: { cpf: '12345678909', nome: 'CONSUMIDOR TESTE' },
    });

    const leitura = ler(xml);

    expect(leitura.tipo).toBe('nota');
    if (leitura.tipo !== 'nota') return;
    expect(leitura.nota.consumidorIdentificado).toBe(true);
    expect(xml).toContain('12345678909');
    expect(leitura.nota.xmlSemConsumidor).not.toContain('12345678909');
    expect(leitura.nota.xmlSemConsumidor).not.toContain('CONSUMIDOR TESTE');
    expect(leitura.nota.xmlSemConsumidor).toContain(chaveDe({ numero: 102 }));
  });

  it('avisa quando o preço unitário tem mais casas do que o centavo', () => {
    const leitura = ler(
      xmlNfce({
        numero: 105,
        dhEmi: '2026-11-01T10:00:00-03:00',
        itens: [{ cProd: '000007', xProd: 'PAO FRANCES', qCom: '3.0000', vUnCom: '3.3333333333', vProd: '10.00' }],
      }),
    );

    expect(leitura.tipo).toBe('nota');
    if (leitura.tipo !== 'nota') return;
    expect(leitura.nota.itens[0]).toMatchObject({ precoUnitarioCentavos: 333, valorLiquidoCentavos: 1000 });
    expect(leitura.nota.avisos).toEqual([expect.stringContaining('item 1')]);
  });

  it('aceita a nota de contingência autorizada fora de prazo (cStat 150)', () => {
    const leitura = ler(
      xmlNfce({ numero: 7, serie: 901, tipoEmissao: 9, cStat: '150', dhEmi: '2026-11-02T08:00:00-03:00', itens: UM_ITEM }),
    );

    expect(leitura).toMatchObject({ tipo: 'nota', nota: { serie: 901, numero: 7, tipoEmissao: 9 } });
  });

  it.each(['110111', '110112'])('lê o evento de cancelamento %s registrado na SEFAZ', (tpEvento) => {
    const chave = chaveDe({ numero: 103 });

    expect(ler(xmlCancelamento({ chave, tpEvento, dhEvento: '2026-11-01T10:05:00-03:00' }))).toEqual({
      tipo: 'cancelamento',
      cancelamento: { chave, protocolo: '333260000009999', canceladaEm: '2026-11-01T13:05:00.000Z' },
    });
  });

  it('aceita o cancelamento homologado fora de prazo (cStat 155)', () => {
    const chave = chaveDe({ numero: 103 });
    expect(ler(xmlCancelamento({ chave, cStat: '155', dhEvento: '2026-11-01T10:05:00-03:00' })).tipo).toBe('cancelamento');
  });

  const dhEmi = '2026-11-01T09:00:00-03:00';
  const notaNormal = xmlNfce({ numero: 110, dhEmi, itens: UM_ITEM });
  it.each([
    ['NF-e modelo 55', xmlNfce({ numero: 900, modelo: '55', dhEmi, itens: UM_ITEM }), 'modelo 55'],
    ['nota de homologação', xmlNfce({ numero: 1, ambiente: 2, dhEmi, itens: UM_ITEM }), 'homologação'],
    ['nota sem protocolo', xmlNfce({ numero: 111, semProtocolo: true, dhEmi, itens: UM_ITEM }), 'sem protocolo'],
    ['nota denegada', xmlNfce({ numero: 112, cStat: '302', dhEmi, itens: UM_ITEM }), 'não autorizada'],
    ['XML com DOCTYPE', `<?xml version="1.0"?><!DOCTYPE nfeProc [<!ENTITY x "y">]>${notaNormal.slice(38)}`, 'DOCTYPE'],
    ['arquivo maior que 1 MB', `${notaNormal}<!--${'x'.repeat(1024 * 1024)}-->`, 'maior que 1 MB'],
    ['XML quebrado', '<nfeProc><NFe>', 'XML inválido'],
    [
      'chave da nota diferente da chave do protocolo',
      notaNormal.replace(`<chNFe>${chaveDe({ numero: 110 })}</chNFe>`, `<chNFe>${chaveDe({ numero: 999 })}</chNFe>`),
      'chave',
    ],
    ['item com valor inválido', notaNormal.replace('<vProd>14.69</vProd>', '<vProd>14,69</vProd>'), 'Valor inválido'],
    [
      'evento que não é cancelamento',
      xmlCancelamento({ chave: chaveDe({ numero: 103 }), tpEvento: '110110', dhEvento: dhEmi }),
      'não é cancelamento',
    ],
    [
      'cancelamento recusado pela SEFAZ',
      xmlCancelamento({ chave: chaveDe({ numero: 103 }), cStat: '573', dhEvento: dhEmi }),
      'não foi registrado',
    ],
    ['outro documento', '<?xml version="1.0"?><procInutNFe versao="4.00"><inutNFe/></procInutNFe>', 'não é NFC-e'],
  ])('ignora %s, dizendo o motivo', (_caso, conteudo, trecho) => {
    const leitura = ler(conteudo);

    expect(leitura.tipo).toBe('ignorado');
    if (leitura.tipo !== 'ignorado') return;
    expect(leitura.motivo).toContain(trecho);
  });
});
