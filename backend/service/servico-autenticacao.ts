import { verificarSenha } from '../infraestrutura/senha.js';
import type { GerenciadorToken } from '../infraestrutura/token.js';
import { ErroNaoAutorizado, ErroNaoEncontrado, ErroSemPermissao } from './erros.js';
import { normalizarEmail, paraPublico, prepararUsuario, type DadosNovoUsuario } from './novo-usuario.js';
import type { RepositorioUsuarioPorta } from './portas/repositorios.js';
import type { UsuarioAutenticado, UsuarioPublico } from './tipos.js';

export class ServicoAutenticacao {
  constructor(
    private readonly repositorioUsuario: RepositorioUsuarioPorta,
    private readonly gerenciadorToken: GerenciadorToken,
  ) {}

  /** Só a primeira conta, que é a do administrador. As outras, é ele quem cria (ServicoUsuario). */
  async cadastrar(dados: DadosNovoUsuario): Promise<UsuarioPublico> {
    this.exigirPrimeiraConta();
    const novo = await prepararUsuario(dados, 'admin');
    // De novo depois do hash, que é assíncrono: outro cadastro pode ter entrado no meio.
    this.exigirPrimeiraConta();
    return paraPublico(this.repositorioUsuario.inserir(novo));
  }

  async entrar(email: string, senha: string): Promise<{ tokenAcesso: string }> {
    const usuario = this.repositorioUsuario.buscarPorEmail(normalizarEmail(email));
    // Mesma resposta para e-mail inexistente e senha errada, para não revelar quais e-mails existem.
    if (!usuario || !(await verificarSenha(senha, usuario.hashSenha))) {
      throw new ErroNaoAutorizado('E-mail ou senha inválidos');
    }
    if (!usuario.ativo) throw new ErroSemPermissao('Conta desativada. Fale com o administrador.');
    return { tokenAcesso: this.gerenciadorToken.gerar(usuario.id) };
  }

  buscarPerfil(usuarioId: number): UsuarioPublico {
    const usuario = this.repositorioUsuario.buscarPorId(usuarioId);
    if (!usuario) throw new ErroNaoEncontrado('Usuário não encontrado');
    return paraPublico(usuario);
  }

  /** O perfil e a situação vêm do banco, não do token: desativar ou mudar o perfil vale na hora. */
  autenticarToken(token: string): UsuarioAutenticado {
    const usuario = this.repositorioUsuario.buscarPorId(this.gerenciadorToken.verificar(token));
    if (!usuario?.ativo) throw new ErroNaoAutorizado('Token inválido ou expirado');
    return { id: usuario.id, perfil: usuario.perfil };
  }

  private exigirPrimeiraConta(): void {
    if (this.repositorioUsuario.contar() > 0) {
      throw new ErroSemPermissao('O cadastro é feito pelo administrador. Peça a ele para criar a sua conta.');
    }
  }
}
