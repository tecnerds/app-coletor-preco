import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import { ErroConflito } from '../service/erros.js';
import type { RepositorioUsuarioPorta } from '../service/portas/repositorios.js';
import type { NovoUsuario, PerfilUsuario, Usuario } from '../service/tipos.js';
import { ehViolacaoUnica } from './sqlite.js';

interface LinhaUsuario {
  id: number;
  nome: string;
  email: string;
  hash_senha: string;
  perfil: PerfilUsuario;
  ativo: number;
  criado_em: string;
}

export class RepositorioUsuario implements RepositorioUsuarioPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarPorId: StatementSync;
  private readonly sqlBuscarPorEmail: StatementSync;
  private readonly sqlListar: StatementSync;
  private readonly sqlAtualizar: StatementSync;
  private readonly sqlContar: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      'INSERT INTO usuarios (nome, email, hash_senha, perfil) VALUES (:nome, :email, :hashSenha, :perfil) RETURNING *',
    );
    this.sqlBuscarPorId = banco.prepare('SELECT * FROM usuarios WHERE id = ?');
    this.sqlBuscarPorEmail = banco.prepare('SELECT * FROM usuarios WHERE email = ?');
    this.sqlListar = banco.prepare('SELECT * FROM usuarios ORDER BY nome COLLATE NOCASE, id');
    this.sqlAtualizar = banco.prepare('UPDATE usuarios SET perfil = :perfil, ativo = :ativo WHERE id = :id RETURNING *');
    this.sqlContar = banco.prepare(
      "SELECT count(*) AS total, count(*) FILTER (WHERE ativo = 1 AND perfil = 'admin') AS admins FROM usuarios",
    );
  }

  inserir(novo: NovoUsuario): Usuario {
    try {
      return paraUsuario(this.sqlInserir.get({ ...novo }) as unknown as LinhaUsuario);
    } catch (erro) {
      if (ehViolacaoUnica(erro)) throw new ErroConflito('E-mail já cadastrado');
      throw erro;
    }
  }

  buscarPorId(id: number): Usuario | undefined {
    const linha = this.sqlBuscarPorId.get(id) as unknown as LinhaUsuario | undefined;
    return linha && paraUsuario(linha);
  }

  buscarPorEmail(email: string): Usuario | undefined {
    const linha = this.sqlBuscarPorEmail.get(email) as unknown as LinhaUsuario | undefined;
    return linha && paraUsuario(linha);
  }

  listar(): Usuario[] {
    return (this.sqlListar.all() as unknown as LinhaUsuario[]).map(paraUsuario);
  }

  atualizar(id: number, { perfil, ativo }: Pick<Usuario, 'perfil' | 'ativo'>): Usuario {
    return paraUsuario(this.sqlAtualizar.get({ id, perfil, ativo: ativo ? 1 : 0 }) as unknown as LinhaUsuario);
  }

  contar(): number {
    return this.totais().total;
  }

  contarAdminsAtivos(): number {
    return this.totais().admins;
  }

  private totais() {
    return this.sqlContar.get() as unknown as { total: number; admins: number };
  }
}

function paraUsuario(linha: LinhaUsuario): Usuario {
  return {
    id: linha.id,
    nome: linha.nome,
    email: linha.email,
    hashSenha: linha.hash_senha,
    perfil: linha.perfil,
    ativo: linha.ativo === 1,
    criadoEm: linha.criado_em,
  };
}
