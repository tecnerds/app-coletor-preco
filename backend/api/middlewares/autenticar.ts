import type { RequestHandler } from 'express';
import { ErroNaoAutorizado } from '../../service/erros.js';
import type { ServicoAutenticacao } from '../../service/servico-autenticacao.js';

/** Exige `Authorization: Bearer <token>` e grava o id do usuário em res.locals.usuarioId. */
export function criarMiddlewareAutenticar(servicoAutenticacao: ServicoAutenticacao): RequestHandler {
  return (req, res, next) => {
    const [esquema, token, ...resto] = (req.headers.authorization ?? '').split(' ');
    if (esquema !== 'Bearer' || !token || resto.length > 0) {
      throw new ErroNaoAutorizado('Token de acesso ausente ou malformado');
    }
    res.locals.usuarioId = servicoAutenticacao.autenticarToken(token);
    next();
  };
}
