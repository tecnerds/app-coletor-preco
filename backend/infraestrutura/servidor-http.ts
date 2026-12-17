import { readFileSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import { createServer as createServerHttps } from 'node:https';
import type { ArquivosHttps } from './configuracao.js';

/** Servidor HTTPS com o certificado informado; sem ele, HTTP. */
export function criarServidorHttp(app: RequestListener, https: ArquivosHttps | null): Server {
  if (!https) return createServer(app);
  return createServerHttps({ cert: readFileSync(https.certificado), key: readFileSync(https.chave) }, app);
}
