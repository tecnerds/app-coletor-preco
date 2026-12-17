import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

describe('estoque', () => {
  let app: Express;
  let token: string;
  let lojaId: number;
  let concorrenteId: number;
  let produtoId: number;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const post = (url: string, corpo: object) => request(app).post(url).set(auth()).send(corpo);
  const get = (url: string) => request(app).get(url).set(auth());

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
    lojaId = (await post('/lojas', { nome: 'Própria', propria: true })).body.id;
    concorrenteId = (await post('/lojas', { nome: 'Concorrente' })).body.id;
    produtoId = (await post('/produtos', { ean: '7891000100103', nome: 'Leite', unidade: 'UN' })).body.id;
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).get(`/lojas/${lojaId}/estoque`)).status).toBe(401);
    expect((await request(app).get(`/lojas/${lojaId}/estoque/${produtoId}`)).status).toBe(401);
    expect((await request(app).get(`/lojas/${lojaId}/estoque/${produtoId}/movimentos`)).status).toBe(401);
    expect((await request(app).post(`/lojas/${lojaId}/estoque/entradas`).send({})).status).toBe(401);
    expect((await request(app).post(`/lojas/${lojaId}/estoque/inventario`).send({})).status).toBe(401);
    expect((await request(app).post(`/lojas/${lojaId}/estoque/ajustes`).send({})).status).toBe(401);
  });

  it('PATCH /lojas/:id altera propria e POST /lojas devolve propria', async () => {
    expect((await get(`/lojas/${concorrenteId}`)).body.propria).toBe(false);

    const resposta = await request(app).patch(`/lojas/${concorrenteId}`).set(auth()).send({ propria: true });

    expect(resposta.status).toBe(200);
    expect(resposta.body).toMatchObject({ id: concorrenteId, propria: true });
    expect((await request(app).patch('/lojas/999').set(auth()).send({ propria: true })).status).toBe(404);
    expect((await request(app).patch(`/lojas/${lojaId}`).set(auth()).send({ propria: 'sim' })).status).toBe(422);
  });

  it('responde 404 para loja ou produto inexistentes e 422 para loja não própria', async () => {
    expect((await post('/lojas/999/estoque/entradas', { produtoId, quantidade: '1' })).status).toBe(404);
    expect((await post(`/lojas/${lojaId}/estoque/entradas`, { produtoId: 999, quantidade: '1' })).status).toBe(404);

    const naoPropria = await post(`/lojas/${concorrenteId}/estoque/entradas`, { produtoId, quantidade: '1' });
    expect(naoPropria.status).toBe(422);
    expect(naoPropria.body).toEqual({ erro: 'Estoque só existe para loja própria' });
    expect((await get(`/lojas/${concorrenteId}/estoque`)).status).toBe(422);
    expect((await get(`/lojas/${lojaId}/estoque/999`)).status).toBe(404);
  });

  it('responde 422 para quantidade inválida', async () => {
    for (const quantidade of ['0', '-1', 'abc', '1,2345', true]) {
      expect((await post(`/lojas/${lojaId}/estoque/entradas`, { produtoId, quantidade })).status).toBe(422);
    }
    expect((await post(`/lojas/${lojaId}/estoque/entradas`, { produtoId })).status).toBe(422);
  });

  it('entrada: devolve o movimento formatado e atualiza o saldo', async () => {
    const resposta = await post(`/lojas/${lojaId}/estoque/entradas`, {
      produtoId,
      quantidade: '12,5',
      custoUnitario: '4,5',
      documento: 'NF 1',
    });

    expect(resposta.status).toBe(201);
    expect(resposta.body).toEqual({
      id: expect.any(Number),
      lojaId,
      produtoId,
      tipo: 'entrada',
      quantidade: '12.500',
      quantidadeContada: null,
      custoUnitario: '4.50',
      documento: 'NF 1',
      data: expect.any(String),
      importacaoId: null,
      registradoPor: expect.any(Number),
      criadoEm: expect.any(String),
    });
    expect(JSON.stringify(resposta.body)).not.toMatch(/milesimos|centavos/i);

    const saldos = await get(`/lojas/${lojaId}/estoque`);
    expect(saldos.body).toEqual([
      {
        produtoId,
        nome: 'Leite',
        ean: '7891000100103',
        unidade: 'UN',
        codigoLoja: null,
        saldo: '12.500',
        ultimoMovimentoEm: expect.any(String),
        ultimoInventarioEm: null,
      },
    ]);
  });

  it('aceita quantidade numérica', async () => {
    const resposta = await post(`/lojas/${lojaId}/estoque/entradas`, { produtoId, quantidade: 0.112 });

    expect(resposta.body.quantidade).toBe('0.112');
  });

  it('inventário: o saldo fica igual ao contado e o extrato é coerente', async () => {
    await post(`/lojas/${lojaId}/estoque/entradas`, { produtoId, quantidade: '10' });
    await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-3', motivo: 'quebra' });

    const inventario = await post(`/lojas/${lojaId}/estoque/inventario`, { produtoId, quantidadeContada: '5,5' });

    expect(inventario.status).toBe(201);
    expect(inventario.body).toMatchObject({ tipo: 'inventario', quantidade: '-1.500', quantidadeContada: '5.500' });
    const saldo = await get(`/lojas/${lojaId}/estoque/${produtoId}`);
    expect(saldo.body).toMatchObject({ produtoId, saldo: '5.500', ultimoInventarioEm: expect.any(String) });

    const extrato = await get(`/lojas/${lojaId}/estoque/${produtoId}/movimentos`);
    expect(extrato.status).toBe(200);
    expect(extrato.body.map((m: { tipo: string; quantidade: string; saldoAcumulado: string }) => [m.tipo, m.quantidade, m.saldoAcumulado])).toEqual([
      ['inventario', '-1.500', '5.500'],
      ['ajuste', '-3.000', '7.000'],
      ['entrada', '10.000', '10.000'],
    ]);
  });

  it('inventário aceita contagem zero', async () => {
    await post(`/lojas/${lojaId}/estoque/entradas`, { produtoId, quantidade: '2' });

    await post(`/lojas/${lojaId}/estoque/inventario`, { produtoId, quantidadeContada: '0.000' });

    expect((await get(`/lojas/${lojaId}/estoque/${produtoId}`)).body.saldo).toBe('0.000');
  });

  it('saldo de produto sem movimento é zero com datas nulas', async () => {
    const resposta = await get(`/lojas/${lojaId}/estoque/${produtoId}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toMatchObject({ produtoId, saldo: '0.000', ultimoMovimentoEm: null, ultimoInventarioEm: null });
  });

  it('ajuste aceita sinal e exige motivo', async () => {
    const semMotivo = await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-1' });
    const motivoVazio = await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-1', motivo: '  ' });
    const ok = await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-1', motivo: 'perda' });

    expect(semMotivo.status).toBe(422);
    expect(motivoVazio.status).toBe(422);
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ tipo: 'ajuste', quantidade: '-1.000', documento: 'perda' });
    expect((await get(`/lojas/${lojaId}/estoque`)).body[0].saldo).toBe('-1.000');
  });

  it('filtra e pagina os saldos', async () => {
    await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-1', motivo: 'x' });

    expect((await get(`/lojas/${lojaId}/estoque?situacao=positivo`)).body).toHaveLength(0);
    expect((await get(`/lojas/${lojaId}/estoque?busca=leit&limite=1&deslocamento=0`)).body).toHaveLength(1);
    expect((await get(`/lojas/${lojaId}/estoque?limite=1&deslocamento=1`)).body).toHaveLength(0);
    expect((await get(`/lojas/${lojaId}/estoque?situacao=outra`)).status).toBe(422);
    expect((await get(`/lojas/${lojaId}/estoque?limite=999`)).status).toBe(422);
  });

  it('saldo negativo só é "negativo" depois de uma contagem; antes disso é "não inventariado"', async () => {
    const quantos = async (situacao: string) => (await get(`/lojas/${lojaId}/estoque?situacao=${situacao}`)).body.length;
    await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-1', motivo: 'x' });
    expect([await quantos('negativo'), await quantos('nao_inventariado')]).toEqual([0, 1]);

    await post(`/lojas/${lojaId}/estoque/inventario`, { produtoId, quantidadeContada: '2' });
    expect([await quantos('negativo'), await quantos('nao_inventariado')]).toEqual([0, 0]);

    await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '-3', motivo: 'x' });
    expect([await quantos('negativo'), await quantos('nao_inventariado')]).toEqual([1, 0]);
  });

  it('saldo positivo sem contagem não entra em "não inventariado"', async () => {
    await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId, quantidade: '1', motivo: 'x' });
    expect((await get(`/lojas/${lojaId}/estoque?situacao=nao_inventariado`)).body).toEqual([]);
    expect((await get(`/lojas/${lojaId}/estoque?situacao=positivo`)).body).toHaveLength(1);
  });

  it('busca nos saldos por várias palavras, sem acento, com as abreviações do ERP, e pelo EAN', async () => {
    const criar = async (ean: string, nome: string) => {
      const id = (await post('/produtos', { ean, nome })).body.id;
      await post(`/lojas/${lojaId}/estoque/ajustes`, { produtoId: id, quantidade: '1', motivo: 'x' });
    };
    await criar('7896005800010', 'BISC. VILMA 360G MAISENA');
    await criar('7896005800027', 'CAFÉ PILÃO 500G');
    const nomes = async (busca: string) =>
      (await get(`/lojas/${lojaId}/estoque?busca=${encodeURIComponent(busca)}`)).body.map((s: { nome: string }) => s.nome);

    expect(await nomes('biscoito maisena')).toEqual(['BISC. VILMA 360G MAISENA']);
    expect(await nomes('pilao cafe')).toEqual(['CAFÉ PILÃO 500G']);
    expect(await nomes('7896005800027')).toEqual(['CAFÉ PILÃO 500G']);
    expect(await nomes('  ')).toHaveLength(2);
  });

  it('produto devolve ean e ncm, e POST /produtos continua exigindo EAN', async () => {
    expect((await get(`/produtos/${produtoId}`)).body).toMatchObject({ ean: '7891000100103', ncm: null });
    expect((await post('/produtos', { nome: 'Sem EAN' })).status).toBe(422);
  });
});
