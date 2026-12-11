import { gerarHashSenha, verificarSenha } from '../infraestrutura/senha.js';
import type { GerenciadorToken } from '../infraestrutura/token.js';
import { ErroNaoAutorizado, ErroNaoEncontrado, ErroValidacao } from './erros.js';
import type { RepositorioUsuarioPorta } from './portas/repositorios.js';
import { textoObrigatorio } from './texto.js';
import type { Usuario, UsuarioPublico } from './tipos.js';

const TAMANHO_MINIMO_SENHA = 8;
const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class ServicoAutenticacao {
  constructor(
    private readonly repositorioUsuario: RepositorioUsuarioPorta,
    private readonly gerenciadorToken: GerenciadorToken,
  ) {}

  async cadastrar(dados: { nome: string; email: string; senha: string }): Promise<UsuarioPublico> {
    const nome = textoObrigatorio(dados.nome, 'Nome');
    const email = normalizarEmail(dados.email);
    if (!FORMATO_EMAIL.test(email)) throw new ErroValidacao('E-mail inválido');
    if (dados.senha.length < TAMANHO_MINIMO_SENHA) {
      throw new ErroValidacao(`Senha deve ter no mínimo ${TAMANHO_MINIMO_SENHA} caracteres`);
    }

    const hashSenha = await gerarHashSenha(dados.senha);
    return paraPublico(this.repositorioUsuario.inserir({ nome, email, hashSenha }));
  }

  async entrar(email: string, senha: string): Promise<{ tokenAcesso: string }> {
    const usuario = this.repositorioUsuario.buscarPorEmail(normalizarEmail(email));
    // Mesma resposta para e-mail inexistente e senha errada, para não revelar quais e-mails existem.
    if (!usuario || !(await verificarSenha(senha, usuario.hashSenha))) {
      throw new ErroNaoAutorizado('E-mail ou senha inválidos');
    }
    return { tokenAcesso: this.gerenciadorToken.gerar(usuario.id) };
  }

  buscarPerfil(usuarioId: number): UsuarioPublico {
    const usuario = this.repositorioUsuario.buscarPorId(usuarioId);
    if (!usuario) throw new ErroNaoEncontrado('Usuário não encontrado');
    return paraPublico(usuario);
  }

  autenticarToken(token: string): number {
    return this.gerenciadorToken.verificar(token);
  }
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

function paraPublico({ hashSenha: _hashSenha, ...publico }: Usuario): UsuarioPublico {
  return publico;
}
