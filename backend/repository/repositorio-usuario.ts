import type { StatementSync } from 'node:sqlite';
import type { Banco } from '../infraestrutura/banco.js';
import { ErroConflito } from '../service/erros.js';
import type { RepositorioUsuarioPorta } from '../service/portas/repositorios.js';
import type { NovoUsuario, Usuario } from '../service/tipos.js';
import { ehViolacaoUnica } from './sqlite.js';

interface LinhaUsuario {
  id: number;
  nome: string;
  email: string;
  hash_senha: string;
  criado_em: string;
}

export class RepositorioUsuario implements RepositorioUsuarioPorta {
  private readonly sqlInserir: StatementSync;
  private readonly sqlBuscarPorId: StatementSync;
  private readonly sqlBuscarPorEmail: StatementSync;

  constructor(banco: Banco) {
    this.sqlInserir = banco.prepare(
      'INSERT INTO usuarios (nome, email, hash_senha) VALUES (:nome, :email, :hashSenha) RETURNING *',
    );
    this.sqlBuscarPorId = banco.prepare('SELECT * FROM usuarios WHERE id = ?');
    this.sqlBuscarPorEmail = banco.prepare('SELECT * FROM usuarios WHERE email = ?');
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
}

function paraUsuario(linha: LinhaUsuario): Usuario {
  return {
    id: linha.id,
    nome: linha.nome,
    email: linha.email,
    hashSenha: linha.hash_senha,
    criadoEm: linha.criado_em,
  };
}
