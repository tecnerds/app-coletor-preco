import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../service/erros.js';
import type { ArquivoXml } from '../../service/nfce.js';
import { criarContextoDeTeste } from '../auxiliares.js';
import { chaveDe, CNPJ_LOJA, CNPJ_OUTRO, xmlCancelamento, xmlNfce } from '../fixtures/nfce.js';
import { relatorioDoGerenciador } from '../fixtures/relatorio-xml.js';

async function prepararLoja(opcoes: Parameters<typeof criarContextoDeTeste>[0] = {}) {
  const contexto = criarContextoDeTeste(opcoes);
  const { servicos, banco } = contexto;
  const usuario = await servicos.autenticacao.cadastrar({
    nome: 'Dono',
    email: 'dono@exemplo.com',
    senha: 'senha-segura-123',
  });
  const loja = servicos.lojas.criar({ nome: 'Mercado Exemplo', propria: true });
  // Cadastro como veio do CSV do ERP: produtos ligados pelo PLU, quase todos sem EAN.
  servicos.importacoes.importar(
    loja.id,
    {
      origem: 'cadastro.csv',
      vendas: [],
      produtos: [
        { codigo: '000001', ean: null, nome: 'AMACIANTE EXEMPLO 1L' },
        { codigo: '000003', ean: null, nome: 'CAFE EXEMPLO 250G' },
        { codigo: '000004', ean: null, nome: 'BISCOITO EXEMPLO' },
        { codigo: '000005', ean: null, nome: 'ARROZ EXEMPLO 5KG' },
        { codigo: '000006', ean: '7891234000019', nome: 'ARROZ EXEMPLO 5KG CAMERA' },
      ],
    },
    usuario.id,
  );
  // Código de barras como o Excel deixou no CSV (notação científica).
  servicos.importacoes.completarComErp(
    loja.id,
    [
      { codigo: '000001', categoria: null, subcategoria: null, codigoBarrasErp: '7,89100E+12' },
      { codigo: '000004', categoria: null, subcategoria: null, codigoBarrasErp: '7,89999E+12' },
    ],
    true,
  );
  const idDoCodigo = (codigo: string): number => {
    const linha = banco
      .prepare('SELECT produto_id AS id FROM codigos_produto_loja WHERE loja_id = ? AND codigo = ?')
      .get(loja.id, codigo) as { id: number } | undefined;
    if (!linha) throw new Error(`O código ${codigo} não está ligado a nenhum produto`);
    return linha.id;
  };
  const contar = (tabela: string) => (banco.prepare(`SELECT count(*) AS n FROM ${tabela}`).get() as { n: number }).n;
  return { ...contexto, usuario, loja, idDoCodigo, contar };
}

const AMACIANTE = { cProd: '000001', cEAN: '7891000100103', xProd: 'AMACIANTE EXEMPLO 1L', NCM: '38099190' };
const CAFE = { cProd: '000003', xProd: 'CAFE EXEMPLO 250G', NCM: '09012100' };

