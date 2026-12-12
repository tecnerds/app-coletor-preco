import { gzipSync } from 'node:zlib';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';
import { chaveDe, CNPJ_LOJA, xmlNfce } from '../fixtures/nfce.js';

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
  // Como o navegador envia: o JSON do lote compactado com CompressionStream('gzip').
  const enviarGzip = (url: string, corpo: object) =>
    request(app)
      .post(url)
      .set(auth())
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send(gzipSync(JSON.stringify(corpo)));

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
    const corrompido = await request(app)
      .post(`/lojas/${lojaId}/nfce/previa`)
      .set(auth())
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send(Buffer.from('isto não é gzip'));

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

  it('responde 404 para nota que não é da loja e 422 para chave ou dia inválidos', async () => {
    await enviarGzip(`/lojas/${lojaId}/nfce`, LOTE);
    const outra = (await request(app).post('/lojas').set(auth()).send({ nome: 'Outra', propria: true })).body.id;

    expect((await get(`/lojas/${outra}/nfce/${chaveDe({ numero: 101 })}`)).status).toBe(404);
    expect((await get(`/lojas/${lojaId}/nfce/${chaveDe({ numero: 999 })}`)).status).toBe(404);
    expect((await get(`/lojas/${lojaId}/nfce/123`)).status).toBe(422);
    expect((await get(`/lojas/${lojaId}/nfce?inicio=01/11/2026`)).status).toBe(422);
  });
});
