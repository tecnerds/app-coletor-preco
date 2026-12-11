import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { criarContextoDeTeste } from '../auxiliares.js';

describe('fluxo completo de coleta de preços', () => {
  it('cadastro, login, lojas, produto, coletas e últimos preços ordenados', async () => {
    const { app } = criarContextoDeTeste();

    await request(app).post('/auth/cadastro').send({ nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-forte-1' }).expect(201);
    const login = await request(app).post('/auth/login').send({ email: 'ana@exemplo.com', senha: 'senha-forte-1' }).expect(200);
    const autorizacao = { Authorization: `Bearer ${login.body.tokenAcesso}` };

    const cara = (await request(app).post('/lojas').set(autorizacao).send({ nome: 'Mercado Caro', rede: 'Rede C' }).expect(201)).body;
    const barata = (await request(app).post('/lojas').set(autorizacao).send({ nome: 'Mercado Barato' }).expect(201)).body;
    const produto = (await request(app).post('/produtos').set(autorizacao).send({ ean: '7891000100103', nome: 'Leite' }).expect(201)).body;

    await request(app).post('/coletas').set(autorizacao).send({ produtoId: produto.id, lojaId: cara.id, preco: '7,49' }).expect(201);
    await request(app)
      .post('/coletas')
      .set(autorizacao)
      .send({ produtoId: produto.id, lojaId: barata.id, preco: '5.89', emPromocao: true })
      .expect(201);

    const resposta = await request(app).get(`/produtos/${produto.id}/ultimos-precos`).set(autorizacao).expect(200);

    expect(resposta.body).toEqual([
      { lojaId: barata.id, lojaNome: 'Mercado Barato', lojaRede: null, preco: '5.89', emPromocao: true, coletadoEm: expect.any(String) },
      { lojaId: cara.id, lojaNome: 'Mercado Caro', lojaRede: 'Rede C', preco: '7.49', emPromocao: false, coletadoEm: expect.any(String) },
    ]);
  });
});