const NOTA_101: ArquivoXml = {
  nome: 'Autorizados/n101.xml',
  conteudo: xmlNfce({
    numero: 101,
    dhEmi: '2026-11-01T09:17:16-03:00',
    itens: [
      { ...AMACIANTE, qCom: '1.0000', vUnCom: '14.6900000000', vProd: '14.69' },
      { ...CAFE, qCom: '2.0000', vUnCom: '14.9500000000', vProd: '29.90', vDesc: '3.00' },
      { cProd: '000050', xProd: 'QUEIJO MUSSARELA KG', uCom: 'KG', NCM: '04061010', qCom: '0.5350', vUnCom: '29.9000000000', vProd: '16.00' },
    ],
  }),
};
// 22h30 em São Paulo já é dia 02 em UTC: o preço ainda conta como o último do dia 01.
const NOTA_102: ArquivoXml = {
  nome: 'Autorizados/n102.xml',
  conteudo: xmlNfce({
    numero: 102,
    dhEmi: '2026-11-01T22:30:00-03:00',
    consumidor: { cpf: '12345678909', nome: 'CONSUMIDOR TESTE' },
    pagamentos: [{ tPag: '17', vPag: '13.99' }],
    itens: [{ ...AMACIANTE, qCom: '1.0000', vUnCom: '13.99', vProd: '13.99' }],
  }),
};
const NOTA_104: ArquivoXml = {
  nome: 'Autorizados/n104.xml',
  conteudo: xmlNfce({
    numero: 104,
    dhEmi: '2026-11-02T10:00:00-03:00',
    itens: [{ ...AMACIANTE, qCom: '2.0000', vUnCom: '13.99', vProd: '27.98' }],
  }),
};
const CONTINGENCIA_7: ArquivoXml = {
  nome: 'Contingencia/c7.xml',
  conteudo: xmlNfce({
    numero: 7,
    serie: 901,
    tipoEmissao: 9,
    cStat: '150',
    dhEmi: '2026-11-02T08:00:00-03:00',
    itens: [{ ...CAFE, qCom: '1.0000', vUnCom: '14.95', vProd: '14.95' }],
  }),
};
const LOTE = [NOTA_101, NOTA_102, NOTA_104, CONTINGENCIA_7];

const NOTA_103: ArquivoXml = {
  nome: 'n103.xml',
  conteudo: xmlNfce({
    numero: 103,
    dhEmi: '2026-11-01T10:00:00-03:00',
    itens: [{ cProd: '000005', xProd: 'ARROZ EXEMPLO 5KG', qCom: '1.0000', vUnCom: '25.90', vProd: '25.90' }],
  }),
};
const CANCELAMENTO_103: ArquivoXml = {
  nome: 'Cancelados/cancelamento-103.xml',
  conteudo: xmlCancelamento({ chave: chaveDe({ numero: 103 }), dhEvento: '2026-11-01T10:05:00-03:00' }),
};

function notaCom(numero: number, item: Parameters<typeof xmlNfce>[0]['itens'][number], cnpj = CNPJ_LOJA): ArquivoXml {
  return { nome: `n${numero}.xml`, conteudo: xmlNfce({ numero, cnpj, dhEmi: '2026-11-03T09:00:00-03:00', itens: [item] }) };
}

describe('importação de NFC-e: prévia', () => {
  it('resume o lote sem gravar nada', async () => {
    const { servicos, loja, idDoCodigo, contar, banco } = await prepararLoja();

    const previa = servicos.nfce.previa(loja.id, LOTE);

    expect(previa).toMatchObject({
      cnpjEmitente: CNPJ_LOJA,
      cnpjNovoNaLoja: true,
      notas: { novas: 4, canceladas: 0, jaImportadas: 0, cancelamentosDeImportadas: 0 },
      periodo: { inicio: '2026-11-01', fim: '2026-11-02' },
      valorTotalCentavos: 5759 + 1399 + 2798 + 1495,
      itens: 6,
      produtos: { existentes: 2, novos: 1 },
      ncmsPreenchidos: 2,
      divergencias: [],
      numerosFaltando: [{ serie: 1, de: 103, ate: 103 }],
      ignorados: [],
      avisos: [],
    });
    expect(previa.eansRecuperados).toEqual([
      { produtoId: idDoCodigo('000001'), codigo: '000001', nome: 'AMACIANTE EXEMPLO 1L', ean: '7891000100103' },
    ]);
    expect(contar('nfce')).toBe(0);
    expect(contar('movimentos_estoque')).toBe(0);
    expect(banco.prepare('SELECT cnpj FROM lojas WHERE id = ?').get(loja.id)).toEqual({ cnpj: null });
  });

  it('lista os arquivos ignorados com o motivo e os avisos de arredondamento com o arquivo', async () => {
    const { servicos, loja } = await prepararLoja();
    const nfe: ArquivoXml = {
      nome: 'nfe-55.xml',
      conteudo: xmlNfce({ numero: 900, modelo: '55', dhEmi: '2026-11-01T09:00:00-03:00', itens: [{ ...CAFE, qCom: '1', vUnCom: '14.95', vProd: '14.95' }] }),
    };
    const pao = notaCom(105, { cProd: '000007', xProd: 'PAO FRANCES', qCom: '3.0000', vUnCom: '3.3333333333', vProd: '10.00' });

    const previa = servicos.nfce.previa(loja.id, [nfe, pao]);

    expect(previa.ignorados).toEqual([{ arquivo: 'nfe-55.xml', motivo: expect.stringContaining('modelo 55') }]);
    expect(previa.avisos).toEqual([{ arquivo: 'n105.xml', mensagem: expect.stringContaining('item 1') }]);
  });

  it('só funciona em loja própria que existe', async () => {
    const { servicos } = await prepararLoja();
    const concorrente = servicos.lojas.criar({ nome: 'Concorrente' });

    expect(() => servicos.nfce.previa(concorrente.id, LOTE)).toThrow(ErroValidacao);
    expect(() => servicos.nfce.previa(9999, LOTE)).toThrow(ErroNaoEncontrado);
  });
});

