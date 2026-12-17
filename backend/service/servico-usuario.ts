import { ErroNaoEncontrado, ErroSemPermissao, ErroValidacao } from './erros.js';
import { paraPublico, prepararUsuario, type DadosNovoUsuario } from './novo-usuario.js';
import type { RepositorioUsuarioPorta } from './portas/repositorios.js';
import type { PerfilUsuario, UsuarioAutenticado, UsuarioPublico } from './tipos.js';

/** Contas da equipe. Tudo aqui é só do administrador. */
export class ServicoUsuario {
  constructor(private readonly repositorioUsuario: RepositorioUsuarioPorta) {}

  listar(solicitante: UsuarioAutenticado): UsuarioPublico[] {
    exigirAdmin(solicitante);
    return this.repositorioUsuario.listar().map(paraPublico);
  }

  async criar(dados: DadosNovoUsuario & { perfil?: PerfilUsuario }, solicitante: UsuarioAutenticado): Promise<UsuarioPublico> {
    exigirAdmin(solicitante);
    return paraPublico(this.repositorioUsuario.inserir(await prepararUsuario(dados, dados.perfil ?? 'repositor')));
  }

  atualizar(
    id: number,
    campos: { perfil?: PerfilUsuario; ativo?: boolean },
    solicitante: UsuarioAutenticado,
  ): UsuarioPublico {
    exigirAdmin(solicitante);
    const atual = this.repositorioUsuario.buscarPorId(id);
    if (!atual) throw new ErroNaoEncontrado('Usuário não encontrado');

    const novo = { perfil: campos.perfil ?? atual.perfil, ativo: campos.ativo ?? atual.ativo };
    const eraAdmin = atual.ativo && atual.perfil === 'admin';
    const continuaAdmin = novo.ativo && novo.perfil === 'admin';
    // Sem nenhum admin, ninguém mais conseguiria criar ou reativar contas pelo app.
    if (eraAdmin && !continuaAdmin && this.repositorioUsuario.contarAdminsAtivos() === 1) {
      throw new ErroValidacao('O app precisa de pelo menos um administrador ativo');
    }
    return paraPublico(this.repositorioUsuario.atualizar(id, novo));
  }
}

function exigirAdmin(solicitante: UsuarioAutenticado): void {
  if (solicitante.perfil !== 'admin') throw new ErroSemPermissao('Só o administrador pode fazer isso');
}
