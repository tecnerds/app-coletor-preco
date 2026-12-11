import { Router } from 'express';
import type { ServicoColeta } from '../../service/servico-coleta.js';
import { esquemaColeta, esquemaFiltroColetas } from '../esquemas.js';
import { formatarColeta, formatarColetaDetalhada } from '../formatacao.js';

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
    res.json(servico.listar(filtro).map(formatarColetaDetalhada));
  });

  return rotas;
}