describe('importação de NFC-e: gravação', () => {
  it('grava notas, itens e pagamentos, o CNPJ na loja e o XML sem o consumidor', async () => {
    const { servicos, loja, usuario, contar, banco } = await prepararLoja();

    const resultado = servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(resultado).toEqual({
      importacaoId: expect.any(Number),
      notas: 4,
      canceladas: 0,
      cancelamentos: 0,
      produtosCriados: 1,
      movimentos: 6,
      coletas: 4,
      eansRecuperados: 1,
      ncmsPreenchidos: 2,
    });
    expect(contar('nfce')).toBe(4);
    expect(contar('itens_nfce')).toBe(6);
    expect(banco.prepare('SELECT cnpj FROM lojas WHERE id = ?').get(loja.id)).toEqual({ cnpj: CNPJ_LOJA });
    expect(
      banco.prepare('SELECT forma, valor_centavos FROM pagamentos_nfce WHERE chave = ?').all(chaveDe({ numero: 102 })),
    ).toEqual([{ forma: '17', valor_centavos: 1399 }]);

    const { xml_compactado: compactado, consumidor_identificado: identificado } = banco
      .prepare('SELECT xml_compactado, consumidor_identificado FROM nfce WHERE chave = ?')
      .get(chaveDe({ numero: 102 })) as { xml_compactado: Uint8Array; consumidor_identificado: number };
    const xml = inflateRawSync(compactado).toString('utf8');
    expect(identificado).toBe(1);
    expect(xml).toContain(chaveDe({ numero: 102 }));
    expect(xml).not.toContain('12345678909');
  });

  it('importar a mesma pasta de novo não muda nada', async () => {
    const { servicos, loja, usuario, contar } = await prepararLoja();
    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(servicos.nfce.previa(loja.id, LOTE).notas).toMatchObject({ novas: 0, jaImportadas: 4 });
    expect(servicos.nfce.importar(loja.id, LOTE, usuario.id)).toMatchObject({ importacaoId: null, notas: 0, movimentos: 0 });
    expect(contar('nfce')).toBe(4);
    expect(contar('movimentos_estoque')).toBe(6);
  });

  it('lança a venda de cada item no estoque, com a chave da nota como documento', async () => {
    const { servicos, loja, usuario, idDoCodigo, banco } = await prepararLoja();

    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(
      banco
        .prepare("SELECT quantidade_milesimos, documento, data FROM movimentos_estoque WHERE produto_id = ? AND tipo = 'venda' ORDER BY data")
        .all(idDoCodigo('000001')),
    ).toEqual([
      { quantidade_milesimos: -1000, documento: chaveDe({ numero: 101 }), data: '2026-11-01T12:17:16.000Z' },
      { quantidade_milesimos: -1000, documento: chaveDe({ numero: 102 }), data: '2026-11-02T01:30:00.000Z' },
      { quantidade_milesimos: -2000, documento: chaveDe({ numero: 104 }), data: '2026-11-02T13:00:00.000Z' },
    ]);
  });

  it('o último preço pago de cada dia vira o preço do caixa; desconto marca promoção; preço repetido não grava', async () => {
    const { servicos, loja, usuario, idDoCodigo, banco } = await prepararLoja();

    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    const coletas = (codigo: string) =>
      banco
        .prepare('SELECT preco_centavos, em_promocao, coletado_em, origem FROM coletas_preco WHERE produto_id = ? ORDER BY coletado_em')
        .all(idDoCodigo(codigo));
    // Amaciante: R$ 14,69 de manhã e R$ 13,99 à noite do dia 01; no dia 02 continuou R$ 13,99.
    expect(coletas('000001')).toEqual([
      { preco_centavos: 1399, em_promocao: 0, coletado_em: '2026-11-02T01:30:00.000Z', origem: 'nfce' },
    ]);
    // Café: 2 por R$ 29,90 com R$ 3,00 de desconto (R$ 13,45 cada); no dia 02, R$ 14,95 sem desconto.
    expect(coletas('000003')).toEqual([
      { preco_centavos: 1345, em_promocao: 1, coletado_em: '2026-11-01T12:17:16.000Z', origem: 'nfce' },
      { preco_centavos: 1495, em_promocao: 0, coletado_em: '2026-11-02T11:00:00.000Z', origem: 'nfce' },
    ]);
    // Queijo na balança: 0,535 kg × R$ 29,90 arredonda para R$ 16,00, mas o quilo continua R$ 29,90 (e não R$ 29,91).
    expect(coletas('000050')).toEqual([
      { preco_centavos: 2990, em_promocao: 0, coletado_em: '2026-11-01T12:17:16.000Z', origem: 'nfce' },
    ]);
  });

  it('coleta excluída não conta como preço anterior: o preço do caixa é gravado mesmo sendo igual ao dela', async () => {
    const { servicos, loja, usuario, idDoCodigo, banco } = await prepararLoja();
    const amaciante = idDoCodigo('000001');
    const coleta = servicos.coletas.registrar(
      { produtoId: amaciante, lojaId: loja.id, preco: '13,99', coletadoEm: '2026-10-30T10:00:00.000Z', confirmado: true },
      usuario.id,
    );
    servicos.coletas.excluir(coleta.id, usuario);

    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(
      banco.prepare("SELECT preco_centavos FROM coletas_preco WHERE produto_id = ? AND origem = 'nfce'").all(amaciante),
    ).toEqual([{ preco_centavos: 1399 }]);
  });

  it('devolve o EAN que o Excel estragou e preenche o NCM, registrando de qual nota veio', async () => {
    const { servicos, loja, usuario, idDoCodigo, banco } = await prepararLoja();

    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(servicos.produtos.buscarCadastro(idDoCodigo('000001'))).toMatchObject({
      ean: '7891000100103',
      ncm: '38099190',
      codigoBarrasErp: '7,89100E+12',
    });
    expect(
      banco
        .prepare('SELECT campo, valor_anterior, valor_novo, origem, nfce_chave FROM alteracoes_produto WHERE produto_id = ? ORDER BY campo')
        .all(idDoCodigo('000001')),
    ).toEqual([
      { campo: 'ean', valor_anterior: null, valor_novo: '7891000100103', origem: 'nfce', nfce_chave: chaveDe({ numero: 101 }) },
      { campo: 'ncm', valor_anterior: null, valor_novo: '38099190', origem: 'nfce', nfce_chave: chaveDe({ numero: 101 }) },
    ]);
  });

  it('cria o produto do código que a loja ainda não tem e liga o código a ele', async () => {
    const { servicos, loja, usuario, idDoCodigo } = await prepararLoja();

    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(servicos.produtos.buscarCadastro(idDoCodigo('000050'))).toMatchObject({
      nome: 'QUEIJO MUSSARELA KG',
      ean: null,
      unidade: 'KG',
      ncm: '04061010',
    });
  });

  it('código novo com o EAN de um produto que já existe é ligado a esse produto', async () => {
    const { servicos, loja, usuario, idDoCodigo } = await prepararLoja();

    const resultado = servicos.nfce.importar(
      loja.id,
      [notaCom(120, { cProd: '000777', cEAN: '7891234000019', xProd: 'ARROZ EXEMPLO 5KG', qCom: '1', vUnCom: '25.90', vProd: '25.90' })],
      usuario.id,
    );

    expect(resultado.produtosCriados).toBe(0);
    expect(idDoCodigo('000777')).toBe(idDoCodigo('000006'));
  });
});

