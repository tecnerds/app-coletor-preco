import { gzipSync } from 'node:zlib';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';
import { chaveDe, CNPJ_LOJA, xmlNfce } from '../fixtures/nfce.js';
import { relatorioDoGerenciador } from '../fixtures/relatorio-xml.js';

const CAFE = { cProd: '3', xProd: 'CAFE EXEMPLO 250G', NCM: '09012100' };
const LOTE = {
  arquivos: [
    {
      nome: 'Autorizados/n101.xml',
      conteudo: xmlNfce({
        numero: 101,
        dhEmi: '2026-11-01T09:17:16-03:00',
        consumidor: { cpf: '12345678909', nome: 'CONSUMIDOR TESTE' },
        itens: [
          { ...CAFE, qCom: '2.0000', vUnCom: '14.95', vProd: '29.90', vDesc: '3.00' },
          { cProd: '000050', xProd: 'QUEIJO MUSSARELA KG', uCom: 'KG', NCM: '04061010', qCom: '0.5350', vUnCom: '29.90', vProd: '16.00' },
        ],
      }),
    },
    {
      nome: 'Autorizados/n102.xml',
      conteudo: xmlNfce({
        numero: 102,
        dhEmi: '2026-11-02T10:00:00-03:00',
        itens: [{ ...CAFE, qCom: '1.0000', vUnCom: '14.95', vProd: '14.95' }],
      }),
    },
  ],
};

