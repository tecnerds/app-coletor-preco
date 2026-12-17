import { readFileSync } from 'node:fs';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/vendas-2026-09-19.json', import.meta.url), 'utf8'));

describe('importação de vendas', () => {
  let app: Express;
  let token: string;
  let lojaId: number;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const post = (url: string, corpo: object) => request(app).post(url).set(auth()).send(corpo);
  const get = (url: string) => request(app).get(url).set(auth());

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    token = await cadastrarEEntrar(app);
    lojaId = (await post('/lojas', { nome: 'Própria' })).body.id;
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).post(`/lojas/${lojaId}/importacoes/previa`).send(fixture)).status).toBe(401);
    expect((await request(app).post(`/lojas/${lojaId}/importacoes`).send(fixture)).status).toBe(401);
    expect((await request(app).get(`/lojas/${lojaId}/importacoes`)).status).toBe(401);
  });

  it('responde 422 para loja não própria e 404 para loja inexistente', async () => {
    expect((await post(`/lojas/${lojaId}/importacoes/previa`, fixture)).status).toBe(422);
    expect((await post(`/lojas/${lojaId}/importacoes`, fixture)).status).toBe(422);
    expect((await post('/lojas/999/importacoes/previa', fixture)).status).toBe(404);
  });

  it('responde 422 para arquivo com forma inválida', async () => {
    await request(app).patch(`/lojas/${lojaId}`).set(auth()).send({ propria: true });

    const resposta = await post(`/lojas/${lojaId}/importacoes/previa`, { produtos: 'x' });

    expect(resposta.status).toBe(422);
    expect(resposta.body.erro).toBe('Dados inválidos');
  });

  it('aceita corpo acima de 100kb nas rotas de importação (até 5MB) e recusa acima disso', async () => {
    await request(app).patch(`/lojas/${lojaId}`).set(auth()).send({ propria: true });
    const grande = { ...fixture, origem: 'x'.repeat(200_000) };
    const enorme = { ...fixture, origem: 'x'.repeat(6_000_000) };

    expect((await post(`/lojas/${lojaId}/importacoes/previa`, grande)).status).toBe(200);
    expect((await post(`/lojas/${lojaId}/importacoes/previa`, enorme)).status).toBe(413);
  });

  it('fluxo real com o arquivo de vendas de 2026-09-19', async () => {
    // 1. loja própria
    const patch = await request(app).patch(`/lojas/${lojaId}`).set(auth()).send({ propria: true });
    expect(patch.body.propria).toBe(true);

    // 2. prévia
    const previa = await post(`/lojas/${lojaId}/importacoes/previa`, fixture);
    expect(previa.status).toBe(200);
    expect(previa.body).toEqual({
      jaImportado: false,
      totais: { produtos: 142, produtosNovos: 142, produtosExistentes: 0, semEan: 16, vendas: 239 },
      periodo: { inicio: '2026-09-19', fim: '2026-09-19' },
      avisos: fixture.avisos,
      conflitos: [],
    });
    expect((await get(`/lojas/${lojaId}/estoque`)).body).toEqual([]);

    // 3. importar
    const importacao = await post(`/lojas/${lojaId}/importacoes`, fixture);
    expect(importacao.status).toBe(201);
    expect(importacao.body).toEqual({
      importacaoId: expect.any(Number),
      produtosCriados: 142,
      produtosExistentes: 0,
      movimentos: 239,
      coletas: 142,
    });

    // 4. tudo é venda e nada foi contado: são itens não inventariados, e não saldos negativos
    expect((await get(`/lojas/${lojaId}/estoque?situacao=negativo`)).body).toEqual([]);
    const saldos = await get(`/lojas/${lojaId}/estoque?situacao=nao_inventariado&limite=200`);
    expect(saldos.body).toHaveLength(142);
    const pao = saldos.body.find((s: { codigoLoja: string }) => s.codigoLoja === '006351');
    expect(pao).toMatchObject({ nome: 'PAO FRANCES COMUM KG', ean: '7908867800043', unidade: 'KG', saldo: '-11.395' });

    // 5. inventário de um produto: contado 20 kg
    const inventario = await post(`/lojas/${lojaId}/estoque/inventario`, {
      produtoId: pao.produtoId,
      quantidadeContada: '20',
    });
    expect(inventario.body).toMatchObject({ quantidade: '31.395', quantidadeContada: '20.000' });
    expect((await get(`/lojas/${lojaId}/estoque/${pao.produtoId}`)).body.saldo).toBe('20.000');
    const extrato = await get(`/lojas/${lojaId}/estoque/${pao.produtoId}/movimentos?limite=200`);
    expect(extrato.body).toHaveLength(43);
    expect(extrato.body[0]).toMatchObject({ tipo: 'inventario', saldoAcumulado: '20.000' });
    expect(extrato.body.at(-1)).toMatchObject({ tipo: 'venda', importacaoId: importacao.body.importacaoId });

    // 6. reimportar dá 409; prévia marca jaImportado
    expect((await post(`/lojas/${lojaId}/importacoes`, fixture)).status).toBe(409);
    expect((await post(`/lojas/${lojaId}/importacoes/previa`, fixture)).body.jaImportado).toBe(true);

    // 7. comparação de preços inclui a loja própria: o pão tem a última venda (10:02:57-03:00) a 16.50
    const precos = await get(`/produtos/${pao.produtoId}/ultimos-precos`);
    expect(precos.body).toEqual([
      {
        lojaId,
        lojaNome: 'Própria',
        lojaRede: null,
        preco: '16.50',
        emPromocao: false,
        coletadoEm: '2026-09-19T13:02:57.000Z',
      },
    ]);

    // histórico, sem expor o hash
    const historico = await get(`/lojas/${lojaId}/importacoes`);
    expect(historico.body).toEqual([
      {
        id: importacao.body.importacaoId,
        origem: fixture.origem,
        periodoInicio: '2026-09-19',
        periodoFim: '2026-09-19',
        totalProdutos: 142,
        totalVendas: 239,
        importadoPor: expect.any(Number),
        criadoEm: expect.any(String),
      },
    ]);
  });

  it('responde 422 ao importar arquivo com conflito, sem gravar nada', async () => {
    await request(app).patch(`/lojas/${lojaId}`).set(auth()).send({ propria: true });
    const arquivo = { ...fixture, vendas: [...fixture.vendas, { ...fixture.vendas[0], codigoProduto: '999999' }] };

    const previa = await post(`/lojas/${lojaId}/importacoes/previa`, arquivo);
    const resposta = await post(`/lojas/${lojaId}/importacoes`, arquivo);

    expect(previa.body.conflitos).toEqual([{ codigoProduto: '999999', mensagem: expect.any(String) }]);
    expect(resposta.status).toBe(422);
    expect((await get(`/lojas/${lojaId}/estoque`)).body).toEqual([]);
  });
});