describe('importação de NFC-e: divergências de EAN', () => {
  it('não grava o EAN que não confere com o código do ERP', async () => {
    const { servicos, loja, usuario, idDoCodigo } = await prepararLoja();
    const lote = [notaCom(121, { cProd: '000004', cEAN: '7896000300034', xProd: 'BISCOITO EXEMPLO', qCom: '1', vUnCom: '4.99', vProd: '4.99' })];

    expect(servicos.nfce.previa(loja.id, lote).divergencias).toEqual([
      {
        produtoId: idDoCodigo('000004'),
        codigo: '000004',
        nome: 'BISCOITO EXEMPLO',
        ean: '7896000300034',
        motivo: expect.stringContaining('não confere'),
      },
    ]);
    expect(servicos.nfce.importar(loja.id, lote, usuario.id).eansRecuperados).toBe(0);
    expect(servicos.produtos.buscarCadastro(idDoCodigo('000004'))?.ean).toBeNull();
  });

  it('aponta o EAN que já é de outro produto (provável cadastro duplicado)', async () => {
    const { servicos, loja } = await prepararLoja();
    const lote = [notaCom(122, { cProd: '000005', cEAN: '7891234000019', xProd: 'ARROZ EXEMPLO 5KG', qCom: '1', vUnCom: '25.90', vProd: '25.90' })];

    expect(servicos.nfce.previa(loja.id, lote).divergencias).toEqual([
      expect.objectContaining({ codigo: '000005', ean: '7891234000019', motivo: expect.stringContaining('já é do produto') }),
    ]);
  });

  it('aponta o EAN da nota diferente do EAN do cadastro', async () => {
    const { servicos, loja } = await prepararLoja();
    const lote = [notaCom(123, { cProd: '000006', cEAN: '7895555000055', xProd: 'ARROZ EXEMPLO 5KG', qCom: '1', vUnCom: '25.90', vProd: '25.90' })];

    expect(servicos.nfce.previa(loja.id, lote).divergencias).toEqual([
      expect.objectContaining({ codigo: '000006', ean: '7895555000055', motivo: expect.stringContaining('diferente') }),
    ]);
  });
});

