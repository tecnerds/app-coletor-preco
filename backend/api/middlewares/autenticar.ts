import type { RequestHandler } from 'express';
import { ErroNaoAutorizado } from '../../service/erros.js';
import type { ServicoAutenticacao } from '../../service/servico-autenticacao.js';

/** Exige `Authorization: Bearer <token>` e grava quem é em res.locals.usuario (e o id em usuarioId). */
export function criarMiddlewareAutenticar(servicoAutenticacao: ServicoAutenticacao): RequestHandler {
  return (req, res, next) => {
    const [esquema, token, ...resto] = (req.headers.authorization ?? '').split(' ');
    if (esquema !== 'Bearer' || !token || resto.length > 0) {
      throw new ErroNaoAutorizado('Token de acesso ausente ou malformado');
    }
    const usuario = servicoAutenticacao.autenticarToken(token);
    res.locals.usuario = usuario;
    res.locals.usuarioId = usuario.id;
    next();
  };
}
