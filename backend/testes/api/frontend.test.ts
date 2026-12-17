import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAppWeb } from '../../index.js';
import { criarContextoDeTeste } from '../auxiliares.js';

const PAGINA = '<!DOCTYPE html><title>Coletor</title>';

let base: string;
let app: Express;

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'frontend-'));
  // Como no Nuxt, a pasta fica dentro de uma que começa com ponto.
  const pasta = join(base, '.output', 'public');
  mkdirSync(join(pasta, '_nuxt', 'builds', 'meta'), { recursive: true });
  writeFileSync(join(pasta, '200.html'), PAGINA);
  writeFileSync(join(pasta, 'manifest.webmanifest'), '{"name":"Coletor"}');
  writeFileSync(join(pasta, '_nuxt', 'abc123.js'), 'console.log(1)');
  writeFileSync(join(pasta, '_nuxt', 'leitor.wasm'), Buffer.from([0x00, 0x61, 0x73, 0x6d]));
  writeFileSync(join(pasta, '_nuxt', 'builds', 'latest.json'), '{"id":"v1"}');
  writeFileSync(join(pasta, '_nuxt', 'builds', 'meta', 'v1.json'), '{"id":"v1"}');
  app = criarAppWeb(criarContextoDeTeste().servicos, pasta);
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('frontend servido pela API', () => {
  it.each(['/', '/consultar', '/produtos', '/produtos/3', '/estoque/12?aba=extrato'])(
    'entrega a página do app em %s, sem cache',
    async (caminho) => {
      const resposta = await request(app).get(caminho).set('Accept', 'text/html');

      expect(resposta.status).toBe(200);
      expect(resposta.headers['content-type']).toContain('text/html');
      expect(resposta.headers['cache-control']).toBe('no-cache');
      expect(resposta.text).toBe(PAGINA);
    },
  );

  it('guarda em cache para sempre os arquivos de _nuxt, que têm hash no nome', async () => {
    for (const caminho of ['/_nuxt/abc123.js', '/_nuxt/leitor.wasm', '/_nuxt/builds/meta/v1.json']) {
      const resposta = await request(app).get(caminho).expect(200);
      expect(resposta.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    }
    const wasm = await request(app).get('/_nuxt/leitor.wasm');
    expect(wasm.headers['content-type']).toBe('application/wasm');
  });

  it('não guarda em cache o latest.json, que avisa o app de uma versão nova', async () => {
    const resposta = await request(app).get('/_nuxt/builds/latest.json').expect(200);

    expect(resposta.headers['cache-control']).toBe('no-cache');
  });

  it('revalida os demais arquivos públicos', async () => {
    const resposta = await request(app).get('/manifest.webmanifest').expect(200);

    expect(resposta.headers['cache-control']).toBe('public, max-age=0');
    expect(resposta.headers.etag).toBeDefined();
  });

  it('responde 404 para arquivo que não existe, em vez da página do app', async () => {
    for (const caminho of ['/_nuxt/antigo.js', '/icones/nao-existe.png']) {
      const resposta = await request(app).get(caminho);
      expect(resposta.status).toBe(404);
      expect(resposta.body).toEqual({ erro: 'Rota não encontrada' });
    }
  });

  it('só entrega a página em leitura: POST fora de /api é 404', async () => {
    const resposta = await request(app).post('/consultar').send({});

    expect(resposta.status).toBe(404);
    expect(resposta.body).toEqual({ erro: 'Rota não encontrada' });
  });
});

describe('API em /api', () => {
  it('responde nas rotas da API com o prefixo /api', async () => {
    const saude = await request(app).get('/api/health');
    expect(saude.status).toBe(200);
    expect(saude.body).toEqual({ status: 'ok' });

    const semToken = await request(app).get('/api/produtos');
    expect(semToken.status).toBe(401);
  });

  it('cadastra, entra e consulta o perfil', async () => {
    const usuario = { nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-forte-1' };
    await request(app).post('/api/auth/cadastro').send(usuario).expect(201);
    const login = await request(app).post('/api/auth/login').send(usuario).expect(200);

    const perfil = await request(app)
      .get('/api/auth/perfil')
      .set('Authorization', `Bearer ${login.body.tokenAcesso}`)
      .expect(200);
    expect(perfil.body.email).toBe('ana@exemplo.com');
  });

  it('rota inexistente da API é 404 em JSON, não a página do app', async () => {
    const resposta = await request(app).get('/api/nao-existe').set('Accept', 'text/html');

    expect(resposta.status).toBe(404);
    expect(resposta.body).toEqual({ erro: 'Rota não encontrada' });
  });

  it('serve o Swagger em /api/docs', async () => {
    const resposta = await request(app).get('/api/docs').redirects(1).expect(200);

    expect(resposta.text).toContain('swagger-ui');
  });

  it('não expõe o cabeçalho x-powered-by', async () => {
    for (const caminho of ['/', '/api/health']) {
      expect((await request(app).get(caminho)).headers['x-powered-by']).toBeUndefined();
    }
  });
});

describe('sem o frontend gerado', () => {
  it('serve só a API', async () => {
    const soApi = criarAppWeb(criarContextoDeTeste().servicos, null);

    await request(soApi).get('/api/health').expect(200);
    const resposta = await request(soApi).get('/consultar');
    expect(resposta.status).toBe(404);
    expect(resposta.body).toEqual({ erro: 'Rota não encontrada' });
  });
});
