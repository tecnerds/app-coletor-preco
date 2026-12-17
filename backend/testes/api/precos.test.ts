import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Banco } from '../../infraestrutura/banco.js';
import { cadastrarEEntrar, criarContextoDeTeste, JPEG_DE_TESTE } from '../auxiliares.js';

describe('GET /lojas/:id/precos', () => {
  let app: Express;
  let banco: Banco;
  let token: string;
  let lojaId: number;
  let concorrenteId: number;
  let cafeId: number;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const post = (url: string, corpo: object) => request(app).post(url).set(auth()).send(corpo);
  const buscar = (busca: string, loja = lojaId) => request(app).get(`/lojas/${loja}/precos`).query({ busca }).set(auth());
  const nomes = (resposta: request.Response) => resposta.body.map((item: { produto: { nome: string } }) => item.produto.nome);

  // Produto sem EAN, ligado à loja pelo código interno (como vêm da importação do cadastro).
  function produtoSemEan(nome: string, codigos: Array<[loja: number, codigo: string]> = []): number {
    const { id } = banco.prepare('INSERT INTO produtos (nome, unidade) VALUES (?, ?) RETURNING id').get(nome, 'UN') as {
      id: number;
    };
    for (const [loja, codigo] of codigos) {
      banco.prepare('INSERT INTO codigos_produto_loja (loja_id, codigo, produto_id) VALUES (?, ?, ?)').run(loja, codigo, id);
    }
    return id;
  }

  beforeEach(async () => {
    ({ app, banco } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
    lojaId = (await post('/lojas', { nome: 'Supermercado Vanusa', propria: true })).body.id;
    concorrenteId = (await post('/lojas', { nome: 'Concorrente' })).body.id;
    cafeId = (await post('/produtos', { ean: '7891000100103', nome: 'CAFÉ PILÃO 500G', unidade: 'UN' })).body.id;
  });

  it('responde 401 sem token e 404 para loja inexistente', async () => {
    expect((await request(app).get(`/lojas/${lojaId}/precos`).query({ busca: 'cafe' })).status).toBe(401);
    expect((await buscar('cafe', 999)).status).toBe(404);
  });

  it('busca vazia devolve lista vazia', async () => {
    expect((await buscar('')).body).toEqual([]);
    expect((await buscar('   ')).body).toEqual([]);
    expect((await request(app).get(`/lojas/${lojaId}/precos`).set(auth())).body).toEqual([]);
  });

  it('busca pelo nome com várias palavras, sem diferenciar maiúsculas nem acentos', async () => {
    expect(nomes(await buscar('cafe pilao'))).toEqual(['CAFÉ PILÃO 500G']);
    expect(nomes(await buscar('PILÃO'))).toEqual(['CAFÉ PILÃO 500G']);
    expect(nomes(await buscar('500g café'))).toEqual(['CAFÉ PILÃO 500G']);
    expect(nomes(await buscar('cafe 1kg'))).toEqual([]);
  });

  it('traz o último preço desta loja, ignorando coletas antigas e outras lojas', async () => {
    await post('/coletas', { produtoId: cafeId, lojaId, preco: '10,00', coletadoEm: '2026-12-01T10:00:00.000Z' });
    await post('/coletas', { produtoId: cafeId, lojaId, preco: '9,50', emPromocao: true, coletadoEm: '2026-12-05T10:00:00.000Z' });
    await post('/coletas', { produtoId: cafeId, lojaId: concorrenteId, preco: '8,00', coletadoEm: '2026-12-08T10:00:00.000Z' });

    const resposta = await buscar('cafe');

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual([
      {
        produto: expect.objectContaining({ id: cafeId, ean: '7891000100103', nome: 'CAFÉ PILÃO 500G', unidade: 'UN' }),
        codigo: null,
        preco: '9.50',
        emPromocao: true,
        coletadoEm: '2026-12-05T10:00:00.000Z',
        imagem: null,
      },
    ]);
  });

  it('traz o endereço da imagem do produto, quando houver', async () => {
    const semFotoId = produtoSemEan('CAFE PIMPINELA 250G', [[lojaId, '000003']]);
    // A foto do café vem da identificação pela câmera, confirmada com o código de barras.
    const identificacao = await request(app)
      .post(`/lojas/${lojaId}/identificacoes?produtoId=${cafeId}`)
      .set(auth())
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from(JPEG_DE_TESTE));
    await post(`/identificacoes/${identificacao.body.id}/imagem`, {});
    await post(`/identificacoes/${identificacao.body.id}/confirmar`, { produtoId: cafeId, ean: '7891000100103' });

    const resposta = await buscar('cafe');

    expect(resposta.body).toEqual([
      // "CAFE PIMPINELA" vem antes de "CAFÉ PILÃO" na ordem alfabética.
      expect.objectContaining({ produto: expect.objectContaining({ id: semFotoId }), imagem: null }),
      expect.objectContaining({ produto: expect.objectContaining({ id: cafeId }), imagem: expect.stringMatching(/^\/imagens\/.+\.jpg$/) }),
    ]);
  });

  it('produto sem coleta nesta loja vem sem preço', async () => {
    await post('/coletas', { produtoId: cafeId, lojaId: concorrenteId, preco: '8,00' });

    expect((await buscar('cafe')).body).toEqual([
      expect.objectContaining({ preco: null, emPromocao: false, coletadoEm: null }),
    ]);
  });

  it('busca pelo código desta loja, com ou sem zeros à esquerda, e pelo EAN exato', async () => {
    produtoSemEan('COCA COLA ZERO PET 2L', [[lojaId, '002482']]);
    produtoSemEan('GUARANA 2L', [[concorrenteId, '777777']]);

    expect((await buscar('2482')).body).toEqual([
      expect.objectContaining({ produto: expect.objectContaining({ nome: 'COCA COLA ZERO PET 2L', ean: null }), codigo: '002482' }),
    ]);
    expect(nomes(await buscar('002482'))).toEqual(['COCA COLA ZERO PET 2L']);
    expect(nomes(await buscar('777777'))).toEqual([]);
    expect(nomes(await buscar('7891000100103'))).toEqual(['CAFÉ PILÃO 500G']);
  });

  it('ordena: código ou EAN exato, depois nomes que começam pelo termo, depois os demais', async () => {
    produtoSemEan('COCA COLA ZERO PET 2L', [[lojaId, '002482']]);
    produtoSemEan('COCA COLA PET 2L', [[lojaId, '002480']]);
    produtoSemEan('BISCOITO COCADA 100G', [[lojaId, '000010']]);
    produtoSemEan('PANO 2480 MULTIUSO', [[lojaId, '000011']]);

    expect(nomes(await buscar('coca'))).toEqual(['COCA COLA PET 2L', 'COCA COLA ZERO PET 2L', 'BISCOITO COCADA 100G']);
    expect(nomes(await buscar('2480'))).toEqual(['COCA COLA PET 2L', 'PANO 2480 MULTIUSO']);
  });

  it('devolve no máximo 50 produtos', async () => {
    for (let numero = 1; numero <= 60; numero++) produtoSemEan(`PRODUTO ${numero}`);

    expect((await buscar('produto')).body).toHaveLength(50);
  });

  it('entende as abreviações do ERP, e quem começa pela palavra buscada vem primeiro', async () => {
    const criar = async (ean: string, nome: string) =>
      request(app).post('/produtos').set(auth()).send({ ean, nome }).expect(201);
    await criar('7896005800010', 'M.TODESCHINI ESPAGUETE 5 1KG');
    await criar('7896005800027', 'ARROZ COM MACARRAO 500G');
    await criar('7896005800034', 'MAC. PARAFUSO OVOS 500G');

    expect(nomes(await buscar('macarrao todeschini'))).toEqual(['M.TODESCHINI ESPAGUETE 5 1KG']);
    expect(nomes(await buscar('macarrão'))).toEqual([
      'M.TODESCHINI ESPAGUETE 5 1KG',
      'MAC. PARAFUSO OVOS 500G',
      'ARROZ COM MACARRAO 500G',
    ]);
    expect(nomes(await buscar('mac. parafuso'))).toEqual(['MAC. PARAFUSO OVOS 500G']);
  });
});
