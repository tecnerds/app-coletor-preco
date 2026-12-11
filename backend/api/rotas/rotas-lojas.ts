import { Router } from 'express';
import type { ServicoLoja } from '../../service/servico-loja.js';
import { esquemaAtualizacaoLoja, esquemaLoja, esquemaParametroId } from '../esquemas.js';

/** O roteador já é montado atrás do middleware de autenticação. */
export function criarRotasLojas(servico: ServicoLoja): Router {
  const rotas = Router();

  rotas.post('/', (req, res) => {
    res.status(201).json(servico.criar(esquemaLoja.parse(req.body)));
  });

  rotas.get('/', (_req, res) => {
    res.json(servico.listar());
  });

  rotas.get('/:id', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.buscarPorId(id));
  });

  rotas.patch('/:id', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.atualizar(id, esquemaAtualizacaoLoja.parse(req.body)));
  });

  return rotas;
}