describe('NFC-e pela API', () => {
  let app: Express;
  let token: string;
  let lojaId: number;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const get = (url: string) => request(app).get(url).set(auth());
  // Bytes como vieram: sem o serializador identidade, o supertest transformaria o Buffer em JSON.
  const enviarCompactado = (url: string, bytes: Buffer) =>
    request(app)
      .post(url)
      .set(auth())
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .serialize((dado) => dado)
      .send(bytes);
  // Como o navegador envia: o JSON do lote compactado com CompressionStream('gzip').
  const enviarGzip = (url: string, corpo: object) => enviarCompactado(url, gzipSync(JSON.stringify(corpo)));
  const enviarPlanilha = (url: string, bytes: Uint8Array) =>
    request(app)
      .post(url)
      .set(auth())
      .set('Content-Type', 'application/vnd.ms-excel')
      .serialize((dado) => dado)
      .send(Buffer.from(bytes));

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
    lojaId = (await request(app).post('/lojas').set(auth()).send({ nome: 'Própria', propria: true })).body.id;
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).post(`/lojas/${lojaId}/nfce/previa`).send(LOTE)).status).toBe(401);
    expect((await request(app).post(`/lojas/${lojaId}/nfce`).send(LOTE)).status).toBe(401);
    expect((await request(app).get(`/lojas/${lojaId}/nfce`)).status).toBe(401);
    expect((await request(app).get(`/lojas/${lojaId}/nfce/${chaveDe({ numero: 101 })}`)).status).toBe(401);
    expect((await request(app).post(`/lojas/${lojaId}/nfce/conferencia`)).status).toBe(401);
  });

  it('mostra a prévia e importa o lote enviado em gzip; reenviar não muda nada', async () => {
    const previa = await enviarGzip(`/lojas/${lojaId}/nfce/previa`, LOTE);

    expect(previa.status).toBe(200);
    expect(previa.body).toEqual({
      cnpjEmitente: CNPJ_LOJA,
      cnpjNovoNaLoja: true,
      notas: { novas: 2, canceladas: 0, jaImportadas: 0, cancelamentosDeImportadas: 0 },
      periodo: { inicio: '2026-11-01', fim: '2026-11-02' },
      valorTotal: '57.85',
      itens: 3,
      produtos: { existentes: 0, novos: 2 },
      eansRecuperados: [],
      ncmsPreenchidos: 0,
      divergencias: [],
      numerosFaltando: [],
      ignorados: [],
      avisos: [],
    });

    const importacao = await enviarGzip(`/lojas/${lojaId}/nfce`, LOTE);
    expect(importacao.status).toBe(201);
    expect(importacao.body).toEqual({
      importacaoId: expect.any(Number),
      notas: 2,
      canceladas: 0,
      cancelamentos: 0,
      produtosCriados: 2,
      movimentos: 3,
      coletas: 3,
      eansRecuperados: 0,
      ncmsPreenchidos: 0,
    });

    const reenvio = await enviarGzip(`/lojas/${lojaId}/nfce`, LOTE);
    expect(reenvio.status).toBe(200);
    expect(reenvio.body).toMatchObject({ importacaoId: null, notas: 0, movimentos: 0 });
  });

  it('aceita o lote sem compactar', async () => {
    const resposta = await request(app).post(`/lojas/${lojaId}/nfce/previa`).set(auth()).send(LOTE);

    expect(resposta.status).toBe(200);
    expect(resposta.body.notas.novas).toBe(2);
  });

  it('responde 400 para gzip corrompido e 422 para lote sem arquivos', async () => {
    const corrompido = await enviarCompactado(`/lojas/${lojaId}/nfce/previa`, Buffer.from('isto não é gzip'));

    expect(corrompido.status).toBe(400);
    expect(corrompido.body).toEqual({ erro: 'Corpo da requisição inválido' });
    expect((await enviarGzip(`/lojas/${lojaId}/nfce/previa`, { arquivos: [] })).status).toBe(422);
  });

  it('lista as notas importadas por dia e mostra a nota com itens e pagamentos, sem o XML', async () => {
    await enviarGzip(`/lojas/${lojaId}/nfce`, LOTE);

    const dia01 = await get(`/lojas/${lojaId}/nfce?inicio=2026-11-01&fim=2026-11-01`);
    expect(dia01.status).toBe(200);
    expect(dia01.body).toEqual([
      {
        chave: chaveDe({ numero: 101 }),
        numero: 101,
        serie: 1,
        emitidaEm: '2026-11-01T12:17:16.000Z',
        tipoEmissao: 1,
        situacao: 'autorizada',
        valorTotal: '42.90',
        itens: 2,
        consumidorIdentificado: true,
      },
    ]);
    const todas = await get(`/lojas/${lojaId}/nfce`);
    expect(todas.body.map((nota: { numero: number }) => nota.numero)).toEqual([102, 101]);

    const detalhe = await get(`/lojas/${lojaId}/nfce/${chaveDe({ numero: 101 })}`);
    expect(detalhe.status).toBe(200);
    expect(detalhe.body).toEqual({
      chave: chaveDe({ numero: 101 }),
      numero: 101,
      serie: 1,
      emitidaEm: '2026-11-01T12:17:16.000Z',
      tipoEmissao: 1,
      situacao: 'autorizada',
      protocolo: '333260000000101',
      autorizadaEm: '2026-11-01T12:17:16.000Z',
      canceladaEm: null,
      valorProdutos: '45.90',
      desconto: '3.00',
      valorTotal: '42.90',
      tributos: '2.00',
      troco: '0.00',
      consumidorIdentificado: true,
      itens: [
        {
          numero: 1,
          produtoId: expect.any(Number),
          codigo: '000003',
          ean: null,
          descricao: 'CAFE EXEMPLO 250G',
          ncm: '09012100',
          cfop: '5102',
          unidade: 'UN',
          quantidade: '2.000',
          precoUnitario: '14.95',
          valorBruto: '29.90',
          desconto: '3.00',
          outros: '0.00',
          valorLiquido: '26.90',
        },
        {
          numero: 2,
          produtoId: expect.any(Number),
          codigo: '000050',
          ean: null,
          descricao: 'QUEIJO MUSSARELA KG',
          ncm: '04061010',
          cfop: '5102',
          unidade: 'KG',
          quantidade: '0.535',
          precoUnitario: '29.90',
          valorBruto: '16.00',
          desconto: '0.00',
          outros: '0.00',
          valorLiquido: '16.00',
        },
      ],
      pagamentos: [{ forma: '01', valor: '42.90' }],
    });
    expect(detalhe.text).not.toContain('12345678909');
  });

  it('confere a planilha do Gerenciador de XML enviada como .xls', async () => {
    await enviarGzip(`/lojas/${lojaId}/nfce`, LOTE);
    const planilha = relatorioDoGerenciador([
      { situacao: 'Extraido', emissao: '01/11/2026', numero: 101, serie: 1, valor: 42.9, chave: chaveDe({ numero: 101 }) },
      { emissao: '02/11/2026', numero: 102, serie: 1, valor: 14.95, chave: chaveDe({ numero: 102 }) },
      { emissao: '02/11/2026', numero: 103, serie: 1, valor: 5.5, chave: chaveDe({ numero: 103 }) },
    ]);

    const resposta = await enviarPlanilha(`/lojas/${lojaId}/nfce/conferencia`, planilha);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({
      periodo: { inicio: '2026-11-01', fim: '2026-11-02' },
      naLista: 3,
      importadas: 2,
      faltando: [
        { linha: 4, chave: chaveDe({ numero: 103 }), numero: 103, serie: 1, dia: '2026-11-02', valorTotal: '5.50', extraido: false },
      ],
      chavesInvalidas: [],
      valoresDiferentes: [],
      valorNaLista: '63.35',
      valorImportadoNaLista: '57.85',
      valorImportado: '57.85',
      somaConfere: true,
      foraDaLista: 0,
    });
  });

  it('responde 422 sem a planilha no corpo e para arquivo que não é .xls', async () => {
    const semCorpo = await request(app).post(`/lojas/${lojaId}/nfce/conferencia`).set(auth());
    expect(semCorpo.status).toBe(422);

    const texto = await enviarPlanilha(`/lojas/${lojaId}/nfce/conferencia`, new TextEncoder().encode('codigo;valor'));
    expect(texto.status).toBe(422);
    expect(texto.body.erro).toBe('Arquivo não é uma planilha do Excel 97 (.xls)');
  });

  it('responde 404 para nota que não é da loja e 422 para chave ou dia inválidos', async () => {
    await enviarGzip(`/lojas/${lojaId}/nfce`, LOTE);
    const outra = (await request(app).post('/lojas').set(auth()).send({ nome: 'Outra', propria: true })).body.id;

    expect((await get(`/lojas/${outra}/nfce/${chaveDe({ numero: 101 })}`)).status).toBe(404);
    expect((await get(`/lojas/${lojaId}/nfce/${chaveDe({ numero: 999 })}`)).status).toBe(404);
    expect((await get(`/lojas/${lojaId}/nfce/123`)).status).toBe(422);
    expect((await get(`/lojas/${lojaId}/nfce?inicio=01/11/2026`)).status).toBe(422);
  });
});

