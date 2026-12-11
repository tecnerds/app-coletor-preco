import type { Express } from 'express';
import request from 'supertest';
import { abrirBanco, type Banco } from '../infraestrutura/banco.js';
import { criarApp, criarServicos, type Servicos } from '../index.js';

/** Monta app, banco e serviços reais sobre um banco SQLite em memória. */
export function criarContextoDeTeste(): { app: Express; banco: Banco; servicos: Servicos } {
  const banco = abrirBanco(':memory:');
  const servicos = criarServicos(banco, { segredoJwt: 'segredo-de-teste', expiracaoToken: '1h' });
  return { app: criarApp(servicos), banco, servicos };
}

/** Cadastra um usuário, faz login e devolve o token de acesso. */
export async function cadastrarEEntrar(
  app: Express,
  dados: { nome: string; email: string; senha: string } = {
    nome: 'Coletor Teste',
    email: 'coletor@exemplo.com',
    senha: 'senha-segura-123',
  },
): Promise<string> {
  await request(app).post('/auth/cadastro').send(dados);
  const resposta = await request(app).post('/auth/login').send({ email: dados.email, senha: dados.senha });
  return resposta.body.tokenAcesso as string;
}
