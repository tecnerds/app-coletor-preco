import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

describe('/coletas', () => {
  let app: Express;
  let token: string;
  let produtoId: number;
  let lojaId: number;
  const autorizacao = () => ({ Authorization: `Bearer ${token}` });
  const registrar = (corpo: object) => request(app).post('/coletas').set(autorizacao()).send(corpo);

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
    produtoId = (await request(app).post('/produtos').set(autorizacao()).send({ ean: '7891000100103', nome: 'Leite' })).body.id;
    lojaId = (await request(app).post('/lojas').set(autorizacao()).send({ nome: 'Loja A' })).body.id;
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).post('/coletas').send({})).status).toBe(401);
    expect((await request(app).get('/coletas')).status).toBe(401);
  });

  it('registra com 201, preço formatado e coletadoPor vindo do token', async () => {
    const perfil = await request(app).get('/auth/perfil').set(autorizacao());
    // coletadoPor do body deve ser ignorado
    const resposta = await registrar({ produtoId, lojaId, preco: '12,9', coletadoPor: 999 });

    expect(resposta.status).toBe(201);
    expect(resposta.body).toMatchObject({
      produtoId,
      lojaId,
      preco: '12.90',
      emPromocao: false,
      coletadoPor: perfil.body.id,
    });
    expect(resposta.body).not.toHaveProperty('precoCentavos');
    expect(typeof resposta.body.coletadoEm).toBe('string');
    expect(typeof resposta.body.criadoEm).toBe('string');
  });

  it('responde 404 para produto inexistente', async () => {
    const resposta = await registrar({ produtoId: 999, lojaId, preco: '1.00' });

    expect(resposta.status).toBe(404);
    expect(resposta.body).toEqual({ erro: 'Produto não encontrado' });
  });

  it('responde 422 para data futura', async () => {
    const resposta = await registrar({ produtoId, lojaId, preco: '1.00', coletadoEm: '2999-01-01T00:00:00Z' });

    expect(resposta.status).toBe(422);
    expect(resposta.body).toEqual({ erro: 'Data da coleta não pode estar no futuro' });
  });

  it('responde 422 para preço "abc"', async () => {
    const resposta = await registrar({ produtoId, lojaId, preco: 'abc' });
    expect(resposta.status).toBe(422);
  });

  it('responde 422 com detalhes quando o preço não é texto', async () => {
    const resposta = await registrar({ produtoId, lojaId, preco: 12.9 });

    expect(resposta.status).toBe(422);
    expect(resposta.body.detalhes).toEqual([expect.objectContaining({ campo: 'preco' })]);
  });

  it('lista com filtro, limite e deslocamento', async () => {
    const outraLoja = (await request(app).post('/lojas').set(autorizacao()).send({ nome: 'Loja B' })).body.id;
    await registrar({ produtoId, lojaId, preco: '1.00' });
    await registrar({ produtoId, lojaId: outraLoja, preco: '1.20' });

    const todas = await request(app).get('/coletas').set(autorizacao());
    const filtrada = await request(app).get('/coletas').query({ lojaId: outraLoja }).set(autorizacao());
    const paginada = await request(app).get('/coletas').query({ limite: 1, deslocamento: 1 }).set(autorizacao());

    expect(todas.body).toHaveLength(2);
    expect(filtrada.body).toHaveLength(1);
    expect(filtrada.body[0]).toMatchObject({ lojaId: outraLoja, preco: '1.20' });
    expect(paginada.body).toHaveLength(1);
  });

  it('lista com os nomes do produto e da loja, para o histórico não precisar cruzar ids', async () => {
    await registrar({ produtoId, lojaId, preco: '4.50' });

    const resposta = await request(app).get('/coletas').set(autorizacao());

    expect(resposta.body[0]).toMatchObject({ produtoId, produtoNome: 'Leite', lojaId, lojaNome: 'Loja A', preco: '4.50' });
  });

  it('responde 422 para limite fora de 1..200', async () => {
    const resposta = await request(app).get('/coletas').query({ limite: 500 }).set(autorizacao());
    expect(resposta.status).toBe(422);
  });

  describe('preço fora do normal', () => {
    it('muito diferente do último: 409 com o código e a referência, e nada é gravado', async () => {
      await registrar({ produtoId, lojaId, preco: '18,99' });

      const resposta = await registrar({ produtoId, lojaId, preco: '15000,00' });

      expect(resposta.status).toBe(409);
      expect(resposta.body).toEqual({
        erro: 'Preço muito diferente do último registrado. Confira a etiqueta e confirme.',
        codigo: 'preco_suspeito',
        referencia: {
          lojaId,
          lojaNome: 'Loja A',
          lojaRede: null,
          preco: '18.99',
          emPromocao: false,
          coletadoEm: expect.any(String),
        },
      });
      expect((await request(app).get('/coletas').set(autorizacao())).body).toHaveLength(1);
    });

    it('sem preço na loja, compara com a outra', async () => {
      const outraLoja = (await request(app).post('/lojas').set(autorizacao()).send({ nome: 'Loja B' })).body.id;
      await registrar({ produtoId, lojaId, preco: '18,99' });

      const resposta = await registrar({ produtoId, lojaId: outraLoja, preco: '15000,00' });

      expect(resposta.status).toBe(409);
      expect(resposta.body.referencia).toMatchObject({ lojaId, preco: '18.99' });
    });

    it('produto sem nenhum preço e valor muito alto: 409 sem referência', async () => {
      const resposta = await registrar({ produtoId, lojaId, preco: '1500,00' });

      expect(resposta.status).toBe(409);
      expect(resposta.body).toEqual({
        erro: 'Preço alto para um produto ainda sem preço. Confira a etiqueta e confirme.',
        codigo: 'preco_suspeito',
        referencia: null,
      });
    });

    it('confirmado: true grava o preço mesmo fora do normal', async () => {
      await registrar({ produtoId, lojaId, preco: '18,99' });

      const resposta = await registrar({ produtoId, lojaId, preco: '9,99', confirmado: true });

      expect(resposta.status).toBe(201);
      expect(resposta.body).toMatchObject({ preco: '9.99' });
    });
  });
});