describe('caixa do produto pela API', () => {
  async function prepararApi() {
    const { app } = criarContextoDeTeste({ agora: () => new Date('2026-11-03T12:00:00.000Z') });
    const token = await cadastrarEEntrar(app);
    const auth = { Authorization: `Bearer ${token}` };
    const lojaId: number = (await request(app).post('/lojas').set(auth).send({ nome: 'Própria', propria: true })).body.id;
    expect((await request(app).post(`/lojas/${lojaId}/nfce`).set(auth).send(LOTE)).status).toBe(201);
    const nota = await request(app).get(`/lojas/${lojaId}/nfce/${chaveDe({ numero: 101 })}`).set(auth);
    const queijo: number = nota.body.itens.find((item: { codigo: string }) => item.codigo === '000050').produtoId;
    return { app, auth, lojaId, queijo };
  }

  it('mostra a última venda, o vendido em 7 dias e a coleta manual da gôndola', async () => {
    const { app, auth, lojaId, queijo } = await prepararApi();
    const coleta = { produtoId: queijo, lojaId, preco: '27.90', coletadoEm: '2026-11-02T15:00:00.000Z' };
    expect((await request(app).post('/coletas').set(auth).send(coleta)).status).toBe(201);

    const resposta = await request(app).get(`/lojas/${lojaId}/produtos/${queijo}/caixa`).set(auth);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({
      ultimaVenda: { preco: '29.90', vendidoEm: '2026-11-01T12:17:16.000Z', emPromocao: false },
      vendidos7Dias: '0.535',
      unidade: 'KG',
      gondola: { preco: '27.90', coletadoEm: '2026-11-02T15:00:00.000Z', emPromocao: false },
      divergencia: 'caixa_acima',
    });
  });

  it('responde 401 sem token, 422 para id inválido ou loja que não é própria e 404 para produto inexistente', async () => {
    const { app, auth, lojaId, queijo } = await prepararApi();
    const concorrente: number = (await request(app).post('/lojas').set(auth).send({ nome: 'Concorrente' })).body.id;

    expect((await request(app).get(`/lojas/${lojaId}/produtos/${queijo}/caixa`)).status).toBe(401);
    expect((await request(app).get(`/lojas/${lojaId}/produtos/abc/caixa`).set(auth)).status).toBe(422);
    const outraLoja = await request(app).get(`/lojas/${concorrente}/produtos/${queijo}/caixa`).set(auth);
    expect(outraLoja.status).toBe(422);
    expect(outraLoja.body.erro).toBe('Caixa só existe para loja própria');
    expect((await request(app).get(`/lojas/${lojaId}/produtos/999999/caixa`).set(auth)).status).toBe(404);
  });
});