describe('importação de NFC-e: cancelamentos', () => {
  it('nota cancelada no mesmo lote entra como cancelada, sem estoque e sem preço', async () => {
    const { servicos, loja, usuario, idDoCodigo, banco } = await prepararLoja();

    expect(servicos.nfce.previa(loja.id, [NOTA_103, CANCELAMENTO_103]).notas).toMatchObject({ novas: 0, canceladas: 1 });
    const resultado = servicos.nfce.importar(loja.id, [NOTA_103, CANCELAMENTO_103], usuario.id);

    expect(resultado).toMatchObject({ notas: 0, canceladas: 1, movimentos: 0, coletas: 0 });
    expect(banco.prepare('SELECT situacao, cancelada_em FROM nfce WHERE chave = ?').get(chaveDe({ numero: 103 }))).toEqual({
      situacao: 'cancelada',
      cancelada_em: '2026-11-01T13:05:00.000Z',
    });
    expect(banco.prepare('SELECT count(*) AS n FROM movimentos_estoque WHERE produto_id = ?').get(idDoCodigo('000005'))).toEqual({ n: 0 });
  });

  it('cancelamento de nota já importada marca a nota e devolve o estoque', async () => {
    const { servicos, loja, usuario, idDoCodigo, banco } = await prepararLoja();
    servicos.nfce.importar(loja.id, [NOTA_103], usuario.id);

    expect(servicos.nfce.previa(loja.id, [CANCELAMENTO_103]).notas).toMatchObject({ cancelamentosDeImportadas: 1 });
    expect(servicos.nfce.importar(loja.id, [CANCELAMENTO_103], usuario.id)).toMatchObject({ cancelamentos: 1 });

    expect(banco.prepare('SELECT situacao FROM nfce WHERE chave = ?').get(chaveDe({ numero: 103 }))).toEqual({ situacao: 'cancelada' });
    expect(
      banco
        .prepare('SELECT tipo, quantidade_milesimos, documento FROM movimentos_estoque WHERE produto_id = ? ORDER BY id')
        .all(idDoCodigo('000005')),
    ).toEqual([
      { tipo: 'venda', quantidade_milesimos: -1000, documento: chaveDe({ numero: 103 }) },
      { tipo: 'ajuste', quantidade_milesimos: 1000, documento: `Cancelamento ${chaveDe({ numero: 103 })}` },
    ]);
    // De novo, nada muda.
    expect(servicos.nfce.importar(loja.id, [CANCELAMENTO_103], usuario.id)).toMatchObject({ importacaoId: null, cancelamentos: 0 });
  });

  it('ignora o cancelamento de uma nota que não foi importada', async () => {
    const { servicos, loja } = await prepararLoja();

    expect(servicos.nfce.previa(loja.id, [CANCELAMENTO_103]).ignorados).toEqual([
      { arquivo: 'Cancelados/cancelamento-103.xml', motivo: expect.stringContaining('não foi importada') },
    ]);
  });
});

