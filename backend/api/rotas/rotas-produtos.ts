import { Router } from 'express';
import type { ServicoColeta } from '../../service/servico-coleta.js';
import type { ServicoProduto } from '../../service/servico-produto.js';
import { esquemaBusca, esquemaParametroId, esquemaProduto } from '../esquemas.js';
import { formatarConsultaPreco, formatarUltimoPreco } from '../formatacao.js';

/** O roteador já é montado atrás do middleware de autenticação. */
export function criarRotasProdutos(servico: ServicoProduto, servicoColeta: ServicoColeta): Router {
  const rotas = Router();

  rotas.post('/', (req, res) => {
    res.status(201).json(servico.criar(esquemaProduto.parse(req.body)));
  });

  rotas.get('/', (req, res) => {
    const { busca } = esquemaBusca.parse(req.query);
    res.json(servico.pesquisar(busca));
  });

  // Deve vir antes de /:id, senão "ean" seria lido como id.
  rotas.get('/ean/:ean', (req, res) => {
    res.json(servico.buscarPorEan(req.params.ean));
  });

  // Consulta de preço ao bipar: produto e último preço por loja numa única chamada.
  rotas.get('/ean/:ean/precos', (req, res) => {
    res.json(formatarConsultaPreco(servicoColeta.consultarPorEan(req.params.ean)));
  });

  rotas.get('/:id', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.buscarPorId(id));
  });

  rotas.get('/:id/ultimos-precos', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servicoColeta.ultimosPrecosPorLoja(id).map(formatarUltimoPreco));
  });

  return rotas;
}
