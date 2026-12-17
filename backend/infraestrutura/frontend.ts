import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { registrarLog } from './log.js';

/** Página única do app (SPA), para qualquer rota das telas. Só o `nuxt generate` a cria; o `nuxt build` não. */
export const PAGINA_FRONTEND = '200.html';

/**
 * Caminho absoluto do frontend gerado. Sem ele, falha se for obrigatório (produção); senão avisa no
 * log e devolve null, e a API sobe sozinha (em desenvolvimento as telas vêm do `nuxt dev`).
 */
export function localizarFrontend(pasta: string, obrigatorio: boolean): string | null {
  const caminho = resolve(pasta);
  if (existsSync(join(caminho, PAGINA_FRONTEND))) return caminho;

  const mensagem = `Frontend não encontrado em ${caminho}. Gere com "npm run build" em frontend/ ou ajuste PASTA_FRONTEND`;
  if (obrigatorio) throw new Error(mensagem);
  registrarLog('warn', 'frontend.nao_encontrado', { pasta: caminho, message: mensagem });
  return null;
}