describe('importação de NFC-e: emitente', () => {
  it('ignora nota de outro CNPJ quando a loja já tem CNPJ', async () => {
    const { servicos, loja, usuario } = await prepararLoja();
    servicos.nfce.importar(loja.id, [NOTA_101], usuario.id);
    const deOutro = notaCom(55, { ...CAFE, qCom: '1', vUnCom: '14.95', vProd: '14.95' }, CNPJ_OUTRO);

    expect(servicos.nfce.previa(loja.id, [deOutro])).toMatchObject({
      notas: { novas: 0 },
      ignorados: [{ arquivo: 'n55.xml', motivo: expect.stringContaining('outro CNPJ') }],
    });
  });

  it('recusa lote com notas de dois CNPJs numa loja ainda sem CNPJ', async () => {
    const { servicos, loja } = await prepararLoja();
    const deOutro = notaCom(55, { ...CAFE, qCom: '1', vUnCom: '14.95', vProd: '14.95' }, CNPJ_OUTRO);

    expect(() => servicos.nfce.previa(loja.id, [NOTA_101, deOutro])).toThrow(/mais de um CNPJ/);
  });

  it('recusa notas cujo CNPJ já é de outra loja', async () => {
    const { servicos, loja, usuario } = await prepararLoja();
    const filial = servicos.lojas.criar({ nome: 'Filial', propria: true });
    servicos.nfce.importar(filial.id, [NOTA_101], usuario.id);

    expect(() => servicos.nfce.previa(loja.id, [NOTA_104])).toThrow(ErroConflito);
  });
});

describe('importação de NFC-e: histórico', () => {
  it('cada lote aparece nas importações da loja', async () => {
    const { servicos, loja, usuario } = await prepararLoja();

    servicos.nfce.importar(loja.id, LOTE, usuario.id);

    expect(servicos.importacoes.listar(loja.id)[0]).toMatchObject({
      origem: 'NFC-e (XML): 4 notas de 01/11/2026 a 02/11/2026',
      periodoInicio: '2026-11-01',
      periodoFim: '2026-11-02',
      totalProdutos: 3,
      totalVendas: 6,
    });
  });
});

