import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

describe('/lojas', () => {
  let app: Express;
  let token: string;
  const autorizacao = () => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).get('/lojas')).status).toBe(401);
    expect((await request(app).post('/lojas').send({ nome: 'X' })).status).toBe(401);
    expect((await request(app).get('/lojas/1')).status).toBe(401);
  });

  it('cria loja com 201', async () => {
    const resposta = await request(app).post('/lojas').set(autorizacao()).send({ nome: ' Mercado ', rede: 'Rede X' });

    expect(resposta.status).toBe(201);
    expect(resposta.body).toMatchObject({ nome: 'Mercado', rede: 'Rede X', cidade: null, endereco: null });
    expect(typeof resposta.body.id).toBe('number');
  });

  it('responde 422 sem nome', async () => {
    const resposta = await request(app).post('/lojas').set(autorizacao()).send({ rede: 'X' });

    expect(resposta.status).toBe(422);
    expect(resposta.body.detalhes).toEqual([expect.objectContaining({ campo: 'nome' })]);
  });

  it('lista as lojas', async () => {
    await request(app).post('/lojas').set(autorizacao()).send({ nome: 'A' });
    await request(app).post('/lojas').set(autorizacao()).send({ nome: 'B' });
    const resposta = await request(app).get('/lojas').set(autorizacao());

    expect(resposta.status).toBe(200);
    expect(resposta.body).toHaveLength(2);
  });

  it('busca loja por id', async () => {
    const criada = await request(app).post('/lojas').set(autorizacao()).send({ nome: 'A' });
    const resposta = await request(app).get(`/lojas/${criada.body.id}`).set(autorizacao());

    expect(resposta.status).toBe(200);
    expect(resposta.body.nome).toBe('A');
  });

  it('responde 404 para id inexistente', async () => {
    const resposta = await request(app).get('/lojas/999').set(autorizacao());

    expect(resposta.status).toBe(404);
    expect(resposta.body).toEqual({ erro: 'Loja não encontrada' });
  });

  it("responde 422 para id 'abc'", async () => {
    const resposta = await request(app).get('/lojas/abc').set(autorizacao());
    expect(resposta.status).toBe(422);
  });
});
