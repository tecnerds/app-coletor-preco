import { Router } from 'express';
import type { ServicoEstoque } from '../../service/servico-estoque.js';
import {
  esquemaAjuste,
  esquemaEntradaEstoque,
  esquemaFiltroExtrato,
  esquemaFiltroSaldos,
  esquemaInventario,
  esquemaParametroId,
  esquemaParametrosProduto,
} from '../esquemas.js';
import { formatarItemExtrato, formatarMovimento, formatarSaldo } from '../formatacao.js';

/** Montado em /lojas/:id/estoque, atrás da autenticação. */
export function criarRotasEstoque(servico: ServicoEstoque): Router {
  // mergeParams: o :id da loja vem do ponto de montagem.
  const rotas = Router({ mergeParams: true });

  rotas.get('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.listarSaldos(id, esquemaFiltroSaldos.parse(req.query)).map(formatarSaldo));
  });

  rotas.post('/entradas', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const dados = esquemaEntradaEstoque.parse(req.body);
    res.status(201).json(formatarMovimento(servico.registrarEntrada(id, dados, res.locals.usuarioId)));
  });

  rotas.post('/inventario', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const dados = esquemaInventario.parse(req.body);
    res.status(201).json(formatarMovimento(servico.registrarInventario(id, dados, res.locals.usuarioId)));
  });

  rotas.post('/ajustes', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const dados = esquemaAjuste.parse(req.body);
    res.status(201).json(formatarMovimento(servico.registrarAjuste(id, dados, res.locals.usuarioId)));
  });

  rotas.get('/:produtoId', (req, res) => {
    const { id, produtoId } = esquemaParametrosProduto.parse(req.params);
    res.json(formatarSaldo(servico.saldoDoProduto(id, produtoId)));
  });

  rotas.get('/:produtoId/movimentos', (req, res) => {
    const { id, produtoId } = esquemaParametrosProduto.parse(req.params);
    const filtro = esquemaFiltroExtrato.parse(req.query);
    res.json(servico.extrato(id, produtoId, filtro).map(formatarItemExtrato));
  });

  return rotas;
}
