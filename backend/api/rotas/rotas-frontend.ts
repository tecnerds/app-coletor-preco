import { extname, sep } from 'node:path';
import express, { Router } from 'express';
import { PAGINA_FRONTEND } from '../../infraestrutura/frontend.js';

const CACHE_PERMANENTE = 'public, max-age=31536000, immutable';
const SEM_CACHE = 'no-cache';

/**
 * Montado na raiz, depois de /api: arquivos do frontend gerado e, nas rotas das telas, a página do app.
 * `pasta` precisa ser absoluta.
 */
export function criarRotasFrontend(pasta: string): Router {
  const rotas = Router();
  const pastaNuxt = pasta + sep + '_nuxt' + sep;
  // O app consulta este arquivo para saber se saiu uma versão nova.
  const versaoAtual = pastaNuxt + ['builds', 'latest.json'].join(sep);

  rotas.use(
    express.static(pasta, {
      index: false,
      redirect: false,
      setHeaders(res, arquivo) {
        if (arquivo === versaoAtual) res.setHeader('Cache-Control', SEM_CACHE);
        // Os demais arquivos de _nuxt têm hash no nome: conteúdo novo ganha nome novo.
        else if (arquivo.startsWith(pastaNuxt)) res.setHeader('Cache-Control', CACHE_PERMANENTE);
      },
    }),
  );

  // rotas.get também atende HEAD.
  rotas.get('/{*caminho}', (req, res, next) => {
    // Arquivo que não existe é 404: depois de um deploy, a página no lugar de um .js antigo quebraria o app.
    if (extname(req.path)) return next();
    // `root` é necessário: a pasta .output começa com ponto, e o sendFile recusa isso no caminho.
    res.sendFile(PAGINA_FRONTEND, { root: pasta, cacheControl: false, headers: { 'Cache-Control': SEM_CACHE } });
  });

  return rotas;
}
