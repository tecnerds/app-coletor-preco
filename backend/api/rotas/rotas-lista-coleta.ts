import { Router } from 'express';
import type { ServicoListaColeta } from '../../service/servico-lista-coleta.js';
import { esquemaAjusteLista, esquemaParametroId, esquemaParametroProdutoId, esquemaParametrosProduto } from '../esquemas.js';
import { formatarListaColeta } from '../formatacao.js';

/** Montado em /lojas/:id/lista-coleta, atrás da autenticação: o que conferir nesta loja. */
export function criarRotasListaColeta(servico: ServicoListaColeta): Router {
  // mergeParams: o :id da loja vem do ponto de montagem.
  const rotas = Router({ mergeParams: true });

  rotas.get('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(formatarListaColeta(servico.listar(id)));
  });

  rotas.put('/:produtoId/nao-encontrado', (req, res) => {
    const { id, produtoId } = esquemaParametrosProduto.parse(req.params);
    servico.marcarNaoEncontrado(id, produtoId, res.locals.usuario);
    res.status(204).end();
  });

  rotas.delete('/:produtoId/nao-encontrado', (req, res) => {
    const { id, produtoId } = esquemaParametrosProduto.parse(req.params);
    servico.desmarcarNaoEncontrado(id, produtoId);
    res.status(204).end();
  });

  return rotas;
}

/** Ajustes que valem para todas as lojas, atrás da autenticação; o serviço recusa quem não é administrador. */
export function criarRotasAjustesLista(servico: ServicoListaColeta): Router {
  const rotas = Router();

  rotas.get('/', (_req, res) => {
    res.json(servico.listarAjustes(res.locals.usuario));
  });

  rotas.put('/:produtoId', (req, res) => {
    const { produtoId } = esquemaParametroProdutoId.parse(req.params);
    const { tipo } = esquemaAjusteLista.parse(req.body);
    servico.ajustar(produtoId, tipo, res.locals.usuario);
    res.status(204).end();
  });

  rotas.delete('/:produtoId', (req, res) => {
    const { produtoId } = esquemaParametroProdutoId.parse(req.params);
    servico.removerAjuste(produtoId, res.locals.usuario);
    res.status(204).end();
  });

  return rotas;
}
