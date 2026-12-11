import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { registrarLog } from '../../infraestrutura/log.js';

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
      path: req.path,
      statusCode,
      durationMs: Math.round(Number(process.hrtime.bigint() - inicio) / 10_000) / 100,
    });
  });

  next();
};
