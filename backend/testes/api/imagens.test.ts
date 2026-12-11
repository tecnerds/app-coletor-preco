import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Banco } from '../../infraestrutura/banco.js';
import type { Servicos } from '../../index.js';
import {
  type CatalogoImagensFalso,
  cadastrarEEntrar,
  criarContextoDeTeste,
  JPEG_DE_TESTE,
  PNG_DE_TESTE,
} from '../auxiliares.js';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const URL_IMAGEM = /^\/imagens\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$/;
const EAN_FANTA = '7894900031515';

describe('imagem do produto', () => {
  let app: Express;
  let banco: Banco;
  let servicos: Servicos;
  let catalogo: CatalogoImagensFalso;
  let token: string;
  let agora: Date;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const avancar = (ms: number) => {
    agora = new Date(agora.getTime() + ms);
  };
  const obter = (produtoId: number) => request(app).get(`/produtos/${produtoId}/imagem`).set(auth());
  const enviar = (produtoId: number, conteudo: Uint8Array, tipo = 'image/jpeg') =>
    request(app).put(`/produtos/${produtoId}/imagem`).set(auth()).set('Content-Type', tipo).send(Buffer.from(conteudo));

  async function produtoComEan(ean: string, nome = `PRODUTO ${ean}`): Promise<number> {
    return (await request(app).post('/produtos').set(auth()).send({ ean, nome })).body.id;
  }

  function produtoSemEan(nome = 'CAFE PIMPINELA 250G'): number {
    return (banco.prepare('INSERT INTO produtos (nome) VALUES (?) RETURNING id').get(nome) as { id: number }).id;
  }

  beforeEach(async () => {
    agora = new Date('2026-12-11T12:00:00.000Z');
    ({ app, banco, servicos, catalogoImagens: catalogo } = criarContextoDeTeste({
      agora: () => agora,
      limiteDiarioImagens: 3,
    }));
    token = await cadastrarEEntrar(app);
  });

  it('responde 401 sem token e 404 para produto inexistente', async () => {
    expect((await request(app).get('/produtos/1/imagem')).status).toBe(401);
    expect((await obter(999)).status).toBe(404);
  });

  describe('busca no catálogo (Open Food Facts)', () => {
    it('acha pelo EAN, guarda uma cópia e serve o arquivo sem login', async () => {
      const id = await produtoComEan(EAN_FANTA);
      catalogo.respostas.set(EAN_FANTA, { situacao: 'encontrada', arquivo: { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' } });

      const resposta = await obter(id);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ imagem: { url: expect.stringMatching(URL_IMAGEM), origem: 'openfoodfacts' } });
      expect(catalogo.consultas).toEqual([EAN_FANTA]);

      const arquivo = await request(app).get(resposta.body.imagem.url);
      expect(arquivo.status).toBe(200);
      expect(arquivo.headers['content-type']).toBe('image/jpeg');
      expect(arquivo.headers['cache-control']).toContain('immutable');
      expect(new Uint8Array(arquivo.body)).toEqual(JPEG_DE_TESTE);
    });

    it('com a imagem guardada, não consulta o catálogo de novo', async () => {
      const id = await produtoComEan(EAN_FANTA);
      catalogo.respostas.set(EAN_FANTA, { situacao: 'encontrada', arquivo: { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' } });
      const primeira = await obter(id);

      const segunda = await obter(id);

      expect(segunda.body).toEqual(primeira.body);
      expect(catalogo.consultas).toHaveLength(1);
    });

    it('produto sem EAN fica sem imagem e não consulta o catálogo', async () => {
      const id = produtoSemEan();

      expect((await obter(id)).body).toEqual({ imagem: null });
      expect(catalogo.consultas).toEqual([]);
    });

    it('quando o catálogo não tem o produto, só tenta de novo depois de 30 dias', async () => {
      const id = await produtoComEan(EAN_FANTA);

      expect((await obter(id)).body).toEqual({ imagem: null });
      avancar(30 * DIA - MINUTO);
      await obter(id);
      expect(catalogo.consultas).toHaveLength(1);

      avancar(MINUTO);
      await obter(id);
      expect(catalogo.consultas).toHaveLength(2);
    });

    it('com o catálogo indisponível, tenta de novo depois de 1 hora', async () => {
      const id = await produtoComEan(EAN_FANTA);
      catalogo.respostas.set(EAN_FANTA, { situacao: 'indisponivel' });

      expect((await obter(id)).body).toEqual({ imagem: null });
      avancar(HORA - MINUTO);
      await obter(id);
      expect(catalogo.consultas).toHaveLength(1);

      avancar(MINUTO);
      await obter(id);
      expect(catalogo.consultas).toHaveLength(2);
    });

    it('consulta no máximo o limite configurado de produtos a cada 24 horas', async () => {
      const ids = [];
      for (const ean of ['7891000100103', '7891000315507', '7894900011517', EAN_FANTA]) ids.push(await produtoComEan(ean));

      for (const id of ids) await obter(id);
      expect(catalogo.consultas).toHaveLength(3);
      expect(catalogo.consultas).not.toContain(EAN_FANTA);

      avancar(DIA);
      await obter(ids[3]!);
      expect(catalogo.consultas).toHaveLength(4);
      expect(catalogo.consultas.at(-1)).toBe(EAN_FANTA);
    });

    it('consultas simultâneas do mesmo produto vão ao catálogo uma vez só', async () => {
      const id = await produtoComEan(EAN_FANTA);
      catalogo.respostas.set(EAN_FANTA, { situacao: 'encontrada', arquivo: { conteudo: JPEG_DE_TESTE, tipo: 'image/jpeg' } });

      const [primeira, segunda] = await Promise.all([servicos.imagens.obter(id), servicos.imagens.obter(id)]);

      expect(catalogo.consultas).toHaveLength(1);
      expect(segunda).toEqual(primeira);
    });
  });

  it('não aceita mais foto avulsa: a foto do produto vem da identificação pela câmera', async () => {
    const id = produtoSemEan();

    const resposta = await enviar(id, JPEG_DE_TESTE);

    expect(resposta.status).toBe(404);
    expect((await obter(id)).body).toEqual({ imagem: null });
  });

  it('GET /imagens responde 404 para nome inválido ou arquivo inexistente', async () => {
    expect((await request(app).get('/imagens/nao-existe.jpg')).status).toBe(404);
    expect((await request(app).get('/imagens/..%2F..%2Fpackage.json')).status).toBe(404);
    expect((await request(app).get('/imagens/123e4567-e89b-42d3-a456-426614174000.jpg')).status).toBe(404);
  });
});
