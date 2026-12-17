import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { cadastrarEEntrar, criarContextoDeTeste, criarRepositor } from '../auxiliares.js';

const beto = { nome: 'Beto', email: 'beto@exemplo.com', senha: 'senha-segura-456' };

describe('/usuarios', () => {
  let app: Express;
  let admin: string;
  const com = (token: string) => ({ Authorization: `Bearer ${token}` });
  const idDoAdmin = async () => (await request(app).get('/auth/perfil').set(com(admin))).body.id as number;
  const alterar = (id: number, campos: object, token = admin) => request(app).patch(`/usuarios/${id}`).set(com(token)).send(campos);

  beforeEach(async () => {
    ({ app } = criarContextoDeTeste());
    admin = await cadastrarEEntrar(app);
  });

  it('responde 401 sem token', async () => {
    expect((await request(app).get('/usuarios')).status).toBe(401);
    expect((await request(app).post('/usuarios').send(beto)).status).toBe(401);
    expect((await request(app).patch('/usuarios/1').send({ ativo: false })).status).toBe(401);
  });

  it('repositor recebe 403 em tudo', async () => {
    const { id, token } = await criarRepositor(app, admin);
    const respostas = [
      await request(app).get('/usuarios').set(com(token)),
      await request(app).post('/usuarios').set(com(token)).send({ ...beto, email: 'x@exemplo.com' }),
      await alterar(id, { perfil: 'admin' }, token),
    ];

    for (const resposta of respostas) {
      expect(resposta.status).toBe(403);
      expect(resposta.body).toEqual({ erro: 'Só o administrador pode fazer isso' });
    }
  });

  describe('POST', () => {
    it('cria um repositor, que já consegue entrar', async () => {
      const resposta = await request(app).post('/usuarios').set(com(admin)).send(beto);

      expect(resposta.status).toBe(201);
      expect(resposta.body).toMatchObject({ nome: 'Beto', email: beto.email, perfil: 'repositor', ativo: true });
      expect(resposta.body).not.toHaveProperty('hashSenha');
      const login = await request(app).post('/auth/login').send({ email: beto.email, senha: beto.senha });
      expect(login.status).toBe(200);
    });

    it('pode criar outro administrador', async () => {
      const resposta = await request(app).post('/usuarios').set(com(admin)).send({ ...beto, perfil: 'admin' });
      expect(resposta.body).toMatchObject({ perfil: 'admin' });
    });

    it('responde 409 para e-mail duplicado, sem diferenciar maiúsculas', async () => {
      await request(app).post('/usuarios').set(com(admin)).send(beto);
      const resposta = await request(app).post('/usuarios').set(com(admin)).send({ ...beto, email: 'BETO@exemplo.com' });

      expect(resposta.status).toBe(409);
      expect(resposta.body).toEqual({ erro: 'E-mail já cadastrado' });
    });

    it('responde 422 por campo para dados inválidos', async () => {
      const resposta = await request(app).post('/usuarios').set(com(admin)).send({ nome: 'B', email: 'x', senha: '1', perfil: 'rei' });

      expect(resposta.status).toBe(422);
      expect(resposta.body.detalhes.map((d: { campo: string }) => d.campo).sort()).toEqual(['email', 'perfil', 'senha']);
    });
  });

  it('GET lista em ordem de nome, sem a senha', async () => {
    await criarRepositor(app, admin);
    const resposta = await request(app).get('/usuarios').set(com(admin));

    expect(resposta.status).toBe(200);
    expect(resposta.body.map((u: { nome: string; perfil: string }) => [u.nome, u.perfil])).toEqual([
      ['Beto', 'repositor'],
      ['Coletor Teste', 'admin'],
    ]);
    expect(JSON.stringify(resposta.body)).not.toContain('hashSenha');
  });

  describe('PATCH', () => {
    it('conta desativada perde o acesso na hora e não entra mais; reativada, volta', async () => {
      const { id, token } = await criarRepositor(app, admin);
      expect((await request(app).get('/lojas').set(com(token))).status).toBe(200);

      const desativada = await alterar(id, { ativo: false });
      expect(desativada.status).toBe(200);
      expect(desativada.body).toMatchObject({ id, ativo: false });
      expect((await request(app).get('/lojas').set(com(token))).status).toBe(401);
      const login = await request(app).post('/auth/login').send({ email: beto.email, senha: beto.senha });
      expect(login.status).toBe(403);
      expect(login.body).toEqual({ erro: 'Conta desativada. Fale com o administrador.' });

      await alterar(id, { ativo: true });
      expect((await request(app).get('/lojas').set(com(token))).status).toBe(200);
    });

    it('com a senha errada, conta desativada responde como qualquer outra', async () => {
      const { id } = await criarRepositor(app, admin);
      await alterar(id, { ativo: false });
      const login = await request(app).post('/auth/login').send({ email: beto.email, senha: 'errada-123' });
      expect(login.status).toBe(401);
      expect(login.body).toEqual({ erro: 'E-mail ou senha inválidos' });
    });

    it('muda o perfil, e a mudança vale para o token que a pessoa já tem', async () => {
      const { id, token } = await criarRepositor(app, admin);
      await alterar(id, { perfil: 'admin' });
      expect((await request(app).get('/usuarios').set(com(token))).status).toBe(200);
    });

    it('o último administrador ativo não pode ser desativado nem rebaixado', async () => {
      const { id: idBeto } = await criarRepositor(app, admin);
      const idAdmin = await idDoAdmin();

      for (const campos of [{ ativo: false }, { perfil: 'repositor' }]) {
        const resposta = await alterar(idAdmin, campos);
        expect(resposta.status).toBe(422);
        expect(resposta.body).toEqual({ erro: 'O app precisa de pelo menos um administrador ativo' });
      }

      // Com outro admin ativo, pode.
      await alterar(idBeto, { perfil: 'admin' });
      expect((await alterar(idAdmin, { perfil: 'repositor' })).status).toBe(200);
    });

    it('admin desativado não conta como administrador ativo', async () => {
      const { id: idBeto } = await criarRepositor(app, admin);
      await alterar(idBeto, { perfil: 'admin' });
      await alterar(idBeto, { ativo: false });
      expect((await alterar(await idDoAdmin(), { ativo: false })).status).toBe(422);
    });

    it('responde 404 para usuário inexistente e 422 sem nada para mudar', async () => {
      expect((await alterar(999, { ativo: false })).status).toBe(404);
      expect((await alterar(await idDoAdmin(), {})).status).toBe(422);
    });
  });
});
