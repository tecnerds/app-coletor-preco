import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { descreverErro, registrarLog } from '../../infraestrutura/log.js';
import {
  ErroConflito,
  ErroIndisponivel,
  ErroNaoAutorizado,
  ErroNaoEncontrado,
  ErroPrecoSuspeito,
  ErroSemPermissao,
  ErroValidacao,
} from '../../service/erros.js';
import { formatarUltimoPreco } from '../formatacao.js';
import { caminhoCompleto } from './registrar-requisicoes.js';

export const tratarRotaNaoEncontrada: RequestHandler = (_req, res) => {
  res.status(404).json({ erro: 'Rota não encontrada' });
};

// O Express só reconhece error handler com 4 parâmetros.
export const tratarErros: ErrorRequestHandler = (erro, req, res, _next) => {
  if (erro instanceof ZodError) {
    const detalhes = erro.issues.map((problema) => ({
      campo: problema.path.join('.'),
      mensagem: problema.message,
    }));
    res.status(422).json({ erro: 'Dados inválidos', detalhes });
  } else if (erro instanceof ErroValidacao) {
    res.status(422).json({ erro: erro.message });
  } else if (erro instanceof ErroNaoEncontrado) {
    res.status(404).json({ erro: erro.message });
  } else if (erro instanceof ErroPrecoSuspeito) {
    res.status(409).json({
      erro: erro.message,
      codigo: 'preco_suspeito',
      referencia: erro.referencia && formatarUltimoPreco(erro.referencia),
    });
  } else if (erro instanceof ErroConflito) {
    res.status(409).json({ erro: erro.message });
  } else if (erro instanceof ErroNaoAutorizado) {
    res.status(401).json({ erro: erro.message });
  } else if (erro instanceof ErroSemPermissao) {
    res.status(403).json({ erro: erro.message });
  } else if (erro instanceof ErroIndisponivel) {
    res.status(503).json({ erro: erro.message });
  } else if (erro?.type === 'entity.parse.failed') {
    res.status(400).json({ erro: 'JSON inválido' });
  } else if (erro?.type === 'entity.too.large') {
    res.status(413).json({ erro: 'Corpo da requisição grande demais' });
  } else if (erro?.status === 400) {
    // Corpo que o parser não conseguiu ler, como um gzip corrompido.
    res.status(400).json({ erro: 'Corpo da requisição inválido' });
  } else {
    registrarLog('error', 'http.internal_error', {
      ...descreverErro(erro),
      requestId: typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined,
      method: req.method,
      path: caminhoCompleto(req),
    });
    res.status(500).json({ erro: 'Erro interno' });
  }
};
