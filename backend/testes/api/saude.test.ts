import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { criarContextoDeTeste } from '../auxiliares.js';

describe('GET /health', () => {
  it('responde 200 com status ok', async () => {
    const { app } = criarContextoDeTeste();
    const resposta = await request(app).get('/health');

    expect(resposta.status).toBe(200);
    expect(resposta.body).toEqual({ status: 'ok' });
  });
});
