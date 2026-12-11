import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { criarContextoDeTeste } from '../auxiliares.js';

describe('documentação OpenAPI', () => {
  it('serve Swagger UI e documenta o fluxo de login de ponta a ponta', async () => {
    const { app } = criarContextoDeTeste();

    const interfaceSwagger = await request(app).get('/docs').redirects(1).expect(200);
    expect(interfaceSwagger.text).toContain('swagger-ui');
    const inicializacaoSwagger = await request(app).get('/docs/swagger-ui-init.js').expect(200);
    expect(inicializacaoSwagger.text).toContain('/auth/login');

    const respostaOpenApi = await request(app).get('/openapi.json').expect(200);
    const especificacao = respostaOpenApi.body;
    expect(especificacao.openapi).toBe('3.0.3');
    expect(Object.keys(especificacao.paths)).toEqual(['/auth/cadastro', '/auth/login']);
    expect(Object.keys(especificacao.paths['/auth/cadastro'])).toEqual(['post']);
    expect(especificacao.paths['/auth/cadastro'].post.requestBody.content['application/json'].schema).toMatchObject({
      type: 'object',
      required: ['nome', 'email', 'senha'],
      properties: {
        nome: { type: 'string' },
        email: { type: 'string', format: 'email' },
        senha: { type: 'string', minLength: 8 },
      },
      additionalProperties: true,
    });
    expect(
      especificacao.paths['/auth/cadastro'].post.responses['201'].content['application/json'].schema.properties,
    ).toMatchObject({
      id: { type: 'integer' },
      nome: { type: 'string' },
      email: { type: 'string' },
      criadoEm: { type: 'string' },
    });
    expect(Object.keys(especificacao.paths['/auth/login'])).toEqual(['post']);
    expect(especificacao.paths['/auth/login'].post.requestBody.content['application/json'].schema).toMatchObject({
      type: 'object',
      required: ['email', 'senha'],
      properties: {
        email: { type: 'string' },
        senha: { type: 'string' },
      },
      additionalProperties: true,
    });
    expect(
      especificacao.paths['/auth/login'].post.responses['200'].content['application/json'].schema.properties,
    ).toEqual({ tokenAcesso: { type: 'string' } });

    const credenciais = { nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-forte-1' };
    const cadastro = await request(app).post('/auth/cadastro').send(credenciais).expect(201);
    expect(cadastro.body).toEqual({
      id: expect.any(Number),
      nome: credenciais.nome,
      email: credenciais.email,
      criadoEm: expect.any(String),
    });
    const login = await request(app).post('/auth/login').send({
      email: credenciais.email,
      senha: credenciais.senha,
    });

    expect(login.status).toBe(200);
    expect(login.body).toEqual({ tokenAcesso: expect.any(String) });
  });
});
