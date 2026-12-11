import { Router } from 'express';
import type { ServicoImportacao } from '../../service/servico-importacao.js';
import { esquemaArquivoImportacao, esquemaParametroId } from '../esquemas.js';
import { formatarImportacao } from '../formatacao.js';

/** Montado em /lojas/:id/importacoes, atrás da autenticação. */
export function criarRotasImportacoes(servico: ServicoImportacao): Router {
  const rotas = Router({ mergeParams: true });

  rotas.post('/previa', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.previa(id, esquemaArquivoImportacao.parse(req.body)));
  });

  rotas.post('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const arquivo = esquemaArquivoImportacao.parse(req.body);
    res.status(201).json(servico.importar(id, arquivo, res.locals.usuarioId));
  });

  rotas.get('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.listar(id).map(formatarImportacao));
  });

  return rotas;
}
