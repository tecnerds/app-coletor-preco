import { Router } from 'express';
import type { ServicoUsuario } from '../../service/servico-usuario.js';
import { esquemaAtualizacaoUsuario, esquemaNovoUsuario, esquemaParametroId } from '../esquemas.js';

/** Contas da equipe, atrás da autenticação; o serviço recusa quem não é administrador. */
export function criarRotasUsuarios(servico: ServicoUsuario): Router {
  const rotas = Router();

  rotas.get('/', (_req, res) => {
    res.json(servico.listar(res.locals.usuario));
  });

  rotas.post('/', async (req, res) => {
    res.status(201).json(await servico.criar(esquemaNovoUsuario.parse(req.body), res.locals.usuario));
  });

  rotas.patch('/:id', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.atualizar(id, esquemaAtualizacaoUsuario.parse(req.body), res.locals.usuario));
  });

  return rotas;
}
