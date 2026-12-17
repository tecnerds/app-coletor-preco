import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Banco } from '../../infraestrutura/banco.js';
import { cadastrarEEntrar, criarContextoDeTeste, criarRepositor } from '../auxiliares.js';

describe('lista de coleta', () => {
  let app: Express;
  let banco: Banco;
  let admin: string;
  let repositor: string;
  let vanusa: number;
  let superbom: number;
  let agora: Date;
  const com = (token: string) => ({ Authorization: `Bearer ${token}` });
  const haDias = (dias: number) => new Date(agora.getTime() - dias * 86_400_000).toISOString();

  const produto = (nome: string, ean: string | null = null) =>
    (banco.prepare('INSERT INTO produtos (nome, ean, unidade) VALUES (?, ?, ?) RETURNING id').get(nome, ean, 'UN') as { id: number }).id;
  const vender = (produtoId: number, vezes: number, { loja = vanusa, data = '2026-11-02T15:00:00.000Z', milesimos = -1000 } = {}) => {
    const inserir = banco.prepare(
      `INSERT INTO movimentos_estoque (loja_id, produto_id, tipo, quantidade_milesimos, data, registrado_por)
       VALUES (?, ?, 'venda', ?, ?, 1)`,
    );
    for (let i = 0; i < vezes; i += 1) inserir.run(loja, produtoId, milesimos, data);
  };
  const gravarPreco = (produtoId: number, loja: number, coletadoEm: string, origem = 'manual', centavos = 1899) =>
    (
      banco
        .prepare(
          `INSERT INTO coletas_preco (produto_id, loja_id, preco_centavos, em_promocao, coletado_em, coletado_por, origem)
           VALUES (?, ?, ?, 0, ?, 1, ?) RETURNING id`,
        )
        .get(produtoId, loja, centavos, coletadoEm, origem) as { id: number }
    ).id;

  const lista = (loja = superbom, token = repositor) => request(app).get(`/lojas/${loja}/lista-coleta`).set(com(token));
  const resumida = async (loja = superbom) =>
    (await lista(loja)).body.itens.map((i: { produto: { nome: string }; situacao: string }) => [i.produto.nome, i.situacao]);
  const naoEncontrado = (metodo: 'put' | 'delete', produtoId: number, loja = superbom) =>
    request(app)[metodo](`/lojas/${loja}/lista-coleta/${produtoId}/nao-encontrado`).set(com(repositor));
  const ajustar = (produtoId: number, tipo: string, token = admin) =>
    request(app).put(`/lista-coleta/ajustes/${produtoId}`).set(com(token)).send({ tipo });

  beforeEach(async () => {
    agora = new Date('2026-12-17T12:00:00.000Z');
    ({ app, banco } = criarContextoDeTeste({ agora: () => agora }));
    admin = await cadastrarEEntrar(app);
    repositor = (await criarRepositor(app, admin)).token;
    const criarLoja = async (nome: string, propria: boolean) =>
      (await request(app).post('/lojas').set(com(admin)).send({ nome, propria })).body.id as number;
    vanusa = await criarLoja('Vanusa', true);
    superbom = await criarLoja('SuperBom', false);
  });

  it('responde 401 sem token e 404 para loja inexistente', async () => {
    expect((await request(app).get(`/lojas/${superbom}/lista-coleta`)).status).toBe(401);
    expect((await request(app).get('/lista-coleta/ajustes')).status).toBe(401);
    expect((await lista(999)).status).toBe(404);
  });

  it('sem vendas nem ajustes, a lista é vazia', async () => {
    expect((await lista()).body).toEqual({ itens: [], resumo: { total: 0, emDia: 0, naoEncontrados: 0, pendentes: 0 } });
  });

  it('parte do que mais vende na loja própria, por número de vendas, e serve também para o concorrente', async () => {
    const arroz = produto('ARROZ');
    const cafe = produto('CAFE', '7891000100103');
    const banana = produto('BANANA KG');
    produto('NUNCA VENDIDO');
    vender(cafe, 3);
    vender(arroz, 2);
    vender(banana, 1, { milesimos: -50_000 });
    banco.prepare('INSERT INTO codigos_produto_loja (loja_id, codigo, produto_id) VALUES (?, ?, ?)').run(superbom, '000123', cafe);

    const resposta = await lista();

    expect(resposta.status).toBe(200);
    expect(await resumida()).toEqual([
      ['CAFE', 'pendente'],
      ['ARROZ', 'pendente'],
      ['BANANA KG', 'pendente'],
    ]);
    expect(resposta.body.resumo).toEqual({ total: 3, emDia: 0, naoEncontrados: 0, pendentes: 3 });
    expect(resposta.body.itens[0]).toEqual({
      produto: expect.objectContaining({ id: cafe, ean: '7891000100103', nome: 'CAFE', unidade: 'UN' }),
      codigo: '000123',
      preco: null,
      emPromocao: false,
      coletadoEm: null,
      imagem: null,
      origem: null,
      situacao: 'pendente',
    });
  });

  it('só contam as vendas dos 90 dias até a última, e só as de loja própria', async () => {
    const atual = produto('ATUAL');
    const antigo = produto('ANTIGO');
    const deFora = produto('DE FORA');
    vender(atual, 1, { data: '2026-11-02T15:00:00.000Z' });
    vender(antigo, 5, { data: '2026-08-01T15:00:00.000Z' });
    vender(deFora, 9, { loja: superbom, data: '2026-12-16T15:00:00.000Z' });

    expect(await resumida()).toEqual([['ATUAL', 'pendente']]);
  });

  it('devolução não conta como venda', async () => {
    const cafe = produto('CAFE');
    const arroz = produto('ARROZ');
    vender(cafe, 2);
    vender(arroz, 1);
    vender(arroz, 5, { milesimos: 1000 });
    expect((await resumida()).map(([nome]: [string]) => nome)).toEqual(['CAFE', 'ARROZ']);
  });

  it('preço da gôndola há até 7 dias deixa o item em dia nesta loja, e ele vai para o fim', async () => {
    const cafe = produto('CAFE');
    const arroz = produto('ARROZ');
    const feijao = produto('FEIJAO');
    vender(cafe, 3);
    vender(arroz, 2);
    vender(feijao, 1);
    gravarPreco(cafe, superbom, haDias(2));
    gravarPreco(arroz, superbom, haDias(8));
    gravarPreco(feijao, vanusa, haDias(1));

    expect(await resumida()).toEqual([
      ['ARROZ', 'pendente'],
      ['FEIJAO', 'pendente'],
      ['CAFE', 'em_dia'],
    ]);
    const { itens, resumo } = (await lista()).body;
    expect(resumo).toEqual({ total: 3, emDia: 1, naoEncontrados: 0, pendentes: 2 });
    expect(itens[0]).toMatchObject({ preco: '18.99', coletadoEm: haDias(8), origem: 'manual' });
    expect(itens[1]).toMatchObject({ preco: null, coletadoEm: null });
  });

  it('o preço do caixa aparece, com a origem, mas não conta como coleta', async () => {
    const cafe = produto('CAFE');
    vender(cafe, 1);
    gravarPreco(cafe, vanusa, haDias(20), 'manual', 1500);
    gravarPreco(cafe, vanusa, haDias(1), 'nfce', 1899);

    expect((await lista(vanusa)).body.itens[0]).toMatchObject({ situacao: 'pendente', preco: '18.99', coletadoEm: haDias(1), origem: 'nfce' });
  });

  it('coleta excluída não deixa o item em dia', async () => {
    const cafe = produto('CAFE');
    vender(cafe, 1);
    const coleta = gravarPreco(cafe, superbom, haDias(1));
    expect(await resumida()).toEqual([['CAFE', 'em_dia']]);

    await request(app).delete(`/coletas/${coleta}`).set(com(admin)).expect(204);
    expect(await resumida()).toEqual([['CAFE', 'pendente']]);
  });

  describe('não achei nesta loja', () => {
    let cafe: number;
    beforeEach(() => {
      cafe = produto('CAFE');
      vender(cafe, 1);
    });

    it('tira dos pendentes só nesta loja, por 7 dias', async () => {
      expect((await naoEncontrado('put', cafe)).status).toBe(204);
      expect(await resumida()).toEqual([['CAFE', 'nao_encontrado']]);
      expect((await lista()).body.resumo).toEqual({ total: 1, emDia: 0, naoEncontrados: 1, pendentes: 0 });
      expect(await resumida(vanusa)).toEqual([['CAFE', 'pendente']]);

      agora = new Date('2026-12-25T12:00:00.000Z');
      expect(await resumida()).toEqual([['CAFE', 'pendente']]);
    });

    it('marcar de novo renova o prazo', async () => {
      await naoEncontrado('put', cafe);
      agora = new Date('2026-12-25T12:00:00.000Z');
      expect((await naoEncontrado('put', cafe)).status).toBe(204);
      expect(await resumida()).toEqual([['CAFE', 'nao_encontrado']]);
    });

    it('desfazer volta para os pendentes; desfazer de novo não falha', async () => {
      await naoEncontrado('put', cafe);
      expect((await naoEncontrado('delete', cafe)).status).toBe(204);
      expect(await resumida()).toEqual([['CAFE', 'pendente']]);
      expect((await naoEncontrado('delete', cafe)).status).toBe(204);
    });

    it('coletar depois deixa em dia', async () => {
      await naoEncontrado('put', cafe);
      gravarPreco(cafe, superbom, new Date(agora.getTime() + 60_000).toISOString());
      expect(await resumida()).toEqual([['CAFE', 'em_dia']]);
    });

    it('responde 404 para loja ou produto que não existe, e 401 sem token', async () => {
      expect((await naoEncontrado('put', cafe, 999)).status).toBe(404);
      expect((await naoEncontrado('put', 999)).status).toBe(404);
      expect((await request(app).put(`/lojas/${superbom}/lista-coleta/${cafe}/nao-encontrado`)).status).toBe(401);
    });
  });

  describe('ajustes do administrador', () => {
    let cafe: number;
    let biscoito: number;
    beforeEach(() => {
      cafe = produto('CAFE');
      biscoito = produto('BISC. DE FUBA DA CASA KG');
      vender(cafe, 1);
    });

    it('incluir e tirar valem para todas as lojas, e dizem quem ajustou e quando', async () => {
      const incluir = await ajustar(biscoito, 'incluir');
      expect(incluir.status).toBe(204);
      expect(await resumida()).toEqual([
        ['CAFE', 'pendente'],
        ['BISC. DE FUBA DA CASA KG', 'pendente'],
      ]);

      await ajustar(cafe, 'tirar');
      expect(await resumida(vanusa)).toEqual([['BISC. DE FUBA DA CASA KG', 'pendente']]);

      const ajustes = await request(app).get('/lista-coleta/ajustes').set(com(admin));
      expect(ajustes.body).toEqual([
        { produtoId: biscoito, produtoNome: 'BISC. DE FUBA DA CASA KG', tipo: 'incluir', ajustadoPor: 'Coletor Teste', ajustadoEm: agora.toISOString() },
        { produtoId: cafe, produtoNome: 'CAFE', tipo: 'tirar', ajustadoPor: 'Coletor Teste', ajustadoEm: agora.toISOString() },
      ]);
    });

    it('um produto tem um ajuste só: o último vale', async () => {
      await ajustar(cafe, 'incluir');
      await ajustar(cafe, 'tirar');
      expect(await resumida()).toEqual([]);
      expect((await request(app).get('/lista-coleta/ajustes').set(com(admin))).body).toHaveLength(1);
    });

    it('apagar o ajuste volta ao automático', async () => {
      await ajustar(cafe, 'tirar');
      const apagar = await request(app).delete(`/lista-coleta/ajustes/${cafe}`).set(com(admin));
      expect(apagar.status).toBe(204);
      expect(await resumida()).toEqual([['CAFE', 'pendente']]);
    });

    it('repositor recebe 403 em tudo e nada muda', async () => {
      const respostas = [
        await request(app).get('/lista-coleta/ajustes').set(com(repositor)),
        await ajustar(cafe, 'tirar', repositor),
        await request(app).delete(`/lista-coleta/ajustes/${cafe}`).set(com(repositor)),
      ];
      for (const resposta of respostas) {
        expect(resposta.status).toBe(403);
        expect(resposta.body).toEqual({ erro: 'Só o administrador pode fazer isso' });
      }
      expect(await resumida()).toEqual([['CAFE', 'pendente']]);
    });

    it('responde 404 para produto inexistente e 422 para tipo desconhecido', async () => {
      expect((await ajustar(999, 'incluir')).status).toBe(404);
      expect((await ajustar(cafe, 'esconder')).status).toBe(422);
    });
  });
});
