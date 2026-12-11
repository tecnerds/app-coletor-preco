import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { criarContextoDeTeste } from '../auxiliares.js';

describe('comportamentos gerais da API', () => {
  it('responde 400 para JSON malformado', async () => {
    const { app } = criarContextoDeTeste();
    const resposta = await request(app).post('/auth/login').set('Content-Type', 'application/json').send('{ quebrado');

    expect(resposta.status).toBe(400);
    expect(resposta.body).toEqual({ erro: 'JSON inválido' });
  });

  it('responde 404 para rota inexistente', async () => {
    const { app } = criarContextoDeTeste();
    const resposta = await request(app).get('/nao-existe');

    expect(resposta.status).toBe(404);
    expect(resposta.body).toEqual({ erro: 'Rota não encontrada' });
  });

  it('não expõe o cabeçalho x-powered-by', async () => {
    const { app } = criarContextoDeTeste();
    const resposta = await request(app).get('/health');
    expect(resposta.headers['x-powered-by']).toBeUndefined();
  });

  it('responde 413 JSON para corpo acima de 100kb', async () => {
    const { app } = criarContextoDeTeste();
    const resposta = await request(app).post('/auth/login').send({ email: 'a'.repeat(200_000), senha: 'x' });

    expect(resposta.status).toBe(413);
    expect(resposta.body).toHaveProperty('erro');
  });
});
