import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarAppWeb } from '../../index.js';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('observabilidade da API', () => {
  it('inclui request ID e registra caminho sem query string em JSON', async () => {
    const { app } = criarContextoDeTeste();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    const resposta = await request(app).get('/health?token=nao-registrar');
    const eventos = log.mock.calls.map(([linha]) => JSON.parse(String(linha)) as Record<string, unknown>);

    expect(resposta.headers['x-request-id']).toMatch(/^[\da-f-]{36}$/i);
    expect(eventos).toContainEqual(
      expect.objectContaining({
        level: 'info',
        event: 'http.request',
        requestId: resposta.headers['x-request-id'],
        method: 'GET',
        path: '/health',
        statusCode: 200,
      }),
    );
    expect(log.mock.calls.flat().join(' ')).not.toContain('nao-registrar');
  });

  it('registra o caminho completo, com /api e o recurso, mesmo em rota montada', async () => {
    const { servicos } = criarContextoDeTeste();
    const app = criarAppWeb(servicos, null);
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await request(app).get('/api/lojas/7?token=nao-registrar').expect(401);
    const eventos = aviso.mock.calls.map(([linha]) => JSON.parse(String(linha)) as Record<string, unknown>);

    expect(eventos).toContainEqual(expect.objectContaining({ event: 'http.request', path: '/api/lojas/7' }));
    expect(aviso.mock.calls.flat().join(' ')).not.toContain('nao-registrar');
  });

  it('registra erro 500 no log sem expor detalhes na resposta', async () => {
    const { app, servicos } = criarContextoDeTeste();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = await cadastrarEEntrar(app);
    vi.spyOn(servicos.lojas, 'listar').mockImplementation(() => {
      throw new Error('falha inesperada');
    });

    const resposta = await request(app).get('/lojas').set('Authorization', `Bearer ${token}`);
    const eventos = erro.mock.calls.map(([linha]) => JSON.parse(String(linha)) as Record<string, unknown>);

    expect(resposta.status).toBe(500);
    expect(resposta.body).toEqual({ erro: 'Erro interno' });
    expect(eventos).toContainEqual(
      expect.objectContaining({
        level: 'error',
        event: 'http.internal_error',
        errorMessage: 'falha inesperada',
        path: '/lojas',
      }),
    );
  });
});
