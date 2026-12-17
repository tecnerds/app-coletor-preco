import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste } from '../auxiliares.js';

const dados = { nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-forte-1' };

describe('/auth', () => {
  describe('POST /auth/cadastro', () => {
    it('cadastra e responde 201 sem hashSenha', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).post('/auth/cadastro').send(dados);

      expect(resposta.status).toBe(201);
      expect(resposta.body).toMatchObject({ nome: 'Ana', email: 'ana@exemplo.com' });
      expect(resposta.body).not.toHaveProperty('hashSenha');
      expect(resposta.body).not.toHaveProperty('senha');
    });

    it('a primeira conta é a do administrador', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).post('/auth/cadastro').send(dados);

      expect(resposta.body).toMatchObject({ perfil: 'admin', ativo: true });
    });

    it('depois da primeira conta o cadastro fecha: 403, mesmo com outro e-mail', async () => {
      const { app, banco } = criarContextoDeTeste();
      await request(app).post('/auth/cadastro').send(dados);
      const resposta = await request(app).post('/auth/cadastro').send({ ...dados, email: 'estranho@exemplo.com' });

      expect(resposta.status).toBe(403);
      expect(resposta.body).toEqual({ erro: 'O cadastro é feito pelo administrador. Peça a ele para criar a sua conta.' });
      expect(banco.prepare('SELECT count(*) AS total FROM usuarios').get()).toEqual({ total: 1 });
    });

    it('dois cadastros ao mesmo tempo criam só uma conta', async () => {
      const { app, banco } = criarContextoDeTeste();
      const respostas = await Promise.all([
        request(app).post('/auth/cadastro').send(dados),
        request(app).post('/auth/cadastro').send({ ...dados, email: 'outro@exemplo.com' }),
      ]);

      expect(respostas.map((r) => r.status).sort()).toEqual([201, 403]);
      expect(banco.prepare('SELECT count(*) AS total FROM usuarios').get()).toEqual({ total: 1 });
    });

    it('responde 422 com detalhes para e-mail inválido', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).post('/auth/cadastro').send({ ...dados, email: 'invalido' });

      expect(resposta.status).toBe(422);
      expect(resposta.body.erro).toBe('Dados inválidos');
      expect(resposta.body.detalhes).toEqual([expect.objectContaining({ campo: 'email' })]);
    });

    it('responde 422 com detalhes para senha curta', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).post('/auth/cadastro').send({ ...dados, senha: '123' });

      expect(resposta.status).toBe(422);
      expect(resposta.body.detalhes).toEqual([expect.objectContaining({ campo: 'senha' })]);
    });

    it('responde 422 com detalhes quando faltam campos', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).post('/auth/cadastro').send({});

      expect(resposta.status).toBe(422);
      expect(resposta.body.detalhes.map((d: { campo: string }) => d.campo).sort()).toEqual(['email', 'nome', 'senha']);
    });
  });

  describe('POST /auth/login', () => {
    it('responde 200 com tokenAcesso', async () => {
      const { app } = criarContextoDeTeste();
      await request(app).post('/auth/cadastro').send(dados);
      const resposta = await request(app).post('/auth/login').send({ email: dados.email, senha: dados.senha });

      expect(resposta.status).toBe(200);
      expect(typeof resposta.body.tokenAcesso).toBe('string');
    });

    it('responde 401 com a mesma mensagem para senha errada e e-mail inexistente', async () => {
      const { app } = criarContextoDeTeste();
      await request(app).post('/auth/cadastro').send(dados);

      const senhaErrada = await request(app).post('/auth/login').send({ email: dados.email, senha: 'errada-123' });
      const emailInexistente = await request(app).post('/auth/login').send({ email: 'x@y.com', senha: dados.senha });

      expect(senhaErrada.status).toBe(401);
      expect(emailInexistente.status).toBe(401);
      expect(senhaErrada.body).toEqual({ erro: 'E-mail ou senha inválidos' });
      expect(emailInexistente.body).toEqual(senhaErrada.body);
    });
  });

  describe('GET /auth/perfil', () => {
    it('responde 401 sem token', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).get('/auth/perfil');

      expect(resposta.status).toBe(401);
      expect(resposta.body).toHaveProperty('erro');
    });

    it('responde 401 com token malformado', async () => {
      const { app } = criarContextoDeTeste();
      const resposta = await request(app).get('/auth/perfil').set('Authorization', 'Bearer lixo');
      expect(resposta.status).toBe(401);
    });

    it('responde 401 com esquema de autorização diferente de Bearer', async () => {
      const { app } = criarContextoDeTeste();
      const token = await cadastrarEEntrar(app);
      const resposta = await request(app).get('/auth/perfil').set('Authorization', `Basic ${token}`);
      expect(resposta.status).toBe(401);
    });

    it('responde 200 com o perfil quando há token', async () => {
      const { app } = criarContextoDeTeste();
      const token = await cadastrarEEntrar(app, dados);
      const resposta = await request(app).get('/auth/perfil').set('Authorization', `Bearer ${token}`);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toMatchObject({ email: dados.email, perfil: 'admin', ativo: true });
      expect(resposta.body).not.toHaveProperty('hashSenha');
    });
  });
});
