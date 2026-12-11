import { Router } from 'express';
import type { ServicoAutenticacao } from '../../service/servico-autenticacao.js';
import { esquemaCadastroUsuario, esquemaLogin } from '../esquemas.js';
import { criarMiddlewareAutenticar } from '../middlewares/autenticar.js';

export function criarRotasAutenticacao(servico: ServicoAutenticacao): Router {
  const rotas = Router();

  rotas.post('/cadastro', async (req, res) => {
    const dados = esquemaCadastroUsuario.parse(req.body);
    res.status(201).json(await servico.cadastrar(dados));
  });

  rotas.post('/login', async (req, res) => {
    const { email, senha } = esquemaLogin.parse(req.body);
    res.json(await servico.entrar(email, senha));
  });

  rotas.get('/perfil', criarMiddlewareAutenticar(servico), (_req, res) => {
    res.json(servico.buscarPerfil(res.locals.usuarioId));
  });

  return rotas;
}
