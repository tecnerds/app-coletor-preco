import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Banco } from '../../infraestrutura/banco.js';
import type { Servicos } from '../../index.js';
import { cadastrarEEntrar, criarContextoDeTeste, criarRepositor } from '../auxiliares.js';

describe('/coletas', () => {
  let app: Express;
  let banco: Banco;
  let servicos: Servicos;
  let token: string;
  let produtoId: number;
  let lojaId: number;
  const autorizacao = () => ({ Authorization: `Bearer ${token}` });
  const registrar = (corpo: object) => request(app).post('/coletas').set(autorizacao()).send(corpo);

  beforeEach(async () => {
    ({ app, banco, servicos } = criarContextoDeTeste());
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

  describe('DELETE /coletas/:id', () => {
    const excluir = (id: number, quem = token) => request(app).delete(`/coletas/${id}`).set({ Authorization: `Bearer ${quem}` });
    const como = (quem: string) => ({
      registrar: (preco: string) =>
        request(app).post('/coletas').set({ Authorization: `Bearer ${quem}` }).send({ produtoId, lojaId, preco, confirmado: true }),
    });

    it('responde 401 sem token', async () => {
      expect((await request(app).delete('/coletas/1')).status).toBe(401);
    });

    it('quem registrou exclui: 204, e a coleta fica marcada com quem excluiu e quando, sem ser apagada', async () => {
      const { id: idBeto, token: beto } = await criarRepositor(app, token);
      const { id } = (await como(beto).registrar('5,00')).body;

      const resposta = await excluir(id, beto);

      expect(resposta.status).toBe(204);
      expect(banco.prepare('SELECT preco_centavos, excluida_em, excluida_por FROM coletas_preco WHERE id = ?').get(id)).toEqual({
        preco_centavos: 500,
        excluida_em: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        excluida_por: idBeto,
      });
    });

    it('repositor não exclui a coleta de outra pessoa (403); o admin exclui a de qualquer um', async () => {
      const { token: beto } = await criarRepositor(app, token);
      const doAdmin = (await registrar({ produtoId, lojaId, preco: '5,00' })).body.id;
      const doBeto = (await como(beto).registrar('5,10')).body.id;

      const negada = await excluir(doAdmin, beto);
      expect(negada.status).toBe(403);
      expect(negada.body).toEqual({ erro: 'Só quem registrou a coleta ou o administrador pode excluir' });
      expect((await excluir(doBeto)).status).toBe(204);
    });

    it('preço do caixa não pode ser excluído, nem pelo admin', async () => {
      const { id } = (await registrar({ produtoId, lojaId, preco: '5,00' })).body;
      banco.prepare("UPDATE coletas_preco SET origem = 'nfce' WHERE id = ?").run(id);

      const resposta = await excluir(id);

      expect(resposta.status).toBe(422);
      expect(resposta.body).toEqual({ erro: 'Só preços coletados na gôndola podem ser excluídos' });
    });

    it('responde 404 para coleta inexistente ou já excluída', async () => {
      const { id } = (await registrar({ produtoId, lojaId, preco: '5,00' })).body;
      expect((await excluir(999)).status).toBe(404);
      await excluir(id);
      expect((await excluir(id)).status).toBe(404);
    });

    describe('a coleta excluída some de todas as consultas, e o preço anterior volta', () => {
      let errada: number;

      beforeEach(async () => {
        await registrar({ produtoId, lojaId, preco: '18,99', coletadoEm: '2026-12-01T10:00:00.000Z' });
        errada = (await registrar({ produtoId, lojaId, preco: '15000,00', coletadoEm: '2026-12-02T10:00:00.000Z', confirmado: true })).body.id;
        await excluir(errada);
      });

      it('da lista de coletas', async () => {
        const lista = await request(app).get('/coletas').set(autorizacao());
        expect(lista.body.map((c: { preco: string }) => c.preco)).toEqual(['18.99']);
      });

      it('do último preço por loja e da consulta pelo EAN', async () => {
        const ultimos = await request(app).get(`/produtos/${produtoId}/ultimos-precos`).set(autorizacao());
        expect(ultimos.body).toMatchObject([{ preco: '18.99' }]);
        const porEan = await request(app).get('/produtos/ean/7891000100103/precos').set(autorizacao());
        expect(porEan.body.precos).toMatchObject([{ preco: '18.99' }]);
      });

      it('da busca de preço da loja', async () => {
        const busca = await request(app).get(`/lojas/${lojaId}/precos`).query({ busca: 'leite' }).set(autorizacao());
        expect(busca.body).toMatchObject([{ preco: '18.99' }]);
      });

      it('do preço da gôndola que é comparado com o caixa', async () => {
        await request(app).patch(`/lojas/${lojaId}`).set(autorizacao()).send({ propria: true });
        expect(servicos.nfce.caixa(lojaId, produtoId).gondola).toMatchObject({ precoCentavos: 1899 });
      });

      it('da comparação que pede confirmação do próximo preço', async () => {
        expect((await registrar({ produtoId, lojaId, preco: '19,50' })).status).toBe(201);
      });
    });
  });

  describe('GET /coletas: minhas, da gôndola e o que posso excluir', () => {
    it('minhas=true traz só as de quem pediu; sem o filtro, as de todos com o nome de quem coletou', async () => {
      const { token: beto } = await criarRepositor(app, token);
      const deBeto = { Authorization: `Bearer ${beto}` };
      await registrar({ produtoId, lojaId, preco: '5,00' });
      await request(app).post('/coletas').set(deBeto).send({ produtoId, lojaId, preco: '5,10' });

      const minhas = await request(app).get('/coletas').query({ minhas: 'true' }).set(deBeto);
      const todas = await request(app).get('/coletas').query({ minhas: 'false' }).set(deBeto);

      expect(minhas.body).toMatchObject([{ preco: '5.10', coletadoPorNome: 'Beto', podeExcluir: true }]);
      expect(todas.body).toMatchObject([
        { preco: '5.10', coletadoPorNome: 'Beto', podeExcluir: true },
        { preco: '5.00', coletadoPorNome: 'Coletor Teste', podeExcluir: false },
      ]);
      const doAdmin = await request(app).get('/coletas').set(autorizacao());
      expect(doAdmin.body.map((c: { podeExcluir: boolean }) => c.podeExcluir)).toEqual([true, true]);
    });

    it('origem=manual deixa de fora os preços do caixa, que ninguém exclui', async () => {
      await registrar({ produtoId, lojaId, preco: '5,00' });
      const { id } = (await registrar({ produtoId, lojaId, preco: '5,10' })).body;
      banco.prepare("UPDATE coletas_preco SET origem = 'nfce' WHERE id = ?").run(id);

      const manuais = await request(app).get('/coletas').query({ origem: 'manual' }).set(autorizacao());
      const todas = await request(app).get('/coletas').set(autorizacao());

      expect(manuais.body).toMatchObject([{ preco: '5.00', origem: 'manual' }]);
      expect(todas.body).toMatchObject([{ origem: 'nfce', podeExcluir: false }, { origem: 'manual', podeExcluir: true }]);
    });

    it('responde 422 para filtro inválido', async () => {
      expect((await request(app).get('/coletas').query({ minhas: 'talvez' }).set(autorizacao())).status).toBe(422);
      expect((await request(app).get('/coletas').query({ origem: 'x' }).set(autorizacao())).status).toBe(422);
    });
  });
});
