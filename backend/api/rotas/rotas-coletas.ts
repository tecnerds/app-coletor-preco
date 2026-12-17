import { Router } from 'express';
import type { ServicoColeta } from '../../service/servico-coleta.js';
import { esquemaColeta, esquemaFiltroColetas, esquemaParametroId } from '../esquemas.js';
import { formatarColeta, formatarColetaListada } from '../formatacao.js';

/** O roteador já é montado atrás do middleware de autenticação. */
export function criarRotasColetas(servico: ServicoColeta): Router {
  const rotas = Router();

  rotas.post('/', (req, res) => {
    const dados = esquemaColeta.parse(req.body);
    // coletadoPor vem sempre do token, nunca do corpo.
    res.status(201).json(formatarColeta(servico.registrar(dados, res.locals.usuarioId)));
  });

  rotas.get('/', (req, res) => {
    const filtro = esquemaFiltroColetas.parse(req.query);
    res.json(servico.listar(filtro, res.locals.usuario).map(formatarColetaListada));
  });

  rotas.delete('/:id', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    servico.excluir(id, res.locals.usuario);
    res.status(204).end();
  });

  return rotas;
}
