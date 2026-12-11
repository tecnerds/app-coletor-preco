import jwt from 'jsonwebtoken';
import { ErroNaoAutorizado } from '../service/erros.js';

export class GerenciadorToken {
  constructor(
    private readonly segredo: string,
    private readonly expiracao: string,
  ) {}

  gerar(usuarioId: number): string {
    return jwt.sign({}, this.segredo, {
      algorithm: 'HS256',
      subject: String(usuarioId),
      expiresIn: this.expiracao as jwt.SignOptions['expiresIn'],
    });
  }

  /** Devolve o id do usuário ou lança ErroNaoAutorizado. */
  verificar(token: string): number {
    const invalido = () => new ErroNaoAutorizado('Token inválido ou expirado');
    let sub: string | undefined;
    try {
      sub = jwt.verify(token, this.segredo, { algorithms: ['HS256'] }).sub as string | undefined;
    } catch {
      throw invalido();
    }
    if (!sub || !/^\d+$/.test(sub)) throw invalido();
    return Number(sub);
  }
}
