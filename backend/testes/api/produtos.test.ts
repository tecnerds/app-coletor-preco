import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

const EAN = '7891000100103';

describe('/produtos', () => {
  let app: Express;
  let token: string;
  const autorizacao = () => ({ Authorization: `Bearer ${token}` });
  const criar = (corpo: object) => request(app).post('/produtos').set(autorizacao()).send(corpo);

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).get('/produtos')).status).toBe(401);
    expect((await request(app).get(`/produtos/ean/${EAN}`)).status).toBe(401);
    expect((await request(app).get('/produtos/1/ultimos-precos')).status).toBe(401);
  });

  it('cria produto com 201', async () => {
    const resposta = await criar({ ean: EAN, nome: 'Leite', marca: 'Marca', unidade: '1L' });

    expect(resposta.status).toBe(201);
    expect(resposta.body).toMatchObject({ ean: EAN, nome: 'Leite', marca: 'Marca', unidade: '1L' });
  });

  it('responde 422 para EAN inválido', async () => {
    const resposta = await criar({ ean: '123', nome: 'Leite' });
    expect(resposta.status).toBe(422);
  });

  it('responde 422 com detalhes quando o EAN não é texto', async () => {
    const resposta = await criar({ ean: 7891000100103, nome: 'Leite' });

    expect(resposta.status).toBe(422);
    expect(resposta.body.detalhes).toEqual([expect.objectContaining({ campo: 'ean' })]);
  });

  it('responde 409 para EAN duplicado', async () => {
    await criar({ ean: EAN, nome: 'Leite' });
    const resposta = await criar({ ean: EAN, nome: 'Outro' });
    expect(resposta.status).toBe(409);
  });

  it('pesquisa por nome com ?busca=', async () => {
    await criar({ ean: EAN, nome: 'Leite Integral' });
    await criar({ ean: '7891000315507', nome: 'Arroz' });
    const resposta = await request(app).get('/produtos').query({ busca: 'leite' }).set(autorizacao());

    expect(resposta.status).toBe(200);
    expect(resposta.body.map((p: { nome: string }) => p.nome)).toEqual(['Leite Integral']);
  });

  it('busca por EAN (200) e responde 404 quando não existe', async () => {
    await criar({ ean: EAN, nome: 'Leite' });

    const achado = await request(app).get(`/produtos/ean/${EAN}`).set(autorizacao());
    const ausente = await request(app).get('/produtos/ean/7891000315507').set(autorizacao());

    expect(achado.status).toBe(200);
    expect(achado.body.nome).toBe('Leite');
    expect(ausente.status).toBe(404);
    expect(ausente.body).toEqual({ erro: 'Produto não encontrado' });
  });

  it('responde 422 para EAN inválido na busca por EAN', async () => {
    const resposta = await request(app).get('/produtos/ean/abc').set(autorizacao());
    expect(resposta.status).toBe(422);
  });

  it('busca por id', async () => {
    const criado = await criar({ ean: EAN, nome: 'Leite' });
    const resposta = await request(app).get(`/produtos/${criado.body.id}`).set(autorizacao());

    expect(resposta.status).toBe(200);
    expect(resposta.body.ean).toBe(EAN);
    expect((await request(app).get('/produtos/999').set(autorizacao())).status).toBe(404);
  });

  it('responde 404 em últimos preços de produto inexistente', async () => {
    const resposta = await request(app).get('/produtos/999/ultimos-precos').set(autorizacao());
    expect(resposta.status).toBe(404);
  });

  describe('GET /produtos/ean/:ean/precos (consulta de preço)', () => {
    const consultar = (ean: string) => request(app).get(`/produtos/ean/${ean}/precos`).set(autorizacao());

    it('responde 401 sem token', async () => {
      expect((await request(app).get(`/produtos/ean/${EAN}/precos`)).status).toBe(401);
    });

    it('devolve o produto e o último preço por loja, com preço em texto', async () => {
      const produto = (await criar({ ean: EAN, nome: 'Leite', marca: 'Marca' })).body;
      const cara = (await request(app).post('/lojas').set(autorizacao()).send({ nome: 'Loja Cara' })).body;
      const barata = (await request(app).post('/lojas').set(autorizacao()).send({ nome: 'Loja Barata', rede: 'Rede' })).body;
      const coletar = (lojaId: number, preco: string, emPromocao = false) =>
        request(app).post('/coletas').set(autorizacao()).send({ produtoId: produto.id, lojaId, preco, emPromocao });
      await coletar(cara.id, '9,90');
      await coletar(barata.id, '7.49', true);

      const resposta = await consultar(EAN);

      expect(resposta.status).toBe(200);
      expect(resposta.body.produto).toMatchObject({ id: produto.id, ean: EAN, nome: 'Leite', marca: 'Marca' });
      expect(resposta.body.precos).toEqual([
        {
          lojaId: barata.id,
          lojaNome: 'Loja Barata',
          lojaRede: 'Rede',
          preco: '7.49',
          emPromocao: true,
          coletadoEm: expect.any(String),
        },
        expect.objectContaining({ lojaId: cara.id, lojaNome: 'Loja Cara', preco: '9.90', emPromocao: false }),
      ]);
    });

    it('devolve precos vazio quando o produto ainda não tem coleta', async () => {
      await criar({ ean: EAN, nome: 'Leite' });

      const resposta = await consultar(EAN);

      expect(resposta.status).toBe(200);
      expect(resposta.body.precos).toEqual([]);
    });

    it('responde 404 para EAN não cadastrado', async () => {
      const resposta = await consultar(EAN);

      expect(resposta.status).toBe(404);
      expect(resposta.body).toEqual({ erro: 'Produto não encontrado' });
    });

    it('responde 422 para EAN inválido', async () => {
      expect((await consultar('7891000100104')).status).toBe(422);
      expect((await consultar('abc')).status).toBe(422);
    });
  });

  it('pesquisa como a tela Preço: várias palavras, sem acento, com as abreviações do ERP, e pelo EAN', async () => {
    const criar = (ean: string, nome: string) => request(app).post('/produtos').set(autorizacao()).send({ ean, nome }).expect(201);
    await criar('7896005800010', 'BISC. VILMA 360G MAISENA');
    await criar('7896005800027', 'CAFÉ PILÃO 500G');
    const nomes = async (busca: string) =>
      (await request(app).get('/produtos').query({ busca }).set(autorizacao())).body.map((p: { nome: string }) => p.nome);

    expect(await nomes('biscoito maisena')).toEqual(['BISC. VILMA 360G MAISENA']);
    expect(await nomes('pilao cafe')).toEqual(['CAFÉ PILÃO 500G']);
    expect(await nomes('7896005800027')).toEqual(['CAFÉ PILÃO 500G']);
    expect(await nomes('')).toHaveLength(2);
  });
});
