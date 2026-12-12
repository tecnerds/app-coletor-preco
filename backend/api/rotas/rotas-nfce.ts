import express, { Router } from 'express';
import type { ServicoNfce } from '../../service/servico-nfce.js';
import {
  esquemaFiltroNfce,
  esquemaLoteNfce,
  esquemaParametroId,
  esquemaParametrosCaixa,
  esquemaParametrosNfce,
  esquemaPlanilha,
} from '../esquemas.js';
import {
  formatarCaixa,
  formatarConferencia,
  formatarNfce,
  formatarPreviaNfce,
  formatarResumoNfce,
} from '../formatacao.js';

/** A planilha do Gerenciador de XML chega crua: o frontend manda application/vnd.ms-excel. */
const TIPOS_PLANILHA = ['application/vnd.ms-excel', 'application/octet-stream'];
const LIMITE_PLANILHA = '10mb';

/** Montado em /lojas/:id/nfce, atrás da autenticação. */
export function criarRotasNfce(servico: ServicoNfce): Router {
  const rotas = Router({ mergeParams: true });

  rotas.post('/previa', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const { arquivos } = esquemaLoteNfce.parse(req.body);
    res.json(formatarPreviaNfce(servico.previa(id, arquivos)));
  });

  rotas.post('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    const { arquivos } = esquemaLoteNfce.parse(req.body);
    const resultado = servico.importar(id, arquivos, res.locals.usuarioId);
    // Lote sem nada novo não cria importação.
    res.status(resultado.importacaoId === null ? 200 : 201).json(resultado);
  });

  rotas.post('/conferencia', express.raw({ type: TIPOS_PLANILHA, limit: LIMITE_PLANILHA }), (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(formatarConferencia(servico.conferir(id, esquemaPlanilha.parse(req.body))));
  });

  rotas.get('/', (req, res) => {
    const { id } = esquemaParametroId.parse(req.params);
    res.json(servico.listar(id, esquemaFiltroNfce.parse(req.query)).map(formatarResumoNfce));
  });

  rotas.get('/:chave', (req, res) => {
    const { id, chave } = esquemaParametrosNfce.parse(req.params);
    res.json(formatarNfce(servico.buscar(id, chave)));
  });

  return rotas;
}

/** Montado em /lojas/:id/produtos/:produtoId/caixa, atrás da autenticação. */
export function criarRotasCaixa(servico: ServicoNfce): Router {
  const rotas = Router({ mergeParams: true });

  rotas.get('/', (req, res) => {
    const { id, produtoId } = esquemaParametrosCaixa.parse(req.params);
    res.json(formatarCaixa(servico.caixa(id, produtoId)));
  });

  return rotas;
}