describe('caixa do produto', () => {
  // Uma semana depois do lote: a nota 101 (01/11 às 09h17 em São Paulo) já ficou fora dos últimos 7 dias.
  const UMA_SEMANA_DEPOIS = () => new Date('2026-11-08T13:00:00.000Z');
  const DIA_SEGUINTE = () => new Date('2026-11-03T15:00:00.000Z');

  it('mostra a última venda, o vendido nos últimos 7 dias e a última coleta manual da gôndola', async () => {
    const { servicos, loja, usuario, idDoCodigo } = await prepararLoja({ agora: UMA_SEMANA_DEPOIS });
    servicos.nfce.importar(loja.id, LOTE, usuario.id);
    const amaciante = idDoCodigo('000001');
    servicos.coletas.registrar(
      { produtoId: amaciante, lojaId: loja.id, preco: '13.49', coletadoEm: '2026-11-05T15:00:00.000Z' },
      usuario.id,
    );

    expect(servicos.nfce.caixa(loja.id, amaciante)).toEqual({
      // Nota 104: 2 por R$ 13,99, sem desconto.
      ultimaVenda: { precoCentavos: 1399, vendidoEm: '2026-11-02T13:00:00.000Z', emPromocao: false },
      // 1 na nota 102 e 2 na 104; a 101 é de antes dos 7 dias.
      vendidos7DiasMilesimos: 3000,
      unidade: null,
      gondola: { precoCentavos: 1349, coletadoEm: '2026-11-05T15:00:00.000Z', emPromocao: false },
      divergencia: 'caixa_acima',
    });
  });

  it('desconto na última venda marca promoção; na balança, o preço é o do quilo e a quantidade vem em quilos', async () => {
    const { servicos, loja, usuario, idDoCodigo } = await prepararLoja({ agora: DIA_SEGUINTE });
    const cafeComDesconto = notaCom(110, { ...CAFE, qCom: '2.0000', vUnCom: '14.95', vProd: '29.90', vDesc: '3.00' });
    servicos.nfce.importar(loja.id, [...LOTE, cafeComDesconto], usuario.id);

    expect(servicos.nfce.caixa(loja.id, idDoCodigo('000003'))).toMatchObject({
      ultimaVenda: { precoCentavos: 1345, vendidoEm: '2026-11-03T12:00:00.000Z', emPromocao: true },
      // 2 na nota 101, 1 na contingência e 2 na nota 110.
      vendidos7DiasMilesimos: 5000,
    });
    expect(servicos.nfce.caixa(loja.id, idDoCodigo('000050'))).toEqual({
      ultimaVenda: { precoCentavos: 2990, vendidoEm: '2026-11-01T12:17:16.000Z', emPromocao: false },
      vendidos7DiasMilesimos: 535,
      unidade: 'KG',
      gondola: null,
      divergencia: null,
    });
  });

  it('nota cancelada não é venda, e só a coleta manual conta como gôndola', async () => {
    const { servicos, loja, usuario, idDoCodigo } = await prepararLoja({ agora: DIA_SEGUINTE });
    servicos.nfce.importar(loja.id, [...LOTE, NOTA_103, CANCELAMENTO_103], usuario.id);

    // O arroz só saiu na nota 103, que foi cancelada.
    expect(servicos.nfce.caixa(loja.id, idDoCodigo('000005'))).toEqual({
      ultimaVenda: null,
      vendidos7DiasMilesimos: 0,
      unidade: null,
      gondola: null,
      divergencia: null,
    });
    // O amaciante tem coletas que vieram da NFC-e, mas nenhuma manual: não há gôndola para comparar.
    expect(servicos.nfce.caixa(loja.id, idDoCodigo('000001'))).toMatchObject({ gondola: null, divergencia: null });
  });

  it('só existe para loja própria e para produto que existem', async () => {
    const { servicos, loja, idDoCodigo } = await prepararLoja();
    const concorrente = servicos.lojas.criar({ nome: 'Concorrente' });

    expect(() => servicos.nfce.caixa(concorrente.id, idDoCodigo('000001'))).toThrow(
      new ErroValidacao('Caixa só existe para loja própria'),
    );
    expect(() => servicos.nfce.caixa(9999, idDoCodigo('000001'))).toThrow(ErroNaoEncontrado);
    expect(() => servicos.nfce.caixa(loja.id, 999_999)).toThrow(new ErroNaoEncontrado('Produto não encontrado'));
  });
});

