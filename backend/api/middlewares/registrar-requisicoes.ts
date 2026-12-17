import { randomUUID } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { registrarLog } from '../../infraestrutura/log.js';

/** Caminho pedido, sem a query. `req.path` não serve para o log: dentro de uma rota montada, perde o prefixo. */
export function caminhoCompleto(req: Request): string {
  return req.originalUrl.split('?', 1)[0] ?? req.path;
}

export const registrarRequisicoes: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const inicio = process.hrtime.bigint();

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.once('finish', () => {
    const statusCode = res.statusCode;
    const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';

    registrarLog(level, 'http.request', {
      requestId,
      method: req.method,
      path: caminhoCompleto(req),
      statusCode,
      durationMs: Math.round(Number(process.hrtime.bigint() - inicio) / 10_000) / 100,
    });
  });

  next();
};
