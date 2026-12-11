import { Router } from 'express';
import type { ServicoColeta } from '../../service/servico-coleta.js';
import { esquemaBusca, esquemaParametroId } from '../esquemas.js';
import { formatarPrecoNaLoja } from '../formatacao.js';

/** Montado em /lojas/:id/precos, atrás da autenticação: consulta de preço por nome, código ou EAN. */
export function criarRotasPrecos(servico: ServicoColeta): Router {
  // mergeParams: o :id da loja vem do ponto de montagem.
  const rotas = Router({ mergeParams: true });

  rotas.get('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const { busca } = esquemaBusca.parse(req.query);
    res.json(servico.pesquisarPrecosDaLoja(id, busca).map(formatarPrecoNaLoja));
  });

  return rotas;
}