describe('conferência com o relatório do Gerenciador de XML', () => {
  const CHAVE_CURTA = chaveDe({ numero: 16781, serie: 22 }).slice(0, 40);

  it('conta as notas da planilha já importadas, lista as que faltam e as importadas fora da planilha', async () => {
    const { servicos, loja, usuario } = await prepararLoja();
    servicos.nfce.importar(loja.id, LOTE, usuario.id);
    const planilha = relatorioDoGerenciador([
      { situacao: 'Extraido', emissao: '01/11/2026', numero: 101, serie: 1, valor: 57.59, chave: chaveDe({ numero: 101 }) },
      { situacao: 'Extraido', emissao: '01/11/2026', numero: 102, serie: 1, valor: 13.99, chave: chaveDe({ numero: 102 }) },
      { emissao: '02/11/2026', numero: 104, serie: 1, valor: 27.89, chave: chaveDe({ numero: 104 }) },
      { emissao: '02/11/2026', numero: 105, serie: 1, valor: 9.9, chave: chaveDe({ numero: 105 }) },
      { emissao: '02/11/2026', numero: 16781, serie: 22, valor: null, chave: CHAVE_CURTA },
      { emissao: '02/11/2026', numero: 5, modelo: '55', serie: 1, valor: 999, chave: chaveDe({ numero: 5, modelo: '55' }) },
    ]);

    expect(servicos.nfce.conferir(loja.id, planilha)).toEqual({
      periodo: { inicio: '2026-11-01', fim: '2026-11-02' },
      naLista: 5,
      importadas: 3,
      faltando: [
        { linha: 5, chave: chaveDe({ numero: 105 }), numero: 105, serie: 1, dia: '2026-11-02', valorTotalCentavos: 990, extraido: false },
      ],
      chavesInvalidas: [{ linha: 6, numero: 16781, serie: 22, chave: CHAVE_CURTA }],
      valoresDiferentes: [
        { linha: 4, chave: chaveDe({ numero: 104 }), numero: 104, serie: 1, naListaCentavos: 2789, importadoCentavos: 2798 },
      ],
      valorNaListaCentavos: 5759 + 1399 + 2789 + 990,
      valorImportadoNaListaCentavos: 5759 + 1399 + 2789,
      valorImportadoCentavos: 5759 + 1399 + 2798,
      somaConfere: false,
      // A nota 7 (contingência, 02/11) foi importada, mas não está na planilha.
      foraDaLista: 1,
    });
  });

  it('recusa a planilha de outro CNPJ', async () => {
    const { servicos, loja, usuario } = await prepararLoja();
    servicos.nfce.importar(loja.id, LOTE, usuario.id);
    const planilha = relatorioDoGerenciador([
      { emissao: '01/11/2026', numero: 1, serie: 1, valor: 10, chave: chaveDe({ numero: 1, cnpj: CNPJ_OUTRO }) },
    ]);

    expect(() => servicos.nfce.conferir(loja.id, planilha)).toThrow(
      new ErroValidacao('A planilha tem notas do CNPJ 44.555.666/0001-81, mas a loja é do CNPJ 11.222.333/0001-81'),
    );
  });

  it('em loja ainda sem CNPJ, toda nota com chave válida falta', async () => {
    const { servicos, loja } = await prepararLoja();
    const planilha = relatorioDoGerenciador([
      { emissao: '01/11/2026', numero: 1, serie: 1, valor: 10, chave: chaveDe({ numero: 1, cnpj: CNPJ_OUTRO }) },
    ]);

    expect(servicos.nfce.conferir(loja.id, planilha)).toMatchObject({
      naLista: 1,
      importadas: 0,
      faltando: [expect.objectContaining({ numero: 1 })],
      foraDaLista: 0,
    });
  });

  it('só funciona em loja própria, e só com a planilha do Excel 97', async () => {
    const { servicos, loja } = await prepararLoja();
    const concorrente = servicos.lojas.criar({ nome: 'Concorrente' });

    expect(() => servicos.nfce.conferir(concorrente.id, relatorioDoGerenciador([]))).toThrow(ErroValidacao);
    expect(() => servicos.nfce.conferir(loja.id, new TextEncoder().encode('codigo;valor'))).toThrow(
      'Arquivo não é uma planilha do Excel 97 (.xls)',
    );
  });
});
