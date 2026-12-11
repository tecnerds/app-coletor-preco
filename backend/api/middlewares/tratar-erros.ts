import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { enviarAlertaWebhook } from '../../infraestrutura/alerta-webhook.js';
import { descreverErro, registrarLog } from '../../infraestrutura/log.js';
import { ErroConflito, ErroNaoAutorizado, ErroNaoEncontrado, ErroValidacao } from '../../service/erros.js';

export const tratarRotaNaoEncontrada: RequestHandler = (_req, res) => {
  res.status(404).json({ erro: 'Rota não encontrada' });
};

// O Express só reconhece error handler com 4 parâmetros.
export function criarTratadorErros(webhookUrl?: string): ErrorRequestHandler {
  return (erro, req, res, _next) => {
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
    } else if (erro instanceof ErroConflito) {
      res.status(409).json({ erro: erro.message });
    } else if (erro instanceof ErroNaoAutorizado) {
      res.status(401).json({ erro: erro.message });
    } else if (erro?.type === 'entity.parse.failed') {
      res.status(400).json({ erro: 'JSON inválido' });
    } else if (erro?.type === 'entity.too.large') {
      res.status(413).json({ erro: 'Corpo da requisição grande demais' });
    } else {
      const detalhesErro = descreverErro(erro);
      const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;

      registrarLog('error', 'http.internal_error', {
        ...detalhesErro,
        requestId,
        method: req.method,
        path: req.path,
      });
      void enviarAlertaWebhook(webhookUrl, {
        event: 'http.server_error',
        severity: 'critical',
        message: 'A API respondeu com erro interno',
        requestId,
        method: req.method,
        path: req.path,
        statusCode: 500,
        errorType: detalhesErro.errorName,
      });
      res.status(500).json({ erro: 'Erro interno' });
    }
  };
}
